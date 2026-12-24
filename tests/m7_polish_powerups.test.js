import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getAuthoredLevelByIndex0, initAuthoredCampaign } from '../src/game/authoredCampaign.js';
import { AuthoredSandSimulation, computeProportionalDrainRate } from '../src/game/authoredSandSim.js';
import { createSoundFx } from '../src/game/soundFx.js';
import { analyzeImagePixels } from '../src/studio/imageAnalyzer.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const runtimeData = JSON.parse(
  fs.readFileSync(path.join(root, 'src', 'data', 'original', 'control-20261117.json'), 'utf8'),
);
initAuthoredCampaign(runtimeData);

test('Proportional drain calculation scales with capacity (~0.9s fill at 60fps)', () => {
  assert.equal(computeProportionalDrainRate(1), 1);
  assert.equal(computeProportionalDrainRate(30), 1);
  assert.equal(computeProportionalDrainRate(55), 1);
  assert.equal(computeProportionalDrainRate(80), 1);
  assert.equal(computeProportionalDrainRate(110), 2);
  assert.equal(computeProportionalDrainRate(170), 3);
  assert.equal(computeProportionalDrainRate(220), 4);
});

test('Live CA mode sets _blockedUnderSand when bucket passes under non-matching sand', () => {
  const L1 = getAuthoredLevelByIndex0(0);
  const sim = new AuthoredSandSimulation(L1, {
    allowZeroSuctionDefault: true,
    liveCellularMode: true,
    proportionalDrain: true,
    flipY: true,
  });

  // Seat a red bucket (c1) on L1 where bottom 3 rows are pink (c0)
  const redTrayIdx = sim.tray.findIndex((b) => b && b.colorId === 'c1');
  assert.ok(redTrayIdx >= 0);
  assert.equal(sim.sendBucketToBelt(redTrayIdx), true);
  sim.belt[0]._gridMinX = 0;
  sim.belt[0]._gridMaxX = 4;

  sim.step(16);
  assert.equal(sim.belt[0]._blockedUnderSand, true);
  assert.equal(sim.belt[0].filled, 0);
});

test('Magnet power-up pulls matching bucket and fills up to 50% from bottom 6 rows', () => {
  const L1 = getAuthoredLevelByIndex0(0);
  const sim = new AuthoredSandSimulation(L1, {
    allowZeroSuctionDefault: true,
    liveCellularMode: true,
    proportionalDrain: true,
    flipY: true,
  });

  const res = sim.applyMagnetPowerUp();
  assert.equal(res.success, true);
  assert.equal(res.colorId, 'c0');
  assert.ok(res.drained > 0);
  const seat = sim.belt[res.seatIndex];
  assert.ok(seat && seat.bucket);
  assert.equal(seat.filled, res.drained);
  assert.ok(seat.filled <= Math.floor(seat.capacity * 0.5));
  assert.equal(sim.remainingGrains + sim.drainedTotal, 1024);
});

test('Shuffle power-up permutes waiting bucket colorIds while preserving total capacity', () => {
  const L1 = getAuthoredLevelByIndex0(0);
  const sim = new AuthoredSandSimulation(L1, {
    allowZeroSuctionDefault: true,
    liveCellularMode: true,
    flipY: true,
  });

  const beforeColors = sim.tray.filter(Boolean).map((b) => b.colorId).sort();
  const beforeCapSum = sim.tray.filter(Boolean).reduce((sum, b) => sum + sim.capacities[b.cellIndex], 0);

  const res = sim.applyShufflePowerUp(() => 0.25);
  assert.equal(res.success, true);
  assert.equal(res.shuffledCount, 6);

  const afterColors = sim.tray.filter(Boolean).map((b) => b.colorId).sort();
  const afterCapSum = sim.tray.filter(Boolean).reduce((sum, b) => sum + sim.capacities[b.cellIndex], 0);
  assert.deepEqual(afterColors, beforeColors);
  assert.equal(afterCapSum, beforeCapSum);
});

test('Clear (Instant Fill) power-up drains highest-fill bucket bottom-to-top with conservation', () => {
  const L1 = getAuthoredLevelByIndex0(0);
  const sim = new AuthoredSandSimulation(L1, {
    allowZeroSuctionDefault: true,
    liveCellularMode: true,
    proportionalDrain: true,
    flipY: true,
  });

  assert.equal(sim.sendBucketToBelt(0), true);
  assert.equal(sim.sendBucketToBelt(1), true);
  sim.belt[1].filled = 20;

  const res = sim.applyClearBestPowerUp();
  assert.equal(res.success, true);
  assert.equal(res.seatIndex, 1);
  assert.equal(sim.belt[1], null);
  assert.equal(sim.remainingGrains + sim.drainedTotal, 1024);
});

test('soundFx module is safe no-op in Node and supports mute toggle', () => {
  const fx = createSoundFx();
  assert.equal(fx.isMuted(), false);
  fx.setMuted(true);
  assert.equal(fx.isMuted(), true);
  fx.unlock();
  fx.playPourTick(0.5);
  fx.updatePourStream(true, 0.5);
  fx.updatePourStream(false, 0);
  fx.playBucketCompletePop();
});

test('Live CA mode settles floating sand to bottom floor on init and drains strictly from bottom floor', () => {
  const L1 = getAuthoredLevelByIndex0(0);
  const sparseGrid = new Array(L1.cols * L1.rows).fill(null);
  const targetCid = L1.customGrid.find(Boolean);
  // Place a grain near the top row (y = 2)
  sparseGrid[2 * L1.cols + 5] = targetCid;
  const sim = new AuthoredSandSimulation(
    { ...L1, customGrid: sparseGrid },
    { allowZeroSuctionDefault: true, liveCellularMode: true, proportionalDrain: true, flipY: false },
  );
  // Init should have settled the grain down to y = rows - 1
  const bottomIdx = (sim.rows - 1) * sim.cols + 5;
  assert.ok(sim.caGrid[bottomIdx] > 0, 'floating grain should settle to bottom row on init');

  // Verify strict bottom-floor draining: grain at rows - 6 is not stolen until it settles to rows - 1
  sim.caGrid.fill(0);
  for (let y = 0; y < sim.rows; y += 1) {
    for (let x = 0; x < sim.cols; x += 1) sim.board[y][x].hasGrain = false;
  }
  const reachRow = sim.rows - 6;
  const bucketIdx = sim.tray.findIndex((b) => b && b.colorId === targetCid);
  assert.ok(bucketIdx >= 0, 'should find tray bucket matching targetCid');
  const caId = sim._caColorToId.get(targetCid);
  sim.caGrid[reachRow * sim.cols + 10] = caId;
  sim.board[reachRow][10].hasGrain = true;
  sim.board[reachRow][10].colourId = targetCid;
  sim.remainingGrains = 1;
  assert.equal(sim.sendBucketToBelt(bucketIdx), true);
  sim.belt[0].capacity = Math.max(1, sim.belt[0].capacity);
  sim.belt[0]._gridMinX = 8;
  sim.belt[0]._gridMaxX = 12;
  sim.step(16, 1);
  assert.equal(sim.drainedTotal, 0, 'bucket must not steal floating grain from rows - 6 before it reaches bottom floor');
  for (let s = 0; s < 5; s += 1) sim.step(16, 1);
  assert.equal(sim.drainedTotal, 1, 'bucket should collect matching grain once it settles to bottom floor');
});

test('Studio PNG-to-grid importer bottom-aligns pixel art with transparent bottom rows', () => {
  const w = 16;
  const h = 16;
  const rgba = new Uint8ClampedArray(w * h * 4); // transparent by default
  // Paint opaque red pixels only in rows 0..7 (top half)
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < w; x++) {
      const off = (y * w + x) * 4;
      rgba[off] = 230;
      rgba[off + 1] = 40;
      rgba[off + 2] = 40;
      rgba[off + 3] = 255;
    }
  }
  const analysis = analyzeImagePixels(rgba, w, h, { cols: 16, rows: 16, maxColors: 2 });
  assert.ok(analysis.grid.slice(15 * 16, 16 * 16).every((c) => c === 'red'), 'bottom row should be red after bottom-alignment');
});

test('Live CA gravity never traps grains on bucketBoard tray-blocker coordinates', () => {
  const L1 = getAuthoredLevelByIndex0(0);
  const sparseGrid = new Array(L1.cols * L1.rows).fill(null);
  const targetCid = L1.customGrid.find(Boolean);
  // Place a single grain at (1, 0) above a synthetic tray blocker at (1, 2)
  sparseGrid[0 * L1.cols + 1] = targetCid;
  const sim = new AuthoredSandSimulation(
    {
      ...L1,
      customGrid: sparseGrid,
      bucketData: [
        ...(L1.bucketData || []),
        { boardX: 1, boardY: 2, type: 2, value: 0 },
      ],
    },
    { allowZeroSuctionDefault: true, liveCellularMode: true, proportionalDrain: true, flipY: false },
  );
  // Grain at (1, 0) must fall all the way to (1, rows - 1), never stick at (1, 1)
  assert.equal(sim.caGrid[1 * sim.cols + 1], 0, 'grain must not stick above tray blocker coordinate');
  assert.ok(sim.caGrid[(sim.rows - 1) * sim.cols + 1] > 0, 'grain must settle all the way to bottom floor');
});

test('sendBucketViaMagnet pulls a blocked/last tray bucket directly onto the belt', () => {
  const L14 = getAuthoredLevelByIndex0(13);
  const sim = new AuthoredSandSimulation(L14, {
    allowZeroSuctionDefault: true,
    liveCellularMode: true,
    proportionalDrain: true,
    flipY: true,
  });

  const elig = sim.getBucketEligibilityMap();
  const blockedIdx = sim.tray.findIndex((b) => b && !elig[b.cellIndex]);
  assert.ok(blockedIdx >= 0, 'L14 should have at least one blocked bucket');
  assert.equal(sim.sendBucketToBelt(blockedIdx), false, 'normal tap must reject blocked bucket');

  const pulledBucket = sim.tray[blockedIdx];
  assert.equal(sim.sendBucketViaMagnet(blockedIdx), true, 'Magnet must pull chosen blocked bucket');
  assert.equal(sim.tray[blockedIdx], null);
  assert.equal(sim.belt[0].bucket.cellIndex, pulledBucket.cellIndex);
});
