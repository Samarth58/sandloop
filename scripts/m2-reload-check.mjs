import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
const PORT = 4181;
const proc = spawn(process.execPath, ['./node_modules/vite/bin/vite.js','preview','--port',String(PORT),'--strictPort','--host','127.0.0.1'], { stdio: ['ignore','pipe','pipe'] });
await new Promise((res, rej) => { const t=setTimeout(()=>rej(new Error('timeout')),20000); proc.stdout.on('data', c=>{ if(c.toString().includes(String(PORT))){clearTimeout(t);res();} }); });
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 540, height: 960 } });
  await page.addInitScript(() => {
    localStorage.setItem('sandloop_save_v1', JSON.stringify({ version:2, coins:900, hearts:5, lastHeartAt:null, currentLevelIndex:52, highestUnlockedLevelIndex:52, completedLevels:[53], starsByLevel:{53:2}, soundEnabled:false, onboardingSeen:true }));
  });
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.__sandloop), null, { timeout: 30000 });
  await page.waitForTimeout(800);
  const before = await page.evaluate(() => ({ idx: window.__sandloop.getSave().campaignIndex, guid: window.__sandloop.getSave().currentCampaignGuid, coins: window.__sandloop.getSave().coins, sound: window.__sandloop.getSave().soundEnabled, level: window.__sandloop.getSim().level.campaignIndex }));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.__sandloop), null, { timeout: 30000 });
  await page.waitForTimeout(800);
  const after = await page.evaluate(() => ({ idx: window.__sandloop.getSave().campaignIndex, guid: window.__sandloop.getSave().currentCampaignGuid, coins: window.__sandloop.getSave().coins, sound: window.__sandloop.getSave().soundEnabled, level: window.__sandloop.getSim().level.campaignIndex, stored: JSON.parse(localStorage.getItem('sandloop_save_v1')) }));
  console.log('BEFORE', JSON.stringify(before));
  console.log('AFTER_RELOAD', JSON.stringify(after));
  console.log('MATCH', before.idx===after.idx && before.guid===after.guid && before.level===after.level && after.idx===53);
} finally { await browser.close(); proc.kill(); }
