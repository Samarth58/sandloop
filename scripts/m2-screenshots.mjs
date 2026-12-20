// M2 verification: screenshots of authored levels running in the real app.
// Usage: node scripts/m2-screenshots.mjs   (requires `npm run build` first;
// serves dist/ via vite preview on port 4180, writes PNGs to docs/m2-screenshots/)
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const PORT = 4180;
const BASE = `http://127.0.0.1:${PORT}/`;
const OUT = path.resolve('docs/m2-screenshots');
await mkdir(OUT, { recursive: true });

function startPreview() {
  const proc = spawn(
    process.execPath,
    ['./node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('preview timeout')), 20000);
    proc.stdout.on('data', (c) => {
      if (c.toString().includes(String(PORT))) { clearTimeout(timer); resolve(proc); }
    });
    proc.stderr.on('data', (c) => {
      if (c.toString().includes('EADDRINUSE')) { clearTimeout(timer); reject(new Error('port in use')); }
    });
  });
}

async function waitReady(page) {
  await page.waitForFunction(() => Boolean(window.__sandloop), null, { timeout: 30000 });
  await page.waitForFunction(() => {
    const root = window.app?.stage?.children?.[1];
    const flow = root?.children?.[4];
    return flow && flow.children.length === 0;
  }, null, { timeout: 30000 });
  await page.waitForTimeout(600);
}

async function seed(page, currentLevelIndex) {
  await page.addInitScript((idx) => {
    localStorage.setItem('sandloop_save_v1', JSON.stringify({
      version: 3,
      coins: 5000,
      hearts: 5,
      lastHeartAt: null,
      currentLevelIndex: idx,
      highestUnlockedLevelIndex: 1739,
      completedLevels: [],
      starsByLevel: {},
      soundEnabled: true,
      onboardingSeen: true,
    }));
  }, currentLevelIndex);
}

const scenarios = [
  { name: 'authored-L1', pos: 1, idx: 0 },
  { name: 'authored-repeat53', pos: 53, idx: 52 },
  { name: 'authored-L16-beltbuckets', pos: 16, idx: 15 },
  { name: 'authored-L1485-repeat', pos: 1485, idx: 1484 },
];

const server = await startPreview();
const browser = await chromium.launch();
const report = [];
try {
  for (const vp of [
    { label: '540x960', width: 540, height: 960 },
    { label: 'desktop1280x800', width: 1280, height: 800 },
  ]) {
    for (const sc of scenarios) {
      const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await seed(page, sc.idx);
      await page.goto(BASE, { waitUntil: 'domcontentloaded' });
      await waitReady(page);
      const info = await page.evaluate(() => {
        const s = window.__sandloop.getSim();
        return {
          mode: window.__sandloop.getMode(),
          state: s.state,
          campaignIndex: s.level.campaignIndex,
          guid: s.level.guid,
          cols: s.cols,
          rows: s.rows,
          board: `${s.level.bucketBoard.width}x${s.level.bucketBoard.height}`,
          trayCount: s.tray.length,
          grains: s.grid.filter(Boolean).length,
          beltCapacity: s.beltCapacity,
          saveCampaignIndex: window.__sandloop.getSave().campaignIndex ?? null,
          saveGuid: window.__sandloop.getSave().currentCampaignGuid ?? null,
        };
      });
      const file = path.join(OUT, `${sc.name}-${vp.label}.png`);
      await page.screenshot({ path: file });
      report.push({ file: path.relative(process.cwd(), file), info, errors });
      console.log(vp.label, sc.name, JSON.stringify(info), errors.length ? `ERRORS ${errors.join(';')}` : 'ok');
      await page.close();
    }
  }

  // Interaction evidence: clicking an authored bucket shows the blocker toast.
  const page = await browser.newPage({ viewport: { width: 540, height: 960 } });
  await seed(page, 0);
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await waitReady(page);
  const clickPt = await page.evaluate(() => {
    const root = window.app.stage.children[1];
    const lower = root.children[2];
    const canvas = window.app.canvas.getBoundingClientRect();
    let found = null;
    const walk = (n) => {
      if (found || !n || n.visible === false) return;
      if (n.cursor === 'pointer' && n.eventMode === 'static') { found = n; return; }
      (n.children || []).forEach(walk);
    };
    walk(lower);
    if (!found) return null;
    const b = found.getBounds();
    return { cx: canvas.left + b.x + b.width / 2, cy: canvas.top + b.y + b.height / 2 };
  });
  let toastText = null;
  if (clickPt) {
    await page.mouse.click(clickPt.cx, clickPt.cy);
    await page.waitForTimeout(400);
    toastText = await page.evaluate(() => {
      const root = window.app.stage.children[1];
      const texts = [];
      const walk = (n) => {
        if (!n || n.visible === false) return;
        if (typeof n.text === 'string' && n.text.trim()) texts.push(n.text.trim());
        (n.children || []).forEach(walk);
      };
      walk(root.children[1]);
      return texts.join(' | ');
    });
    await page.screenshot({ path: path.join(OUT, 'authored-L1-toast-540x960.png') });
  }
  report.push({ interaction: 'authored bucket click', clickPt, toastText });
  console.log('interaction toast:', toastText);
  await page.close();

  await writeFile(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
  console.log('Wrote', report.length, 'entries to', OUT);
} finally {
  await browser.close();
  server.kill();
}
