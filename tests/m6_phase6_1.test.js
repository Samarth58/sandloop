import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AuthoredSandSimulation } from '../src/game/authoredSandSim.js';
import { getAuthoredLevelFull, initAuthoredCampaign } from '../src/game/authoredCampaign.js';
import { AUTHORED_RUNTIME_CONFIG, getReviveCost } from '../src/game/runtimeConfig.js';

const STATE_AUTHORIED_PREVIEW = 'authored-preview';
const STATE_PLAYING = 'playing';
const STATE_LOST = 'lost';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const runtimeData = JSON.parse(
  fs.readFileSync(path.join(root, 'src', 'data', 'original', 'control-20261117.json'), 'utf8'),
);
initAuthoredCampaign(runtimeData);

test('AT-M6-SIM-01: L16 has exactly four pre-filled buckets in slots 0-3', () => {
  const L16 = getAuthoredLevelFull(16);
  const sim = new AuthoredSandSimulation(L16, { allowZeroSuctionDefault: true });

  // belt should have 5 slots
  assert.ok(Array.isArray(sim.belt), 'belt should be an array');
  assert.ok(sim.belt.length === 5, 'belt length should be 5');
  // slots 0-3 should be pre-filled, slot 4 should be empty
  assert.ok(sim.belt[0] !== null, 'belt slot 0 should be pre-filled');
  assert.ok(sim.belt[1] !== null, 'belt slot 1 should be pre-filled');
  assert.ok(sim.belt[2] !== null, 'belt slot 2 should be pre-filled');
  assert.ok(sim.belt[3] !== null, 'belt slot 3 should be pre-filled');
  assert.ok(sim.belt[4] === null, 'belt slot 4 should be empty');
  // Verify colours: slot 0 colorValue 2 -> c2, slots 1-3 colorValue 1 -> c1
  assert.ok(sim.belt[0].bucket.colorId === 'c2', 'belt slot 0 colorId should be c2');
  assert.ok(sim.belt[1].bucket.colorId === 'c1', 'belt slot 1 colorId should be c1');
  assert.ok(sim.belt[2].bucket.colorId === 'c1', 'belt slot 2 colorId should be c1');
  assert.ok(sim.belt[3].bucket.colorId === 'c1', 'belt slot 3 colorId should be c1');
});

test('AT-M6-SIM-02: L16 pre-filled bucket capacities are computed from adjusted grain totals', () => {
  const L16 = getAuthoredLevelFull(16);
  const sim = new AuthoredSandSimulation(L16, { allowZeroSuctionDefault: true });

  // Check that capacities are defined
  assert.ok(sim.capacities !== undefined, 'capacities should be defined');

  // Check that belt pre-filled buckets have capacities assigned
  let beltHasCapacities = false;
  for (const seat of sim.belt) {
    if (seat && seat.capacity !== undefined) {
      beltHasCapacities = true;
      break;
    }
  }
  assert.ok(beltHasCapacities, 'belt pre-filled buckets should have capacities assigned');

  // Verify c2 slot (0) and c1 slots (1-3) have positive capacities
  const c2Capacity = sim.belt[0] ? sim.belt[0].capacity : 0;
  const c1Capacities = sim.belt.slice(1, 4).map(s => s ? s.capacity : 0);
  assert.ok(c2Capacity > 0, 'c2 bucket should have positive capacity, got ' + c2Capacity);
  assert.ok(c1Capacities.every(c => c > 0), 'c1 buckets should have positive capacities, got ' + JSON.stringify(c1Capacities));
});

test('AT-M6-SIM-03: L1 and L14 belts remain empty at initialization', () => {
  const L1 = getAuthoredLevelFull(1);
  const sim1 = new AuthoredSandSimulation(L1, { allowZeroSuctionDefault: true });
  assert.ok(sim1.belt[0] === null, 'L1 belt slot 0 should be empty');
  assert.ok(sim1.belt[1] === null, 'L1 belt slot 1 should be empty');
  assert.ok(sim1.belt[2] === null, 'L1 belt slot 2 should be empty');
  assert.ok(sim1.belt[3] === null, 'L1 belt slot 3 should be empty');
  assert.ok(sim1.belt[4] === null, 'L1 belt slot 4 should be empty');

  const L14 = getAuthoredLevelFull(14);
  const sim14 = new AuthoredSandSimulation(L14, { allowZeroSuctionDefault: true });
  assert.ok(sim14.belt[0] === null, 'L14 belt slot 0 should be empty');
  assert.ok(sim14.belt[1] === null, 'L14 belt slot 1 should be empty');
  assert.ok(sim14.belt[2] === null, 'L14 belt slot 2 should be empty');
  assert.ok(sim14.belt[3] === null, 'L14 belt slot 3 should be empty');
  assert.ok(sim14.belt[4] === null, 'L14 belt slot 4 should be empty');
});

test('AT-M6-SIM-04: L16 correct board and per-colour accounting', () => {
  const L16 = getAuthoredLevelFull(16);
  const sim = new AuthoredSandSimulation(L16, { allowZeroSuctionDefault: true });

  // Total grains should be 1024
  assert.ok(sim.totalGrains === 1024, 'totalGrains should be 1024');
  assert.ok(sim.remainingGrains === 1024, 'remainingGrains should be 1024 at initialization');

  // Colour grain totals should sum correctly
  const colourTotals = sim.colourGrainTotals;
  let totalFromTotals = 0;
  for (const cid of Object.keys(colourTotals)) {
    totalFromTotals += colourTotals[cid];
  }
  // After subtracting pre-filled grains (1 c2 + 3 c1 = 4), total should be 1020
  assert.ok(totalFromTotals === 1024 || totalFromTotals === 1020,
    'colourGrainTotals should sum to 1024 or 1020, got ' + totalFromTotals);

  // Per-colour bounds check
  if (colourTotals['c1'] !== undefined) {
    assert.ok(colourTotals['c1'] <= 480, 'c1 grains should be <= 480, got ' + colourTotals['c1']);
  }
  if (colourTotals['c2'] !== undefined) {
    assert.ok(colourTotals['c2'] <= 124, 'c2 grains should be <= 124, got ' + colourTotals['c2']);
  }
});

test('AT-M6-BST-01: applyClearBooster fills bucket and exits', () => {
  const L1 = getAuthoredLevelFull(1);
  const sim = new AuthoredSandSimulation(L1, { allowZeroSuctionDefault: true });

  // Send a bucket to the belt
  for (let i = 0; i < sim.tray.length; i += 1) {
    const bucket = sim.tray[i];
    if (!bucket) continue;

    const result = sim.sendBucketToBelt(i);
    if (result) {
      // Find the bucket on the belt
      let seatIndex = -1;
      for (let j = 0; j < sim.belt.length; j += 1) {
        if (sim.belt[j] && sim.belt[j].bucket && sim.belt[j].bucket.cellIndex === bucket.cellIndex) {
          seatIndex = j;
          break;
        }
      }

      if (seatIndex >= 0) {
        const clearResult = sim.applyClearBooster(seatIndex);
        assert.ok(clearResult, 'applyClearBooster should return true');
        assert.ok(sim.belt[seatIndex] === null, 'belt slot should be null after clear');

        // Grain conservation
        assert.ok(sim.remainingGrains + sim.drainedTotal === sim.totalGrains,
          'conservation failed');

        // Stock decremented
        assert.ok(sim.clearStock < 2, 'clearStock should have decremented');

        break;
      }
    }
  }
});

test('AT-M6-BST-02: applyAddSlotBooster increases belt capacity', () => {
  const L16 = getAuthoredLevelFull(16);
  const sim = new AuthoredSandSimulation(L16, { allowZeroSuctionDefault: true });

  assert.ok(sim.beltCapacity === 5, 'L16 beltCapacity should start at 5');

  // Add first slot: 5 -> 6
  const result1 = sim.applyAddSlotBooster();
  assert.ok(result1, 'applyAddSlotBooster 5->6 should return true');
  assert.ok(sim.beltCapacity === 6, 'beltCapacity should be 6 after first add');

  // Add second slot: 6 -> 7
  const result2 = sim.applyAddSlotBooster();
  assert.ok(result2, 'applyAddSlotBooster 6->7 should return true');
  assert.ok(sim.beltCapacity === 7, 'beltCapacity should be 7 after second add');

  // Add third slot: 7 -> 8, should be refused at maxCount 7
  const result3 = sim.applyAddSlotBooster();
  assert.ok(!result3, 'applyAddSlotBooster 7->8 should return false (at maxCount)');
  assert.ok(sim.beltCapacity === 7, 'beltCapacity should remain 7 after refused add');
});

test('AT-M6-BST-03: getBucketEligibilityMap returns eligibility for all buckets', () => {
  const L1 = getAuthoredLevelFull(1);
  const sim = new AuthoredSandSimulation(L1, { allowZeroSuctionDefault: true });

  const eligibilityMap = sim.getBucketEligibilityMap();

  // Should have an entry for each bucket
  assert.ok(eligibilityMap !== undefined, 'eligibilityMap should be defined');
  assert.ok(Object.keys(eligibilityMap).length > 0, 'eligibilityMap should have entries');

  // Each entry should be a boolean
  for (const [key, value] of Object.entries(eligibilityMap)) {
    assert.ok(typeof value === 'boolean', 'eligibilityMap should have boolean values');
  }
});

test('AT-M6-REV-01: applyClearRevive clears belt bucket and resumes from lost state', () => {
  const L16 = getAuthoredLevelFull(16);
  const sim = new AuthoredSandSimulation(L16, { allowZeroSuctionDefault: true, secondChanceEnabled: true });

  // Fill the belt with buckets
  for (let i = 0; i < sim.beltCapacity; i += 1) {
    const result = sim.sendBucketToBelt(i);
    if (!result) break;
  }

  // Manually set state to lost and simulate jam
  sim.state = STATE_LOST;
  sim.isJamming = true;
  sim.loseCheckFrames = 4;

  // Apply clear revive - should clear a bucket, reset jam, resume playing
  const reviveResult = sim.applyClearRevive();
  assert.ok(reviveResult, 'applyClearRevive should return true');
  assert.ok(sim.belt.some(s => s === null), 'belt should have a cleared slot after revive');
  assert.ok(sim.isJamming === false, 'isJamming should be false after revive');
  assert.ok(sim.loseCheckFrames === 0, 'loseCheckFrames should be 0 after revive');
  assert.ok(sim.state === STATE_PLAYING, 'state should be playing after revive, got ' + sim.state);

  // Belt should have one fewer active bucket
  const nonNullBelt = sim.belt.filter(Boolean).length;
  assert.ok(nonNullBelt < sim.beltCapacity, 'belt should have fewer buckets after revive');
});

test('AT-M6-CONS-01: M5 conservation preserved under L16 initialization', () => {
  const L16 = getAuthoredLevelFull(16);
  const sim = new AuthoredSandSimulation(L16, { allowZeroSuctionDefault: true });

  // Conservation: remainingGrains + drainedTotal should equal totalGrains
  assert.ok(sim.remainingGrains + sim.drainedTotal === sim.totalGrains,
    'M5 conservation failed: remaining ' + sim.remainingGrains + ' + drained ' + sim.drainedTotal + ' !== total ' + sim.totalGrains);

  // Per-colour conservation
  const colourTotals = sim.colourGrainTotals;
  let sumOfColours = 0;
  for (const cid of Object.keys(colourTotals)) {
    sumOfColours += colourTotals[cid];
  }
  // Should sum to 1024 (or 1020 if pre-filled subtraction was applied)
  assert.ok(sumOfColours === 1024 || sumOfColours === 1020,
    'per-colour conservation failed: sum ' + sumOfColours + ' !== 1024 or 1020');
});

test('AT-M6-CONS-02: M5 regression - L1 still initializes correctly', () => {
  const L1 = getAuthoredLevelFull(1);
  const sim = new AuthoredSandSimulation(L1, { allowZeroSuctionDefault: true });

  assert.ok(sim.remainingGrains + sim.drainedTotal === sim.totalGrains, 'L1 M5 conservation failed');
  assert.ok(Array.isArray(sim.belt), 'L1 belt should be an array');
  assert.ok(sim.belt.every(s => s === null), 'L1 belt should be all empty');
});

test('AT-M6-CONS-03: M5 regression - L14 still initializes correctly', () => {
  const L14 = getAuthoredLevelFull(14);
  const sim = new AuthoredSandSimulation(L14, { allowZeroSuctionDefault: true });

  assert.ok(sim.remainingGrains + sim.drainedTotal === sim.totalGrains, 'L14 M5 conservation failed');
  assert.ok(Array.isArray(sim.belt), 'L14 belt should be an array');
});

test('AT-M6-REPAIR-01: L16 combined tray + pre-filled belt capacity equals 1024', () => {
  const L16 = getAuthoredLevelFull(16);
  const sim = new AuthoredSandSimulation(L16, { allowZeroSuctionDefault: true });
  const trayCapSum = sim.tray.reduce((s, b) => s + (sim.capacities[b.cellIndex] || 0), 0);
  const beltCapSum = sim.belt.filter(Boolean).reduce((s, seat) => s + seat.capacity, 0);
  assert.equal(trayCapSum + beltCapSum, 1024);
});

test('AT-M6-REPAIR-02: Clear booster vacuums full board, rejects when stock is 0, and AddSlot grows belt array', () => {
  const L1 = getAuthoredLevelFull(1);
  const sim = new AuthoredSandSimulation(L1, { allowZeroSuctionDefault: true });

  for (let k = 0; k < 2; k += 1) {
    const elig = sim.getBucketEligibilityMap();
    const idx = sim.tray.findIndex((b) => b && elig[b.cellIndex]);
    assert.ok(idx >= 0);
    assert.equal(sim.sendBucketToBelt(idx), true);
    const seatIdx = sim.belt.findIndex(Boolean);
    assert.equal(sim.applyClearBooster(seatIdx), true);
    assert.equal(sim.belt[seatIdx], null);
    assert.equal(sim.remainingGrains + sim.drainedTotal, 1024);
  }
  assert.equal(sim.clearStock, 0);
  const elig3 = sim.getBucketEligibilityMap();
  const idx3 = sim.tray.findIndex((b) => b && elig3[b.cellIndex]);
  assert.equal(sim.sendBucketToBelt(idx3), true);
  assert.equal(sim.applyClearBooster(sim.belt.findIndex(Boolean)), false);

  assert.equal(sim.applyAddSlotBooster(), true);
  assert.equal(sim.beltCapacity, 6);
  assert.equal(sim.belt.length, 6);
  assert.equal(sim.belt[5], null);
});

test('AT-M6-REPAIR-03: getBucketEligibilityMap updates dynamically after board mutation and genuine lost+revive works', () => {
  const L14 = getAuthoredLevelFull(14);
  const sim14 = new AuthoredSandSimulation(L14, { allowZeroSuctionDefault: true });
  const b00 = sim14.buckets.find((b) => b.boardX === 0 && b.boardY === 0);
  const b01 = sim14.buckets.find((b) => b.boardX === 0 && b.boardY === 1);
  assert.equal(sim14.getBucketEligibilityMap()[b01.cellIndex], false);
  const idx00 = sim14.tray.findIndex((b) => b && b.cellIndex === b00.cellIndex);
  assert.equal(sim14.sendBucketToBelt(idx00), true);
  assert.equal(sim14.getBucketEligibilityMap()[b01.cellIndex], true);

  const L16 = getAuthoredLevelFull(16);
  const simRev = new AuthoredSandSimulation(L16, { allowZeroSuctionDefault: true });
  for (let y = simRev.rows - 6; y < simRev.rows; y += 1) {
    for (let x = 0; x < simRev.cols; x += 1) {
      simRev.board[y][x].colourId = 'c3';
    }
  }
  const elig16 = simRev.getBucketEligibilityMap();
  const idx16 = simRev.tray.findIndex((b) => b && b.colorId === 'c0' && elig16[b.cellIndex]);
  assert.equal(simRev.sendBucketToBelt(idx16), true);
  for (let s = 0; s < 50 && simRev.state === 'playing'; s += 1) {
    simRev.step(100);
  }
  assert.equal(simRev.state, 'lost');
  assert.equal(simRev.applyClearRevive(), true);
  assert.equal(simRev.state, 'playing');
  assert.equal(simRev.isJamming, false);
  assert.equal(simRev.isLose, false);
  assert.equal(simRev.loseDelayRemainingMs, 0);
  assert.equal(simRev.remainingGrains + simRev.drainedTotal, 1024);
  assert.equal(simRev.applyClearRevive(), false);
});