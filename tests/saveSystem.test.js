import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/game/levels.js';
import { DEFAULT_SAVE, loadSave, resetProgressState, saveState, validateSave } from '../src/game/saveSystem.js';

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

test('save/load round trip persists coins, hearts, level, highestUnlocked, stars, and sound', () => {
  mockLocalStorage();
  const initial = loadSave();
  assert.deepEqual(initial, DEFAULT_SAVE);

  const updated = {
    version: 2,
    coins: 1150,
    hearts: 4,
    lastHeartAt: 1700000000000,
    currentLevelIndex: 2,
    highestUnlockedLevelIndex: 2,
    completedLevels: [1, 2],
    starsByLevel: { 1: 3, 2: 2 },
    soundEnabled: false,
    onboardingSeen: true,
  };
  saveState(updated);

  const reloaded = loadSave();
  assert.deepEqual(reloaded, updated);
});

test('invalid or corrupted save data is safely clamped and sanitized', () => {
  const store = mockLocalStorage();
  store.set('sandloop_save_v1', '{not valid json');
  assert.deepEqual(loadSave(), DEFAULT_SAVE);

  const sanitized = validateSave({
    coins: -50,
    hearts: 99,
    currentLevelIndex: 999,
    completedLevels: [1, 999, 1],
    starsByLevel: { 1: 5, 99: 2 },
    soundEnabled: false,
  });
  assert.equal(sanitized.coins, 0);
  assert.equal(sanitized.hearts, 5);
  assert.equal(sanitized.currentLevelIndex, LEVELS.length - 1);
  assert.equal(sanitized.highestUnlockedLevelIndex, LEVELS.length - 1);
  assert.deepEqual(sanitized.completedLevels, [1]);
  assert.deepEqual(sanitized.starsByLevel, { 1: 3 });
  assert.equal(sanitized.soundEnabled, false);
});

test('resetProgressState resets progression but preserves soundEnabled', () => {
  mockLocalStorage();
  const state = saveState({
    version: 1,
    coins: 1250,
    hearts: 3,
    currentLevelIndex: 3,
    completedLevels: [1, 2, 3],
    starsByLevel: { 1: 3, 2: 3, 3: 2 },
    soundEnabled: false,
  });

  const reset = resetProgressState(state);
  assert.equal(reset.coins, DEFAULT_SAVE.coins);
  assert.equal(reset.hearts, DEFAULT_SAVE.hearts);
  assert.equal(reset.currentLevelIndex, 0);
  assert.deepEqual(reset.completedLevels, []);
  assert.deepEqual(reset.starsByLevel, {});
  assert.equal(reset.soundEnabled, false);
});
