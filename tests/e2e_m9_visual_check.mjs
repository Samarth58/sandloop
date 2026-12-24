import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const PORT = 4181;
const BASE_URL = `http://127.0.0.1:${PORT}/`;
const SCREENSHOT_DIR = join('test-results', 'm9-visual');

const SAVE_SEED = Object.freeze({
  version: 3,
  coins: 5000,
  hearts: 5,
  currentLevelIndex: 6,
  highestUnlockedLevelIndex: 25,
  completedLevels: [],
  starsByLevel: {},
  soundEnabled: false,
  onboardingSeen: true,
  lastHeartAt: null,
  campaignFunnel: 'Control-20261117',
  campaignIndex: 7,
  currentCampaignGuid: '70f117f413224612ba84570c469c1951',
  authoredCompletedCampaignIndices: [],
  authoredStarsByCampaignIndex: {},
  authoredHighestUnlockedCampaignIndex: 25,
  boosters: { clear: 3, magnet: 3, shuffle: 3 },
});

function startPreviewServer() {
  const proc = spawn(
    process.execPath,
    ['./node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Preview server timed out')), 15000);
    proc.stdout.on('data', (chunk) => {
      if (chunk.toString().includes(String(PORT))) {
        clearTimeout(timer);
        resolve(proc);
      }
    });
    proc.stderr.on('data', (chunk) => {
      const msg = chunk.toString();
      if (msg.includes('EADDRINUSE')) {
        clearTimeout(timer);
        reject(new Error(`Port ${PORT} already in use`));
      }
    });
  });
}

async function waitFrames(page, count = 4) {
  await page.evaluate((n) => new Promise((resolve) => {
    let seen = 0;
    const tick = () => {
      seen += 1;
      if (seen >= n) {
        window.app.ticker.remove(tick);
        resolve();
      }
    };
    window.app.ticker.add(tick);
  }), count);
}

async function getTrayCellScreenPoint(page, cellIndex) {
  return page.evaluate((targetCellIndex) => {
    const sim = window.__sandloop.getSim();
    const root = window.app.stage.children[1];
    const staging = root.children[2].children[0];
    const board = sim.descriptor.bucketBoard;
    const cellW = Math.min(84, Math.floor(492 / board.width));
    const cellH = Math.min(61, Math.floor(260 / board.height));
    const gap = 5;
    const totalW = board.width * (cellW + gap) - gap;
    const originX = Math.max(0, (492 - totalW) / 2);
    const expectedX = originX + (targetCellIndex % board.width) * (cellW + gap) + cellW / 2;
    const expectedY = Math.floor(targetCellIndex / board.width) * (cellH + gap) + cellH / 2;
    const views = staging.children.filter((node) => typeof node.orientation === 'string');
    const view = views.find((v) => Math.abs(v.position.x - expectedX) < 2 && Math.abs(v.position.y - expectedY) < 2);
    if (!view) return null;
    const b = view.getBounds();
    const canvas = window.app.canvas.getBoundingClientRect();
    return {
      cx: canvas.left + b.x + b.width / 2,
      cy: canvas.top + b.y + b.height / 2,
    };
  }, cellIndex);
}

async function run() {
  mkdirSync(SCREENSHOT_DIR, { recursive: true });
  const server = await startPreviewServer();
  const browser = await chromium.launch({ headless: true });
  const errors = [];

  try {
    const page = await browser.newPage({ viewport: { width: 540, height: 960 } });
    page.on('console', (m) => {
      if (m.type() === 'error' && !m.text().includes('ERR_FAILED')) {
        errors.push(`console.error: ${m.text()}`);
      }
    });
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('requestfailed', (req) => {
      if (!req.url().includes('fonts.google') && !req.url().includes('fonts.gstatic')) {
        errors.push(`requestfailed: ${req.url()} (${req.failure()?.errorText})`);
      }
    });

    await page.route('https://fonts.googleapis.com/**', (r) => r.abort());
    await page.route('https://fonts.gstatic.com/**', (r) => r.abort());
    await page.addInitScript((save) => {
      localStorage.setItem('sandloop_save_v1', JSON.stringify(save));
    }, SAVE_SEED);

    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => {
      const root = window.app?.stage?.children?.[1];
      const flowLayer = root?.children?.[4];
      return Boolean(window.__sandloop) && flowLayer && flowLayer.children.length === 0;
    }, null, { timeout: 30000, polling: 200 });

    // --- 1. Level 7: Mystery (?) Buckets ---
    await page.evaluate(() => window.__sandloop.loadLevel(6));
    await waitFrames(page, 6);
    const lv7Info = await page.evaluate(() => {
      const sim = window.__sandloop.getSim();
      const row0Mystery = sim.tray.filter((b) => b && b.boardY === 0 && b.mystery).length;
      const buriedMystery = sim.tray.filter((b) => b && b.boardY >= 1 && b.mystery);
      const elig = sim.getBucketEligibilityMap();
      // Find a row-0 eligible bucket directly in front of a mystery bucket
      let blockerBucket = null;
      for (const m of buriedMystery) {
        const front = sim.tray.find((b) => b && b.boardX === m.boardX && b.boardY === m.boardY - 1 && elig[b.cellIndex]);
        if (front) {
          blockerBucket = front;
          break;
        }
      }
      if (!blockerBucket) {
        blockerBucket = sim.tray.find((b) => b && elig[b.cellIndex]);
      }
      return {
        row0Mystery,
        mysteryCount: buriedMystery.length,
        blockerCellIndex: blockerBucket?.cellIndex ?? -1,
      };
    });
    assert.equal(lv7Info.row0Mystery, 0, 'Lv7 row 0 must have no mystery buckets');
    assert.ok(lv7Info.mysteryCount >= 2 && lv7Info.mysteryCount <= 4, `Lv7 should have 2-4 mystery buckets, got ${lv7Info.mysteryCount}`);
    await page.screenshot({ path: join(SCREENSHOT_DIR, 'level-7-mystery.png') });

    if (lv7Info.blockerCellIndex !== -1) {
      const pt = await getTrayCellScreenPoint(page, lv7Info.blockerCellIndex);
      assert.ok(pt, 'Could not find Lv7 blocker bucket point');
      await page.mouse.click(pt.cx, pt.cy);
      await waitFrames(page, 18);
      await page.screenshot({ path: join(SCREENSHOT_DIR, 'level-7-mystery-revealed.png') });
    }

    // --- 2. Level 10: Frozen / Ice Buckets ---
    await page.evaluate(() => window.__sandloop.loadLevel(9));
    await waitFrames(page, 6);
    const lv10Info = await page.evaluate(() => {
      const sim = window.__sandloop.getSim();
      const frozen = sim.tray.filter((b) => b && (b.iceLayers || 0) > 0);
      const elig = sim.getBucketEligibilityMap();
      let neighbor = null;
      for (const fb of frozen) {
        neighbor = sim.tray.find(
          (b) => b && (b.iceLayers || 0) === 0 && elig[b.cellIndex] && Math.abs(b.boardX - fb.boardX) + Math.abs(b.boardY - fb.boardY) === 1,
        );
        if (neighbor) break;
      }
      return {
        frozenCount: frozen.length,
        firstFrozenCell: frozen[0]?.cellIndex ?? -1,
        firstFrozenLayers: frozen[0]?.iceLayers ?? 0,
        neighborCell: neighbor?.cellIndex ?? -1,
      };
    });
    assert.ok(lv10Info.frozenCount >= 1, 'Lv10 must have at least 1 frozen bucket');
    await page.screenshot({ path: join(SCREENSHOT_DIR, 'level-10-ice.png') });

    if (lv10Info.neighborCell !== -1) {
      const pt = await getTrayCellScreenPoint(page, lv10Info.neighborCell);
      assert.ok(pt);
      await page.mouse.click(pt.cx, pt.cy);
      await waitFrames(page, 10);
      await page.screenshot({ path: join(SCREENSHOT_DIR, 'level-10-ice-cracked.png') });
    }

    // --- 3. Level 13: Keys & Picture Locks ---
    await page.evaluate(() => window.__sandloop.loadLevel(12));
    await waitFrames(page, 6);
    const lv13Info = await page.evaluate(() => {
      const sim = window.__sandloop.getSim();
      const elig = sim.getBucketEligibilityMap();
      const keyBucket = sim.tray.find((b) => b && b.hasKey && elig[b.cellIndex] && (b.iceLayers || 0) === 0);
      return {
        lockCount: sim.pictureLocks?.length ?? 0,
        lockedBefore: sim.pictureLocks?.filter((l) => !l.unlocked).length ?? 0,
        keyCell: keyBucket?.cellIndex ?? -1,
      };
    });
    assert.ok(lv13Info.lockCount >= 1, 'Lv13 must have at least 1 pictureLock');
    assert.notEqual(lv13Info.keyCell, -1, 'Lv13 must have a reachable key bucket');
    await page.screenshot({ path: join(SCREENSHOT_DIR, 'level-13-key-lock.png') });

    const keyPt = await getTrayCellScreenPoint(page, lv13Info.keyCell);
    assert.ok(keyPt);
    await page.mouse.click(keyPt.cx, keyPt.cy);
    await waitFrames(page, 26);
    const unlockedAfter = await page.evaluate(() => window.__sandloop.getSim().pictureLocks.filter((l) => l.unlocked).length);
    assert.ok(unlockedAfter >= 1, 'Lv13 pictureLock must unlock after dispatching key bucket');
    await page.screenshot({ path: join(SCREENSHOT_DIR, 'level-13-key-unlocked.png') });

    // --- 4. Level 16: Linked / Chained Buckets ---
    await page.evaluate(() => window.__sandloop.loadLevel(15));
    await waitFrames(page, 6);
    const lv16Info = await page.evaluate(() => {
      const sim = window.__sandloop.getSim();
      const elig = sim.getBucketEligibilityMap();
      const linked = sim.tray.filter((b) => b && b.linkId);
      const dispatchable = linked.find((b) => {
        const p = sim.tray.find((x) => x && x.cellIndex !== b.cellIndex && x.linkId === b.linkId);
        return p && elig[b.cellIndex] && elig[p.cellIndex] && (b.iceLayers || 0) === 0 && (p.iceLayers || 0) === 0;
      });
      return {
        linkedCount: linked.length,
        targetCell: dispatchable?.cellIndex ?? -1,
        targetLinkId: dispatchable?.linkId ?? null,
      };
    });
    assert.ok(lv16Info.linkedCount >= 2, 'Lv16 must have at least 1 linked pair');
    await page.screenshot({ path: join(SCREENSHOT_DIR, 'level-16-linked.png') });

    if (lv16Info.targetCell !== -1) {
      const pt = await getTrayCellScreenPoint(page, lv16Info.targetCell);
      assert.ok(pt);
      await page.mouse.click(pt.cx, pt.cy);
      await waitFrames(page, 12);
      const remainingSameLink = await page.evaluate(
        (lid) => window.__sandloop.getSim().tray.filter((b) => b && b.linkId === lid).length,
        lv16Info.targetLinkId,
      );
      assert.equal(remainingSameLink, 0, 'Both linked buckets must dispatch together');
    }

    // --- 5. Level 19: Puffer Fish Hazard ---
    await page.evaluate(() => window.__sandloop.loadLevel(18));
    await waitFrames(page, 6);
    const pufferCell = await page.evaluate(() => {
      const sim = window.__sandloop.getSim();
      sim.stepPufferFish(10.0, () => 0);
      sim.pufferState.justLanded = false;
      const target = sim.tray.find(
        (b) => b && b.boardX === sim.pufferState.boardX && b.boardY === sim.pufferState.boardY,
      );
      return target ? target.cellIndex : -1;
    });
    assert.notEqual(pufferCell, -1, 'Lv19 Puffer Fish must land on an eligible bucket');
    // Force a staging re-render via tap-free state sync by triggering a small frame step or load hook
    await page.evaluate(() => {
      const sim = window.__sandloop.getSim();
      sim.pufferState.justLanded = true;
    });
    await waitFrames(page, 6);
    await page.screenshot({ path: join(SCREENSHOT_DIR, 'level-19-puffer.png') });

    const pufferPt = await getTrayCellScreenPoint(page, pufferCell);
    assert.ok(pufferPt);
    // Tap 1: decrement 2 -> 1
    await page.mouse.click(pufferPt.cx, pufferPt.cy);
    await waitFrames(page, 4);
    const tapsAfter1 = await page.evaluate(() => window.__sandloop.getSim().pufferState?.tapsRemaining);
    assert.equal(tapsAfter1, 1, 'First tap should leave 1 tap remaining');
    // Tap 2: chase away
    await page.mouse.click(pufferPt.cx, pufferPt.cy);
    await waitFrames(page, 6);
    const activeAfter2 = await page.evaluate(() => window.__sandloop.getSim().pufferState?.active);
    assert.equal(activeAfter2, false, 'Second tap should shoo the Puffer Fish away');
    await page.screenshot({ path: join(SCREENSHOT_DIR, 'level-19-puffer-shooed.png') });

    // Capture desktop (1280x800) and mobile (390x844) layout proportions on Level 16
    await page.evaluate(() => window.__sandloop.loadLevel(15));
    await waitFrames(page, 6);
    await page.setViewportSize({ width: 1280, height: 800 });
    await waitFrames(page, 4);
    await page.screenshot({ path: join(SCREENSHOT_DIR, 'layout-desktop-1280x800.png') });

    await page.setViewportSize({ width: 390, height: 844 });
    await waitFrames(page, 4);
    await page.screenshot({ path: join(SCREENSHOT_DIR, 'layout-mobile-390x844.png') });

    assert.equal(errors.length, 0, `Runtime errors detected:\n${errors.join('\n')}`);
    console.log('M9 Visual Check PASS: all 5 milestone levels verified with 0 errors.');
  } finally {
    await browser.close();
    server.kill();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
