import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  arrangeTrayForLevel,
  BLOCKER_TEMPLATES,
  computeSandDepthOrder,
  createArrangedAuthoredSimulation,
  getDifficultyTierConfig,
  TRAY_COLS,
  TRAY_ROWS,
  verifyTraySolvable,
} from '../src/game/trayArranger.js';
import { getAuthoredLevelByIndex0, initAuthoredCampaign } from '../src/game/authoredCampaign.js';
import { AuthoredSandSimulation } from '../src/game/authoredSandSim.js';
import { createSoundFx } from '../src/game/soundFx.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const runtimeData = JSON.parse(
  fs.readFileSync(path.join(root, 'src', 'data', 'original', 'control-20261117.json'), 'utf8'),
);
initAuthoredCampaign(runtimeData);

function makeLayeredSand(cols = 16, rows = 16) {
  const grid = new Array(cols * rows).fill(null);
  // Top half: 'sky' (decoy upper color), bottom half: 'gold' (bottom-key color)
  for (let y = 0; y < rows; y += 1) {
    const cid = y < rows / 2 ? 'sky' : 'gold';
    for (let x = 0; x < cols; x += 1) {
      grid[y * cols + x] = cid;
    }
  }
  return grid;
}

test('M8-TRAY-01: Tier 1-5 blocker templates and inversionRatios match spec', () => {
  const t1 = getDifficultyTierConfig(1);
  assert.equal(t1.tier, 1);
  assert.equal(t1.templateName, 'open');
  assert.equal(t1.blockers.length, 0);
  assert.equal(t1.inversionRatio, 0);

  const t2 = getDifficultyTierConfig(3);
  assert.equal(t2.tier, 2);
  assert.equal(t2.templateName, 'dual_gate');
  assert.equal(t2.blockers.length, 2);
  assert.equal(t2.inversionRatio, 0.25);

  const t3 = getDifficultyTierConfig(7);
  assert.equal(t3.tier, 3);
  assert.equal(t3.templateName, 'center_pillar_uturn');
  assert.deepEqual(t3.blockers, BLOCKER_TEMPLATES.center_pillar_uturn);
  assert.equal(t3.inversionRatio, 0.5);

  const t4 = getDifficultyTierConfig(12);
  assert.equal(t4.tier, 4);
  assert.equal(t4.templateName, 'choke_islands');
  assert.equal(t4.blockers.length, 4);
  assert.equal(t4.inversionRatio, 0.75);

  const t5 = getDifficultyTierConfig(16);
  assert.equal(t5.tier, 5);
  assert.equal(t5.templateName, 'choke_islands');
  assert.equal(t5.blockers.length, 5);
  assert.equal(t5.preSeedBeltCount, 0);
});

test('M8-TRAY-02: color-depth order ranks bottom-key colors first and arranges Tier 3 & Tier 5 trays', () => {
  const cols = 16;
  const rows = 16;
  const sandGrid = makeLayeredSand(cols, rows);
  const depth = computeSandDepthOrder(sandGrid, cols, rows);
  assert.equal(depth[0].colorId, 'gold');
  assert.equal(depth[1].colorId, 'sky');

  const buckets = [
    ...Array.from({ length: 4 }, (_, i) => ({ colorId: 'gold', value: 0, capacity: 40, id: `g${i}` })),
    ...Array.from({ length: 4 }, (_, i) => ({ colorId: 'sky', value: 1, capacity: 40, id: `s${i}` })),
  ];

  const t3 = arrangeTrayForLevel({ sandGrid, cols, rows, buckets, levelNumber: 8, beltCapacity: 5 });
  assert.equal(t3.solvable, true);
  assert.equal(t3.trayGrid[0 * TRAY_COLS + 2].type, 2);
  assert.equal(t3.trayGrid[1 * TRAY_COLS + 2].type, 2);
  assert.equal(t3.trayGrid[2 * TRAY_COLS + 2].type, 2);

  const t5 = arrangeTrayForLevel({ sandGrid, cols, rows, buckets, levelNumber: 16, beltCapacity: 5 });
  assert.equal(t5.solvable, true);
  assert.equal(t5.beltBucketData.length, 0);
});

test('M8-TRAY-03: verifyTraySolvable rejects 5-decoy front-row trap and accepts valid L-turn puzzle', () => {
  const cols = 16;
  const rows = 16;
  const sandGrid = makeLayeredSand(cols, rows);

  // Build an impossible 5-decoy row-0 trap (all 5 row-0 cells are 'red' which is not in sandGrid)
  const badTray = new Array(TRAY_COLS * TRAY_ROWS).fill(null).map(() => ({ type: 0 }));
  for (let x = 0; x < TRAY_COLS; x += 1) {
    badTray[0 * TRAY_COLS + x] = { type: 1, colorId: 'red', capacity: 80 };
    badTray[1 * TRAY_COLS + x] = { type: 1, colorId: 'gold', capacity: 160 };
  }
  const trapRes = verifyTraySolvable(sandGrid, badTray, 5, { cols, rows });
  assert.equal(trapRes.solvable, false);
  assert.equal(trapRes.reason, 'turn1_decoy_trap');

  // Build a valid L-turn puzzle around center_pillar_uturn: (2,3) has 'gold', side lane (1,0..3) clears to reach it
  const goodTray = new Array(TRAY_COLS * TRAY_ROWS).fill(null).map(() => ({ type: 0 }));
  goodTray[0 * TRAY_COLS + 2] = { type: 2 };
  goodTray[1 * TRAY_COLS + 2] = { type: 2 };
  goodTray[2 * TRAY_COLS + 2] = { type: 2 };
  goodTray[0 * TRAY_COLS + 1] = { type: 1, colorId: 'gold', capacity: 80 };
  goodTray[1 * TRAY_COLS + 1] = { type: 1, colorId: 'gold', capacity: 80 };
  goodTray[2 * TRAY_COLS + 1] = { type: 1, colorId: 'sky', capacity: 80 };
  goodTray[3 * TRAY_COLS + 1] = { type: 1, colorId: 'sky', capacity: 80 };
  goodTray[3 * TRAY_COLS + 2] = { type: 1, colorId: 'gold', capacity: 80 };

  const goodRes = verifyTraySolvable(sandGrid, goodTray, 5, { cols, rows });
  assert.equal(goodRes.solvable, true);
});

test('M8-TRAY-04: applyMagnetPowerUp prioritizes buried row 2-3 bucket and recomputes BFS eligibility', () => {
  const L14 = getAuthoredLevelByIndex0(13);
  const sim = new AuthoredSandSimulation(L14, {
    allowZeroSuctionDefault: true,
    liveCellularMode: true,
    proportionalDrain: true,
    flipY: true,
  });

  const beforeElig = sim.getBucketEligibilityMap();
  const res = sim.applyMagnetPowerUp();
  assert.equal(res.success, true);
  assert.ok(res.eligibilityMap && typeof res.eligibilityMap === 'object');
  // Verify eligibility map was recomputed for the remaining tray buckets (1 pulled to belt)
  assert.equal(Object.keys(res.eligibilityMap).length, Object.keys(beforeElig).length - 1);
});

test('M8-TRAY-05: live level loader arranges Levels 1, 3, 6, 12, 16 with tier blockers and solvable trays', () => {
  const cases = [
    { levelNum: 1, expectedBlockers: 0 },
    { levelNum: 3, expectedBlockers: 2 },
    { levelNum: 6, expectedBlockers: 3 },
    { levelNum: 12, expectedBlockers: 4 },
    { levelNum: 16, expectedBlockers: 5 },
  ];

  for (const { levelNum, expectedBlockers } of cases) {
    const level = getAuthoredLevelByIndex0(levelNum - 1);
    const sim = createArrangedAuthoredSimulation(level, {
      allowZeroSuctionDefault: true,
      maxCollectPerSeatPerStep: 3,
      proportionalDrain: true,
      liveCellularMode: true,
      flipY: true,
    });

    assert.equal(sim.blockers.length, expectedBlockers, `Lv ${levelNum} blocker count mismatch`);
    assert.equal(sim.state, 'playing', `Lv ${levelNum} should initialize in playing state`);
    const sandGrid = Array.from(sim.caGrid, (v) => (v === 0 ? null : sim._caPalette[v]));
    const preSeededColors = (sim.descriptor.beltBucketData || []).map((b) => b.colorId || `c${b.colorValue}`);
    const solveRes = verifyTraySolvable(sandGrid, sim.descriptor.trayArrangement.trayGrid, sim.beltCapacity, {
      cols: sim.cols,
      rows: sim.rows,
      preSeededColors,
    });
    assert.equal(solveRes.solvable, true, `Lv ${levelNum} must be manually solvable`);
  }
});

test('M8-TRAY-06: Levels 3, 5, 8 seal rows 1-3 behind row 0 (only row 0 eligible initially) and playBlockedThud is safe', () => {
  for (const levelNum of [3, 5, 8]) {
    const level = getAuthoredLevelByIndex0(levelNum - 1);
    const sim = createArrangedAuthoredSimulation(level, {
      allowZeroSuctionDefault: true,
      maxCollectPerSeatPerStep: 3,
      proportionalDrain: true,
      liveCellularMode: true,
      flipY: true,
    });
    const elig = sim.getBucketEligibilityMap();
    for (const b of sim.tray) {
      if (!b) continue;
      if (b.boardY === 0) {
        assert.equal(elig[b.cellIndex], true, `Lv ${levelNum} row 0 bucket at (${b.boardX},0) must be eligible`);
      } else {
        assert.equal(elig[b.cellIndex], false, `Lv ${levelNum} row ${b.boardY} bucket must start sealed/closed`);
      }
    }
    const sandGrid = Array.from(sim.caGrid, (v) => (v === 0 ? null : sim._caPalette[v]));
    const solveRes = verifyTraySolvable(sandGrid, sim.descriptor.trayArrangement.trayGrid, sim.beltCapacity, {
      cols: sim.cols,
      rows: sim.rows,
    });
    assert.equal(solveRes.solvable, true, `Lv ${levelNum} sealed tray must remain solvable`);
  }

  const fx = createSoundFx();
  fx.playBlockedThud();
});
