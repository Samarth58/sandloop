import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getAuthoredLevelByIndex0, initAuthoredCampaign } from '../src/game/authoredCampaign.js';
import { AuthoredSandSimulation } from '../src/game/authoredSandSim.js';
import { createSoundFx } from '../src/game/soundFx.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const runtimeData = JSON.parse(
  fs.readFileSync(path.join(root, 'src', 'data', 'original', 'control-20261117.json'), 'utf8'),
);
initAuthoredCampaign(runtimeData);

test('M8-WIN: triggers state=won when caGrid reaches 0 grains', () => {
  const L1 = getAuthoredLevelByIndex0(0);
  const sim = new AuthoredSandSimulation(L1, {
    allowZeroSuctionDefault: true,
    liveCellularMode: true,
    proportionalDrain: true,
    flipY: true,
  });

  assert.equal(sim.state, 'playing');
  sim.caGrid.fill(0);
  for (let y = 0; y < sim.rows; y += 1) {
    for (let x = 0; x < sim.cols; x += 1) {
      sim.board[y][x].hasGrain = false;
    }
  }
  sim.remainingGrains = 0;
  sim.step(16, 1);
  assert.equal(sim.state, 'won');
});

test('M8-FAIL: detects deadlock when all belt slots hold non-matching buckets and transitions to lost after grace delay', () => {
  const L1 = getAuthoredLevelByIndex0(0);
  const sim = new AuthoredSandSimulation(L1, {
    allowZeroSuctionDefault: true,
    liveCellularMode: true,
    proportionalDrain: true,
    flipY: true,
  });

  // Fill all 5 belt slots with a color that does not exist in bottom 6 rows of caGrid
  const phantomColor = 'c_nonexistent';
  for (let i = 0; i < sim.belt.length; i += 1) {
    sim.belt[i] = {
      bucket: { cellIndex: 100 + i, boardX: i, boardY: 0, colorId: phantomColor },
      filled: 0,
      capacity: 10,
    };
  }
  assert.equal(sim.isDeadlocked(), true);

  // 4 debounce frames -> isJamming = true, then 1200ms grace delay -> state = 'lost'
  for (let f = 0; f < 4; f += 1) {
    sim.step(16, 1);
  }
  assert.equal(sim.isJamming, true);
  assert.equal(sim.state, 'playing');

  sim.step(1250, 1);
  assert.equal(sim.state, 'lost');
});

test('M8-PROG: advancing from Level 1 to Level 2 resets caGrid, belt slots, and level state cleanly', () => {
  const L1 = getAuthoredLevelByIndex0(0);
  const L2 = getAuthoredLevelByIndex0(1);

  const sim1 = new AuthoredSandSimulation(L1, {
    allowZeroSuctionDefault: true,
    liveCellularMode: true,
    proportionalDrain: true,
    flipY: true,
  });
  assert.equal(sim1.sendBucketToBelt(0), true);
  sim1.step(16, 1);
  assert.ok(sim1.belt.some((s) => s !== null));

  const sim2 = new AuthoredSandSimulation(L2, {
    allowZeroSuctionDefault: true,
    liveCellularMode: true,
    proportionalDrain: true,
    flipY: true,
  });
  assert.equal(sim2.state, 'playing');
  assert.equal(sim2.drainedTotal, 0);
  assert.equal(sim2.remainingGrains, L2.cols * L2.rows);
  assert.equal(sim2.belt.every((s) => s === null), true);
  assert.equal(sim2.caGrid.length, L2.cols * L2.rows);
});

test('M8-SFX: playWinFanfare is safe no-op in Node', () => {
  const fx = createSoundFx();
  fx.playWinFanfare();
});
