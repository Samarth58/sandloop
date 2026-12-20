import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const PORT = 4179;
const BASE_URL = `http://127.0.0.1:${PORT}/`;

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
  }, null, { timeout: 10000 });
  // Allow LoadingScreen to mount and finish preloading
  await page.waitForTimeout(500);
  await page.waitForFunction(() => {
    const root = window.app?.stage?.children?.[1];
    const flowLayer = root?.children?.[4];
    return flowLayer && flowLayer.children.length === 0;
  }, null, { timeout: 10000 });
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

    assert.deepEqual(errors, [], `Unexpected console/page errors:\n${errors.join('\n')}`);
    console.log('E2E PASS: all 3 viewports, font-failure fallback, Escape recovery, live heart regen, Settings Help, purchase & restart confirmations.');
  } finally {
    await browser.close();
    server.kill();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
