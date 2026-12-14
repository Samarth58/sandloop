import { COLORS } from '../game/colors.js';
import { extractActivePalette } from './levelGenerator.js';
import { generateTrolleyPlan } from './trolleyPlanner.js';

export class StudioEditorState {
  constructor(initialLevel = null) {
    this.level = initialLevel ? structuredClone(initialLevel) : null;
    this.undoStack = [];
    this.redoStack = [];
  }

  loadLevel(levelDef) {
    this.level = structuredClone(levelDef);
    this.undoStack = [];
    this.redoStack = [];
  }

  snapshot() {
    if (!this.level) return;
    this.undoStack.push(structuredClone(this.level));
    if (this.undoStack.length > 50) {
      this.undoStack.shift();
    }
    this.redoStack = [];
  }

  canUndo() {
    return this.undoStack.length > 0;
  }

  canRedo() {
    return this.redoStack.length > 0;
  }

  undo() {
    if (!this.canUndo()) return false;
    this.redoStack.push(structuredClone(this.level));
    this.level = this.undoStack.pop();
    return true;
  }

  redo() {
    if (!this.canRedo()) return false;
    this.undoStack.push(structuredClone(this.level));
    this.level = this.redoStack.pop();
    return true;
  }

  paintBrush(cx, cy, colorId, radius = 1, recordHistory = true) {
    if (!this.level || !Array.isArray(this.level.customGrid)) return false;
    if (colorId !== null && !COLORS[colorId]) return false;

    const { cols, rows, customGrid } = this.level;
    let changed = false;

    for (let dy = -radius + 1; dy < radius; dy++) {
      for (let dx = -radius + 1; dx < radius; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (x < 0 || x >= cols || y < 0 || y >= rows) continue;
        const idx = y * cols + x;
        if (customGrid[idx] !== colorId) {
          if (!changed && recordHistory) {
            this.snapshot();
          }
          customGrid[idx] = colorId;
          changed = true;
        }
      }
    }

    if (changed) {
      this.level.palette = extractActivePalette(customGrid);
    }
    return changed;
  }

  updateProperties(updates) {
    if (!this.level) return;
    this.snapshot();
    if (typeof updates.name === 'string') {
      this.level.name = updates.name;
    }
    if (Number.isFinite(updates.beltCapacity)) {
      this.level.beltCapacity = Math.max(1, Math.min(8, Math.floor(updates.beltCapacity)));
    }
    if (Number.isFinite(updates.bucketCapacity)) {
      this.level.bucketCapacity = Math.max(50, Math.floor(updates.bucketCapacity));
    }
  }

  addTrolley(colorId, startPos = null) {
    if (!this.level || !COLORS[colorId]) return;
    this.snapshot();
    if (!Array.isArray(this.level.trolleyPlan)) this.level.trolleyPlan = [];
    this.level.trolleyPlan.push({
      id: `${colorId}_${Date.now()}_${this.level.trolleyPlan.length}`,
      colorId,
      capacity: this.level.bucketCapacity,
      startPos,
    });
  }

  removeTrolley(index) {
    if (!this.level || !Array.isArray(this.level.trolleyPlan)) return;
    if (index < 0 || index >= this.level.trolleyPlan.length) return;
    this.snapshot();
    this.level.trolleyPlan.splice(index, 1);
  }

  moveTrolley(index, delta) {
    if (!this.level || !Array.isArray(this.level.trolleyPlan)) return;
    const target = index + delta;
    if (index < 0 || target < 0 || target >= this.level.trolleyPlan.length) return;
    this.snapshot();
    const [item] = this.level.trolleyPlan.splice(index, 1);
    this.level.trolleyPlan.splice(target, 0, item);
  }

  setTrolleyStartPos(index, startPos) {
    if (!this.level || !Array.isArray(this.level.trolleyPlan)) return;
    const item = this.level.trolleyPlan[index];
    if (!item) return;
    this.snapshot();
    item.startPos = startPos === null ? null : Math.max(0, Math.min(1, Number(startPos)));
  }

  regenerateTrolleyPlan(mode = 'optimized') {
    if (!this.level || !Array.isArray(this.level.customGrid)) return;
    this.snapshot();
    this.level.trolleyPlan = generateTrolleyPlan(
      this.level.customGrid,
      this.level.cols,
      this.level.rows,
      {
        beltCapacity: this.level.beltCapacity,
        bucketCapacity: this.level.bucketCapacity,
        mode,
      },
    );
  }
}
