import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  AUTHORED_GAMEPLAY_BLOCKERS,
  authoredBlockerSummary,
  requireAuthoredRuntimeParameter,
  resolveGameMode,
} from '../src/game/runtimeConfig.js';
import {
  getAuthoredDescriptor,
  getAuthoredLevelByIndex0,
  getAuthoredLevelDescriptors,
  getAuthoredLevelFull,
  initAuthoredCampaign,
  isAuthoredCampaignReady,
} from '../src/game/authoredCampaign.js';
import { SandSimulation } from '../src/game/sandSim.js';
import { validateSave, loadSave, saveState } from '../src/game/saveSystem.js';
import { selectLevel, completeLevel, canSelectLevel } from '../src/game/progression.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const runtimeData = JSON.parse(
  fs.readFileSync(path.join(root, 'src', 'data', 'original', 'control-20261117.json'), 'utf8'),
);
initAuthoredCampaign(runtimeData);
const descriptors = getAuthoredLevelDescriptors();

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

test('campaign integration: 1740 descriptors, position id + GUID stored separately', () => {
  assert.equal(isAuthoredCampaignReady(), true);
  assert.equal(descriptors.length, 1740);
  descriptors.forEach((d, i) => {
    assert.equal(d.id, i + 1);
    assert.equal(d.campaignIndex, i + 1);
    assert.equal(typeof d.guid, 'string');
    assert.ok(d.guid.length > 0);
    assert.equal(d.isAuthored, true);
    assert.equal(d.cols, 32);
    assert.equal(d.rows, 32);
    // No invented production runtime parameters on descriptors.
    assert.ok(!('beltCapacity' in d), `descriptor ${d.id} must not carry beltCapacity`);
    assert.ok(!('bucketCapacity' in d), `descriptor ${d.id} must not carry bucketCapacity`);
    assert.ok(!('pattern' in d), 'authored descriptors must not be procedural patterns');
  });
});

test('campaign integration: repeated GUIDs keep separate positions (53 vs 1485)', () => {
  const report = runtimeData.report;
  const repeat = report.repeatedGuids.find((r) => r.positions.includes(53));
  assert.ok(repeat, 'expected a repeated GUID covering position 53');
  const [p1, p2] = repeat.positions;
  const a = getAuthoredDescriptor(p1 - 1);
  const b = getAuthoredDescriptor(p2 - 1);
  assert.equal(a.guid, repeat.guid);
  assert.equal(b.guid, repeat.guid);
  assert.notEqual(a.campaignIndex, b.campaignIndex);
  assert.notEqual(a.id, b.id);
});

test('campaign integration: several board dimensions load as full levels', () => {
  const dims = new Set(descriptors.map((d) => `${d.gridSize.x}x${d.gridSize.y}`));
  assert.ok(dims.has('5x4') && dims.has('8x8') && dims.has('4x4') && dims.has('6x7'));
  for (const pos of [1, 248, 999, 1485, 1740]) {
    const full = getAuthoredLevelFull(pos);
    assert.equal(full.campaignIndex, pos);
    assert.equal(full.bucketBoard.cells.length, full.bucketBoard.width * full.bucketBoard.height);
    assert.equal(full.customGrid.length, 1024);
  }
  // Find an 8x8 and a 4x4 position and load both fully.
  const p8 = descriptors.find((d) => d.gridSize.x === 8).campaignIndex;
  const p4 = descriptors.find((d) => d.gridSize.x === 4).campaignIndex;
  assert.equal(getAuthoredLevelFull(p8).bucketBoard.width, 8);
  assert.equal(getAuthoredLevelFull(p4).bucketBoard.width, 4);
});

test('authored sim: L1 sand grid matches source chunks exactly, no procedural pattern', () => {
  const source = runtimeData.levels[0];
  assert.equal(source.provenance.campaignIndex, 1);
  const full = getAuthoredLevelByIndex0(0);
  assert.deepEqual(
    full.customGrid,
    source.chunks.map((i) => `c${i}`),
  );
  const sim = new SandSimulation(full);
  assert.equal(sim.cols, 32);
  assert.equal(sim.rows, 32);
  assert.equal(sim.totalGrains, 1024);
  assert.deepEqual(sim.grid, full.customGrid);
  assert.equal(sim.state, 'authored-preview');
  assert.equal(sim.beltCapacity, null);
});

test('authored sim: tray is the authored bucket board (directions/flags/types preserved)', () => {
  const full = getAuthoredLevelFull(1);
  const sim = new SandSimulation(full);
  const expected = full.bucketBoard.cells.filter((c) => c.value >= 0);
  assert.equal(sim.tray.length, expected.length);
  sim.tray.forEach((bucket, i) => {
    const cell = expected[i];
    assert.equal(bucket.value, cell.value);
    assert.equal(bucket.direction, cell.direction);
    assert.equal(bucket.cellType, cell.type);
    assert.deepEqual(bucket.flags, {
      isLock: cell.isLock, isSticky: cell.isSticky, isDouble: cell.isDouble,
      isSwitch: cell.isSwitch, isMix: cell.isMix, bagState: cell.bagState, note: cell.note,
    });
    assert.equal(bucket.capacity, null);
    assert.equal(bucket.eligible, false);
  });
  // Board positions preserved.
  for (const bucket of sim.tray) {
    assert.equal(bucket.boardX, bucket.cellIndex % full.bucketBoard.width);
    assert.equal(bucket.boardY, Math.floor(bucket.cellIndex / full.bucketBoard.width));
  }
});

test('authored sim: collection is blocked (no invented slots/capacity/rules), never won/lost', () => {
  const sim = new SandSimulation(getAuthoredLevelFull(1));
  assert.equal(sim.sendBucketToBelt(0), false);
  assert.equal(sim.belt.length, 0);
  for (let i = 0; i < 120; i++) sim.step(1 / 30, 2);
  assert.equal(sim.state, 'authored-preview');
  assert.equal(sim.drainedTotal, 0);
  assert.equal(sim.belt.length, 0);
  // Grains are conserved by gravity-only stepping.
  assert.equal(sim.grid.filter(Boolean).length, 1024);
});

test('authored sim: L16 beltBucketData mechanic survives into the runtime descriptor', () => {
  const l16 = runtimeData.levels.find((l) => l.provenance.campaignIndex === 16);
  assert.ok(l16.mechanics.beltBucketData.length > 0);
  const full = getAuthoredLevelFull(16);
  assert.deepEqual(full.beltBucketData, l16.mechanics.beltBucketData);
  assert.deepEqual(full.authoredRef.mechanics, l16.mechanics);
});

test('runtime config: default mode is authored; legacy only via explicit opt-in', () => {
  assert.equal(resolveGameMode({ search: '', storage: null }), 'authored');
  assert.equal(resolveGameMode({ search: '?mode=authored', storage: null }), 'authored');
  assert.equal(resolveGameMode({ search: '?mode=legacy-dev', storage: null }), 'legacy-dev');
  assert.throws(() => resolveGameMode({ search: '?mode=banana', storage: null }), /Unknown game mode/);
  const fakeStorage = { getItem: (k) => (k === 'sandloop_mode' ? 'legacy-dev' : null) };
  assert.equal(resolveGameMode({ search: '', storage: fakeStorage }), 'legacy-dev');
});

test('runtime config: unknown parameters stay valueless and blockers are named', () => {
  for (const name of AUTHORED_GAMEPLAY_BLOCKERS) {
    assert.throws(() => requireAuthoredRuntimeParameter(name, {}), new RegExp(`"${name}" is unknown`));
    assert.throws(() => requireAuthoredRuntimeParameter(name, undefined), /is unknown/);
  }
  const summary = authoredBlockerSummary();
  assert.equal(summary.length, AUTHORED_GAMEPLAY_BLOCKERS.length);
  for (const entry of summary) {
    assert.equal(entry.status, 'unknown', entry.name);
    assert.equal(entry.value, null, entry.name);
  }
});

test('campaign loading fails loudly instead of falling back (out of range / bad position)', () => {
  assert.throws(() => getAuthoredLevelFull(0), /No authored level at campaign index 0/);
  assert.throws(() => getAuthoredLevelFull(1741), /No authored level at campaign index 1741/);
  assert.throws(() => getAuthoredDescriptor(1740), /No authored campaign level at index 1740/);
  assert.throws(() => getAuthoredLevelByIndex0(-1), /No authored level at campaign index 0/);
});

test('save compat: legacy v1/v2 save keeps coins/hearts/settings and migrates to authored v3', () => {
  const legacySave = {
    version: 1,
    coins: 1250,
    hearts: 4,
    lastHeartAt: 1700000000000,
    currentLevelIndex: 4,
    highestUnlockedLevelIndex: 5,
    completedLevels: [1, 2, 3, 4, 5],
    starsByLevel: { 1: 3, 2: 3, 3: 2, 4: 3, 5: 3 },
    soundEnabled: false,
    onboardingSeen: true,
  };
  const migrated = validateSave(legacySave, descriptors);
  assert.equal(migrated.version, 3);
  assert.equal(migrated.coins, 1250);
  assert.equal(migrated.hearts, 4);
  assert.equal(migrated.soundEnabled, false);
  assert.equal(migrated.onboardingSeen, true);
  assert.equal(migrated.campaignFunnel, 'Control-20261117');
  assert.equal(migrated.campaignIndex, 5);
  assert.equal(migrated.currentCampaignGuid, descriptors[4].guid);
  assert.deepEqual(migrated.authoredCompletedCampaignIndices, [1, 2, 3, 4, 5]);
  assert.deepEqual(migrated.authoredStarsByCampaignIndex, { 1: 3, 2: 3, 3: 2, 4: 3, 5: 3 });
  assert.equal(migrated.authoredHighestUnlockedCampaignIndex, 6);
});

test('save compat: legacy-shaped output is unchanged when validated against legacy levels', () => {
  // Regression guard for existing v2 expectations (see saveSystem tests):
  // authored fields appear only on the authored path.
  const out = validateSave({ coins: 10, currentLevelIndex: 0 }, [
    { id: 1, isAuthored: false },
    { id: 2, isAuthored: false },
  ]);
  assert.equal(out.version, 2);
  assert.ok(!('campaignIndex' in out));
  assert.ok(!('currentCampaignGuid' in out));
});

test('save compat: authored save round-trips through localStorage and reload keeps position+GUID', () => {
  mockLocalStorage();
  const save = validateSave(
    {
      coins: 777,
      hearts: 3,
      currentLevelIndex: 52,
      highestUnlockedLevelIndex: 52,
      completedLevels: [53],
      starsByLevel: { 53: 2 },
      soundEnabled: true,
      onboardingSeen: true,
    },
    descriptors,
  );
  saveState(save, descriptors);
  const reloaded = loadSave(descriptors);
  assert.equal(reloaded.coins, 777);
  assert.equal(reloaded.hearts, 3);
  assert.equal(reloaded.campaignIndex, 53);
  assert.equal(reloaded.currentCampaignGuid, descriptors[52].guid);
  assert.deepEqual(reloaded.authoredCompletedCampaignIndices, [53]);

  // Same GUID at a later repeated position is a different save position.
  const repeat = runtimeData.report.repeatedGuids.find((r) => r.positions.includes(53));
  const laterPos = repeat.positions.find((p) => p !== 53);
  const unlockedSave = { ...reloaded, highestUnlockedLevelIndex: 1739 };
  assert.equal(canSelectLevel(unlockedSave, laterPos - 1, descriptors), true);
  const selected = selectLevel(unlockedSave, laterPos - 1, descriptors);
  assert.equal(selected.allowed, true);
  assert.equal(selected.saveData.campaignIndex, laterPos);
  assert.equal(selected.saveData.currentCampaignGuid, repeat.guid); // same GUID…
  assert.equal(selected.saveData.currentLevelIndex, laterPos - 1); // …different position

  const completed = completeLevel(selected.saveData, laterPos - 1, { stars: 3 }, descriptors);
  assert.ok(completed.saveData.authoredCompletedCampaignIndices.includes(laterPos));
  assert.ok(completed.saveData.authoredCompletedCampaignIndices.includes(53));
});

test('production authored path contains no test-only invented capacities (4 slots / 200)', () => {
  for (const rel of [
    'src/game/authoredCampaign.js',
    'src/game/runtimeConfig.js',
    'src/game/sandSim.js',
    'src/main.js',
  ]) {
    const text = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.ok(!/beltCapacity\s*[:=]\s*4\b/.test(text), `${rel} must not hardcode a 4-slot belt`);
    assert.ok(!/bucketCapacity\s*[:=]\s*200\b/.test(text), `${rel} must not hardcode bucket capacity 200`);
    assert.ok(!/conveyorSlotCount\s*[:=]\s*4\b/.test(text), `${rel} must not hardcode conveyorSlotCount 4`);
  }
});

test('normal campaign path cannot silently fall back to procedural levels (source guard)', () => {
  const main = fs.readFileSync(path.join(root, 'src', 'main.js'), 'utf8');
  // Authored boot failure is loud, and loadLevel requires authored data in authored mode.
  assert.ok(main.includes('refusing procedural fallback') || main.includes('No procedural fallback'));
  assert.ok(main.includes('getAuthoredLevelByIndex0'));
  const authored = fs.readFileSync(path.join(root, 'src', 'game', 'authoredCampaign.js'), 'utf8');
  assert.ok(!authored.includes("from './levels.js'"), 'authored loader must not import legacy LEVELS');
  assert.ok(!authored.includes('pattern'), 'authored loader must not use procedural patterns');
});
