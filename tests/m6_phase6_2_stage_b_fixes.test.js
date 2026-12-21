import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  getAuthoredLevelByIndex0,
  getAuthoredLevelDescriptors,
  initAuthoredCampaign,
} from '../src/game/authoredCampaign.js';
import {
  applyAuthoredClearBooster,
  applyAuthoredLossDecline,
  applyAuthoredRevive,
  applyAuthoredVictory,
} from '../src/game/authoredEconomy.js';
import { AuthoredSandSimulation } from '../src/game/authoredSandSim.js';
import { DEFAULT_SAVE, loadSave, saveState } from '../src/game/saveSystem.js';
import { createTerminalStateController } from '../src/game/terminalState.js';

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

function makePlayingSim(index0 = 0) {
  const desc = getAuthoredLevelByIndex0(index0);
  return new AuthoredSandSimulation(desc, { allowZeroSuctionDefault: true });
}

function seatEligibleBucket(sim) {
  for (let i = 0; i < sim.tray.length; i += 1) {
    const b = sim.tray[i];
    if (b && sim._checkBucketEligibility(b)) {
      return sim.sendBucketToBelt(i);
    }
  }
  return false;
}

test('Stage B fix 1: Victory -> Home -> Back does not grant a second reward', () => {
  mockLocalStorage();
  let saveData = saveState({ ...DEFAULT_SAVE, coins: 1000, hearts: 5 }, authoredLevels);
  const terminalGuard = createTerminalStateController();
  const sim = makePlayingSim(0);
  terminalGuard.reset(sim);

  // Win the run
  sim.state = 'won';
  const event1 = terminalGuard.shouldProcessTerminal(sim, {
    hasActiveFlowScreen: false,
    hasActiveModal: false,
  });
  assert.equal(event1, 'won');

  const victory = applyAuthoredVictory({
    saveData,
    levelIndex: 0,
    extraSlotsBought: 0,
    retriesUsed: 0,
    isAuthoredMode: true,
    levels: authoredLevels,
  });
  saveData = victory.saveData;
  const coinsAfterWin = saveData.coins;
  assert.ok(coinsAfterWin > 1000);

  // Player clicks Home on VictoryScreen -> opens Progression Map
  terminalGuard.markVictoryHome(sim);
  assert.equal(sim.state, 'resolved');

  // Player clicks Back on Progression Map -> activeFlowScreen becomes null
  const eventAfterBack = terminalGuard.shouldProcessTerminal(sim, {
    hasActiveFlowScreen: false,
    hasActiveModal: false,
  });
  assert.equal(eventAfterBack, null);
  assert.equal(saveData.coins, coinsAfterWin);
  assert.equal(loadSave(authoredLevels).coins, coinsAfterWin);
});

test('Stage B fix 2: Victory ticker processing across repeated frames does not grant duplicate rewards', () => {
  mockLocalStorage();
  let saveData = saveState({ ...DEFAULT_SAVE, coins: 500, hearts: 5 }, authoredLevels);
  const terminalGuard = createTerminalStateController();
  const sim = makePlayingSim(0);
  terminalGuard.reset(sim);

  sim.state = 'won';
  let rewardGrants = 0;

  for (let frame = 0; frame < 5; frame += 1) {
    const evt = terminalGuard.shouldProcessTerminal(sim, {
      hasActiveFlowScreen: false,
      hasActiveModal: false,
    });
    if (evt === 'won') {
      const victory = applyAuthoredVictory({
        saveData,
        levelIndex: 0,
        extraSlotsBought: 0,
        retriesUsed: 0,
        isAuthoredMode: true,
        levels: authoredLevels,
      });
      saveData = victory.saveData;
      rewardGrants += 1;
    }
  }

  assert.equal(rewardGrants, 1);
  assert.equal(saveData.coins, 500 + 25);
});

test('Stage B fix 3: Loss -> Home -> Back does not reopen revive modal or deduct another heart', () => {
  mockLocalStorage();
  let saveData = saveState({ ...DEFAULT_SAVE, coins: 3000, hearts: 5 }, authoredLevels);
  const terminalGuard = createTerminalStateController();
  const sim = makePlayingSim(0);
  terminalGuard.reset(sim);

  sim.state = 'lost';
  const evt1 = terminalGuard.shouldProcessTerminal(sim, {
    hasActiveFlowScreen: false,
    hasActiveModal: false,
  });
  assert.equal(evt1, 'lost');

  // Repeated ticker frames while modal is open or even if unguarded must not reopen
  const evtWhileOpen = terminalGuard.shouldProcessTerminal(sim, {
    hasActiveFlowScreen: false,
    hasActiveModal: false,
  });
  assert.equal(evtWhileOpen, null);

  // Player declines revive by clicking Home -> deducts 1 heart, marks loss declined
  saveData = applyAuthoredLossDecline({ saveData, levels: authoredLevels });
  terminalGuard.markLossDeclined(sim);
  assert.equal(saveData.hearts, 4);
  assert.equal(sim.state, 'resolved');

  // Player clicks Back on Progression Map -> ticker runs with no activeFlowScreen
  for (let frame = 0; frame < 5; frame += 1) {
    const evtAfterBack = terminalGuard.shouldProcessTerminal(sim, {
      hasActiveFlowScreen: false,
      hasActiveModal: false,
    });
    assert.equal(evtAfterBack, null);
  }
  assert.equal(saveData.hearts, 4);
});

test('Stage B fix 4: New gameplay attempt and post-revive loss still produce terminal events', () => {
  mockLocalStorage();
  let saveData = saveState({ ...DEFAULT_SAVE, coins: 5000, hearts: 5 }, authoredLevels);
  const terminalGuard = createTerminalStateController();

  // Attempt 1: lose and revive, then lose again
  const sim1 = makePlayingSim(15);
  terminalGuard.reset(sim1);
  while (sim1.belt.some((s) => s === null) && seatEligibleBucket(sim1)) {
    // fill belt for revive
  }
  sim1.state = 'lost';
  assert.equal(terminalGuard.shouldProcessTerminal(sim1, {}), 'lost');

  const reviveRes = applyAuthoredRevive({ sim: sim1, saveData, levels: authoredLevels });
  assert.equal(reviveRes.success, true);
  saveData = reviveRes.saveData;
  terminalGuard.markLossRevived(sim1);
  assert.equal(sim1.state, 'playing');

  // Lose again in the same run
  sim1.state = 'lost';
  assert.equal(terminalGuard.shouldProcessTerminal(sim1, {}), 'lost');
  terminalGuard.markLossDeclined(sim1);
  assert.equal(sim1.state, 'resolved');

  // Attempt 2: fresh simulation can win normally
  const sim2 = makePlayingSim(0);
  terminalGuard.reset(sim2);
  sim2.state = 'won';
  assert.equal(terminalGuard.shouldProcessTerminal(sim2, {}), 'won');
});

test('Stage B fix 5: Clear with zero matching grains on real AuthoredSandSimulation does not consume stock or coins', () => {
  mockLocalStorage();
  const sim = makePlayingSim(15); // L16
  assert.equal(seatEligibleBucket(sim), true);
  const seatIndex = sim.belt.findIndex((s) => s !== null);
  assert.ok(seatIndex >= 0);
  const targetColorId = sim.belt[seatIndex].bucket.colorId;

  // Remove all matching grains of targetColorId from the real simulation board
  let removed = 0;
  for (let y = 0; y < sim.rows; y += 1) {
    for (let x = 0; x < sim.cols; x += 1) {
      const cell = sim.board[y][x];
      if (cell && cell.hasGrain && cell.colourId === targetColorId) {
        cell.hasGrain = false;
        removed += 1;
      }
    }
  }
  assert.ok(removed > 0);
  sim.remainingGrains -= removed;

  // Case A: Sufficient stock (clearStock = 2)
  const stockSave = saveState(
    { ...DEFAULT_SAVE, coins: 5000, boosters: { clear: 2, magnet: 0, shuffle: 0 } },
    authoredLevels,
  );
  sim.clearStock = 2;
  const beforeFilledA = sim.belt[seatIndex].filled;
  const beforeRemainingA = sim.remainingGrains;

  const resStock = applyAuthoredClearBooster({
    sim,
    saveData: stockSave,
    seatIndex,
    campaignLevelNumber: 16,
    levels: authoredLevels,
  });

  assert.equal(resStock.success, false);
  assert.equal(resStock.reason, 'ineffective');
  assert.equal(resStock.saveData.boosters.clear, 2);
  assert.equal(resStock.saveData.coins, 5000);
  assert.equal(sim.clearStock, 2);
  assert.equal(sim.state, 'playing');
  assert.ok(sim.belt[seatIndex] !== null);
  assert.equal(sim.belt[seatIndex].filled, beforeFilledA);
  assert.equal(sim.remainingGrains, beforeRemainingA);
  assert.equal(loadSave(authoredLevels).boosters.clear, 2);
  assert.equal(loadSave(authoredLevels).coins, 5000);

  // Case B: Zero stock, sufficient coins (5000 >= 1800)
  const coinSave = saveState(
    { ...DEFAULT_SAVE, coins: 5000, boosters: { clear: 0, magnet: 0, shuffle: 0 } },
    authoredLevels,
  );
  sim.clearStock = 0;

  const resCoins = applyAuthoredClearBooster({
    sim,
    saveData: coinSave,
    seatIndex,
    campaignLevelNumber: 16,
    levels: authoredLevels,
  });

  assert.equal(resCoins.success, false);
  assert.equal(resCoins.reason, 'ineffective');
  assert.equal(resCoins.saveData.boosters.clear, 0);
  assert.equal(resCoins.saveData.coins, 5000);
  assert.equal(sim.clearStock, 0);
  assert.equal(sim.state, 'playing');
  assert.equal(loadSave(authoredLevels).coins, 5000);
});
