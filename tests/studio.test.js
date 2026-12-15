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
import { StudioEditorState } from '../src/studio/editorState.js';
import { analyzeImagePixels, computeCropRect, validateImageFile } from '../src/studio/imageAnalyzer.js';
import { generateDualLevels } from '../src/studio/levelGenerator.js';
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
