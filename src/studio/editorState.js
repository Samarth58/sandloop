import { COLORS } from '../game/colors.js';
import { TRAY_COLS, TRAY_ROWS, verifyTraySolvable } from '../game/trayArranger.js';
import { extractActivePalette } from './levelGenerator.js';
import { arrangeStudioTray, generateTrolleyPlan } from './trolleyPlanner.js';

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
    if (typeof updates.pufferFish === 'boolean') {
      this.level.pufferFish = updates.pufferFish;
    }
  }

  _findTrayCellForTrolley(trolley, trolleyIndex) {
    const grid = this.level?.trayArrangement?.trayGrid;
    if (!Array.isArray(grid)) return -1;

    if (trolley?.id) {
      const byId = grid.findIndex((c) => c && c.type === 1 && c.trolleyId === trolley.id);
      if (byId !== -1) return byId;
    }

    if (Number.isInteger(trolley?.boardX) && Number.isInteger(trolley?.boardY)) {
      const coordIdx = trolley.boardY * TRAY_COLS + trolley.boardX;
      if (grid[coordIdx]?.type === 1) return coordIdx;
    }

    const bucketIndices = [];
    for (let i = 0; i < grid.length; i++) {
      if (grid[i]?.type === 1) bucketIndices.push(i);
    }

    if (
      Number.isInteger(trolleyIndex) &&
      trolleyIndex >= 0 &&
      trolleyIndex < bucketIndices.length
    ) {
      const nthIdx = bucketIndices[trolleyIndex];
      if (grid[nthIdx]?.colorId === trolley?.colorId) return nthIdx;
    }

    const cap = trolley?.capacity ?? this.level?.bucketCapacity;
    const byColorAndCap = grid.findIndex(
      (c) => c && c.type === 1 && c.colorId === trolley?.colorId && (c.capacity ?? cap) === cap,
    );
    if (byColorAndCap !== -1) return byColorAndCap;

    const byColor = grid.findIndex((c) => c && c.type === 1 && c.colorId === trolley?.colorId);
    if (byColor !== -1) return byColor;

    return -1;
  }

  addTrolley(colorId, startPos = null) {
    if (!this.level || !COLORS[colorId]) return { added: false, reason: 'invalid' };
    if (!Array.isArray(this.level.trolleyPlan)) this.level.trolleyPlan = [];

    const grid = this.level.trayArrangement?.trayGrid;
    const hasTrayGrid = Array.isArray(grid) && grid.length === TRAY_COLS * TRAY_ROWS;
    let emptyIdx = -1;

    if (hasTrayGrid) {
      for (let i = 0; i < grid.length; i++) {
        const cell = grid[i];
        if (!cell || cell.type === 0) {
          emptyIdx = i;
          break;
        }
      }
      if (emptyIdx === -1) {
        return { added: false, reason: 'tray_full' };
      }
    }

    this.snapshot();
    const id = `${colorId}_${Date.now()}_${this.level.trolleyPlan.length}`;
    const capacity = this.level.bucketCapacity;
    const newTrolley = {
      id,
      colorId,
      capacity,
      startPos,
      ...(emptyIdx !== -1
        ? { boardX: emptyIdx % TRAY_COLS, boardY: Math.floor(emptyIdx / TRAY_COLS) }
        : {}),
    };
    this.level.trolleyPlan.push(newTrolley);

    if (hasTrayGrid && emptyIdx !== -1) {
      this.level.trayArrangement.trayGrid[emptyIdx] = {
        type: 1,
        colorId,
        value: 0,
        capacity,
        boardX: emptyIdx % TRAY_COLS,
        boardY: Math.floor(emptyIdx / TRAY_COLS),
        trolleyId: id,
      };
      this._refreshTraySolvability();
    }

    return { added: true, trayIndex: emptyIdx };
  }

  removeTrolley(index) {
    if (!this.level || !Array.isArray(this.level.trolleyPlan)) return false;
    if (index < 0 || index >= this.level.trolleyPlan.length) return false;
    this.snapshot();
    const [removed] = this.level.trolleyPlan.splice(index, 1);

    const grid = this.level.trayArrangement?.trayGrid;
    if (Array.isArray(grid) && grid.length === TRAY_COLS * TRAY_ROWS) {
      const matchIdx = this._findTrayCellForTrolley(removed, index);
      if (matchIdx !== -1) {
        grid[matchIdx] = { type: 0 };
      }
      this._refreshTraySolvability();
    }
    return true;
  }

  updateTrolley(index, updates = {}) {
    if (!this.level || !Array.isArray(this.level.trolleyPlan)) return false;
    const item = this.level.trolleyPlan[index];
    if (!item) return false;

    const nextColor = updates.colorId !== undefined ? updates.colorId : item.colorId;
    if (!COLORS[nextColor]) return false;

    const nextCap =
      updates.capacity !== undefined && Number.isFinite(Number(updates.capacity))
        ? Math.max(50, Math.floor(Number(updates.capacity)))
        : item.capacity;

    this.snapshot();
    const prevSnapshot = { ...item };
    item.colorId = nextColor;
    item.capacity = nextCap;

    const grid = this.level.trayArrangement?.trayGrid;
    if (Array.isArray(grid) && grid.length === TRAY_COLS * TRAY_ROWS) {
      const matchIdx = this._findTrayCellForTrolley(prevSnapshot, index);
      if (matchIdx !== -1) {
        grid[matchIdx] = {
          ...grid[matchIdx],
          type: 1,
          colorId: nextColor,
          capacity: nextCap,
          trolleyId: item.id,
        };
      }
      this._refreshTraySolvability();
    }
    return true;
  }

  moveTrolley(index, delta) {
    if (!this.level || !Array.isArray(this.level.trolleyPlan)) return;
    const target = index + delta;
    if (index < 0 || target < 0 || target >= this.level.trolleyPlan.length) return;
    this.snapshot();
    const [item] = this.level.trolleyPlan.splice(index, 1);
    this.level.trolleyPlan.splice(target, 0, item);
    if (this.level.trayArrangement && !this.level.trayArrangement.isManual) {
      this.level.trayArrangement = null;
    }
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
    if (this.level.trayArrangement && !this.level.trayArrangement.isManual) {
      this.level.trayArrangement = null;
    }
  }

  ensureTrayArrangement(levelNumber = 1) {
    if (!this.level) return null;
    const expectedLen = TRAY_COLS * TRAY_ROWS;
    const arr = this.level.trayArrangement;
    if (arr && Array.isArray(arr.trayGrid) && arr.trayGrid.length === expectedLen) {
      return arr;
    }
    const arranged = arrangeStudioTray(
      this.level.customGrid,
      this.level.cols,
      this.level.rows,
      this.level.trolleyPlan || [],
      {
        levelNumber,
        beltCapacity: this.level.beltCapacity || 5,
      },
    );
    this.level.trayArrangement = arranged;
    return arranged;
  }

  _refreshTraySolvability() {
    if (!this.level?.trayArrangement?.trayGrid || !Array.isArray(this.level.customGrid)) {
      return null;
    }
    const arr = this.level.trayArrangement;
    const preSeededColors = Array.isArray(arr.beltBucketData)
      ? arr.beltBucketData.map((b) => b.colorId)
      : [];
    const res = verifyTraySolvable(
      this.level.customGrid,
      arr.trayGrid,
      this.level.beltCapacity || 5,
      {
        cols: this.level.cols,
        rows: this.level.rows,
        preSeededColors,
      },
    );
    arr.solvable = res.solvable;
    arr.solveSteps = res.steps ?? null;
    arr.solveReason = res.reason ?? null;
    return res;
  }

  swapTrayCells(indexA, indexB, levelNumber = 1) {
    const total = TRAY_COLS * TRAY_ROWS;
    if (!this.level) return false;
    if (
      !Number.isInteger(indexA) ||
      !Number.isInteger(indexB) ||
      indexA < 0 ||
      indexA >= total ||
      indexB < 0 ||
      indexB >= total ||
      indexA === indexB
    ) {
      return false;
    }
    this.ensureTrayArrangement(levelNumber);
    this.snapshot();
    const grid = this.level.trayArrangement.trayGrid;
    const cellA = grid[indexA] ? { ...grid[indexA] } : { type: 0 };
    const cellB = grid[indexB] ? { ...grid[indexB] } : { type: 0 };

    const updateCoords = (cell, idx) => {
      if (cell.type === 1) {
        return {
          ...cell,
          boardX: idx % TRAY_COLS,
          boardY: Math.floor(idx / TRAY_COLS),
        };
      }
      return cell;
    };

    grid[indexA] = updateCoords(cellB, indexA);
    grid[indexB] = updateCoords(cellA, indexB);

    if (Array.isArray(this.level.trolleyPlan)) {
      const syncTrolleyCoords = (cell, idx) => {
        if (cell?.type === 1 && cell.trolleyId) {
          const t = this.level.trolleyPlan.find((item) => item.id === cell.trolleyId);
          if (t) {
            t.boardX = idx % TRAY_COLS;
            t.boardY = Math.floor(idx / TRAY_COLS);
          }
        }
      };
      syncTrolleyCoords(grid[indexA], indexA);
      syncTrolleyCoords(grid[indexB], indexB);
    }

    this.level.trayArrangement.isManual = true;
    this._refreshTraySolvability();
    return true;
  }

  toggleTrayBlocker(index, levelNumber = 1) {
    const total = TRAY_COLS * TRAY_ROWS;
    if (!this.level) return false;
    if (!Number.isInteger(index) || index < 0 || index >= total) {
      return false;
    }
    this.ensureTrayArrangement(levelNumber);
    this.snapshot();
    const grid = this.level.trayArrangement.trayGrid;
    const current = grid[index] || { type: 0 };

    if (current.type === 2) {
      if (current.previousCell && current.previousCell.type === 1) {
        grid[index] = {
          ...current.previousCell,
          boardX: index % TRAY_COLS,
          boardY: Math.floor(index / TRAY_COLS),
        };
      } else {
        grid[index] = { type: 0 };
      }
    } else if (current.type === 1) {
      grid[index] = {
        type: 2,
        value: 0,
        previousCell: { ...current },
      };
    } else {
      grid[index] = { type: 2, value: 0 };
    }

    this.level.trayArrangement.isManual = true;
    this._refreshTraySolvability();
    return true;
  }

  toggleTrayTunnel(index, levelNumber = 1) {
    const total = TRAY_COLS * TRAY_ROWS;
    if (!this.level) return false;
    if (!Number.isInteger(index) || index < 0 || index >= total) {
      return false;
    }
    this.ensureTrayArrangement(levelNumber);
    this.snapshot();
    const grid = this.level.trayArrangement.trayGrid;
    const current = grid[index] || { type: 0 };
    const dirs = ['down', 'right', 'left', 'up'];

    if (current.type === 'tunnel' || current.type === 3) {
      const curIdx = dirs.indexOf(current.dir || 'down');
      if (curIdx >= 0 && curIdx < dirs.length - 1) {
        grid[index] = { ...current, type: 'tunnel', dir: dirs[curIdx + 1] };
      } else if (current.previousCell && current.previousCell.type === 1) {
        grid[index] = {
          ...current.previousCell,
          boardX: index % TRAY_COLS,
          boardY: Math.floor(index / TRAY_COLS),
        };
      } else {
        grid[index] = { type: 0 };
      }
    } else {
      const palette = this.level.palette?.length ? this.level.palette : ['c0'];
      const baseColor = current.type === 1 && current.colorId ? current.colorId : palette[0];
      const baseCap = current.type === 1 && current.capacity ? current.capacity : 80;
      const queue = [
        { colorId: baseColor, capacity: baseCap },
        { colorId: palette[1 % palette.length], capacity: baseCap },
        { colorId: baseColor, capacity: baseCap },
      ];
      grid[index] = {
        type: 'tunnel',
        dir: 'down',
        queue,
        ...(current.type === 1 ? { previousCell: { ...current } } : {}),
      };
    }

    this.level.trayArrangement.isManual = true;
    this._refreshTraySolvability();
    return true;
  }

  toggleTrayMystery(index, levelNumber = 1) {
    const total = TRAY_COLS * TRAY_ROWS;
    if (!this.level) return false;
    if (!Number.isInteger(index) || index < 0 || index >= total) {
      return false;
    }
    this.ensureTrayArrangement(levelNumber);
    const grid = this.level.trayArrangement.trayGrid;
    const current = grid[index];
    if (!current || current.type !== 1) {
      return false;
    }
    this.snapshot();
    const nextMystery = !current.mystery;
    grid[index] = {
      ...current,
      mystery: nextMystery,
    };
    this.level.trayArrangement.isManual = true;
    this._refreshTraySolvability();
    return true;
  }

  cycleTrayIce(index, levelNumber = 1) {
    const total = TRAY_COLS * TRAY_ROWS;
    if (!this.level) return false;
    if (!Number.isInteger(index) || index < 0 || index >= total) {
      return false;
    }
    this.ensureTrayArrangement(levelNumber);
    const grid = this.level.trayArrangement.trayGrid;
    const current = grid[index];
    if (!current || current.type !== 1) {
      return false;
    }
    this.snapshot();
    const nextIce = (Math.floor(Number(current.iceLayers) || 0) + 1) % 3;
    grid[index] = {
      ...current,
      iceLayers: nextIce,
    };
    this.level.trayArrangement.isManual = true;
    this._refreshTraySolvability();
    return true;
  }

  toggleTrayKey(index, levelNumber = 1) {
    const total = TRAY_COLS * TRAY_ROWS;
    if (!this.level) return false;
    if (!Number.isInteger(index) || index < 0 || index >= total) {
      return false;
    }
    this.ensureTrayArrangement(levelNumber);
    const grid = this.level.trayArrangement.trayGrid;
    const current = grid[index];
    if (!current || current.type !== 1) {
      return false;
    }
    this.snapshot();
    grid[index] = {
      ...current,
      hasKey: !current.hasKey,
    };
    this.level.trayArrangement.isManual = true;
    this._refreshTraySolvability();
    return true;
  }

  linkTrayPair(indexA, indexB, levelNumber = 1) {
    const total = TRAY_COLS * TRAY_ROWS;
    if (!this.level) return false;
    if (
      !Number.isInteger(indexA)
      || !Number.isInteger(indexB)
      || indexA < 0
      || indexA >= total
      || indexB < 0
      || indexB >= total
      || indexA === indexB
    ) {
      return false;
    }
    const ax = indexA % TRAY_COLS;
    const ay = Math.floor(indexA / TRAY_COLS);
    const bx = indexB % TRAY_COLS;
    const by = Math.floor(indexB / TRAY_COLS);
    if (Math.abs(ax - bx) + Math.abs(ay - by) !== 1) {
      return false;
    }
    this.ensureTrayArrangement(levelNumber);
    const grid = this.level.trayArrangement.trayGrid;
    const cellA = grid[indexA];
    const cellB = grid[indexB];
    if (!cellA || cellA.type !== 1 || !cellB || cellB.type !== 1) {
      return false;
    }
    this.snapshot();
    if (cellA.linkId && cellA.linkId === cellB.linkId) {
      grid[indexA] = { ...cellA, linkId: null };
      grid[indexB] = { ...cellB, linkId: null };
    } else {
      // Clear any previous partners for A or B so links stay 1-to-1
      for (let i = 0; i < grid.length; i += 1) {
        if (i !== indexA && i !== indexB && grid[i]?.type === 1) {
          if (grid[i].linkId && (grid[i].linkId === cellA.linkId || grid[i].linkId === cellB.linkId)) {
            grid[i] = { ...grid[i], linkId: null };
          }
        }
      }
      const nextLinkId = `link-${Date.now()}`;
      grid[indexA] = { ...cellA, linkId: nextLinkId };
      grid[indexB] = { ...cellB, linkId: nextLinkId };
    }
    this.level.trayArrangement.isManual = true;
    this._refreshTraySolvability();
    return true;
  }

  togglePictureLockAt(gx, gy, width = 16, height = 16) {
    if (!this.level) return false;
    this.snapshot();
    if (!Array.isArray(this.level.pictureLocks)) {
      this.level.pictureLocks = [];
    }
    const existingIdx = this.level.pictureLocks.findIndex(
      (l) => l && gx >= l.x && gx < l.x + l.width && gy >= l.y && gy < l.y + l.height,
    );
    if (existingIdx !== -1) {
      this.level.pictureLocks.splice(existingIdx, 1);
      return true;
    }
    const cols = Math.max(1, this.level.cols || 32);
    const rows = Math.max(1, this.level.rows || 32);
    const lockW = Math.min(cols, Math.max(4, Math.floor(width)));
    const lockH = Math.min(rows, Math.max(4, Math.floor(height)));
    const lx = Math.max(0, Math.min(cols - lockW, Math.floor(gx - lockW / 2)));
    const ly = Math.max(0, Math.min(rows - lockH, Math.floor(gy - lockH / 2)));
    this.level.pictureLocks.push({
      id: `lock-${Date.now()}-${this.level.pictureLocks.length}`,
      x: lx,
      y: ly,
      width: lockW,
      height: lockH,
      unlocked: false,
    });
    return true;
  }

  resetTrayArrangement(levelNumber = 1) {
    if (!this.level) return null;
    this.snapshot();
    const arranged = arrangeStudioTray(
      this.level.customGrid,
      this.level.cols,
      this.level.rows,
      this.level.trolleyPlan || [],
      {
        levelNumber,
        beltCapacity: this.level.beltCapacity || 5,
      },
    );
    arranged.isManual = false;
    this.level.trayArrangement = arranged;
    return arranged;
  }
}
