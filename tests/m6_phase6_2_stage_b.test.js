import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  getAuthoredCampaign,
  getAuthoredLevelByIndex0,
  getAuthoredLevelDescriptors,
  initAuthoredCampaign,
} from '../src/game/authoredCampaign.js';
import {
  applyAuthoredAddSlotBooster,
  applyAuthoredClearBooster,
  applyAuthoredHeartRefill,
  applyAuthoredLossDecline,
  applyAuthoredRestartConfirm,
  applyAuthoredRevive,
  applyAuthoredVictory,
  checkAuthoredBoosterGate,
  getAuthoredHeartFullCost,
  getAuthoredHeartIntervalMs,
} from '../src/game/authoredEconomy.js';
import { AuthoredSandSimulation } from '../src/game/authoredSandSim.js';
import { HEART_FULL_COST, HEART_REGEN_INTERVAL_MS } from '../src/game/heartsSystem.js';
import { LEVELS } from '../src/game/levels.js';
import { AUTHORED_RUNTIME_CONFIG } from '../src/game/runtimeConfig.js';
import { DEFAULT_SAVE, loadSave, saveState, validateSave } from '../src/game/saveSystem.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const runtimeData = JSON.parse(
  fs.readFileSync(path.join(root, 'src', 'data', 'original', 'control-20261117.json'), 'utf8'),
);
initAuthoredCampaign(runtimeData);
const authoredLevels = getAuthoredLevelDescriptors();

function mockLocalStorage() {
  const store = new Map();
  globalThis.window = {
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
      clear: () => store.clear(),
    },
  };
  return store;
}

function makePlayingSim(index0 = 15, extraOptions = {}) {
  const desc = getAuthoredLevelByIndex0(index0);
  return new AuthoredSandSimulation(desc, { allowZeroSuctionDefault: true, ...extraOptions });
}

function seatEligibleBucket(sim) {
  for (let i = 0; i < sim.tray.length; i++) {
    const b = sim.tray[i];
    if (b && sim._checkBucketEligibility(b)) {
      return sim.sendBucketToBelt(i);
    }
  }
  return false;
}

test('AT-6.2-INT-01: deferred heart deduction on lose vs revive, progressive revive cost, and reload persistence', () => {
  mockLocalStorage();
  const sim = makePlayingSim(15); // L16
  let saveData = saveState({ ...DEFAULT_SAVE, coins: 3000, hearts: 5 }, authoredLevels);

  // Fill belt and force lost state
  while (sim.belt.some((s) => s === null) && seatEligibleBucket(sim)) {
    // fill all 5 belt slots
  }
  sim.state = 'lost';

  // First revive: 900 coins, 0 hearts deducted
  const r1 = applyAuthoredRevive({ sim, saveData, levels: authoredLevels });
  assert.equal(r1.success, true);
  assert.equal(r1.cost, 900);
  assert.equal(r1.paidRevivesUsed, 1);
  assert.equal(sim.state, 'playing');
  saveData = r1.saveData;
  assert.equal(saveData.coins, 2100);
  assert.equal(saveData.hearts, 5);
  assert.equal(loadSave(authoredLevels).coins, 2100);

  // Second loss & revive: 1900 coins, still 0 hearts deducted
  sim.state = 'lost';
  const r2 = applyAuthoredRevive({ sim, saveData, levels: authoredLevels });
  assert.equal(r2.success, true);
  assert.equal(r2.cost, 1900);
  assert.equal(r2.paidRevivesUsed, 2);
  saveData = r2.saveData;
  assert.equal(saveData.coins, 200);
  assert.equal(saveData.hearts, 5);

  // Decline loss (Retry / Home): deducts -1 heart and sets lastHeartAt
  const t0 = 2_000_000;
  saveData = applyAuthoredLossDecline({
    saveData,
    now: t0,
    intervalMs: getAuthoredHeartIntervalMs(true),
    levels: authoredLevels,
  });
  const reloaded = loadSave(authoredLevels);
  assert.equal(reloaded.hearts, 4);
  assert.equal(reloaded.lastHeartAt, t0);
});

test('AT-6.2-INT-02: failed revive (insufficient coins, wrong state, or sim rejection) never charges player', () => {
  mockLocalStorage();
  const sim = makePlayingSim(15);
  let saveData = saveState({ ...DEFAULT_SAVE, coins: 899, hearts: 5 }, authoredLevels);

  // Insufficient coins
  sim.state = 'lost';
  const broke = applyAuthoredRevive({ sim, saveData, levels: authoredLevels });
  assert.equal(broke.success, false);
  assert.equal(broke.reason, 'insufficient_coins');
  assert.equal(broke.saveData.coins, 899);
  assert.equal(sim.paidRevivesUsed, 0);
  assert.equal(loadSave(authoredLevels).coins, 899);

  // Sim rejection (e.g. empty belt so applyClearRevive returns false)
  saveData = saveState({ ...DEFAULT_SAVE, coins: 1500, hearts: 5 }, authoredLevels);
  const emptyBeltSim = makePlayingSim(0);
  emptyBeltSim.belt = new Array(emptyBeltSim.beltCapacity).fill(null);
  emptyBeltSim.state = 'lost';
  const rejected = applyAuthoredRevive({ sim: emptyBeltSim, saveData, levels: authoredLevels });
  assert.equal(rejected.success, false);
  assert.equal(rejected.reason, 'sim_rejected');
  assert.equal(rejected.saveData.coins, 1500);
  assert.equal(emptyBeltSim.paidRevivesUsed, 0);
  assert.equal(loadSave(authoredLevels).coins, 1500);

  // Not in lost state (e.g. repeated revive callback after already revived)
  sim.state = 'playing';
  const playingRes = applyAuthoredRevive({ sim, saveData, levels: authoredLevels });
  assert.equal(playingRes.success, false);
  assert.equal(playingRes.reason, 'not_lost');
  assert.equal(loadSave(authoredLevels).coins, 1500);
});

test('AT-6.2-INT-03: authored Clear booster stock, 1800-coin purchase, unlock gate, and failed-tx safety', () => {
  mockLocalStorage();
  const sim = makePlayingSim(13); // L14 (>= Lv 6 unlock)
  let saveData = saveState(
    { ...DEFAULT_SAVE, coins: 2000, boosters: { clear: 1, magnet: 2, shuffle: 2 } },
    authoredLevels,
  );

  // Locked below Level 6
  const locked = applyAuthoredClearBooster({
    sim,
    saveData,
    seatIndex: 0,
    campaignLevelNumber: 5,
    levels: authoredLevels,
  });
  assert.equal(locked.success, false);
  assert.equal(locked.reason, 'locked');
  assert.equal(saveData.boosters.clear, 1);

  // Empty seat fails without spending stock or coins
  const emptySeat = applyAuthoredClearBooster({
    sim,
    saveData,
    seatIndex: 0,
    campaignLevelNumber: 14,
    levels: authoredLevels,
  });
  assert.equal(emptySeat.success, false);
  assert.equal(emptySeat.reason, 'empty_seat');
  assert.equal(saveData.boosters.clear, 1);
  assert.equal(saveData.coins, 2000);

  // Seat a bucket, then use Clear from stock (1 -> 0, coins unchanged)
  assert.equal(seatEligibleBucket(sim), true);
  const usedStock = applyAuthoredClearBooster({
    sim,
    saveData,
    seatIndex: 0,
    campaignLevelNumber: 14,
    levels: authoredLevels,
  });
  assert.equal(usedStock.success, true);
  assert.equal(usedStock.usedStock, true);
  assert.equal(usedStock.cost, 0);
  saveData = usedStock.saveData;
  assert.equal(saveData.boosters.clear, 0);
  assert.equal(saveData.coins, 2000);
  assert.equal(loadSave(authoredLevels).boosters.clear, 0);

  // Seat another bucket, stock is 0 -> buys with 1800 coins (2000 -> 200)
  assert.equal(seatEligibleBucket(sim), true);
  const boughtCoin = applyAuthoredClearBooster({
    sim,
    saveData,
    seatIndex: 0,
    campaignLevelNumber: 14,
    levels: authoredLevels,
  });
  assert.equal(boughtCoin.success, true);
  assert.equal(boughtCoin.usedStock, false);
  assert.equal(boughtCoin.cost, 1800);
  saveData = boughtCoin.saveData;
  assert.equal(saveData.coins, 200);
  assert.equal(saveData.boosters.clear, 0);
  assert.equal(loadSave(authoredLevels).coins, 200);

  // Insufficient coins (< 1800) fails without charging
  assert.equal(seatEligibleBucket(sim), true);
  const brokeClear = applyAuthoredClearBooster({
    sim,
    saveData,
    seatIndex: 0,
    campaignLevelNumber: 14,
    levels: authoredLevels,
  });
  assert.equal(brokeClear.success, false);
  assert.equal(brokeClear.reason, 'insufficient_coins');
  assert.equal(loadSave(authoredLevels).coins, 200);
});

test('AT-6.2-INT-04: authored-preview safety blocks boosters, addSlot, and revive', () => {
  mockLocalStorage();
  const previewDesc = getAuthoredLevelByIndex0(0);
  const previewSim = new AuthoredSandSimulation(previewDesc); // defaults to 'authored-preview'
  assert.equal(previewSim.state, 'authored-preview');

  const saveData = saveState({ ...DEFAULT_SAVE, coins: 5000 }, authoredLevels);

  const clearRes = applyAuthoredClearBooster({
    sim: previewSim,
    saveData,
    seatIndex: 0,
    campaignLevelNumber: 14,
    levels: authoredLevels,
  });
  assert.equal(clearRes.success, false);
  assert.equal(clearRes.reason, 'not_playing');

  const addRes = applyAuthoredAddSlotBooster({
    sim: previewSim,
    saveData,
    campaignLevelNumber: 16,
    levels: authoredLevels,
  });
  assert.equal(addRes.success, false);
  assert.equal(addRes.reason, 'not_playing');

  const revRes = applyAuthoredRevive({ sim: previewSim, saveData, levels: authoredLevels });
  assert.equal(revRes.success, false);
  assert.equal(revRes.reason, 'not_lost');
  assert.equal(loadSave(authoredLevels).coins, 5000);
});

test('AT-6.2-INT-05: AddSlot booster (Lv 16+, 900 coins, inferred max 7) and failure safety', () => {
  mockLocalStorage();
  const sim = makePlayingSim(15); // L16
  let saveData = saveState({ ...DEFAULT_SAVE, coins: 2000 }, authoredLevels);

  // Locked before Level 16
  const locked = applyAuthoredAddSlotBooster({
    sim,
    saveData,
    campaignLevelNumber: 15,
    levels: authoredLevels,
  });
  assert.equal(locked.success, false);
  assert.equal(locked.reason, 'locked');
  assert.equal(sim.beltCapacity, 5);

  // 5 -> 6 (900 coins)
  const add1 = applyAuthoredAddSlotBooster({
    sim,
    saveData,
    campaignLevelNumber: 16,
    levels: authoredLevels,
  });
  assert.equal(add1.success, true);
  assert.equal(add1.beltCapacity, 6);
  saveData = add1.saveData;
  assert.equal(saveData.coins, 1100);

  // 6 -> 7 (900 coins, inferred max 7)
  const add2 = applyAuthoredAddSlotBooster({
    sim,
    saveData,
    campaignLevelNumber: 16,
    levels: authoredLevels,
  });
  assert.equal(add2.success, true);
  assert.equal(add2.beltCapacity, AUTHORED_RUNTIME_CONFIG.maxConveyorSlotCount.value);
  saveData = add2.saveData;
  assert.equal(saveData.coins, 200);

  // At max 7 (inferred): rejected even with plenty of coins
  saveData = saveState({ ...saveData, coins: 5000 }, authoredLevels);
  const atMax = applyAuthoredAddSlotBooster({
    sim,
    saveData,
    campaignLevelNumber: 16,
    levels: authoredLevels,
  });
  assert.equal(atMax.success, false);
  assert.equal(atMax.reason, 'max_slots');
  assert.equal(loadSave(authoredLevels).coins, 5000);
});

test('AT-6.2-INT-06: Magnet and Shuffle respect unlock levels and remain gated disabled', () => {
  assert.deepEqual(
    checkAuthoredBoosterGate({ boosterKey: 'magnet', campaignLevelNumber: 7 }),
    { allowed: false, reason: 'locked', unlockLevel: 8, coinCost: 1800 },
  );
  assert.deepEqual(
    checkAuthoredBoosterGate({ boosterKey: 'magnet', campaignLevelNumber: 8 }),
    { allowed: false, reason: 'gated', unlockLevel: 8, coinCost: 1800 },
  );
  assert.deepEqual(
    checkAuthoredBoosterGate({ boosterKey: 'shuffle', campaignLevelNumber: 10 }),
    { allowed: false, reason: 'locked', unlockLevel: 11, coinCost: 1800 },
  );
  assert.deepEqual(
    checkAuthoredBoosterGate({ boosterKey: 'shuffle', campaignLevelNumber: 11 }),
    { allowed: false, reason: 'gated', unlockLevel: 11, coinCost: 1800 },
  );
});

test('AT-6.2-INT-07: victory difficulty rewards (25/50/75), restart heart deduction, heart refill, and legacy isolation', () => {
  mockLocalStorage();
  const fullLevels = getAuthoredCampaign().levels;
  const normalIdx = fullLevels.findIndex((l) => l.levelDifficulty === 0);
  const hardIdx = fullLevels.findIndex((l) => l.levelDifficulty === 1);
  const superHardIdx = fullLevels.findIndex((l) => l.levelDifficulty === 2);

  let saveData = saveState({ ...DEFAULT_SAVE, coins: 1000, hearts: 5 }, authoredLevels);

  const vNormal = applyAuthoredVictory({
    saveData,
    levelIndex: normalIdx,
    isAuthoredMode: true,
    levels: authoredLevels,
  });
  assert.equal(vNormal.rewardCoins, 25);
  assert.equal(vNormal.saveData.coins, 1025);

  const vHard = applyAuthoredVictory({
    saveData: vNormal.saveData,
    levelIndex: hardIdx,
    isAuthoredMode: true,
    levels: authoredLevels,
  });
  assert.equal(vHard.rewardCoins, 50);
  assert.equal(vHard.saveData.coins, 1075);

  const vSuper = applyAuthoredVictory({
    saveData: vHard.saveData,
    levelIndex: superHardIdx,
    isAuthoredMode: true,
    levels: authoredLevels,
  });
  assert.equal(vSuper.rewardCoins, 75);
  assert.equal(vSuper.saveData.coins, 1150);

  // Restart confirmation deducts 1 heart in authored mode, 0 in legacy mode
  const t0 = 5_000_000;
  const afterRestart = applyAuthoredRestartConfirm({
    saveData: vSuper.saveData,
    isAuthoredMode: true,
    now: t0,
    levels: authoredLevels,
  });
  assert.equal(afterRestart.hearts, 4);
  assert.equal(afterRestart.lastHeartAt, t0);

  // Authored heart refill costs 900 coins
  const refillFail = applyAuthoredHeartRefill({
    saveData: { ...afterRestart, coins: 899 },
    isAuthoredMode: true,
    levels: authoredLevels,
  });
  assert.equal(refillFail.success, false);
  const refillOk = applyAuthoredHeartRefill({
    saveData: afterRestart,
    isAuthoredMode: true,
    levels: authoredLevels,
  });
  assert.equal(refillOk.success, true);
  assert.equal(refillOk.cost, 900);
  assert.equal(refillOk.saveData.hearts, 5);
  assert.equal(refillOk.saveData.coins, 250);

  // Legacy mode isolation: 5-min regen, 150-coin refill, 50-coin win reward, 0 heart deduction on restart
  assert.equal(getAuthoredHeartIntervalMs(false), HEART_REGEN_INTERVAL_MS);
  assert.equal(getAuthoredHeartFullCost(false), HEART_FULL_COST);
  const legacySave = validateSave({ ...DEFAULT_SAVE, coins: 500, hearts: 3, lastHeartAt: t0 }, LEVELS);
  const legacyRestart = applyAuthoredRestartConfirm({
    saveData: legacySave,
    isAuthoredMode: false,
    now: t0,
    levels: LEVELS,
  });
  assert.equal(legacyRestart.hearts, 3);
  const legacyWin = applyAuthoredVictory({
    saveData: legacyRestart,
    levelIndex: 0,
    isAuthoredMode: false,
    levels: LEVELS,
  });
  assert.equal(legacyWin.rewardCoins, 50);
  assert.equal(legacyWin.saveData.coins, 550);
});
