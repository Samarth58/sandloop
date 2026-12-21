import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { getSpacingForSlotCount } from '../src/game/runtimeConfig.js';

const PORT = 4179;
const BASE_URL = `http://127.0.0.1:${PORT}/`;
const M7_SCREENSHOT_DIR = join('test-results', 'm7-e2e');
const M7_SAVE_BASE = Object.freeze({
  version: 3,
  coins: 5000,
  hearts: 3,
  currentLevelIndex: 0,
  highestUnlockedLevelIndex: 0,
  completedLevels: [],
  starsByLevel: {},
  soundEnabled: false,
  onboardingSeen: true,
  lastHeartAt: null,
  campaignFunnel: 'Control-20261117',
  campaignIndex: 1,
  currentCampaignGuid: '70f117f413224612ba84570c469c1951',
  authoredCompletedCampaignIndices: [],
  authoredStarsByCampaignIndex: {},
  authoredHighestUnlockedCampaignIndex: 1,
  boosters: { clear: 2, magnet: 2, shuffle: 2 },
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

async function waitForGameReady(page) {
  await page.waitForFunction(() => {
    const root = window.app?.stage?.children?.[1];
    const upperArena = root?.children?.[1];
    return upperArena && upperArena.children.length > 0;
  }, null, { timeout: 30000 });
  // Allow LoadingScreen to mount and finish preloading
  await page.waitForTimeout(500);
  await page.waitForFunction(() => {
    const root = window.app?.stage?.children?.[1];
    const flowLayer = root?.children?.[4];
    return flowLayer && flowLayer.children.length === 0;
  }, null, { timeout: 30000 });
}

async function clickTextTarget(page, layerIndex, label) {
  const pt = await page.evaluate(({ idx, text }) => {
    const root = window.app?.stage?.children?.[1];
    const layer = root?.children?.[idx];
    const canvas = window.app.canvas.getBoundingClientRect();
    let found = null;
    const walk = (node) => {
      if (found || !node || node.visible === false) return;
      if (typeof node.text === 'string' && node.text.trim() === text) {
        found = node;
        return;
      }
      if (Array.isArray(node.children)) {
        for (const ch of node.children) walk(ch);
      }
    };
    walk(layer);
    if (!found) return null;
    const b = found.getBounds();
    return {
      cx: canvas.left + b.x + b.width / 2,
      cy: canvas.top + b.y + b.height / 2,
    };
  }, { idx: layerIndex, text: label });
  assert.ok(pt, `Could not find target with text "${label}" on layer ${layerIndex}`);
  await page.mouse.click(pt.cx, pt.cy);
}

async function getSceneTexts(page, layerIndex) {
  return page.evaluate((idx) => {
    const root = window.app?.stage?.children?.[1];
    const layer = root?.children?.[idx];
    if (!layer || layer.children.length === 0) return [];
    const texts = [];
    const walk = (node) => {
      if (!node || node.visible === false) return;
      if (typeof node.text === 'string' && node.text.trim()) {
        texts.push(node.text.trim());
      }
      if (Array.isArray(node.children)) {
        for (const ch of node.children) walk(ch);
      }
    };
    walk(layer);
    return texts;
  }, layerIndex);
}

async function clickLogical(page, lx, ly) {
  const pt = await page.evaluate(({ x, y }) => {
    const root = window.app.stage.children[1];
    const canvas = window.app.canvas.getBoundingClientRect();
    return {
      cx: canvas.left + root.x + x * root.scale.x,
      cy: canvas.top + root.y + y * root.scale.y,
    };
  }, { x: lx, y: ly });
  await page.mouse.click(pt.cx, pt.cy);
}

async function waitTickerFrames(page, count) {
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

async function openM7Page(browser, errors, overrides = {}) {
  const page = await browser.newPage({ viewport: { width: 540, height: 960 } });
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('ERR_FAILED')) {
      errors.push(`[M7] console.error: ${m.text()}`);
    }
  });
  page.on('pageerror', (e) => errors.push(`[M7] pageerror: ${e.message}`));
  await page.route('https://fonts.googleapis.com/**', (r) => r.abort());
  await page.route('https://fonts.gstatic.com/**', (r) => r.abort());
  const { boosters, ...rest } = overrides;
  const seed = {
    ...M7_SAVE_BASE,
    ...rest,
    boosters: { ...M7_SAVE_BASE.boosters, ...(boosters || {}) },
  };
  await page.addInitScript((save) => {
    localStorage.setItem('sandloop_save_v1', JSON.stringify(save));
  }, seed);
  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => {
    const root = window.app?.stage?.children?.[1];
    const flowLayer = root?.children?.[4];
    return Boolean(window.__sandloop) && flowLayer && flowLayer.children.length === 0;
  }, null, { timeout: 30000, polling: 250 });
  return page;
}

async function getFirstEligibleTrayPoint(page) {
  return page.evaluate(() => {
    const sim = window.__sandloop.getSim();
    const root = window.app.stage.children[1];
    const staging = root.children[2].children[0];
    const board = sim.descriptor.bucketBoard;
    const cellW = Math.min(84, Math.floor(436 / board.width));
    const cellH = Math.min(76, Math.floor(388 / board.height));
    const gap = 6;
    const totalW = board.width * (cellW + gap) - gap;
    const originX = Math.max(0, (436 - totalW) / 2);
    const centerOf = (cellIndex) => ({
      x: originX + (cellIndex % board.width) * (cellW + gap) + cellW / 2,
      y: Math.floor(cellIndex / board.width) * (cellH + gap) + cellH / 2,
    });
    const views = staging.children.filter((node) => typeof node.orientation === 'string');
    const buckets = sim.tray.filter(Boolean);
    const eligibility = sim.getBucketEligibilityMap();
    for (const bucket of buckets) {
      if (!eligibility[bucket.cellIndex]) continue;
      const expected = centerOf(bucket.cellIndex);
      const view = views.find((candidate) => (
        Math.abs(candidate.position.x - expected.x) < 1.5 &&
        Math.abs(candidate.position.y - expected.y) < 1.5
      ));
      if (!view) continue;
      const bounds = view.getBounds();
      const canvas = window.app.canvas.getBoundingClientRect();
      return {
        cx: canvas.left + bounds.x + bounds.width / 2,
        cy: canvas.top + bounds.y + bounds.height / 2,
        cellIndex: bucket.cellIndex,
      };
    }
    return null;
  });
}

async function seatFirstEligibleBucket(page) {
  const pt = await getFirstEligibleTrayPoint(page);
  assert.ok(pt, 'Expected an eligible tray bucket');
  await page.mouse.click(pt.cx, pt.cy);
  await waitTickerFrames(page, 2);
  const seated = await page.evaluate(() => {
    const sim = window.__sandloop.getSim();
    return {
      occupied: sim.belt.filter((seat) => seat && seat.bucket).length,
      remaining: sim.remainingGrains,
    };
  });
  assert.ok(seated.occupied >= 1, 'Eligible bucket should seat on belt');
  return seated;
}

async function findClickableCartPoint(page) {
  return page.evaluate(() => {
    const root = window.app.stage.children[1];
    const trackCartsLayer = root.children[1].children[7];
    const view = trackCartsLayer.children.find((node) => node.eventMode === 'static');
    if (!view) return null;
    const bounds = view.getBounds();
    const canvas = window.app.canvas.getBoundingClientRect();
    return {
      cx: canvas.left + bounds.x + bounds.width / 2,
      cy: canvas.top + bounds.y + bounds.height / 2,
    };
  });
}

async function measureClipLuminance(page, clip) {
  const png = await page.screenshot({ clip });
  const base64 = png.toString('base64');
  return page.evaluate(async (encoded) => {
    const binary = atob(encoded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const offscreen = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = offscreen.getContext('2d');
    ctx.drawImage(bitmap, 0, 0);
    const data = ctx.getImageData(0, 0, bitmap.width, bitmap.height).data;
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) {
      sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    }
    return sum / (data.length / 4);
  }, base64);
}

async function getVisibleLayerTexts(page) {
  return page.evaluate(() => {
    const root = window.app.stage.children[1];
    const collect = (layer) => {
      const out = [];
      const walk = (node) => {
        if (!node || node.visible === false) return;
        if (typeof node.text === 'string' && node.text.trim()) out.push(node.text.trim());
        if (Array.isArray(node.children)) {
          for (const child of node.children) walk(child);
        }
      };
      walk(layer);
      return out;
    };
    return {
      upperArena: collect(root.children[1]),
      flowLayer: collect(root.children[4]),
      modalLayer: collect(root.children[5]),
    };
  });
}

async function runM7Scenario(browser, errors, id, scenario) {
  const pages = [];
  const track = async (overrides) => {
    const page = await openM7Page(browser, errors, overrides);
    pages.push(page);
    return page;
  };
  try {
    await scenario(track);
    console.log(`E2E PASS ${id}`);
  } catch (err) {
    mkdirSync(M7_SCREENSHOT_DIR, { recursive: true });
    for (let i = 0; i < pages.length; i += 1) {
      if (!pages[i].isClosed()) {
        await pages[i].screenshot({
          path: join(M7_SCREENSHOT_DIR, `${id}-${i}.png`),
          timeout: 5000,
        }).catch(() => {});
      }
    }
    throw err;
  } finally {
    for (const page of pages) {
      if (!page.isClosed()) await page.close().catch(() => {});
    }
  }
}

async function run() {
  const server = await startPreviewServer();
  const browser = await chromium.launch();
  const errors = [];

  try {
    // 1. Viewport checks (375x812, 390x844, 540x960) + blocked external Google Fonts fallback
    for (const vp of [
      { width: 375, height: 812 },
      { width: 390, height: 844 },
      { width: 540, height: 960 },
    ]) {
      const page = await browser.newPage({ viewport: vp });
      page.on('console', (m) => {
        if (m.type() === 'error' && !m.text().includes('ERR_FAILED')) {
          errors.push(`[${vp.width}x${vp.height}] console.error: ${m.text()}`);
        }
      });
      page.on('pageerror', (e) => errors.push(`[${vp.width}x${vp.height}] pageerror: ${e.message}`));

      await page.route('https://fonts.googleapis.com/**', (r) => r.abort());
      await page.route('https://fonts.gstatic.com/**', (r) => r.abort());
      await page.addInitScript(() => {
        localStorage.setItem(
          'sandloop_save_v1',
          JSON.stringify({
            version: 1,
            coins: 200,
            hearts: 5,
            currentLevelIndex: 0,
            highestUnlocked: 0,
            completedLevels: [],
            starsByLevel: {},
            soundEnabled: true,
            onboardingSeen: true,
            lastHeartAt: null,
          }),
        );
      });

      await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
      await waitForGameReady(page);

      const dims = await page.evaluate(() => ({
        w: document.documentElement.clientWidth,
        sw: document.documentElement.scrollWidth,
        hasCanvas: Boolean(document.querySelector('canvas')),
      }));
      assert.equal(dims.hasCanvas, true);
      assert.equal(dims.sw, dims.w, `No horizontal overflow at ${vp.width}x${vp.height}`);
      await page.close();
    }

    // 2. Interactive UX flows on 390x844
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    page.on('console', (m) => {
      if (m.type() === 'error') {
        console.error('[UX] console.error:', m.text());
        errors.push(`[UX] console.error: ${m.text()}`);
      }
    });
    page.on('pageerror', (e) => {
      console.error('[UX] pageerror:', e.message);
      errors.push(`[UX] pageerror: ${e.message}`);
    });

    // 2a. Help from Settings after onboarding was dismissed + Purchase & Restart confirmations
    await page.addInitScript(() => {
      localStorage.setItem(
        'sandloop_save_v1',
        JSON.stringify({
          version: 1,
          coins: 200,
          hearts: 5,
          currentLevelIndex: 0,
          highestUnlocked: 0,
          completedLevels: [],
          starsByLevel: {},
          soundEnabled: true,
          onboardingSeen: true,
          lastHeartAt: null,
        }),
      );
    });
    // Legacy purchase/restart flows live in the explicit legacy-dev mode (M2).
    await page.goto(BASE_URL + '?mode=legacy-dev', { waitUntil: 'domcontentloaded' });
    await waitForGameReady(page);

    // Onboarding must NOT show automatically for returning player
    const effectsTexts = await getSceneTexts(page, 3);
    assert.equal(effectsTexts.some((t) => t.includes('How to Play Sand Loop')), false);

    // Open Settings (center 44, 38) -> How to Play -> Escape closes
    await clickLogical(page, 44, 38);
    await page.waitForTimeout(250);
    let modalTexts = await getSceneTexts(page, 5);
    assert.ok(modalTexts.includes('Settings'), 'Settings modal should open');
    assert.ok(modalTexts.includes('How to Play'), 'Settings should have How to Play button');

    await clickTextTarget(page, 5, 'How to Play');
    await page.waitForTimeout(250);
    modalTexts = await getSceneTexts(page, 5);
    assert.ok(modalTexts.includes('How to Play Sand Loop'), 'HowToPlayModal should open from Settings');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(100);
    assert.deepEqual(await getSceneTexts(page, 5), [], 'Escape should close HowToPlayModal');

    // Purchase confirmation: tap +1 (75●) twice at (270, 444)
    await clickLogical(page, 270, 444);
    await page.waitForTimeout(100);
    await clickLogical(page, 270, 444);
    await page.waitForTimeout(150);
    const hudAfterBuy = await getSceneTexts(page, 1);
    assert.ok(hudAfterBuy.includes('125'), `Coins should drop from 200 to 125, got: ${hudAfterBuy.join(', ')}`);

    // Restart confirmation: dispatch first staging trolley, then tap Replay (94, 38), then Escape
    const trolleyPt = await page.evaluate(() => {
      const root = window.app?.stage?.children?.[1];
      const lowerFloor = root?.children?.[2];
      const canvas = window.app.canvas.getBoundingClientRect();
      let found = null;
      const walk = (node) => {
        if (found || !node || node.visible === false) return;
        if (node.cursor === 'pointer' && node.eventMode === 'static') {
          found = node;
          return;
        }
        if (Array.isArray(node.children)) {
          for (const ch of node.children) walk(ch);
        }
      };
      walk(lowerFloor);
      if (!found) return null;
      const b = found.getBounds();
      return { cx: canvas.left + b.x + b.width / 2, cy: canvas.top + b.y + b.height / 2 };
    });
    assert.ok(trolleyPt, 'Should find a clickable staging trolley');
    await page.mouse.click(trolleyPt.cx, trolleyPt.cy);
    await page.waitForTimeout(150);
    await clickLogical(page, 94, 38);
    await page.waitForTimeout(250);
    modalTexts = await getSceneTexts(page, 5);
    assert.ok(modalTexts.includes('Restart Level?'), 'RestartConfirmationModal should open');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(100);
    assert.deepEqual(await getSceneTexts(page, 5), [], 'Escape should cancel RestartConfirmationModal');
    await page.close();

    // 2b. OutOfHeartsModal: Escape returns to Map + Heart regen updates already-open modal
    const heartsPage = await browser.newPage({ viewport: { width: 390, height: 844 } });
    heartsPage.on('console', (m) => {
      if (m.type() === 'error') errors.push(`[Hearts] console.error: ${m.text()}`);
    });
    heartsPage.on('pageerror', (e) => errors.push(`[Hearts] pageerror: ${e.message}`));

    await heartsPage.addInitScript(() => {
      localStorage.setItem(
        'sandloop_save_v1',
        JSON.stringify({
          version: 1,
          coins: 0,
          hearts: 0,
          currentLevelIndex: 0,
          highestUnlocked: 0,
          completedLevels: [],
          starsByLevel: {},
          soundEnabled: true,
          onboardingSeen: true,
          // 5 minutes = 300,000 ms; set 293,000 ms ago so ~7s remain on page start
          lastHeartAt: Date.now() - 293000,
        }),
      );
    });
    await heartsPage.goto(BASE_URL + '?mode=legacy-dev', { waitUntil: 'domcontentloaded' });
    await waitForGameReady(heartsPage);

    // Tap Replay (94, 38) with 0 hearts -> opens OutOfHeartsModal
    await clickLogical(heartsPage, 94, 38);
    await heartsPage.waitForTimeout(250);
    let oohTexts = await getSceneTexts(heartsPage, 5);
    assert.ok(oohTexts.includes('Out of Hearts!'), `Expected Out of Hearts!, got: ${oohTexts.join(', ')}`);

    // Wait for 5-minute regen to fire while modal is open
    await heartsPage.waitForFunction(() => {
      const root = window.app?.stage?.children?.[1];
      const modalLayer = root?.children?.[5];
      if (!modalLayer) return false;
      const texts = [];
      const walk = (n) => {
        if (!n || n.visible === false) return;
        if (typeof n.text === 'string') texts.push(n.text.trim());
        if (Array.isArray(n.children)) for (const c of n.children) walk(c);
      };
      walk(modalLayer);
      return texts.includes('Heart Ready!');
    }, null, { timeout: 8000 });
    oohTexts = await getSceneTexts(heartsPage, 5);
    assert.ok(oohTexts.includes('♥ 1'), `Expected ♥ 1 after regen, got: ${oohTexts.join(', ')}`);
    assert.ok(oohTexts.includes('Heart Ready!'), `Expected Heart Ready!, got: ${oohTexts.join(', ')}`);
    assert.ok(oohTexts.includes('Resume Level'), `Expected Resume Level button, got: ${oohTexts.join(', ')}`);

    // Escape from OutOfHeartsModal goes to World Map (valid screen, never stalled)
    await heartsPage.keyboard.press('Escape');
    await heartsPage.waitForTimeout(250);
    assert.deepEqual(await getSceneTexts(heartsPage, 5), [], 'Modal layer should be cleared after Escape');
    const flowTexts = await getSceneTexts(heartsPage, 4);
    assert.ok(flowTexts.includes('World Map'), `Escape from OutOfHearts should open World Map, got: ${flowTexts.join(', ')}`);
    await heartsPage.close();

    // 3. M7 Phase 7.1 — live authored-mode acceptance flows
    const m7Failures = [];
    const runScenario = async (id, scenario) => {
      try {
        await runM7Scenario(browser, errors, id, scenario);
      } catch (err) {
        m7Failures.push(`${id}: ${err.message}`);
        console.error(`E2E FAIL ${id}:\n${err.stack || err.message}`);
      }
    };

    await runScenario('AT-M7-E2E-01', async (track) => {
      const page = await track({ coins: 1000, hearts: 3 });
      await page.evaluate(() => window.__sandloop.loadLevel(0));
      await waitTickerFrames(page, 2);
      const before = await page.evaluate(() => ({
        coins: window.__sandloop.getSave().coins,
        state: window.__sandloop.getSim().state,
      }));
      assert.equal(before.state, 'playing');

      await page.evaluate(() => {
        window.__sandloop.getSim().state = 'won';
      });
      await waitTickerFrames(page, 3);
      let flowTexts = await getSceneTexts(page, 4);
      assert.ok(
        flowTexts.some((t) => t.includes('Level') && t.includes('Complete')),
        `VictoryScreen should render, got: ${flowTexts.join(', ')}`,
      );
      const afterWin = await page.evaluate(() => ({
        coins: window.__sandloop.getSave().coins,
        state: window.__sandloop.getSim().state,
      }));
      assert.equal(afterWin.state, 'won');
      assert.ok(afterWin.coins > before.coins, `Win reward should be granted once: ${before.coins} -> ${afterWin.coins}`);

      await waitTickerFrames(page, 6);
      const afterHold = await page.evaluate(() => ({
        coins: window.__sandloop.getSave().coins,
        state: window.__sandloop.getSim().state,
      }));
      assert.equal(afterHold.coins, afterWin.coins, 'Win reward must not duplicate across ticker frames');
      assert.equal(afterHold.state, 'won');

      await clickLogical(page, 304, 728);
      await waitTickerFrames(page, 3);
      flowTexts = await getSceneTexts(page, 4);
      assert.ok(flowTexts.includes('World Map'), `Victory Home should open World Map, got: ${flowTexts.slice(0, 8).join(', ')}`);
      const afterHome = await page.evaluate(() => ({
        coins: window.__sandloop.getSave().coins,
        state: window.__sandloop.getSim().state,
      }));
      assert.equal(afterHome.state, 'resolved', 'VictoryScreen.onHome must resolve the run');
      assert.equal(afterHome.coins, afterWin.coins);

      await clickLogical(page, 42, 40);
      await waitTickerFrames(page, 7);
      assert.deepEqual(await getSceneTexts(page, 4), [], 'Map Back should clear the flow layer');
      const afterBack = await page.evaluate(() => ({
        coins: window.__sandloop.getSave().coins,
        state: window.__sandloop.getSim().state,
      }));
      assert.equal(afterBack.state, 'resolved');
      assert.equal(afterBack.coins, afterHome.coins, 'Map Back must not duplicate victory coins');
    });

    await runScenario('AT-M7-E2E-02', async (track) => {
      const page = await track({ coins: 1000, hearts: 3 });
      const before = await page.evaluate(() => window.__sandloop.getSave().hearts);
      await page.evaluate(() => {
        window.__sandloop.getSim().state = 'lost';
      });
      await waitTickerFrames(page, 3);
      let flowTexts = await getSceneTexts(page, 4);
      assert.ok(flowTexts.includes('HOLD TO SEE THE BOARD'), `OutOfSlotModal should open, got: ${flowTexts.join(', ')}`);
      assert.equal(await page.evaluate(() => window.__sandloop.getSave().hearts), before, 'Opening loss modal must not deduct a heart');

      await page.mouse.click(500, 900);
      await waitTickerFrames(page, 2);
      flowTexts = await getSceneTexts(page, 4);
      assert.ok(flowTexts.includes('HOLD TO SEE THE BOARD'), 'Outside-backdrop click must not dismiss OutOfSlotModal');
      await page.mouse.click(20, 200);
      await waitTickerFrames(page, 2);
      flowTexts = await getSceneTexts(page, 4);
      assert.ok(flowTexts.includes('HOLD TO SEE THE BOARD'), 'Second outside-backdrop click must not dismiss OutOfSlotModal');

      await page.mouse.move(270, 669);
      await page.mouse.down();
      await waitTickerFrames(page, 2);
      const peekDown = await page.evaluate(() => {
        const screen = window.app.stage.children[1].children[4].children[0];
        return {
          cardAlpha: screen?.cardContainer?.alpha,
          bgAlpha: screen?.bgContainer?.alpha,
        };
      });
      assert.ok(peekDown.cardAlpha < 0.35, `Holding peek should dim modal card, got alpha ${peekDown.cardAlpha}`);
      await page.mouse.up();
      await waitTickerFrames(page, 2);
      const peekUp = await page.evaluate(() => {
        const screen = window.app.stage.children[1].children[4].children[0];
        return {
          cardAlpha: screen?.cardContainer?.alpha,
          bgAlpha: screen?.bgContainer?.alpha,
        };
      });
      assert.ok(peekUp.cardAlpha > 0.95, `Releasing peek should restore modal card, got alpha ${peekUp.cardAlpha}`);

      await clickLogical(page, 144, 588);
      await waitTickerFrames(page, 3);
      flowTexts = await getSceneTexts(page, 4);
      assert.ok(flowTexts.includes('World Map'), `Loss Home should open World Map, got: ${flowTexts.slice(0, 8).join(', ')}`);
      assert.equal(flowTexts.includes('HOLD TO SEE THE BOARD'), false, 'OutOfSlotModal should close on Home');
      const afterHome = await page.evaluate(() => ({
        hearts: window.__sandloop.getSave().hearts,
        state: window.__sandloop.getSim().state,
      }));
      assert.equal(afterHome.hearts, before - 1, 'Loss Home must deduct exactly one heart');
      assert.equal(afterHome.state, 'resolved', 'Loss Home must resolve the run');

      await clickLogical(page, 42, 40);
      await waitTickerFrames(page, 7);
      assert.deepEqual(await getSceneTexts(page, 4), [], 'Map Back should clear the flow layer');
      const afterBack = await page.evaluate(() => ({
        hearts: window.__sandloop.getSave().hearts,
        state: window.__sandloop.getSim().state,
      }));
      assert.equal(afterBack.hearts, afterHome.hearts, 'Map Back must not deduct a second heart');
      assert.equal(afterBack.state, 'resolved');
      await waitTickerFrames(page, 6);
      assert.deepEqual(await getSceneTexts(page, 4), [], 'Loss modal must not reopen after Map Back');
    });

    await runScenario('AT-M7-E2E-03', async (track) => {
      const failures = [];
      const page = await track({ coins: 5000, hearts: 3, boosters: { clear: 2 } });
      await page.evaluate(() => window.__sandloop.loadLevel(8));
      await waitTickerFrames(page, 2);
      await seatFirstEligibleBucket(page);
      const beforeActivate = await page.evaluate(() => ({
        stock: window.__sandloop.getSave().boosters.clear,
        coins: window.__sandloop.getSave().coins,
        occupied: window.__sandloop.getSim().belt.filter((seat) => seat && seat.bucket).length,
        remaining: window.__sandloop.getSim().remainingGrains,
      }));
      assert.equal(beforeActivate.occupied, 1);

      await page.evaluate(() => window.app.ticker.stop());
      let beforeLum = 0;
      let afterLum = 0;
      try {
        await page.evaluate(() => window.app.renderer.render(window.app.stage));
        beforeLum = await measureClipLuminance(page, { x: 96, y: 78, width: 348, height: 264 });
        await clickLogical(page, 120, 918);
        const label = await page.evaluate(() => (
          window.app.stage.children[1].children[2].children[1].children[0]._label.text
        ));
        if (!(label.includes('✕') && /cancel/i.test(label))) {
          failures.push(`Clear activation should show cancel X, got label "${label}"`);
        }
        await page.evaluate(() => window.app.renderer.render(window.app.stage));
        afterLum = await measureClipLuminance(page, { x: 96, y: 78, width: 348, height: 264 });
        if (!(afterLum < beforeLum * 0.85)) {
          failures.push(`Clear activation did not visibly dim board (luminance ${beforeLum.toFixed(2)} -> ${afterLum.toFixed(2)})`);
        }
      } finally {
        await page.evaluate(() => window.app.ticker.start());
      }

      await clickLogical(page, 120, 918);
      await waitTickerFrames(page, 2);
      const afterCancel = await page.evaluate(() => ({
        stock: window.__sandloop.getSave().boosters.clear,
        coins: window.__sandloop.getSave().coins,
        occupied: window.__sandloop.getSim().belt.filter((seat) => seat && seat.bucket).length,
        label: window.app.stage.children[1].children[2].children[1].children[0]._label.text,
      }));
      if (afterCancel.stock !== beforeActivate.stock || afterCancel.coins !== beforeActivate.coins) {
        failures.push(`Clear cancel must not deduct stock/coins: ${JSON.stringify({ beforeActivate, afterCancel })}`);
      }
      if (afterCancel.occupied !== beforeActivate.occupied || afterCancel.label !== 'Clear (2)') {
        failures.push(`Clear cancel should preserve bucket and restore label, got ${JSON.stringify(afterCancel)}`);
      }

      await clickLogical(page, 120, 918);
      await waitTickerFrames(page, 1);
      await page.evaluate(() => window.app.ticker.stop());
      try {
        const cart = await findClickableCartPoint(page);
        if (!cart) failures.push('Could not find clickable occupied belt cart for Clear apply');
        else await page.mouse.click(cart.cx, cart.cy);
      } finally {
        await page.evaluate(() => window.app.ticker.start());
      }
      await waitTickerFrames(page, 3);
      const afterApply = await page.evaluate(() => ({
        stock: window.__sandloop.getSave().boosters.clear,
        coins: window.__sandloop.getSave().coins,
        occupied: window.__sandloop.getSim().belt.filter((seat) => seat && seat.bucket).length,
        remaining: window.__sandloop.getSim().remainingGrains,
      }));
      if (afterApply.occupied !== beforeActivate.occupied - 1) {
        failures.push(`Clear apply should fill/exit occupied bucket: ${JSON.stringify({ beforeActivate, afterApply })}`);
      }
      if (afterApply.stock !== beforeActivate.stock - 1) {
        failures.push(`Clear apply should decrement stock by 1: ${beforeActivate.stock} -> ${afterApply.stock}`);
      }
      if (afterApply.coins !== beforeActivate.coins) {
        failures.push(`Clear apply with stock must not deduct coins: ${beforeActivate.coins} -> ${afterApply.coins}`);
      }

      const zeroStockPage = await track({ coins: 5000, hearts: 3, boosters: { clear: 0 } });
      await zeroStockPage.evaluate(() => window.__sandloop.loadLevel(8));
      await waitTickerFrames(zeroStockPage, 2);
      await seatFirstEligibleBucket(zeroStockPage);
      const beforeZeroStock = await zeroStockPage.evaluate(() => ({
        stock: window.__sandloop.getSave().boosters.clear,
        coins: window.__sandloop.getSave().coins,
        occupied: window.__sandloop.getSim().belt.filter((seat) => seat && seat.bucket).length,
      }));
      await clickLogical(zeroStockPage, 120, 918);
      await waitTickerFrames(zeroStockPage, 1);
      await zeroStockPage.evaluate(() => window.app.ticker.stop());
      try {
        const cart = await findClickableCartPoint(zeroStockPage);
        if (!cart) failures.push('Could not find clickable cart for zero-stock Clear apply');
        else await zeroStockPage.mouse.click(cart.cx, cart.cy);
      } finally {
        await zeroStockPage.evaluate(() => window.app.ticker.start());
      }
      await waitTickerFrames(zeroStockPage, 3);
      const afterZeroStock = await zeroStockPage.evaluate(() => ({
        stock: window.__sandloop.getSave().boosters.clear,
        coins: window.__sandloop.getSave().coins,
        occupied: window.__sandloop.getSim().belt.filter((seat) => seat && seat.bucket).length,
      }));
      if (afterZeroStock.stock !== 0) {
        failures.push(`Zero-stock Clear should keep stock at 0, got ${afterZeroStock.stock}`);
      }
      if (afterZeroStock.coins !== beforeZeroStock.coins - 1800) {
        failures.push(`Zero-stock Clear should cost 1800 coins: ${beforeZeroStock.coins} -> ${afterZeroStock.coins}`);
      }
      if (afterZeroStock.occupied !== beforeZeroStock.occupied - 1) {
        failures.push(`Zero-stock Clear should still fill/exit bucket: ${JSON.stringify({ beforeZeroStock, afterZeroStock })}`);
      }

      await page.evaluate(() => window.__sandloop.loadLevel(250));
      await waitTickerFrames(page, 2);
      const beforeAddSlot = await page.evaluate(() => ({
        capacity: window.__sandloop.getSim().beltCapacity,
        coins: window.__sandloop.getSave().coins,
        label: window.app.stage.children[1].children[1].children[8].children[2].text,
      }));
      await clickLogical(page, 270, 444);
      await waitTickerFrames(page, 1);
      await clickLogical(page, 270, 444);
      await waitTickerFrames(page, 2);
      const afterAddSlot = await page.evaluate(() => ({
        capacity: window.__sandloop.getSim().beltCapacity,
        coins: window.__sandloop.getSave().coins,
        label: window.app.stage.children[1].children[1].children[8].children[2].text,
      }));
      if (beforeAddSlot.capacity !== 5 || afterAddSlot.capacity !== 6) {
        failures.push(`AddSlot should increment beltCapacity 5 -> 6: ${JSON.stringify({ beforeAddSlot, afterAddSlot })}`);
      }
      if (afterAddSlot.coins !== beforeAddSlot.coins - 900) {
        failures.push(`AddSlot should cost 900 coins: ${beforeAddSlot.coins} -> ${afterAddSlot.coins}`);
      }
      if (afterAddSlot.label !== '0/6') {
        failures.push(`AddSlot slot counter should read 0/6, got "${afterAddSlot.label}"`);
      }
      let spacingBefore;
      let spacingAfter;
      try {
        spacingBefore = getSpacingForSlotCount(5);
        spacingAfter = getSpacingForSlotCount(6);
      } catch (err) {
        failures.push(`Spacing lookup failed: ${err.message}`);
      }
      if (spacingBefore !== 0.9 || spacingAfter !== 0.75) {
        failures.push(`Slot spacing should be 0.9 -> 0.75, got ${spacingBefore} -> ${spacingAfter}`);
      }

      assert.deepEqual(failures, [], `AT-M7-E2E-03 failures:\n- ${failures.join('\n- ')}`);
    });

    await runScenario('AT-M7-E2E-04', async (track) => {
      const failures = [];
      const page = await track({});
      await page.evaluate(() => window.__sandloop.loadLevel(1));
      await waitTickerFrames(page, 2);
      const scene = await page.evaluate(() => {
        const sim = window.__sandloop.getSim();
        const root = window.app.stage.children[1];
        const staging = root.children[2].children[0];
        const board = sim.descriptor.bucketBoard;
        const cellW = Math.min(84, Math.floor(436 / board.width));
        const cellH = Math.min(76, Math.floor(388 / board.height));
        const gap = 6;
        const totalW = board.width * (cellW + gap) - gap;
        const originX = Math.max(0, (436 - totalW) / 2);
        const centerOf = (cellIndex) => ({
          x: originX + (cellIndex % board.width) * (cellW + gap) + cellW / 2,
          y: Math.floor(cellIndex / board.width) * (cellH + gap) + cellH / 2,
        });
        const views = staging.children.filter((node) => (
          typeof node.orientation === 'string' || typeof node.visualOrientation === 'string'
        ));
        const textNodes = [];
        const walkText = (node) => {
          if (!node || node.visible === false) return;
          if (typeof node.text === 'string' && node.text.trim()) textNodes.push(node.text.trim());
          if (Array.isArray(node.children)) for (const child of node.children) walkText(child);
        };
        walkText(staging);

        const type2Centers = [];
        for (let i = 0; i < board.cells.length; i += 1) {
          if (Number(board.cells[i]?.type) === 2) type2Centers.push(centerOf(i));
        }
        let type2BucketSprites = 0;
        for (const view of views) {
          if (type2Centers.some((c) => (
            Math.abs(view.position.x - c.x) < 1 && Math.abs(view.position.y - c.y) < 1
          ))) {
            type2BucketSprites += 1;
          }
        }

        const eligibility = sim.getBucketEligibilityMap();
        const buckets = sim.tray.filter(Boolean);
        let eligibleCount = 0;
        let ineligibleCount = 0;
        const orientationMismatches = [];
        const unmatchedBuckets = [];
        for (const bucket of buckets) {
          const expectedUpright = Boolean(eligibility[bucket.cellIndex]);
          if (expectedUpright) eligibleCount += 1;
          else ineligibleCount += 1;
          const c = centerOf(bucket.cellIndex);
          const view = views.find((candidate) => (
            Math.abs(candidate.position.x - c.x) < 1.5 &&
            Math.abs(candidate.position.y - c.y) < 1.5
          ));
          if (!view) {
            unmatchedBuckets.push(bucket.cellIndex);
            continue;
          }
          const visualOrientation = view.visualOrientation || view.orientation;
          const inverted = visualOrientation === 'inverted' ||
            Math.abs(Math.abs(view.rotation) - Math.PI) <= 0.1;
          if (expectedUpright ? inverted : !inverted) {
            orientationMismatches.push({
              cellIndex: bucket.cellIndex,
              expected: expectedUpright ? 'upright' : 'inverted',
              visualOrientation,
              rotation: view.rotation,
            });
          }
        }

        const collectLayerTexts = (layer) => {
          const out = [];
          const walk = (node) => {
            if (!node || node.visible === false) return;
            if (typeof node.text === 'string' && node.text.trim()) out.push(node.text.trim());
            if (Array.isArray(node.children)) for (const child of node.children) walk(child);
          };
          walk(layer);
          return out;
        };
        const authoredTexts = [
          ...collectLayerTexts(root.children[1]),
          ...collectLayerTexts(root.children[4]),
          ...collectLayerTexts(root.children[5]),
        ];
        const forbiddenHits = authoredTexts
          .filter((text) => /trolley|train|railway/i.test(text))
          .map((text) => text.slice(0, 120));

        return {
          type2Cells: type2Centers.length,
          type2BucketSprites,
          t2Labels: textNodes.filter((text) => text === 't2').length,
          eligibleCount,
          ineligibleCount,
          orientationMismatches,
          unmatchedBuckets,
          forbiddenHits,
        };
      });

      if (scene.type2Cells < 1) failures.push('Expected L2 to contain at least one type-2 blocker cell');
      if (scene.type2BucketSprites !== 0) failures.push(`Type-2 cells rendered ${scene.type2BucketSprites} bucket sprites`);
      if (scene.t2Labels !== 0) failures.push(`Type-2 cells rendered ${scene.t2Labels} t2 labels`);
      if (scene.eligibleCount < 1 || scene.ineligibleCount < 1) {
        failures.push(`L2 should contain both eligible and ineligible buckets: ${JSON.stringify(scene)}`);
      }
      if (scene.unmatchedBuckets.length > 0) {
        failures.push(`Unmatched tray buckets: ${JSON.stringify(scene.unmatchedBuckets)}`);
      }
      if (scene.orientationMismatches.length > 0) {
        failures.push(`Bucket orientation mismatches (${scene.orientationMismatches.length}): ${JSON.stringify(scene.orientationMismatches.slice(0, 8))}`);
      }
      if (scene.forbiddenHits.length > 0) {
        failures.push(`Forbidden authored UI terms found: ${JSON.stringify(scene.forbiddenHits)}`);
      }
      assert.deepEqual(failures, [], `AT-M7-E2E-04 failures:\n- ${failures.join('\n- ')}`);
    });

    assert.deepEqual(errors, [], `Unexpected console/page errors:\n${errors.join('\n')}`);
    assert.deepEqual(m7Failures, [], `M7 Phase 7.1 E2E failures:\n${m7Failures.join('\n')}`);
    console.log('E2E PASS: all 3 viewports, font-failure fallback, Escape recovery, live heart regen, Settings Help, purchase & restart confirmations, M7 Phase 7.1 authored flows.');
  } finally {
    await browser.close();
    server.kill();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
