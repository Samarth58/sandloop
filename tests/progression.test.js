import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/game/levels.js';
import { COLORS } from '../src/game/colors.js';
import { SandSimulation } from '../src/game/sandSim.js';
import {
  areAllLevelsCompleted,
  canSelectLevel,
  completeLevel,
  getLevelStatus,
  selectLevel,
} from '../src/game/progression.js';
import { DEFAULT_SAVE, loadSave, saveState, validateSave } from '../src/game/saveSystem.js';
import { VictoryScreen } from '../src/game/flowScreens.js';
import { LevelProgressionMapScreen } from '../src/game/progressionScreens.js';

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

test('levels: 20+ unique playable levels with distinct patterns and valid simulations', () => {
  assert.ok(LEVELS.length >= 20);

  const ids = new Set();
  const names = new Set();
  const patterns = new Set();

  for (const lvl of LEVELS) {
    assert.ok(!ids.has(lvl.id), `Duplicate level id: ${lvl.id}`);
    assert.ok(!names.has(lvl.name), `Duplicate level name: ${lvl.name}`);
    assert.ok(!patterns.has(lvl.pattern), `Duplicate level pattern: ${lvl.pattern}`);
    ids.add(lvl.id);
    names.add(lvl.name);
    patterns.add(lvl.pattern);

    assert.ok(lvl.cols >= 56 && lvl.rows >= 56);
    assert.ok(lvl.beltCapacity >= 5);
    assert.ok(lvl.bucketCapacity > 0);
    assert.ok(Array.isArray(lvl.palette) && lvl.palette.length >= 2);
    for (const colorId of lvl.palette) {
      assert.ok(COLORS[colorId], `Unknown color ${colorId} in level ${lvl.id}`);
    }

    const sim = new SandSimulation(lvl);
    assert.equal(sim.totalGrains, lvl.cols * lvl.rows);
    assert.ok(sim.tray.length > 0);
  }
});

test('completing a level unlocks the next and persists across browser refresh', () => {
  mockLocalStorage();
  const initial = loadSave();

  const res = completeLevel(initial, 0, { stars: 3, rewardCoins: 50 });
  assert.equal(res.hasNextLevel, true);
  assert.equal(res.nextLevelIndex, 1);
  assert.equal(res.allLevelsCompleted, false);
  assert.equal(res.saveData.currentLevelIndex, 1);
  assert.equal(res.saveData.highestUnlockedLevelIndex, 1);
  assert.deepEqual(res.saveData.completedLevels, [1]);

  saveState(res.saveData);
  const reloaded = loadSave();
  assert.equal(reloaded.currentLevelIndex, 1);
  assert.equal(reloaded.highestUnlockedLevelIndex, 1);
  assert.deepEqual(reloaded.completedLevels, [1]);
  assert.equal(getLevelStatus(reloaded, 0).isCompleted, true);
  assert.equal(getLevelStatus(reloaded, 1).isUnlocked, true);
  assert.equal(getLevelStatus(reloaded, 2).isLocked, true);
});

test('locked levels cannot be selected', () => {
  const save = validateSave({ ...DEFAULT_SAVE, currentLevelIndex: 0, highestUnlockedLevelIndex: 0 });
  assert.equal(canSelectLevel(save, 0), true);
  assert.equal(canSelectLevel(save, 1), false);
  assert.equal(canSelectLevel(save, 19), false);

  const blocked = selectLevel(save, 5);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.saveData.currentLevelIndex, 0);
});

test('completed levels can be replayed without losing highest unlocked level', () => {
  let save = validateSave({ ...DEFAULT_SAVE });
  save = completeLevel(save, 0).saveData;
  save = completeLevel(save, 1).saveData;
  assert.equal(save.highestUnlockedLevelIndex, 2);

  const replay = selectLevel(save, 0);
  assert.equal(replay.allowed, true);
  assert.equal(replay.saveData.currentLevelIndex, 0);
  assert.equal(replay.saveData.highestUnlockedLevelIndex, 2);
});

test('existing v1 saves migrate cleanly without resetting progress when levels expand', () => {
  const store = mockLocalStorage();
  // Simulate old v1 save where player had beaten all 5 original levels
  store.set(
    'sandloop_save_v1',
    JSON.stringify({
      version: 1,
      coins: 1250,
      hearts: 4,
      currentLevelIndex: 4,
      completedLevels: [1, 2, 3, 4, 5],
      starsByLevel: { 1: 3, 2: 3, 3: 2, 4: 3, 5: 3 },
      soundEnabled: false,
    }),
  );

  const migrated = loadSave();
  assert.equal(migrated.version, 2);
  assert.equal(migrated.coins, 1250);
  assert.equal(migrated.hearts, 4);
  assert.deepEqual(migrated.completedLevels, [1, 2, 3, 4, 5]);
  assert.equal(migrated.highestUnlockedLevelIndex, 5); // Level 6 unlocked!
  assert.equal(canSelectLevel(migrated, 5), true);
  assert.equal(canSelectLevel(migrated, 6), false);
});

test('adding Level 21 requires no progression or save code changes', () => {
  const extendedLevels = [
    ...LEVELS,
    {
      id: LEVELS.length + 1,
      name: 'Future Galaxy',
      cols: 82,
      rows: 82,
      beltCapacity: 5,
      bucketCapacity: 500,
      palette: ['violet', 'sky', 'gold'],
      pattern: 'star',
    },
  ];

  // Player who had completed all 20 levels
  let save = validateSave(
    {
      currentLevelIndex: LEVELS.length - 1,
      highestUnlockedLevelIndex: LEVELS.length - 1,
      completedLevels: LEVELS.map((l) => l.id),
    },
    extendedLevels,
  );

  assert.equal(areAllLevelsCompleted(save, extendedLevels), false);
  const nextIdx = LEVELS.length;
  const res = completeLevel(save, nextIdx - 1, {}, extendedLevels);
  assert.equal(res.hasNextLevel, true);
  assert.equal(res.nextLevelIndex, nextIdx);
  assert.equal(canSelectLevel(res.saveData, nextIdx, extendedLevels), true);

  const finalRes = completeLevel(res.saveData, nextIdx, {}, extendedLevels);
  assert.equal(finalRes.hasNextLevel, false);
  assert.equal(finalRes.allLevelsCompleted, true);
});

test('final level completion prevents progression past final level and VictoryScreen reflects completion', () => {
  const lastIdx = LEVELS.length - 1;
  let save = validateSave({
    currentLevelIndex: lastIdx,
    highestUnlockedLevelIndex: lastIdx,
    completedLevels: LEVELS.slice(0, lastIdx).map((l) => l.id),
  });

  const finalRes = completeLevel(save, lastIdx);
  assert.equal(finalRes.completedLevelId, LEVELS[lastIdx].id);
  assert.equal(finalRes.hasNextLevel, false);
  assert.equal(finalRes.nextLevelIndex, lastIdx);
  assert.equal(finalRes.allLevelsCompleted, true);
  assert.equal(areAllLevelsCompleted(finalRes.saveData), true);

  let levelSelectionOpened = false;
  const screen = new VictoryScreen({
    levelNumber: finalRes.completedLevelId,
    coins: finalRes.saveData.coins,
    rewardCoins: 50,
    hasNextLevel: finalRes.hasNextLevel,
    allLevelsCompleted: finalRes.allLevelsCompleted,
    onNextLevel: () => {
      throw new Error('onNextLevel should not be called on final level');
    },
    onReplay: () => {},
    onHome: () => {
      levelSelectionOpened = true;
    },
    onSettings: () => {},
  });
  screen.buildUI(540, 960);

  assert.equal(screen.allLevelsCompleted, true);
  assert.equal(screen.hasNextLevel, false);
  assert.ok(screen.nextBtn, 'Primary CTA button should exist');
  // Trigger primary CTA (Level Selection)
  screen.nextBtn.emit('pointerdown', {});
  screen.nextBtn.emit('pointerup', {});
  assert.equal(levelSelectionOpened, true);
});

test('LevelProgressionMapScreen animates cleanly, blocks locked clicks, and launches unlocked levels', () => {
  const prevDocument = globalThis.document;
  globalThis.document = {
    createElement: () => ({
      width: 256,
      height: 256,
      getContext: () => ({
        createLinearGradient: () => ({ addColorStop: () => {} }),
        fillRect: () => {},
        fillStyle: '',
      }),
    }),
  };

  try {
    const save = validateSave({
      currentLevelIndex: 1,
      highestUnlockedLevelIndex: 1,
      completedLevels: [1],
      starsByLevel: { 1: 3 },
    });

    const selected = [];
    const mapScreen = new LevelProgressionMapScreen({
      saveData: save,
      onSelectLevel: (idx) => selected.push(idx),
      onBack: () => {},
    });

    for (let i = 0; i < 30; i++) {
      mapScreen.update(0.02);
    }
    assert.equal(mapScreen.nodeEntries.length, LEVELS.length);

    // Clicking locked node (index 5) triggers shake but never selects
    const lockedEntry = mapScreen.nodeEntries[5];
    lockedEntry.node.emit('pointerdown', { global: { y: 100 } });
    lockedEntry.node.emit('pointerup', { global: { y: 100 } });
    assert.ok(lockedEntry.shakeTime > 0);
    assert.deepEqual(selected, []);

    // Clicking completed node (index 0) selects it
    const unlockedEntry = mapScreen.nodeEntries[0];
    unlockedEntry.node.emit('pointerdown', { global: { y: 100 } });
    unlockedEntry.node.emit('pointerup', { global: { y: 100 } });
    assert.deepEqual(selected, [0]);

    mapScreen.destroy({ children: true });
  } finally {
    globalThis.document = prevDocument;
  }
});
