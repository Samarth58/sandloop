import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/game/levels.js';
import {
  exportLevelJSON,
  getAllLevels,
  importLevelJSON,
  loadStudioDrafts,
  publishCustomLevel,
  saveStudioDraft,
} from '../src/game/levelRegistry.js';
import { completeLevel, getLevelStatus } from '../src/game/progression.js';
import { SandSimulation } from '../src/game/sandSim.js';
import { loadSave, saveState } from '../src/game/saveSystem.js';
import {
  TRAY_COLS,
  TRAY_ROWS,
  computeTrayEligibility,
  createArrangedAuthoredSimulation,
  verifyTraySolvable,
} from '../src/game/trayArranger.js';
import { StudioEditorState } from '../src/studio/editorState.js';
import { analyzeImagePixels, computeCropRect, validateImageFile } from '../src/studio/imageAnalyzer.js';
import { generateDualLevels, generateLevel } from '../src/studio/levelGenerator.js';
import { validateLevel } from '../src/studio/levelValidator.js';
import { TROLLEY_MIN_GAP, validateTrolleyPlan } from '../src/studio/trolleyPlanner.js';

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

function createSyntheticRgba(w, h) {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      // Top half sky blue, bottom half gold, center red square, plus 1px noise dot
      let r = 56, g = 189, b = 248;
      if (y >= h / 2) {
        r = 251; g = 191; b = 36;
      }
      if (x > w * 0.3 && x < w * 0.7 && y > h * 0.3 && y < h * 0.7) {
        r = 240; g = 62; b = 62;
      }
      if (x === 3 && y === 3) {
        r = 167; g = 139; b = 250; // isolated 1px violet speckle
      }
      rgba[i] = r;
      rgba[i + 1] = g;
      rgba[i + 2] = b;
      rgba[i + 3] = 255;
    }
  }
  return rgba;
}

test('1. image upload validation supports PNG/JPG/JPEG/WebP and rejects invalid inputs', () => {
  assert.equal(validateImageFile({ name: 'art.png', type: 'image/png', size: 1024, width: 128, height: 128 }).valid, true);
  assert.equal(validateImageFile({ name: 'art.jpg', type: 'image/jpeg', size: 1024, width: 128, height: 128 }).valid, true);
  assert.equal(validateImageFile({ name: 'art.webp', type: 'image/webp', size: 1024, width: 128, height: 128 }).valid, true);

  const badFmt = validateImageFile({ name: 'doc.pdf', type: 'application/pdf', size: 1024, width: 128, height: 128 });
  assert.equal(badFmt.valid, false);

  const tooSmall = validateImageFile({ name: 'tiny.png', type: 'image/png', size: 100, width: 8, height: 8 });
  assert.equal(tooSmall.valid, false);
});

test('2-4. image-to-grid analysis and dual level generation (faithful + optimized)', () => {
  mockLocalStorage();
  const rgba = createSyntheticRgba(64, 64);
  const crop = computeCropRect(64, 64, { aspect: '1:1', zoom: 1 });
  assert.deepEqual(crop, { x: 0, y: 0, width: 64, height: 64 });

  const analysis = analyzeImagePixels(rgba, 64, 64, { cols: 32, rows: 32, crop, maxColors: 4 });
  assert.equal(analysis.grid.length, 32 * 32);
  assert.ok(analysis.palette.includes('sky'));
  assert.ok(analysis.palette.includes('gold'));
  assert.ok(analysis.palette.includes('red'));
  assert.ok(analysis.regionCount >= 3);

  const { faithful, optimized } = generateDualLevels(analysis, { baseName: 'Sunset' });
  assert.equal(faithful.variant, 'faithful');
  assert.equal(optimized.variant, 'optimized');
  assert.notEqual(faithful.id, optimized.id);
  assert.deepEqual(faithful.customGrid, analysis.grid);
  // Optimized smooths out isolated 1px speckle
  assert.notEqual(optimized.customGrid[3 * 32 + 3], 'violet');
});

test('5-7. trolley placement validation and full SandSimulation playtest validation', () => {
  mockLocalStorage();
  const rgba = createSyntheticRgba(56, 56);
  const analysis = analyzeImagePixels(rgba, 56, 56, { cols: 28, rows: 28, maxColors: 3 });
  const { faithful, optimized } = generateDualLevels(analysis, { baseName: 'Playtest' });

  const fCheck = validateLevel(faithful);
  assert.equal(fCheck.valid, true, fCheck.errors.join('; '));
  assert.equal(fCheck.playable, true);

  const oCheck = validateLevel(optimized);
  assert.equal(oCheck.valid, true, oCheck.errors.join('; '));
  assert.equal(oCheck.playable, true);

  // Overlapping trolleys must be rejected
  const overlapping = [
    { colorId: 'sky', capacity: 500, startPos: 0.1 },
    { colorId: 'gold', capacity: 500, startPos: 0.1 + TROLLEY_MIN_GAP * 0.5 },
  ];
  const overlapRes = validateTrolleyPlan(overlapping, optimized.customGrid, 5, 500);
  assert.equal(overlapRes.valid, false);
  assert.ok(overlapRes.errors.some((e) => e.includes('overlap')));
});

test('8-10. manual editing, undo/redo, draft save/reload, and JSON export/import', () => {
  mockLocalStorage();
  const rgba = createSyntheticRgba(32, 32);
  const analysis = analyzeImagePixels(rgba, 32, 32, { cols: 24, rows: 24, maxColors: 3 });
  const { optimized } = generateDualLevels(analysis, { baseName: 'Editable' });

  const editor = new StudioEditorState(optimized);
  const beforeCell = editor.level.customGrid[0];
  const targetColor = beforeCell === 'mint' ? 'coral' : 'mint';

  assert.equal(editor.paintBrush(0, 0, targetColor, 1), true);
  assert.equal(editor.level.customGrid[0], targetColor);
  assert.equal(editor.canUndo(), true);

  assert.equal(editor.undo(), true);
  assert.equal(editor.level.customGrid[0], beforeCell);
  assert.equal(editor.canRedo(), true);

  assert.equal(editor.redo(), true);
  assert.equal(editor.level.customGrid[0], targetColor);

  // Trolley editing
  const origCount = editor.level.trolleyPlan.length;
  editor.addTrolley('mint', null);
  assert.equal(editor.level.trolleyPlan.length, origCount + 1);
  editor.removeTrolley(origCount);
  assert.equal(editor.level.trolleyPlan.length, origCount);

  // Draft save & reload
  const savedDraft = saveStudioDraft(editor.level);
  const drafts = loadStudioDrafts();
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0].draftId, savedDraft.draftId);

  // JSON export/import
  const json = exportLevelJSON(editor.level);
  const imported = importLevelJSON(json);
  assert.equal(imported.name, editor.level.name);
  assert.deepEqual(imported.customGrid, editor.level.customGrid);
});

test('11-12. publishing integrates with game registry & preserves existing levels and progression', () => {
  mockLocalStorage();
  // Existing player completed Level 1
  const initialSave = saveState({
    version: 2,
    coins: 1050,
    hearts: 5,
    currentLevelIndex: 1,
    highestUnlockedLevelIndex: 1,
    completedLevels: [1],
    starsByLevel: { 1: 3 },
    soundEnabled: true,
  });

  const rgba = createSyntheticRgba(40, 40);
  const analysis = analyzeImagePixels(rgba, 40, 40, { cols: 24, rows: 24, maxColors: 3 });
  const { optimized } = generateDualLevels(analysis, { baseName: 'Published Map' });

  const baseCount = LEVELS.length;
  const published = publishCustomLevel(optimized);
  assert.equal(published.id, baseCount + 1);

  const all = getAllLevels();
  assert.equal(all.length, baseCount + 1);
  // Built-in levels remain untouched
  assert.equal(LEVELS.length, baseCount);
  assert.equal(all[0].id, 1);
  assert.equal(all[20].id, 21);

  // Existing player progress is preserved
  const reloadedSave = loadSave();
  assert.deepEqual(reloadedSave.completedLevels, initialSave.completedLevels);
  assert.equal(reloadedSave.currentLevelIndex, 1);
  assert.equal(getLevelStatus(reloadedSave, 20).isLocked, true);

  // Completing Level 20 unlocks Level 21 (the published Studio level)
  const after20 = completeLevel(reloadedSave, 19);
  assert.equal(after20.hasNextLevel, true);
  assert.equal(after20.nextLevelIndex, 20);
  assert.equal(getLevelStatus(after20.saveData, 20).isUnlocked, true);

  // Published level runs in actual SandSimulation
  const sim = new SandSimulation(all[baseCount]);
  assert.equal(sim.totalGrains, 24 * 24);
  assert.equal(sim.state, 'playing');
});

test('13. 5x4 tray layout editor: swap slots, toggle type:2 blockers, BFS Open/Closed recalculation, and preserve custom trayArrangement', () => {
  mockLocalStorage();
  const rgba = createSyntheticRgba(32, 32);
  const analysis = analyzeImagePixels(rgba, 32, 32, { cols: 24, rows: 24, maxColors: 3 });
  const level = generateLevel(analysis, { baseName: 'Manual Tray', levelNumber: 1 });
  const editor = new StudioEditorState(level);

  const arrangement = editor.ensureTrayArrangement(1);
  assert.equal(arrangement.trayGrid.length, TRAY_COLS * TRAY_ROWS);

  // Swap two cells (0 and 1)
  const before0 = structuredClone(editor.level.trayArrangement.trayGrid[0]);
  const before1 = structuredClone(editor.level.trayArrangement.trayGrid[1]);
  assert.equal(editor.swapTrayCells(0, 1, 1), true);
  assert.equal(editor.level.trayArrangement.isManual, true);
  assert.equal(editor.level.trayArrangement.trayGrid[0].colorId, before1.colorId);
  assert.equal(editor.level.trayArrangement.trayGrid[1].colorId, before0.colorId);
  if (editor.level.trayArrangement.trayGrid[0].type === 1) {
    assert.equal(editor.level.trayArrangement.trayGrid[0].boardX, 0);
    assert.equal(editor.level.trayArrangement.trayGrid[0].boardY, 0);
  }

  // Undo & Redo swap
  assert.equal(editor.undo(), true);
  assert.equal(editor.level.trayArrangement.trayGrid[0].colorId, before0.colorId);
  assert.equal(editor.redo(), true);
  assert.equal(editor.level.trayArrangement.trayGrid[0].colorId, before1.colorId);

  // Toggle type: 2 blocker on cell 2 and verify BFS Open/Closed recalculation
  // Build a controlled 5x4 grid where row 0 is all blockers except col 2, then toggle col 2 to blocker
  editor.level.trayArrangement.trayGrid = Array.from({ length: TRAY_COLS * TRAY_ROWS }, (_, idx) => {
    if (idx === 0 || idx === 1 || idx === 3 || idx === 4) return { type: 2, value: 0 };
    if (idx === 7) return { type: 1, colorId: 'gold', value: 1, capacity: 520, boardX: 2, boardY: 1 };
    return { type: 0 };
  });

  // With cell 2 empty, cell 7 (row 1, col 2) is reachable from row 0 (Open)
  const openBefore = computeTrayEligibility(editor.level.trayArrangement.trayGrid, TRAY_COLS, TRAY_ROWS);
  assert.equal(openBefore.has(7), true);

  // Toggle cell 2 to type: 2 stone blocker -> seals cell 7 (Closed)
  assert.equal(editor.toggleTrayBlocker(2, 1), true);
  assert.equal(editor.level.trayArrangement.trayGrid[2].type, 2);
  const openAfterBlock = computeTrayEligibility(editor.level.trayArrangement.trayGrid, TRAY_COLS, TRAY_ROWS);
  assert.equal(openAfterBlock.has(7), false);

  // Toggle cell 2 again -> clears back to empty and re-opens cell 7
  assert.equal(editor.toggleTrayBlocker(2, 1), true);
  assert.equal(editor.level.trayArrangement.trayGrid[2].type, 0);
  const openAfterClear = computeTrayEligibility(editor.level.trayArrangement.trayGrid, TRAY_COLS, TRAY_ROWS);
  assert.equal(openAfterClear.has(7), true);

  // Toggle blocker on a bucket cell (7) and back restores the bucket
  assert.equal(editor.toggleTrayBlocker(7, 1), true);
  assert.equal(editor.level.trayArrangement.trayGrid[7].type, 2);
  assert.equal(editor.toggleTrayBlocker(7, 1), true);
  assert.equal(editor.level.trayArrangement.trayGrid[7].type, 1);
  assert.equal(editor.level.trayArrangement.trayGrid[7].colorId, 'gold');

  // Verify solvability check runs cleanly
  const solveCheck = verifyTraySolvable(
    editor.level.customGrid,
    editor.level.trayArrangement.trayGrid,
    editor.level.beltCapacity,
    { cols: editor.level.cols, rows: editor.level.rows },
  );
  assert.equal(typeof solveCheck.solvable, 'boolean');

  // Validate, Export, and Publish preserve custom trayArrangement without overwriting
  const expectedGrid = structuredClone(editor.level.trayArrangement.trayGrid);
  const valRes = validateLevel(editor.level);
  assert.equal(valRes.playable, true);
  assert.deepEqual(editor.level.trayArrangement.trayGrid, expectedGrid);

  const imported = importLevelJSON(exportLevelJSON(editor.level));
  assert.deepEqual(imported.trayArrangement.trayGrid, expectedGrid);

  const published = publishCustomLevel(editor.level);
  assert.deepEqual(published.trayArrangement.trayGrid, expectedGrid);

  // Reset Auto-Arrange regenerates from Difficulty Tier preset
  const reset = editor.resetTrayArrangement(3);
  assert.equal(reset.isManual, false);
  assert.equal(reset.trayGrid.length, TRAY_COLS * TRAY_ROWS);
});

test('14. Bucket Queue add, edit, and delete stay synchronized with trayArrangement.trayGrid without wiping swaps or blockers', () => {
  mockLocalStorage();
  const rgba = createSyntheticRgba(32, 32);
  const analysis = analyzeImagePixels(rgba, 32, 32, { cols: 24, rows: 24, maxColors: 3 });
  const level = generateLevel(analysis, { baseName: 'Sync Tray', levelNumber: 1 });
  const editor = new StudioEditorState(level);
  editor.ensureTrayArrangement(1);

  // Place a stone blocker at cell 0 and swap cells 1 and 10 so manual layout is customized
  assert.equal(editor.toggleTrayBlocker(0, 1), true);
  assert.equal(editor.level.trayArrangement.trayGrid[0].type, 2);
  assert.equal(editor.swapTrayCells(1, 10, 1), true);
  const cell10Snapshot = structuredClone(editor.level.trayArrangement.trayGrid[10]);

  // Find expected first empty cell (skipping blocker at 0 and any occupied buckets)
  const expectedEmptyIdx = editor.level.trayArrangement.trayGrid.findIndex((c) => !c || c.type === 0);
  assert.ok(expectedEmptyIdx > 0, 'Expected an empty slot in 5x4 tray');

  // 1. Add bucket -> lands in first empty cell, preserves blocker at 0 and swapped bucket at 10
  const prevQueueLen = editor.level.trolleyPlan.length;
  const addRes = editor.addTrolley('mint', null);
  assert.equal(addRes.added, true);
  assert.equal(addRes.trayIndex, expectedEmptyIdx);
  assert.equal(editor.level.trolleyPlan.length, prevQueueLen + 1);
  assert.equal(editor.level.trayArrangement.trayGrid[0].type, 2);
  assert.deepEqual(editor.level.trayArrangement.trayGrid[10].colorId, cell10Snapshot.colorId);

  const addedCell = editor.level.trayArrangement.trayGrid[expectedEmptyIdx];
  assert.equal(addedCell.type, 1);
  assert.equal(addedCell.colorId, 'mint');
  assert.equal(addedCell.boardX, expectedEmptyIdx % TRAY_COLS);
  assert.equal(addedCell.boardY, Math.floor(expectedEmptyIdx / TRAY_COLS));

  // 2. Edit color & capacity of the newly added bucket -> updates trayGrid cell in place
  const addedQueueIdx = editor.level.trolleyPlan.length - 1;
  assert.equal(editor.updateTrolley(addedQueueIdx, { colorId: 'coral', capacity: 640 }), true);
  assert.equal(editor.level.trolleyPlan[addedQueueIdx].colorId, 'coral');
  assert.equal(editor.level.trolleyPlan[addedQueueIdx].capacity, 640);
  assert.equal(editor.level.trayArrangement.trayGrid[expectedEmptyIdx].colorId, 'coral');
  assert.equal(editor.level.trayArrangement.trayGrid[expectedEmptyIdx].capacity, 640);
  // Blocker at 0 and swapped bucket at 10 remain intact
  assert.equal(editor.level.trayArrangement.trayGrid[0].type, 2);
  assert.equal(editor.level.trayArrangement.trayGrid[10].colorId, cell10Snapshot.colorId);

  // 3. Delete the bucket -> clears only expectedEmptyIdx, preserving all other buckets and blockers
  assert.equal(editor.removeTrolley(addedQueueIdx), true);
  assert.equal(editor.level.trolleyPlan.length, prevQueueLen);
  assert.equal(editor.level.trayArrangement.trayGrid[expectedEmptyIdx].type, 0);
  assert.equal(editor.level.trayArrangement.trayGrid[0].type, 2);
  assert.equal(editor.level.trayArrangement.trayGrid[10].colorId, cell10Snapshot.colorId);

  // 4. Fill all remaining empty slots with blockers and verify addTrolley prevents overflow
  for (let i = 0; i < TRAY_COLS * TRAY_ROWS; i++) {
    const c = editor.level.trayArrangement.trayGrid[i];
    if (!c || c.type === 0) {
      editor.level.trayArrangement.trayGrid[i] = { type: 2, value: 0 };
    }
  }
  const fullRes = editor.addTrolley('sky', null);
  assert.equal(fullRes.added, false);
  assert.equal(fullRes.reason, 'tray_full');
  assert.equal(editor.level.trolleyPlan.length, prevQueueLen);
});

test('15. Studio -> Publish -> createArrangedAuthoredSimulation preserves custom 5x4 trayGrid, blockers, and totalGrains', () => {
  mockLocalStorage();
  const rgba = createSyntheticRgba(56, 56);
  const analysis = analyzeImagePixels(rgba, 56, 56, { cols: 56, rows: 56, maxColors: 3 });
  const level = generateLevel(analysis, { baseName: 'Handoff Test', levelNumber: 1 });
  const editor = new StudioEditorState(level);

  editor.ensureTrayArrangement(1);
  assert.equal(editor.swapTrayCells(0, 1, 1), true);
  assert.equal(editor.toggleTrayBlocker(4, 1), true);

  const expectedGrid = structuredClone(editor.level.trayArrangement.trayGrid);
  const published = publishCustomLevel(editor.level);
  assert.deepEqual(published.trayArrangement.trayGrid, expectedGrid);

  const sim = createArrangedAuthoredSimulation(published, {
    allowZeroSuctionDefault: true,
    maxCollectPerSeatPerStep: 3,
    proportionalDrain: true,
    liveCellularMode: true,
    flipY: false,
  });

  assert.equal(sim.cols, 56);
  assert.equal(sim.rows, 56);
  assert.equal(sim.totalGrains, 56 * 56);
  assert.equal(sim.beltCapacity, published.beltCapacity);
  assert.ok(sim.blockers.some((b) => b.boardX === 4 && b.boardY === 0));
  assert.deepEqual(sim.descriptor.trayArrangement.trayGrid, expectedGrid);

  // Verify row 0 bucket is eligible and sealed row 1-3 bucket (if any) is not
  const openBucket = sim.tray.find((b) => sim._checkBucketEligibility(b));
  assert.ok(openBucket, 'Expected at least one eligible row 0 bucket');
  assert.equal(sim.sendBucketToBelt(sim.tray.indexOf(openBucket)), true);
});
