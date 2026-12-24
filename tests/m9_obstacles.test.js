import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  arrangeTrayForLevel,
  createArrangedAuthoredSimulation,
  TRAY_COLS,
  TRAY_ROWS,
  verifyTraySolvable,
} from '../src/game/trayArranger.js';
import { AuthoredSandSimulation } from '../src/game/authoredSandSim.js';
import { getAuthoredLevelByIndex0, initAuthoredCampaign } from '../src/game/authoredCampaign.js';
import { createSoundFx } from '../src/game/soundFx.js';
import { StudioEditorState } from '../src/studio/editorState.js';
import { exportLevelJSON, importLevelJSON } from '../src/game/levelRegistry.js';

function makeLayeredSand(cols = 16, rows = 16) {
  const grid = new Array(cols * rows).fill(null);
  for (let y = 0; y < rows; y += 1) {
    const cid = y < rows / 2 ? 'c1' : 'c0';
    for (let x = 0; x < cols; x += 1) {
      grid[y * cols + x] = cid;
    }
  }
  return grid;
}

function makeMysteryLevelDescriptor() {
  const cols = 8;
  const rows = 8;
  const customGrid = new Array(cols * rows).fill('c0');
  for (let y = 0; y < rows / 2; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      customGrid[y * cols + x] = 'c1';
    }
  }
  // 5x4 trayGrid: row 0 fully occupied (5 buckets) sealing row 1 mystery buckets
  const cells = new Array(TRAY_COLS * TRAY_ROWS).fill(null).map(() => ({ type: 0, value: 0, direction: 1 }));
  for (let x = 0; x < TRAY_COLS; x += 1) {
    cells[x] = { type: 1, value: 1, colorId: 'c1', direction: 1 };
  }
  // Row 1 mystery buckets sealed behind row 0
  cells[1 * TRAY_COLS + 0] = { type: 1, value: 0, colorId: 'c0', direction: 1, mystery: true };
  cells[1 * TRAY_COLS + 2] = { type: 1, value: 0, colorId: 'c0', direction: 1, mystery: true };
  // Row 2 deep mystery bucket sealed behind row 1
  cells[2 * TRAY_COLS + 0] = { type: 1, value: 1, colorId: 'c1', direction: 1, mystery: true };

  return {
    id: 901,
    cols,
    rows,
    customGrid,
    bucketBoard: {
      width: TRAY_COLS,
      height: TRAY_ROWS,
      cells,
    },
  };
}

test('M9-MYSTERY-01: arrangeTrayForLevel auto-marks 2-4 buried buckets in rows 1-3 starting on level >= 7 and never row 0', () => {
  const cols = 16;
  const rows = 16;
  const sandGrid = makeLayeredSand(cols, rows);
  const buckets = [
    ...Array.from({ length: 4 }, (_, i) => ({ colorId: 'c0', value: 0, capacity: 64, id: `a${i}` })),
    ...Array.from({ length: 4 }, (_, i) => ({ colorId: 'c1', value: 1, capacity: 64, id: `b${i}` })),
  ];

  for (const lv of [1, 6]) {
    const res = arrangeTrayForLevel({ sandGrid, cols, rows, buckets, levelNumber: lv });
    const mysteryCells = res.trayGrid.filter((c) => c?.type === 1 && c.mystery === true);
    assert.equal(mysteryCells.length, 0, `Level ${lv} should not have auto-mystery buckets`);
  }

  for (const lv of [7, 10, 16]) {
    const res = arrangeTrayForLevel({ sandGrid, cols, rows, buckets, levelNumber: lv });
    const mysteryCells = res.trayGrid.filter((c) => c?.type === 1 && c.mystery === true);
    assert.ok(
      mysteryCells.length >= 2 && mysteryCells.length <= 4,
      `Level ${lv} should mark 2-4 mystery buckets, got ${mysteryCells.length}`,
    );
    for (const mc of mysteryCells) {
      assert.ok(mc.boardY >= 1 && mc.boardY <= 3, `Mystery bucket must be in rows 1-3, got row ${mc.boardY}`);
    }
    const row0Mystery = res.trayGrid.slice(0, TRAY_COLS).filter((c) => c?.mystery === true);
    assert.equal(row0Mystery.length, 0, `Level ${lv} must never mark row 0 buckets as mystery`);
  }
});

test('M9-MYSTERY-02: mystery buckets stay hidden while sealed and reveal when blocking row-0 bucket is dispatched', () => {
  const desc = makeMysteryLevelDescriptor();
  const sim = new AuthoredSandSimulation(desc, { allowZeroSuctionDefault: true });

  // Locate row 0 blocker at (0,0) and sealed mystery at (0,1) and (2,1) and (0,2)
  const row0Idx = sim.tray.findIndex((b) => b && b.boardX === 0 && b.boardY === 0);
  const mystery01Idx = sim.tray.findIndex((b) => b && b.boardX === 0 && b.boardY === 1);
  const mystery21Idx = sim.tray.findIndex((b) => b && b.boardX === 2 && b.boardY === 1);
  const mystery02Idx = sim.tray.findIndex((b) => b && b.boardX === 0 && b.boardY === 2);

  assert.notEqual(row0Idx, -1);
  assert.notEqual(mystery01Idx, -1);
  assert.notEqual(mystery21Idx, -1);
  assert.notEqual(mystery02Idx, -1);

  assert.equal(sim.tray[mystery01Idx].mystery, true);
  assert.equal(sim.tray[mystery21Idx].mystery, true);
  assert.equal(sim.tray[mystery02Idx].mystery, true);

  // Tapping sealed mystery bucket fails and does not reveal it
  const blockedTap = sim.sendBucketToBelt(mystery01Idx);
  assert.equal(blockedTap, false);
  assert.equal(sim.lastBlockedTap?.reason, 'not eligible');
  assert.equal(sim.tray[mystery01Idx].mystery, true);

  // Dispatching blocking row-0 bucket at (0,0) opens BFS path to (0,1), revealing it!
  assert.equal(sim.sendBucketToBelt(row0Idx), true);
  assert.equal(sim.tray[mystery01Idx].mystery, false, 'Bucket at (0,1) should reveal once (0,0) clears');
  assert.equal(sim.tray[mystery21Idx].mystery, true, 'Bucket at (2,1) is still sealed behind (2,0)');
  assert.equal(sim.tray[mystery02Idx].mystery, true, 'Bucket at (0,2) is still sealed behind (0,1)');

  // Dispatching newly revealed (0,1) opens path to (0,2), revealing it too!
  assert.equal(sim.sendBucketToBelt(mystery01Idx), true);
  assert.equal(sim.tray[mystery02Idx].mystery, false, 'Bucket at (0,2) should reveal once (0,1) clears');
});

test('M9-MYSTERY-03: Magnet reveals and pulls a sealed mystery bucket cleanly', () => {
  const desc = makeMysteryLevelDescriptor();
  const sim = new AuthoredSandSimulation(desc, { allowZeroSuctionDefault: true });

  const mystery21Idx = sim.tray.findIndex((b) => b && b.boardX === 2 && b.boardY === 1);
  assert.notEqual(mystery21Idx, -1);
  const targetBucket = sim.tray[mystery21Idx];
  assert.equal(targetBucket.mystery, true);

  const pulled = sim.sendBucketViaMagnet(mystery21Idx);
  assert.equal(pulled, true);
  assert.equal(sim.tray[mystery21Idx], null);

  const seated = sim.belt.find((s) => s && s.bucket && s.bucket.cellIndex === targetBucket.cellIndex);
  assert.ok(seated, 'Magnet-pulled mystery bucket should be seated on the belt');
  assert.equal(seated.bucket.mystery, false, 'Magnet-pulled bucket must have mystery flipped to false');
  assert.equal(seated.bucket.colorId, 'c0');
});

test('M9-MYSTERY-04: Studio toggleTrayMystery persists through export/import and createArrangedAuthoredSimulation', () => {
  const cols = 8;
  const rows = 8;
  const customGrid = new Array(cols * rows).fill('c0');
  const editor = new StudioEditorState({
    name: 'Mystery Studio Test',
    cols,
    rows,
    palette: ['c0', 'c1'],
    customGrid,
    beltCapacity: 5,
    bucketCapacity: 64,
    trolleyPlan: [
      { id: 't0', colorId: 'c0', capacity: 32 },
      { id: 't1', colorId: 'c1', capacity: 32 },
    ],
  });

  editor.ensureTrayArrangement(1);
  const bucketIdx = editor.level.trayArrangement.trayGrid.findIndex((c) => c?.type === 1);
  assert.notEqual(bucketIdx, -1);

  assert.equal(editor.toggleTrayMystery(bucketIdx, 1), true);
  assert.equal(editor.level.trayArrangement.trayGrid[bucketIdx].mystery, true);

  const json = exportLevelJSON(editor.level);
  const reimported = importLevelJSON(json);
  assert.equal(reimported.trayArrangement.trayGrid[bucketIdx].mystery, true);

  const sim = createArrangedAuthoredSimulation(reimported, {
    allowZeroSuctionDefault: true,
    liveCellularMode: true,
  });
  const simBucket = sim.tray.find((b) => b && b.cellIndex === bucketIdx);
  assert.ok(simBucket);
  assert.equal(simBucket.mystery, true);

  // Sound FX safe no-op in Node
  const sfx = createSoundFx();
  assert.doesNotThrow(() => sfx.playMysteryRevealChime());
});

test('M9-ICE-01: frozen row-0 bucket blocks dispatch until adjacent buckets crack its iceLayers 2 -> 1 -> 0', () => {
  const cols = 8;
  const rows = 8;
  const customGrid = new Array(cols * rows).fill('c0');
  const cells = new Array(TRAY_COLS * TRAY_ROWS).fill(null).map(() => ({ type: 0, value: 0, direction: 1 }));
  // Row 0: (0,0) normal, (1,0) frozen with iceLayers: 2, (2,0) normal
  cells[0] = { type: 1, value: 0, colorId: 'c0', direction: 1 };
  cells[1] = { type: 1, value: 0, colorId: 'c0', direction: 1, iceLayers: 2 };
  cells[2] = { type: 1, value: 0, colorId: 'c0', direction: 1 };

  const sim = new AuthoredSandSimulation(
    { id: 902, cols, rows, customGrid, bucketBoard: { width: TRAY_COLS, height: TRAY_ROWS, cells } },
    { allowZeroSuctionDefault: true },
  );

  const b0 = sim.tray.findIndex((b) => b && b.boardX === 0 && b.boardY === 0);
  const b1 = sim.tray.findIndex((b) => b && b.boardX === 1 && b.boardY === 0);
  const b2 = sim.tray.findIndex((b) => b && b.boardX === 2 && b.boardY === 0);

  assert.equal(sim.tray[b1].iceLayers, 2);

  // Tapping frozen row-0 bucket directly fails with reason 'frozen'
  assert.equal(sim.sendBucketToBelt(b1), false);
  assert.equal(sim.lastBlockedTap?.reason, 'frozen');
  assert.equal(sim.tray[b1].iceLayers, 2);

  // Dispatching left neighbor (0,0) cracks iceLayers 2 -> 1
  assert.equal(sim.sendBucketToBelt(b0), true);
  assert.equal(sim.tray[b1].iceLayers, 1);
  assert.equal(sim.lastIceCracks.length, 1);
  assert.equal(sim.lastIceCracks[0].remainingLayers, 1);

  // Still frozen at 1 layer -> blocked
  assert.equal(sim.sendBucketToBelt(b1), false);
  assert.equal(sim.lastBlockedTap?.reason, 'frozen');

  // Dispatching right neighbor (2,0) cracks iceLayers 1 -> 0
  assert.equal(sim.sendBucketToBelt(b2), true);
  assert.equal(sim.tray[b1].iceLayers, 0);
  assert.equal(sim.lastIceCracks.length, 1);
  assert.equal(sim.lastIceCracks[0].remainingLayers, 0);

  // Now iceLayers === 0, so (1,0) dispatches cleanly!
  assert.equal(sim.sendBucketToBelt(b1), true);
  assert.equal(sim.tray[b1], null);
});

test('M9-ICE-02: Magnet immediately shatters iceLayers and pulls frozen bucket onto the belt', () => {
  const cols = 8;
  const rows = 8;
  const customGrid = new Array(cols * rows).fill('c0');
  const cells = new Array(TRAY_COLS * TRAY_ROWS).fill(null).map(() => ({ type: 0, value: 0, direction: 1 }));
  cells[0] = { type: 1, value: 0, colorId: 'c0', direction: 1, iceLayers: 2 };

  const sim = new AuthoredSandSimulation(
    { id: 903, cols, rows, customGrid, bucketBoard: { width: TRAY_COLS, height: TRAY_ROWS, cells } },
    { allowZeroSuctionDefault: true },
  );

  const target = sim.tray[0];
  assert.equal(target.iceLayers, 2);
  assert.equal(sim.sendBucketViaMagnet(0), true);
  assert.equal(sim.tray[0], null);
  const seated = sim.belt.find((s) => s && s.bucket && s.bucket.cellIndex === target.cellIndex);
  assert.ok(seated);
  assert.equal(seated.bucket.iceLayers, 0);
});

test('M9-ICE-03: arrangeTrayForLevel auto-places 1-3 ice buckets on level >= 10 with guaranteed solvability', () => {
  const cols = 16;
  const rows = 16;
  const sandGrid = makeLayeredSand(cols, rows);
  const buckets = [
    ...Array.from({ length: 4 }, (_, i) => ({ colorId: 'c0', value: 0, capacity: 64, id: `a${i}` })),
    ...Array.from({ length: 4 }, (_, i) => ({ colorId: 'c1', value: 1, capacity: 64, id: `b${i}` })),
  ];

  const lv9 = arrangeTrayForLevel({ sandGrid, cols, rows, buckets, levelNumber: 9 });
  assert.equal(lv9.trayGrid.filter((c) => (c?.iceLayers || 0) > 0).length, 0);

  for (const lv of [10, 13, 15]) {
    const res = arrangeTrayForLevel({ sandGrid, cols, rows, buckets, levelNumber: lv });
    const frozen = res.trayGrid.filter((c) => c?.type === 1 && (c.iceLayers || 0) > 0);
    assert.ok(frozen.length >= 1 && frozen.length <= 3, `Level ${lv} should have 1-3 frozen buckets, got ${frozen.length}`);
    for (const fc of frozen) {
      if (lv <= 13) {
        assert.equal(fc.iceLayers, 1, `Level ${lv} should use 1 ice layer`);
      } else {
        assert.ok(fc.iceLayers === 1 || fc.iceLayers === 2);
      }
    }
    const row0Free = res.trayGrid.slice(0, TRAY_COLS).filter((c) => c?.type === 1 && (c.iceLayers || 0) === 0);
    assert.ok(row0Free.length >= 1, `Level ${lv} must keep at least 1 un-frozen row-0 gatekeeper`);
    assert.equal(res.solvable, true, `Level ${lv} must remain solvable with ice`);
  }

  // verifyTraySolvable catches a tray where all row-0 buckets are frozen
  const deadTray = new Array(TRAY_COLS * TRAY_ROWS).fill(null).map(() => ({ type: 0 }));
  deadTray[0] = { type: 1, colorId: 'c0', capacity: 80, iceLayers: 1 };
  const deadCheck = verifyTraySolvable(sandGrid, deadTray, 5, { cols, rows });
  assert.equal(deadCheck.solvable, false);
});

test('M9-ICE-04: Studio cycleTrayIce cycles 0->1->2->0 and persists through export/import', () => {
  const cols = 8;
  const rows = 8;
  const customGrid = new Array(cols * rows).fill('c0');
  const editor = new StudioEditorState({
    name: 'Ice Studio Test',
    cols,
    rows,
    palette: ['c0', 'c1'],
    customGrid,
    beltCapacity: 5,
    bucketCapacity: 64,
    trolleyPlan: [
      { id: 't0', colorId: 'c0', capacity: 32 },
      { id: 't1', colorId: 'c1', capacity: 32 },
    ],
  });

  editor.ensureTrayArrangement(1);
  const bucketIdx = editor.level.trayArrangement.trayGrid.findIndex((c) => c?.type === 1);
  assert.notEqual(bucketIdx, -1);

  assert.equal(editor.cycleTrayIce(bucketIdx, 1), true);
  assert.equal(editor.level.trayArrangement.trayGrid[bucketIdx].iceLayers, 1);

  assert.equal(editor.cycleTrayIce(bucketIdx, 1), true);
  assert.equal(editor.level.trayArrangement.trayGrid[bucketIdx].iceLayers, 2);

  const json = exportLevelJSON(editor.level);
  const reimported = importLevelJSON(json);
  assert.equal(reimported.trayArrangement.trayGrid[bucketIdx].iceLayers, 2);

  const sim = createArrangedAuthoredSimulation(reimported, {
    allowZeroSuctionDefault: true,
    liveCellularMode: true,
  });
  const simBucket = sim.tray.find((b) => b && b.cellIndex === bucketIdx);
  assert.ok(simBucket);
  assert.equal(simBucket.iceLayers, 2);

  assert.equal(editor.cycleTrayIce(bucketIdx, 1), true);
  assert.equal(editor.level.trayArrangement.trayGrid[bucketIdx].iceLayers, 0);

  const sfx = createSoundFx();
  assert.doesNotThrow(() => sfx.playIceShatter());
});

test('M9-KEY-01: sealed sand inside locked pictureLock stays suspended and undrainable until hasKey bucket unlocks it', () => {
  const cols = 8;
  const rows = 8;
  // Top half (rows 0..3) has c0 sand inside a 4x4 pictureLock at (2, 0, 4, 4); bottom half empty!
  const customGrid = new Array(cols * rows).fill(null);
  for (let y = 0; y < 4; y += 1) {
    for (let x = 2; x < 6; x += 1) {
      customGrid[y * cols + x] = 'c0';
    }
  }
  const cells = new Array(TRAY_COLS * TRAY_ROWS).fill(null).map(() => ({ type: 0, value: 0, direction: 1 }));
  cells[0] = { type: 1, value: 0, colorId: 'c0', direction: 1, hasKey: true };

  const sim = new AuthoredSandSimulation(
    {
      id: 904,
      cols,
      rows,
      customGrid,
      pictureLocks: [{ id: 'lock-0', x: 2, y: 0, width: 4, height: 4, unlocked: false }],
      bucketBoard: { width: TRAY_COLS, height: TRAY_ROWS, cells },
    },
    { allowZeroSuctionDefault: true, liveCellularMode: true },
  );

  // During init settling, locked sand must NOT fall into rows 4..7
  let bottomGrains = 0;
  for (let y = 4; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      if (sim.caGrid[y * cols + x] !== 0) bottomGrains += 1;
    }
  }
  assert.equal(bottomGrains, 0, 'Locked sand must not fall below lock rectangle');
  assert.equal(sim.pictureLocks[0].unlocked, false);

  // Step simulation: sand remains suspended inside lock
  sim.step(16, 2);
  for (let y = 4; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      assert.equal(sim.caGrid[y * cols + x], 0, 'Locked sand must remain suspended while locked');
    }
  }

  // Dispatch the key bucket -> unlocks pictureLock and collapses sand downward!
  assert.equal(sim.tray[0].hasKey, true);
  assert.equal(sim.sendBucketToBelt(0), true);
  assert.equal(sim.belt[0].bucket.hasKey, false);
  assert.equal(sim.pictureLocks[0].unlocked, true);
  assert.equal(sim.lastUnlockedPictureLocks.length, 1);

  let collapsedBottomGrains = 0;
  for (let y = 4; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      if (sim.caGrid[y * cols + x] !== 0) collapsedBottomGrains += 1;
    }
  }
  assert.ok(collapsedBottomGrains > 0, 'Unlocked sand must collapse downward immediately');
});

test('M9-KEY-02: arrangeTrayForLevel auto-places 1-2 pictureLocks and reachable hasKey buckets on level >= 13', () => {
  const cols = 16;
  const rows = 16;
  const sandGrid = makeLayeredSand(cols, rows);
  const buckets = [
    ...Array.from({ length: 4 }, (_, i) => ({ colorId: 'c0', value: 0, capacity: 64, id: `a${i}` })),
    ...Array.from({ length: 4 }, (_, i) => ({ colorId: 'c1', value: 1, capacity: 64, id: `b${i}` })),
  ];

  const lv12 = arrangeTrayForLevel({ sandGrid, cols, rows, buckets, levelNumber: 12 });
  assert.equal(lv12.pictureLocks.length, 0);
  assert.equal(lv12.trayGrid.filter((c) => c?.hasKey).length, 0);

  for (const lv of [13, 16]) {
    const res = arrangeTrayForLevel({ sandGrid, cols, rows, buckets, levelNumber: lv });
    assert.ok(res.pictureLocks.length >= 1 && res.pictureLocks.length <= 2, `Level ${lv} should generate 1-2 pictureLocks`);
    const keyBuckets = res.trayGrid.filter((c) => c?.type === 1 && c.hasKey === true);
    assert.equal(keyBuckets.length, res.pictureLocks.length);
    const row0ReachableKey = res.trayGrid
      .slice(0, TRAY_COLS)
      .some((c) => c?.type === 1 && c.hasKey === true && (c.iceLayers || 0) === 0);
    assert.equal(row0ReachableKey, true, `Level ${lv} must have at least 1 un-frozen row-0 key bucket`);
  }
});

test('M9-KEY-03: Studio toggleTrayKey & togglePictureLockAt persist through export/import and createArrangedAuthoredSimulation', () => {
  const cols = 32;
  const rows = 32;
  const customGrid = new Array(cols * rows).fill('c0');
  const editor = new StudioEditorState({
    name: 'Key Lock Studio Test',
    cols,
    rows,
    palette: ['c0', 'c1'],
    customGrid,
    beltCapacity: 5,
    bucketCapacity: 512,
    trolleyPlan: [
      { id: 't0', colorId: 'c0', capacity: 256 },
      { id: 't1', colorId: 'c1', capacity: 256 },
    ],
  });

  editor.ensureTrayArrangement(1);
  const bucketIdx = editor.level.trayArrangement.trayGrid.findIndex((c) => c?.type === 1);
  assert.notEqual(bucketIdx, -1);

  assert.equal(editor.toggleTrayKey(bucketIdx, 1), true);
  assert.equal(editor.level.trayArrangement.trayGrid[bucketIdx].hasKey, true);

  assert.equal(editor.togglePictureLockAt(16, 12, 16, 16), true);
  assert.equal(editor.level.pictureLocks.length, 1);

  const json = exportLevelJSON(editor.level);
  const reimported = importLevelJSON(json);
  assert.equal(reimported.trayArrangement.trayGrid[bucketIdx].hasKey, true);
  assert.equal(reimported.pictureLocks.length, 1);

  const sim = createArrangedAuthoredSimulation(reimported, {
    allowZeroSuctionDefault: true,
    liveCellularMode: true,
  });
  const simBucket = sim.tray.find((b) => b && b.cellIndex === bucketIdx);
  assert.ok(simBucket);
  assert.equal(simBucket.hasKey, true);
  assert.equal(sim.pictureLocks.length, 1);
  assert.equal(sim.pictureLocks[0].unlocked, false);

  const sfx = createSoundFx();
  assert.doesNotThrow(() => sfx.playLockUnlock());
});

test('M9-LINK-01: linked bucket pair requires 2 open belt slots and dispatches both together', () => {
  const cols = 8;
  const rows = 8;
  const customGrid = new Array(cols * rows).fill('c0');
  const cells = new Array(TRAY_COLS * TRAY_ROWS).fill(null).map(() => ({ type: 0, value: 0, direction: 1 }));
  cells[0] = { type: 1, value: 0, colorId: 'c0', direction: 1, linkId: 'pair-1' };
  cells[1] = { type: 1, value: 0, colorId: 'c0', direction: 1, linkId: 'pair-1' };

  const sim = new AuthoredSandSimulation(
    { id: 905, cols, rows, customGrid, bucketBoard: { width: TRAY_COLS, height: TRAY_ROWS, cells } },
    { allowZeroSuctionDefault: true },
  );

  // Fill 4 of 5 belt slots so only 1 slot remains open
  for (let i = 0; i < sim.beltCapacity - 1; i += 1) {
    sim.belt[i] = { bucket: { cellIndex: -(i + 1), colorId: 'c9' }, filled: 0, capacity: 10 };
  }

  // Rejects when only 1 slot is open
  assert.equal(sim.sendBucketToBelt(0), false);
  assert.equal(sim.lastBlockedTap?.reason, 'need_2_slots');
  assert.notEqual(sim.tray[0], null);
  assert.notEqual(sim.tray[1], null);

  // Free one more slot -> 2 slots open -> both dispatch together
  sim.belt[sim.beltCapacity - 2] = null;
  assert.equal(sim.sendBucketToBelt(0), true);
  assert.equal(sim.tray[0], null);
  assert.equal(sim.tray[1], null);
});

test('M9-LINK-02: linked pair rejects dispatch if one partner is sealed in row 1, and Magnet unlinks partner cleanly', () => {
  const cols = 8;
  const rows = 8;
  const customGrid = new Array(cols * rows).fill('c0');
  const cells = new Array(TRAY_COLS * TRAY_ROWS).fill(null).map(() => ({ type: 0, value: 0, direction: 1 }));
  // Row 0 full: (0,0) linked to (0,1) in row 1; (1,0) unlinked
  for (let x = 0; x < TRAY_COLS; x += 1) {
    cells[x] = { type: 1, value: 0, colorId: 'c0', direction: 1 };
  }
  cells[0] = { type: 1, value: 0, colorId: 'c0', direction: 1, linkId: 'vert-1' };
  cells[1 * TRAY_COLS + 0] = { type: 1, value: 0, colorId: 'c0', direction: 1, linkId: 'vert-1' };

  const sim = new AuthoredSandSimulation(
    { id: 906, cols, rows, customGrid, bucketBoard: { width: TRAY_COLS, height: TRAY_ROWS, cells } },
    { allowZeroSuctionDefault: true },
  );

  const idx00 = sim.tray.findIndex((b) => b && b.boardX === 0 && b.boardY === 0);
  const idx01 = sim.tray.findIndex((b) => b && b.boardX === 0 && b.boardY === 1);
  assert.notEqual(idx00, -1);
  assert.notEqual(idx01, -1);

  // Partner (0,1) is sealed behind (0,0) & row 0 -> rejected with linked_blocked
  assert.equal(sim.sendBucketToBelt(idx00), false);
  assert.equal(sim.lastBlockedTap?.reason, 'linked_blocked');
  assert.notEqual(sim.tray[idx00], null);
  assert.notEqual(sim.tray[idx01], null);

  // Magnet on (0,0) unlinks partner (0,1) and pulls only (0,0)
  assert.equal(sim.sendBucketViaMagnet(idx00), true);
  assert.equal(sim.tray[idx00], null);
  assert.notEqual(sim.tray[idx01], null);
  assert.equal(sim.tray[idx01].linkId, null);
});

test('M9-LINK-03: arrangeTrayForLevel auto-links on level >= 16 and Studio linkTrayPair persists through export/import', () => {
  const cols = 16;
  const rows = 16;
  const sandGrid = makeLayeredSand(cols, rows);
  const buckets = [
    ...Array.from({ length: 4 }, (_, i) => ({ colorId: 'c0', value: 0, capacity: 64, id: `a${i}` })),
    ...Array.from({ length: 4 }, (_, i) => ({ colorId: 'c1', value: 1, capacity: 64, id: `b${i}` })),
  ];

  const lv15 = arrangeTrayForLevel({ sandGrid, cols, rows, buckets, levelNumber: 15 });
  assert.equal(lv15.trayGrid.filter((c) => c?.linkId).length, 0);

  const lv16 = arrangeTrayForLevel({ sandGrid, cols, rows, buckets, levelNumber: 16 });
  const linked16 = lv16.trayGrid.filter((c) => c?.type === 1 && c.linkId);
  assert.ok(linked16.length >= 2, 'Level 16 should auto-link at least 1 pair (2 buckets)');
  assert.equal(lv16.solvable, true);

  const customGrid = new Array(cols * rows).fill('c0');
  const editor = new StudioEditorState({
    name: 'Link Studio Test',
    cols,
    rows,
    palette: ['c0', 'c1'],
    customGrid,
    beltCapacity: 5,
    bucketCapacity: 128,
    trolleyPlan: [
      { id: 't0', colorId: 'c0', capacity: 64 },
      { id: 't1', colorId: 'c1', capacity: 64 },
    ],
  });

  editor.ensureTrayArrangement(1);
  const grid = editor.level.trayArrangement.trayGrid;
  // Find two orthogonally adjacent bucket cells
  let pairA = -1;
  let pairB = -1;
  for (let i = 0; i < grid.length && pairA === -1; i += 1) {
    if (grid[i]?.type !== 1) continue;
    const x = i % TRAY_COLS;
    const y = Math.floor(i / TRAY_COLS);
    for (const [nx, ny] of [[x + 1, y], [x, y + 1]]) {
      if (nx < TRAY_COLS && ny < TRAY_ROWS && grid[ny * TRAY_COLS + nx]?.type === 1) {
        pairA = i;
        pairB = ny * TRAY_COLS + nx;
        break;
      }
    }
  }
  assert.notEqual(pairA, -1);
  assert.equal(editor.linkTrayPair(pairA, pairB, 1), true);
  assert.ok(grid[pairA].linkId);
  assert.equal(grid[pairA].linkId, grid[pairB].linkId);

  const json = exportLevelJSON(editor.level);
  const reimported = importLevelJSON(json);
  assert.equal(reimported.trayArrangement.trayGrid[pairA].linkId, grid[pairA].linkId);

  const sim = createArrangedAuthoredSimulation(reimported, {
    allowZeroSuctionDefault: true,
    liveCellularMode: true,
  });
  const simA = sim.tray.find((b) => b && b.cellIndex === pairA);
  const simB = sim.tray.find((b) => b && b.cellIndex === pairB);
  assert.ok(simA && simB);
  assert.equal(simA.linkId, simB.linkId);

  // Toggling again unlinks both
  assert.equal(editor.linkTrayPair(pairA, pairB, 1), true);
  assert.equal(editor.level.trayArrangement.trayGrid[pairA].linkId, null);
  assert.equal(editor.level.trayArrangement.trayGrid[pairB].linkId, null);
});

test('M9-PUFFER-01: Puffer Fish lands after hopCooldown, blocks dispatch, and clears after 2 taps', () => {
  const cols = 8;
  const rows = 8;
  const customGrid = new Array(cols * rows).fill('c0');
  const cells = new Array(TRAY_COLS * TRAY_ROWS).fill(null).map(() => ({ type: 0, value: 0, direction: 1 }));
  cells[0] = { type: 1, value: 0, colorId: 'c0', direction: 1 };

  const sim = new AuthoredSandSimulation(
    {
      id: 907,
      cols,
      rows,
      customGrid,
      pufferFish: true,
      bucketBoard: { width: TRAY_COLS, height: TRAY_ROWS, cells },
    },
    { allowZeroSuctionDefault: true },
  );

  assert.equal(sim.pufferFish, true);
  assert.equal(sim.pufferState.active, false);

  // Advance 6.5 seconds -> Puffer Fish lands on eligible bucket (0,0)
  sim.stepPufferFish(6.5, () => 0);
  assert.equal(sim.pufferState.active, true);
  assert.equal(sim.pufferState.boardX, 0);
  assert.equal(sim.pufferState.boardY, 0);
  assert.equal(sim.pufferState.tapsRemaining, 2);

  // Covered bucket cannot be sent to belt
  assert.equal(sim.sendBucketToBelt(0), false);
  assert.equal(sim.lastBlockedTap?.reason, 'puffer_fish');

  // Tap 1 -> decrements tapsRemaining to 1, still active
  const tap1 = sim.tapPufferFish();
  assert.equal(tap1.hit, true);
  assert.equal(tap1.chasedAway, false);
  assert.equal(tap1.tapsRemaining, 1);
  assert.equal(sim.pufferState.active, true);

  // Tap 2 -> chases Puffer Fish away and frees the bucket underneath
  const tap2 = sim.tapPufferFish();
  assert.equal(tap2.hit, true);
  assert.equal(tap2.chasedAway, true);
  assert.equal(sim.pufferState.active, false);
  assert.equal(sim.pufferState.hopCooldown, 7.0);

  // Now bucket dispatches cleanly!
  assert.equal(sim.sendBucketToBelt(0), true);
  assert.equal(sim.tray[0], null);
});

test('M9-PUFFER-02: arrangeTrayForLevel auto-enables pufferFish on level >= 19 and Studio toggle persists', () => {
  const cols = 16;
  const rows = 16;
  const sandGrid = makeLayeredSand(cols, rows);
  const buckets = [
    ...Array.from({ length: 4 }, (_, i) => ({ colorId: 'c0', value: 0, capacity: 64, id: `a${i}` })),
    ...Array.from({ length: 4 }, (_, i) => ({ colorId: 'c1', value: 1, capacity: 64, id: `b${i}` })),
  ];

  const lv18 = arrangeTrayForLevel({ sandGrid, cols, rows, buckets, levelNumber: 18 });
  assert.equal(lv18.pufferFish, false);

  const lv19 = arrangeTrayForLevel({ sandGrid, cols, rows, buckets, levelNumber: 19 });
  assert.equal(lv19.pufferFish, true);

  const customGrid = new Array(cols * rows).fill('c0');
  const editor = new StudioEditorState({
    name: 'Puffer Studio Test',
    cols,
    rows,
    palette: ['c0', 'c1'],
    customGrid,
    beltCapacity: 5,
    bucketCapacity: 128,
    trolleyPlan: [
      { id: 't0', colorId: 'c0', capacity: 64 },
      { id: 't1', colorId: 'c1', capacity: 64 },
    ],
  });

  editor.updateProperties({ pufferFish: true });
  assert.equal(editor.level.pufferFish, true);

  const json = exportLevelJSON(editor.level);
  const reimported = importLevelJSON(json);
  assert.equal(reimported.pufferFish, true);

  const sim = createArrangedAuthoredSimulation(reimported, {
    allowZeroSuctionDefault: true,
    liveCellularMode: true,
  });
  assert.equal(sim.pufferFish, true);
  assert.ok(sim.pufferState);

  const sfx = createSoundFx();
  assert.doesNotThrow(() => sfx.playPufferBoing());
});

test('M9-DRAIN-01: _collectAtBeltStep drains strictly from bottom floor and never steals upper sand through blocking rows', () => {
  const cols = 8;
  const rows = 8;
  const customGrid = new Array(cols * rows).fill('c0');
  // Bottom 2 rows (y = 6, 7) are Blue ('c1'); upper rows (y = 0..5, including rows - 3) are Gold ('c0')
  for (let y = rows - 2; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      customGrid[y * cols + x] = 'c1';
    }
  }
  const cells = new Array(TRAY_COLS * TRAY_ROWS).fill(null).map(() => ({ type: 0, value: 0, direction: 1 }));
  cells[0] = { type: 1, value: 0, colorId: 'c0', direction: 1 };
  cells[1] = { type: 1, value: 1, colorId: 'c1', direction: 1 };

  const sim = new AuthoredSandSimulation(
    {
      id: 908,
      cols,
      rows,
      customGrid,
      bucketBoard: { width: TRAY_COLS, height: TRAY_ROWS, cells },
    },
    { allowZeroSuctionDefault: true, liveCellularMode: true, maxCollectPerSeatPerStep: 3 },
  );

  // Send Gold bucket ('c0') to belt and position it under the sand pile
  assert.equal(sim.sendBucketToBelt(0), true);
  sim.belt[0]._gridMinX = 0;
  sim.belt[0]._gridMaxX = cols - 1;

  // Step several times: Gold bucket must drain 0 grains while Blue blocks rows - 1 and rows - 2
  for (let s = 0; s < 5; s += 1) {
    sim._collectAtBeltStep();
  }
  assert.equal(sim.belt[0].filled, 0, 'Gold bucket must not reach through 2 blocking Blue rows');
  assert.equal(sim.belt[0]._blockedUnderSand, true);

  // Now send Blue bucket ('c1') to clear the bottom 2 Blue rows
  assert.equal(sim.sendBucketToBelt(1), true);
  sim.belt[1]._gridMinX = 0;
  sim.belt[1]._gridMaxX = cols - 1;
  for (let s = 0; s < 30; s += 1) {
    sim._collectAtBeltStep();
    sim._stepCellularGrid();
  }
  assert.equal(sim.belt[1].filled, 16, 'Blue bucket should clear all 16 Blue bottom grains');

  // Once Blue is cleared and Gold settles to rows - 1, Gold bucket drains cleanly
  sim._collectAtBeltStep();
  assert.ok(sim.belt[0].filled > 0, 'Gold bucket should drain once Gold sand reaches the bottom floor');
});

test('M9-TUNNEL-01: Tunnel dispenses queued buckets on exit-tile clear, updates BFS eligibility, and passes verifyTraySolvable', () => {
  const cols = 8;
  const rows = 8;
  const sandGrid = makeLayeredSand(cols, rows);
  const trayGrid = new Array(TRAY_COLS * TRAY_ROWS).fill(null).map(() => ({ type: 0 }));
  // Tunnel at (0, 1) pointing 'up' to exit tile (0, 0)
  trayGrid[1 * TRAY_COLS + 0] = {
    type: 'tunnel',
    dir: 'up',
    queue: [
      { colorId: 'c0', capacity: 32 },
      { colorId: 'c1', capacity: 16 },
      { colorId: 'c1', capacity: 16 },
    ],
  };
  trayGrid[0 * TRAY_COLS + 0] = { type: 1, colorId: 'c0', capacity: 32 };
  const solveRes = verifyTraySolvable(sandGrid, trayGrid, 5, { cols, rows });
  assert.equal(solveRes.solvable, true, 'verifyTraySolvable must account for queued tunnel buckets');

  const customGrid = new Array(cols * rows).fill('c0');
  for (let y = 0; y < rows / 2; y += 1) {
    for (let x = 0; x < cols; x += 1) customGrid[y * cols + x] = 'c1';
  }
  const sim = new AuthoredSandSimulation(
    {
      id: 909,
      cols,
      rows,
      customGrid,
      bucketBoard: { width: TRAY_COLS, height: TRAY_ROWS, cells: trayGrid },
    },
    { allowZeroSuctionDefault: true, liveCellularMode: true },
  );

  assert.equal(sim.tunnels.length, 1);
  assert.equal(sim.tunnels[0].queue.length, 3);
  assert.equal(sim.sendBucketToBelt(0), true);

  assert.equal(sim.tunnels[0].queue.length, 2, 'Tunnel queue must decrement 3 -> 2');
  assert.equal(sim.lastTunnelSpawns.length, 1);
  assert.ok(sim.tray[0], 'Spawned bucket must occupy exit tile (0, 0)');
  assert.equal(sim.tray[0].colorId, 'c0');
  const elig = sim.getBucketEligibilityMap();
  assert.equal(elig[0], true, 'Newly spawned bucket at (0, 0) must be eligible via BFS');

  const sfx = createSoundFx();
  assert.doesNotThrow(() => sfx.playTunnelDispense());
});

test('M9-KEY-04: Varied, depth-aware hasKey placement places keys across different (x, y) coordinates on Lv 13, 14, 15, 16, 19', () => {
  const campaign = JSON.parse(fs.readFileSync('./src/data/original/control-20261117.json', 'utf8'));
  initAuthoredCampaign(campaign);

  const coords = new Set();
  for (const lv of [13, 14, 15, 16, 19]) {
    const level = getAuthoredLevelByIndex0(lv - 1);
    const sim = createArrangedAuthoredSimulation(level, {
      allowZeroSuctionDefault: true,
      liveCellularMode: true,
      flipY: true,
    });
    const keys = sim.tray.filter((b) => b && b.hasKey);
    assert.ok(keys.length >= 1, `Lv ${lv} must have at least 1 key`);
    for (const k of keys) {
      coords.add(`${k.boardX},${k.boardY}`);
    }
    if (keys.length >= 2) {
      assert.notEqual(
        `${keys[0].boardX},${keys[0].boardY}`,
        `${keys[1].boardX},${keys[1].boardY}`,
      );
      assert.ok(
        keys[0].boardX !== keys[1].boardX || keys[0].boardY !== keys[1].boardY,
        `Lv ${lv} 2 keys must be in distinct coordinates`,
      );
    }
  }
  assert.ok(coords.size >= 3, `Expected varied key coordinates across Lv 13-19, got ${[...coords].join(' | ')}`);
});
