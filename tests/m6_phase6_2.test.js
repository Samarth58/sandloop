import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  canPlayWithHearts,
  consumeHeart,
  formatCountdown,
  getNextHeartRemainingMs,
  HEART_REGEN_INTERVAL_MS,
  MAX_HEARTS,
  refillHeartsWithCoins,
  syncHeartsRegen,
} from '../src/game/heartsSystem.js';
import {
  AUTHORED_RUNTIME_CONFIG,
  getReviveCost,
  getWinRewardCoins,
} from '../src/game/runtimeConfig.js';
import {
  DEFAULT_SAVE,
  loadSave,
  resetProgressState,
  saveState,
  validateSave,
} from '../src/game/saveSystem.js';
import { completeLevel } from '../src/game/progression.js';
import { LEVELS } from '../src/game/levels.js';
import {
  getAuthoredCampaign,
  getAuthoredLevelDescriptors,
  initAuthoredCampaign,
} from '../src/game/authoredCampaign.js';
import { OutOfHeartsModal } from '../src/game/modals.js';
import { OutOfSlotModal, VictoryScreen } from '../src/game/flowScreens.js';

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

test('AT-6.2-HRT-01: 30-min authored regen, 5-min legacy default, consumeHeart, partial/offline regen, and invalid/future timestamps', () => {
  const authoredInterval = AUTHORED_RUNTIME_CONFIG.hearts.regenIntervalMs.value;
  assert.equal(authoredInterval, 30 * 60 * 1000);
  assert.equal(HEART_REGEN_INTERVAL_MS, 5 * 60 * 1000);

  const t0 = 1_000_000;
  let state = { ...DEFAULT_SAVE, hearts: 4, lastHeartAt: t0 };

  // Partial regeneration (+15 min): authored stays at 4, legacy default would regen at 5 min
  const partialAuthored = syncHeartsRegen(state, t0 + 15 * 60_000, authoredInterval);
  assert.equal(partialAuthored.hearts, 4);
  assert.equal(getNextHeartRemainingMs(partialAuthored, t0 + 15 * 60_000, authoredInterval), 15 * 60_000);
  assert.equal(formatCountdown(15 * 60_000), '15:00');
  assert.equal(syncHeartsRegen(state, t0 + HEART_REGEN_INTERVAL_MS).hearts, MAX_HEARTS);

  // consumeHeart with authored 30-min interval must NOT prematurely grant a heart at +15 min
  state = consumeHeart(state, t0 + 15 * 60_000, authoredInterval);
  assert.equal(state.hearts, 3);
  assert.equal(state.lastHeartAt, t0);

  // Offline multi-interval elapsed time (+95 min from 1 heart -> +3 hearts = 4, remainder 5 min)
  const offline = syncHeartsRegen({ ...DEFAULT_SAVE, hearts: 1, lastHeartAt: t0 }, t0 + 95 * 60_000, authoredInterval);
  assert.equal(offline.hearts, 4);
  assert.equal(offline.lastHeartAt, t0 + 90 * 60_000);
  assert.equal(getNextHeartRemainingMs(offline, t0 + 95 * 60_000, authoredInterval), 25 * 60_000);

  // Full hearts clear lastHeartAt
  const capped = syncHeartsRegen(offline, t0 + 150 * 60_000, authoredInterval);
  assert.equal(capped.hearts, MAX_HEARTS);
  assert.equal(capped.lastHeartAt, null);

  // Future timestamp (clock skew backwards) and invalid (NaN) timestamp
  const future = syncHeartsRegen({ ...DEFAULT_SAVE, hearts: 2, lastHeartAt: t0 + 500_000 }, t0, authoredInterval);
  assert.equal(future.hearts, 2);
  assert.equal(getNextHeartRemainingMs(future, t0, authoredInterval), authoredInterval);
  const invalidTs = syncHeartsRegen({ ...DEFAULT_SAVE, hearts: 2, lastHeartAt: Number.NaN }, t0, authoredInterval);
  assert.equal(invalidTs.lastHeartAt, t0);

  // Zero-heart gate
  const empty = { ...DEFAULT_SAVE, hearts: 0, lastHeartAt: t0 };
  assert.equal(canPlayWithHearts(empty, t0 + 29 * 60_000, authoredInterval).allowed, false);
  assert.equal(canPlayWithHearts(empty, t0 + 30 * 60_000, authoredInterval).allowed, true);
});

test('AT-6.2-HRT-02: authored 900-coin full heart refill persists across reload and rejects insufficient coins', () => {
  mockLocalStorage();
  const refillCost = AUTHORED_RUNTIME_CONFIG.hearts.refillCost.value;
  assert.equal(refillCost, 900);

  const broke = refillHeartsWithCoins(
    { ...DEFAULT_SAVE, hearts: 2, coins: 899, lastHeartAt: 1_000_000 },
    { amount: MAX_HEARTS, cost: refillCost },
  );
  assert.equal(broke.success, false);
  assert.equal(broke.saveData.coins, 899);
  assert.equal(broke.saveData.hearts, 2);

  const res = refillHeartsWithCoins(
    { ...DEFAULT_SAVE, hearts: 2, coins: 950, lastHeartAt: 1_000_000 },
    { amount: MAX_HEARTS, cost: refillCost },
  );
  assert.equal(res.success, true);
  saveState(res.saveData, authoredLevels);

  const reloaded = loadSave(authoredLevels);
  assert.equal(reloaded.hearts, MAX_HEARTS);
  assert.equal(reloaded.coins, 50);
  assert.equal(reloaded.lastHeartAt, null);
});

test('AT-6.2-HRT-03: OutOfHeartsModal enforces 900-coin full refill, hides single-heart purchase, and syncs live regen', () => {
  let currentHearts = 0;
  let boughtFull = false;
  const modal = new OutOfHeartsModal({
    coins: 500,
    hearts: 0,
    getHearts: () => currentHearts,
    fullCost: 900,
    allowSinglePurchase: false,
    getRemainingMs: () => (currentHearts > 0 ? 0 : 25 * 60_000),
    onBuyOne: () => {
      throw new Error('Single-heart purchase should be hidden in authored mode');
    },
    onBuyFull: () => {
      boughtFull = true;
    },
    onClose: () => {},
  });

  assert.equal(modal.oneBtn.visible, false);
  assert.equal(modal.fullBtn._label.text, 'Full Refill (900 coins)');
  modal.update(0.25);
  assert.equal(modal.timerText.text, 'Next ♥ in 25:00');

  modal.fullBtn.emit('pointerdown', {});
  modal.fullBtn.emit('pointerup', {});
  assert.equal(boughtFull, false);
  assert.ok(modal.shakeTime > 0);

  // Live heart regeneration updates modal state while keeping oneBtn hidden
  currentHearts = 1;
  modal.update(0.05);
  assert.equal(modal.resumeBtn.visible, true);
  assert.equal(modal.oneBtn.visible, false);
  modal.destroy({ children: true });
});

test('AT-6.2-ECON-01: difficulty-scaled win rewards (25/50/75) persist via completeLevel and loadSave', () => {
  mockLocalStorage();
  const fullLevels = getAuthoredCampaign().levels;
  const normalIdx = fullLevels.findIndex((l) => l.levelDifficulty === 0);
  const hardIdx = fullLevels.findIndex((l) => l.levelDifficulty === 1);
  const superHardIdx = fullLevels.findIndex((l) => l.levelDifficulty === 2);

  assert.ok(normalIdx >= 0 && hardIdx >= 0 && superHardIdx >= 0);
  assert.equal(getWinRewardCoins(0), 25);
  assert.equal(getWinRewardCoins(1), 50);
  assert.equal(getWinRewardCoins(2), 75);

  let save = validateSave({ ...DEFAULT_SAVE, coins: 1000 }, authoredLevels);
  save = completeLevel(
    save,
    normalIdx,
    { rewardCoins: getWinRewardCoins(fullLevels[normalIdx].levelDifficulty) },
    authoredLevels,
  ).saveData;
  saveState(save, authoredLevels);
  assert.equal(loadSave(authoredLevels).coins, 1025);

  save = completeLevel(
    save,
    hardIdx,
    { rewardCoins: getWinRewardCoins(fullLevels[hardIdx].levelDifficulty) },
    authoredLevels,
  ).saveData;
  saveState(save, authoredLevels);
  assert.equal(loadSave(authoredLevels).coins, 1075);

  save = completeLevel(
    save,
    superHardIdx,
    { rewardCoins: getWinRewardCoins(fullLevels[superHardIdx].levelDifficulty) },
    authoredLevels,
  ).saveData;
  saveState(save, authoredLevels);
  const reloaded = loadSave(authoredLevels);
  assert.equal(reloaded.coins, 1150);
  assert.equal(reloaded.campaignIndex, superHardIdx + 2);
  assert.equal(reloaded.currentCampaignGuid, authoredLevels[superHardIdx + 1].guid);
});

test('AT-6.2-ECON-02: VictoryScreen omits stars when showStars is false and preserves stars when true', () => {
  const authoredVictory = new VictoryScreen({
    levelNumber: 1,
    coins: 1025,
    hearts: 5,
    rewardCoins: 25,
    showStars: false,
    onNextLevel: () => {},
    onReplay: () => {},
    onHome: () => {},
    onSettings: () => {},
  });
  authoredVictory.buildUI(540, 960);
  assert.equal(authoredVictory.stars.length, 0);
  authoredVictory.destroy({ children: true });

  const legacyVictory = new VictoryScreen({
    levelNumber: 1,
    coins: 1050,
    hearts: 5,
    starsEarned: 2,
    rewardCoins: 50,
    showStars: true,
    onNextLevel: () => {},
    onReplay: () => {},
    onHome: () => {},
    onSettings: () => {},
  });
  legacyVictory.buildUI(540, 960);
  assert.equal(legacyVictory.stars.length, 3);
  legacyVictory.destroy({ children: true });
});

test('AT-6.2-REV-01: revive cost ladder computes 900 -> 1900 -> 2900 capped at 2900', () => {
  assert.equal(getReviveCost(0), 900);
  assert.equal(getReviveCost(1), 1900);
  assert.equal(getReviveCost(2), 2900);
  assert.equal(getReviveCost(3), 2900);
  assert.equal(getReviveCost(-1), 900);
});

test('AT-6.2-REV-02: OutOfSlotModal content, Keep Playing cost guard, Retry/Home actions, peek, and non-dismissible backdrop', async () => {
  let keptPlaying = 0;
  let retried = 0;
  let wentHome = 0;

  const blockedModal = new OutOfSlotModal({
    hearts: 3,
    coins: 500,
    reviveCost: 900,
    onKeepPlaying: () => {
      keptPlaying += 1;
    },
    onRetry: () => {
      retried += 1;
    },
    onHome: () => {
      wentHome += 1;
    },
    onSettings: () => {},
  });
  await blockedModal.mount(540, 960);

  assert.equal(blockedModal.titleText.text, 'Out of Slots!');
  assert.equal(blockedModal.retryBtn._label.text, 'Retry Level (-1 ♥)');

  // Backdrop click must NOT dismiss or fire callbacks
  blockedModal.bgContainer.emit('pointerdown', {});
  blockedModal.bgContainer.emit('pointerup', {});
  assert.equal(keptPlaying, 0);
  assert.equal(retried, 0);
  assert.equal(wentHome, 0);

  // Insufficient coins blocks Keep Playing and shakes dock
  blockedModal.keepPlayingBtn.emit('pointerdown', {});
  blockedModal.keepPlayingBtn.emit('pointerup', {});
  assert.equal(keptPlaying, 0);
  assert.ok(blockedModal.dockShakeTime > 0);

  // HOLD TO SEE THE BOARD hides card while held and restores on release
  blockedModal.peekBtn.emit('pointerdown', {});
  assert.equal(blockedModal.cardContainer.alpha, 0);
  blockedModal.peekBtn.emit('pointerup', {});
  assert.equal(blockedModal.cardContainer.alpha, 1);

  blockedModal.retryBtn.emit('pointerdown', {});
  blockedModal.retryBtn.emit('pointerup', {});
  assert.equal(retried, 1);

  assert.ok(blockedModal.homeBtn, 'OutOfSlotModal should render a Home exit button');
  blockedModal.homeBtn.emit('pointerdown', {});
  blockedModal.homeBtn.emit('pointerup', {});
  assert.equal(wentHome, 1);
  blockedModal.destroy({ children: true });

  // Sufficient coins allows Keep Playing
  const affordableModal = new OutOfSlotModal({
    hearts: 5,
    coins: 1900,
    reviveCost: 1900,
    onKeepPlaying: () => {
      keptPlaying += 1;
    },
  });
  await affordableModal.mount(540, 960);
  affordableModal.keepPlayingBtn.emit('pointerdown', {});
  affordableModal.keepPlayingBtn.emit('pointerup', {});
  assert.equal(keptPlaying, 1);
  affordableModal.destroy({ children: true });
});

test('AT-6.2-SAVE-01: authored v3 booster defaults, serialization, and reload persistence', () => {
  const store = mockLocalStorage();

  const fresh = loadSave(authoredLevels);
  assert.equal(fresh.version, 3);
  assert.deepEqual(fresh.boosters, { clear: 2, magnet: 2, shuffle: 2 });

  const saved = saveState(
    {
      ...DEFAULT_SAVE,
      coins: 1200,
      hearts: 3,
      lastHeartAt: 1_700_000_000_000,
      currentLevelIndex: 4,
      boosters: { clear: 1, magnet: 2, shuffle: 0 },
    },
    authoredLevels,
  );
  assert.equal(saved.version, 3);

  const rawJson = JSON.parse(store.get('sandloop_save_v1'));
  assert.equal(rawJson.version, 3);
  assert.deepEqual(rawJson.boosters, { clear: 1, magnet: 2, shuffle: 0 });

  const reloaded = loadSave(authoredLevels);
  assert.deepEqual(reloaded.boosters, { clear: 1, magnet: 2, shuffle: 0 });
  assert.equal(reloaded.coins, 1200);
  assert.equal(reloaded.hearts, 3);
  assert.equal(reloaded.campaignIndex, 5);
});

test('AT-6.2-SAVE-02: v2-to-v3 migration, missing/malformed/corrupted booster data, progress preservation, and reset', () => {
  const store = mockLocalStorage();

  // Migrate v2 save (without boosters) -> preserves progress and initializes default boosters
  store.set(
    'sandloop_save_v1',
    JSON.stringify({
      version: 2,
      coins: 1500,
      hearts: 4,
      lastHeartAt: 1_700_000_000_000,
      currentLevelIndex: 2,
      highestUnlockedLevelIndex: 3,
      completedLevels: [1, 2],
      starsByLevel: { 1: 3, 2: 2 },
      soundEnabled: false,
      onboardingSeen: true,
    }),
  );
  const migratedV2 = loadSave(authoredLevels);
  assert.equal(migratedV2.version, 3);
  assert.equal(migratedV2.coins, 1500);
  assert.equal(migratedV2.hearts, 4);
  assert.deepEqual(migratedV2.completedLevels, [1, 2]);
  assert.equal(migratedV2.soundEnabled, false);
  assert.deepEqual(migratedV2.boosters, { clear: 2, magnet: 2, shuffle: 2 });

  // Malformed/non-object/corrupted booster fields are sanitized safely
  assert.deepEqual(
    validateSave({ version: 3, boosters: null }, authoredLevels).boosters,
    { clear: 2, magnet: 2, shuffle: 2 },
  );
  assert.deepEqual(
    validateSave({ version: 3, boosters: [9, 9, 9] }, authoredLevels).boosters,
    { clear: 2, magnet: 2, shuffle: 2 },
  );
  assert.deepEqual(
    validateSave(
      {
        version: 3,
        coins: 800,
        hearts: 5,
        campaignIndex: 3,
        boosters: { clear: -4, magnet: Number.POSITIVE_INFINITY, shuffle: 1.9 },
      },
      authoredLevels,
    ).boosters,
    { clear: 0, magnet: 2, shuffle: 1 },
  );

  // Corrupted JSON recovers cleanly to v3 defaults
  store.set('sandloop_save_v1', '{broken-json');
  const recovered = loadSave(authoredLevels);
  assert.equal(recovered.version, 3);
  assert.equal(recovered.coins, 1000);
  assert.equal(recovered.hearts, 5);
  assert.deepEqual(recovered.boosters, { clear: 2, magnet: 2, shuffle: 2 });

  // Reset restores default boosters while keeping soundEnabled
  const reset = resetProgressState(
    { ...migratedV2, boosters: { clear: 0, magnet: 1, shuffle: 0 } },
    authoredLevels,
  );
  assert.deepEqual(reset.boosters, { clear: 2, magnet: 2, shuffle: 2 });
  assert.equal(reset.soundEnabled, false);
});

test('AT-6.2-SAVE-03: legacy v2 save validation preserves v2 shape without injecting authored v3 fields', () => {
  const input = {
    version: 2,
    coins: 1150,
    hearts: 4,
    lastHeartAt: 1_700_000_000_000,
    currentLevelIndex: 1,
    highestUnlockedLevelIndex: 1,
    completedLevels: [1],
    starsByLevel: { 1: 3 },
    soundEnabled: true,
    onboardingSeen: true,
  };
  const legacyObj = validateSave(input, LEVELS);
  assert.deepEqual(legacyObj, input);
  assert.equal('boosters' in legacyObj, false);
  assert.equal('campaignIndex' in legacyObj, false);
});
