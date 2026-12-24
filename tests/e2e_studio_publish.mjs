import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const PORT = 4181;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const SCREENSHOT_DIR = process.env.E2E_SCREENSHOT_DIR || join('test-results', 'studio-publish-e2e');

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

async function run() {
  mkdirSync(SCREENSHOT_DIR, { recursive: true });
  const server = await startPreviewServer();
  const browser = await chromium.launch({ headless: true });

  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];

  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await page.route('https://fonts.googleapis.com/**', (r) => r.abort());
    await page.route('https://fonts.gstatic.com/**', (r) => r.abort());
    await page.route('**/favicon.ico', (r) => r.fulfill({ status: 204, body: '' }));
    await page.route('**/__studio/publish-level', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":false}' }));

    page.on('console', (msg) => {
      if (msg.type() === 'error' && !msg.text().includes('ERR_FAILED')) consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('requestfailed', (req) => {
      const url = req.url();
      if (url.includes('fonts.googleapis.com') || url.includes('fonts.gstatic.com')) return;
      failedRequests.push(`${req.method()} ${url} (${req.failure()?.errorText})`);
    });

    // 1. Open studio.html
    await page.goto(`${BASE_URL}/studio.html`, { waitUntil: 'domcontentloaded' });

    // Generate a synthetic 64x64 2-color PNG in-browser and upload it
    const pngBase64 = await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      const ctx = c.getContext('2d');
      // Top half sky blue, bottom half gold
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(0, 0, 64, 32);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(0, 32, 64, 32);
      return c.toDataURL('image/png').split(',')[1];
    });

    await page.setInputFiles('#input-image', {
      name: 'studio-test.png',
      mimeType: 'image/png',
      buffer: Buffer.from(pngBase64, 'base64'),
    });

    await page.waitForFunction(() => !document.querySelector('#btn-generate')?.disabled);
    await page.click('#btn-generate');
    await page.waitForFunction(() => document.querySelectorAll('#tray-preview-grid .tray-cell').length === 20);

    // Swap two cells in the 5x4 tray grid (cell 0 and cell 1)
    const cells = page.locator('#tray-preview-grid .tray-cell');
    await cells.nth(0).click();
    await cells.nth(1).click();

    // Place a type: 2 stone blocker on cell 4 (top-right corner) via Place Blocker mode
    await page.click('#btn-blocker-mode');
    await cells.nth(4).click();
    await page.click('#btn-blocker-mode');

    // Verify stone blocker is rendered and solvability badge is visible
    await page.waitForFunction(() => {
      const c = document.querySelectorAll('#tray-preview-grid .tray-cell')[4];
      return c && c.classList.contains('tray-cell-blocker');
    });

    // Verify embedded playable preview iframe (index.html?studioPreview=1) hot-reloaded the level
    await page.waitForFunction(() => {
      const badge = document.querySelector('#preview-sync-status');
      return badge && badge.textContent?.includes('Sync Latest Edits');
    });
    const previewFrame = page.frames().find((f) => f.url().includes('studioPreview=1'));
    assert.ok(previewFrame, 'Expected studioPreview=1 iframe to be loaded');
    await previewFrame.waitForFunction(() => {
      const sim = window.__sandloop?.getSim?.();
      const flowLayer = window.app?.stage?.children?.[1]?.children?.[4];
      return (
        sim &&
        sim.cols === 64 &&
        sim.rows === 64 &&
        sim.totalGrains === 4096 &&
        sim.blockers.some((b) => b.boardX === 4 && b.boardY === 0) &&
        flowLayer &&
        flowLayer.children.length === 0
      );
    }, null, { timeout: 25000, polling: 250 });

    // Click an open row 0 gold bucket inside the Studio's embedded preview iframe and verify manual drain
    const iframeOpenPt = await previewFrame.evaluate(() => {
      const sim = window.__sandloop.getSim();
      const root = window.app.stage.children[1];
      const lowerFloor = root.children[2];
      const canvas = window.app.canvas.getBoundingClientRect();
      const bucketViews = [];
      const walk = (node) => {
        if (!node) return;
        if (typeof node._baseX === 'number' && typeof node._shakeTimer === 'number') {
          bucketViews.push(node);
        }
        if (Array.isArray(node.children)) for (const ch of node.children) walk(ch);
      };
      walk(lowerFloor);
      for (const b of sim.tray) {
        if (sim._checkBucketEligibility(b) && b.boardY === 0 && b.colorId === 'gold') {
          const view = bucketViews[sim.tray.indexOf(b)];
          if (!view) continue;
          const bounds = view.getBounds();
          return {
            x: canvas.left + bounds.x + bounds.width / 2,
            y: canvas.top + bounds.y + bounds.height / 2,
          };
        }
      }
      return null;
    });
    assert.ok(iframeOpenPt, 'Expected open row 0 gold bucket in Studio preview iframe');
    const iframeBox = await page.locator('#studio-preview-iframe').boundingBox();
    assert.ok(iframeBox, 'Expected #studio-preview-iframe bounding box');
    await page.mouse.click(iframeBox.x + iframeOpenPt.x, iframeBox.y + iframeOpenPt.y);
    await previewFrame.waitForFunction(() => {
      const sim = window.__sandloop.getSim();
      return sim.belt.filter(Boolean).length >= 1 && sim.drainedTotal > 0;
    }, null, { timeout: 5000 });

    // Click Restart Playtest and verify preview resets cleanly
    await page.click('#btn-restart-playtest');
    await previewFrame.waitForFunction(() => {
      const sim = window.__sandloop.getSim();
      return sim.belt.filter(Boolean).length === 0 && sim.drainedTotal === 0;
    }, null, { timeout: 5000 });

    // Click Validate & Playtest and assert PASS
    await page.click('#btn-validate');
    await page.waitForFunction(() => {
      const txt = document.querySelector('#validation-box')?.textContent || '';
      return txt.startsWith('PASS');
    });

    // Screenshot Studio before publishing
    await page.screenshot({ path: join(SCREENSHOT_DIR, 'studio-before-publish.png'), fullPage: false });

    // Click Publish to Game
    await page.click('#btn-publish');
    await page.waitForFunction(() => {
      const txt = document.querySelector('#validation-box')?.textContent || '';
      return txt.includes('Published');
    });

    // Capture the expected 5x4 tray layout from localStorage
    const publishedInfo = await page.evaluate(() => {
      const custom = JSON.parse(localStorage.getItem('sandloop_custom_levels_v1') || '[]');
      const latest = custom[custom.length - 1];
      const href = document.querySelector('a[href^="/index.html"]')?.getAttribute('href');
      return { latest, href };
    });
    assert.ok(publishedInfo.latest, 'Published level should be stored in localStorage');
    assert.ok(publishedInfo.href?.includes('customLevel='), `Expected Open Game link to include customLevel=, got ${publishedInfo.href}`);

    // 2. Open live game at the published custom level URL
    await page.evaluate(() => {
      localStorage.setItem('sandloop_save_v1', JSON.stringify({
        version: 3,
        coins: 5000,
        hearts: 5,
        currentLevelIndex: 0,
        highestUnlockedLevelIndex: 0,
        completedLevels: [],
        starsByLevel: {},
        soundEnabled: false,
        onboardingSeen: true,
        lastHeartAt: null,
        boosters: { clear: 2, magnet: 2, shuffle: 2 },
      }));
    });
    await page.goto(`${BASE_URL}${publishedInfo.href}`, { waitUntil: 'domcontentloaded' });
    try {
      await page.waitForFunction(() => {
        const root = window.app?.stage?.children?.[1];
        const flowLayer = root?.children?.[4];
        return Boolean(window.__sandloop?.getSim?.()) && flowLayer && flowLayer.children.length === 0;
      }, null, { timeout: 20000, polling: 250 });
    } catch (waitErr) {
      const diag = await page.evaluate(() => ({
        hasApp: Boolean(window.app),
        hasSandloop: Boolean(window.__sandloop),
        flowLen: window.app?.stage?.children?.[1]?.children?.[4]?.children?.length ?? null,
        bodyText: document.body?.innerText?.slice(0, 300) || '',
      }));
      console.error('Wait diagnostic:', diag, { consoleErrors, pageErrors, failedRequests });
      throw waitErr;
    }

    // Verify custom caGrid dimensions, totalGrains, blockers, and tray layout
    const gameCheck = await page.evaluate(() => {
      const sim = window.__sandloop.getSim();
      const nonZeroCa = sim.caGrid ? Array.from(sim.caGrid).filter((v) => v > 0).length : 0;
      return {
        cols: sim.cols,
        rows: sim.rows,
        totalGrains: sim.totalGrains,
        nonZeroCa,
        blockerCoords: sim.blockers.map((b) => [b.boardX, b.boardY]),
        trayCount: sim.tray.length,
        traySample: sim.tray.map((b) => ({
          x: b.boardX,
          y: b.boardY,
          colorId: b.colorId,
          eligible: sim._checkBucketEligibility(b),
        })),
      };
    });

    assert.equal(gameCheck.cols, 64);
    assert.equal(gameCheck.rows, 64);
    assert.equal(gameCheck.totalGrains, 64 * 64);
    assert.equal(gameCheck.nonZeroCa, 64 * 64);
    assert.ok(
      gameCheck.blockerCoords.some(([x, y]) => x === 4 && y === 0),
      `Expected stone blocker at (4, 0), got ${JSON.stringify(gameCheck.blockerCoords)}`,
    );

    // Find a sealed row 1-3 bucket and an open row 0 bucket in the Pixi staging floor
    const trayTargets = await page.evaluate(() => {
      const sim = window.__sandloop.getSim();
      const root = window.app.stage.children[1];
      const lowerFloor = root.children[2];
      const canvas = window.app.canvas.getBoundingClientRect();

      let sealedPt = null;
      let openPt = null;

      // Walk lowerFloor to find tray bucket containers with _baseX (set by renderStagingFloor)
      const bucketViews = [];
      const walk = (node) => {
        if (!node) return;
        if (typeof node._baseX === 'number' && typeof node._shakeTimer === 'number') {
          bucketViews.push(node);
        }
        if (Array.isArray(node.children)) {
          for (const ch of node.children) walk(ch);
        }
      };
      walk(lowerFloor);

      // Match bucketViews by sorting or bounds against sim.tray
      for (const b of sim.tray) {
        const isOpen = sim._checkBucketEligibility(b);
        // Find view closest to expected column/row
        // stagingGrid has 5 cols x 4 rows; use view order if counts match
        const idx = sim.tray.indexOf(b);
        const view = bucketViews[idx];
        if (!view) continue;
        const bounds = view.getBounds();
        const pt = {
          x: canvas.left + bounds.x + bounds.width / 2,
          y: canvas.top + bounds.y + bounds.height / 2,
          boardX: b.boardX,
          boardY: b.boardY,
          colorId: b.colorId,
        };
        if (!isOpen && b.boardY >= 1 && !sealedPt) sealedPt = pt;
        if (isOpen && b.boardY === 0 && (!openPt || b.colorId === 'gold')) openPt = pt;
      }
      return { sealedPt, openPt, viewCount: bucketViews.length };
    });

    assert.ok(trayTargets.viewCount > 0, 'Expected tray bucket views in lowerFloor');
    if (trayTargets.sealedPt) {
      const beltBefore = await page.evaluate(() => window.__sandloop.getSim().belt.filter(Boolean).length);
      await page.mouse.click(trayTargets.sealedPt.x, trayTargets.sealedPt.y);
      const shakeAfter = await page.evaluate(() => {
        const root = window.app.stage.children[1];
        const lowerFloor = root.children[2];
        let maxShake = 0;
        const walk = (node) => {
          if (!node) return;
          if (typeof node._shakeTimer === 'number') maxShake = Math.max(maxShake, node._shakeTimer);
          if (Array.isArray(node.children)) for (const ch of node.children) walk(ch);
        };
        walk(lowerFloor);
        return {
          maxShake,
          beltCount: window.__sandloop.getSim().belt.filter(Boolean).length,
        };
      });
      assert.ok(shakeAfter.maxShake > 0, 'Clicking sealed row 1-3 bucket should trigger _shakeTimer');
      assert.equal(shakeAfter.beltCount, beltBefore, 'Sealed bucket should not enter belt');
    }

    assert.ok(trayTargets.openPt, 'Expected an open row 0 bucket');
    await page.mouse.click(trayTargets.openPt.x, trayTargets.openPt.y);
    await page.waitForFunction(() => window.__sandloop.getSim().drainedTotal > 0, null, { timeout: 5000 });

    const afterOpen = await page.evaluate(() => {
      const sim = window.__sandloop.getSim();
      return {
        beltCount: sim.belt.filter(Boolean).length,
        drainedTotal: sim.drainedTotal,
      };
    });
    assert.ok(afterOpen.beltCount >= 1, 'Clicking open row 0 bucket should send it to belt');
    assert.ok(afterOpen.drainedTotal > 0, `Expected matching sand to drain, got ${afterOpen.drainedTotal}`);

    // Screenshot live game running published custom level
    await page.screenshot({ path: join(SCREENSHOT_DIR, 'live-game-published.png'), fullPage: false });

    assert.deepEqual(consoleErrors, [], `Console errors: ${consoleErrors.join('; ')}`);
    assert.deepEqual(pageErrors, [], `Page errors: ${pageErrors.join('; ')}`);
    assert.deepEqual(failedRequests, [], `Failed requests: ${failedRequests.join('; ')}`);

    console.log('E2E Studio Publish -> Live Game PASSED:', {
      cols: gameCheck.cols,
      rows: gameCheck.rows,
      totalGrains: gameCheck.totalGrains,
      blockers: gameCheck.blockerCoords,
      drainedTotal: afterOpen.drainedTotal,
    });
  } finally {
    await browser.close();
    server.kill();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
