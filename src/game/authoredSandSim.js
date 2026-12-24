import { AUTHORED_RUNTIME_CONFIG, getReviveCost, getSpacingForSlotCount } from './runtimeConfig.js';
import { extractAuthoredBoard, getTunnelExitCoord, planBucketCapacities } from './authoredBoard.js';

const STATE_AUTHORIED_PREVIEW = 'authored-preview';
const STATE_PLAYING = 'playing';
const STATE_WON = 'won';
const STATE_LOST = 'lost';

export function computeProportionalDrainRate(capacity) {
  const cap = Number.isFinite(capacity) && capacity > 0 ? capacity : 1;
  return Math.max(1, Math.round(cap / 55));
}

export class AuthoredSandSimulation {
  constructor(fullDescriptor, options = {}) {
    this.descriptor = fullDescriptor;
    this.options = options || {};
    this.state = STATE_AUTHORIED_PREVIEW;
    this.isAuthored = true;
    this.cols = fullDescriptor.cols;
    this.rows = fullDescriptor.rows;
    this.idx = (x, y) => y * this.cols + x;
    this.totalGrains = 1024;
    this.drainedTotal = 0;
    this.remainingGrains = this.totalGrains;
    this.clearStock = 2;
    this.paidRevivesUsed = 0;
    this.isPictureComplete = false;
    this.isLose = false;
    this.isJamming = false;
    this.loseCheckFrames = 0;
    this.loseDelayRemainingMs = 0;
    this.lastBlockedTap = null;
    this.fillPercent = {};
    this.capacities = {};
    this.bucketPositions = new Map();
    this.colourGrainTotals = {};
    this.settlingTicks = 0;
    this.stepCount = 0;
    this.lastDrainEvents = [];
    // M5: board grain representation (1 grain per cell position, 32x32=1024 total)
    this.board = this._initBoard();
    this.beltCapacity = AUTHORED_RUNTIME_CONFIG.conveyorSlotCount.value;

    this._initFromDescriptor();
    // Allow test-only override: if allowZeroSuctionDefault is set, force playing state
    if (this.options.allowZeroSuctionDefault) {
      this.state = STATE_PLAYING;
    }
  }

  _initFromDescriptor() {
    const { cols, rows, customGrid, bucketBoard, cellData } = this.descriptor || {};
    const width = cols;
    const height = rows;

    // Initialise belt capacity from runtime config (5 slots in Phase 2; + button gated to Phase 3)
    this.beltCapacity = AUTHORED_RUNTIME_CONFIG.conveyorSlotCount.value;

    // --- Extract buckets, blockers, empties from bucketBoard ---
    this.buckets = [];
    this.blockers = [];
    this.empties = [];
    this.specialCells = [];
    this.bucketCellsByIndex = [];

    // Use bucketBoard's own width/height for extraction, falling back to descriptor cols/rows
    const extWidth = bucketBoard ? bucketBoard.width : cols;
    const extHeight = bucketBoard ? bucketBoard.height : rows;

    if (bucketBoard && Array.isArray(bucketBoard.cells)) {
      try {
        // Pass cols/rows — extractAuthoredBoard destructs those (not width/height)
        const board = extractAuthoredBoard(Object.assign(
          { cellData: bucketBoard.cells, cols: extWidth, rows: extHeight },
          bucketBoard
        ));
        this.buckets = board.buckets;
        this.blockers = board.blockers;
        this.tunnels = board.tunnels || [];
        this.empties = board.empties;
        this.specialCells = board.specialCells;
        this.bucketCellsByIndex = board.bucketCellsByIndex;
      } catch (e) {
        // extractAuthoredBoard may fail; keep buckets empty and derive later.
      }
    }
    // If still no buckets, initialise to empty array
    this.buckets = this.buckets || [];
    // If still no blockers, initialise to empty array
    this.blockers = this.blockers || [];
    this.tunnels = this.tunnels || [];
    this.lastTunnelSpawns = [];

    // --- Map bucket colorId from customGrid position / value ---
    // Buckets have a 'value' property (0, 1, ...) from the level data,
    // but no 'colorId'. Map it to string IDs like "c0", "c1" to match
    // the board's colourGrainTotals keys.
    for (const b of this.buckets) {
      // Try to get colourId from the bucket's own cellData value first
      if (b.value !== undefined && b.value !== null) {
        b.colorId = 'c' + b.value;
      } else if (b.colorId === undefined) {
        // Fall back to customGrid position for this bucket
        const gridIndex = b.boardY * cols + b.boardX;
        if (customGrid && Array.isArray(customGrid) && customGrid[gridIndex] !== undefined) {
          b.colorId = customGrid[gridIndex];
        }
      }
    }

    // --- Grain board: use customGrid for colour indices; never let cellData override ---
    // customGrid comes from level.chunks.map((colorIndex) => palette[colorIndex]) — string IDs like "c0", "c1"
    // cellData is the original dense cell array with type/value/colorId properties
    // Priority for grain colours: customGrid > (cellData as flat colour index array)
    // We never let cellData objects override customGrid grain colours.
    let grainCells = customGrid;
    if (!Array.isArray(grainCells)) {
      grainCells = cellData;
    }
    // If grainCells is an array of primitives (colour indices), use it directly.
    // If it contains objects (cellData format), fall back to deterministic _initBoard.

    this.board = [];
    if (Array.isArray(grainCells) && grainCells.length === width * height && (grainCells[0] === null || typeof grainCells[0] !== 'object')) {
      // customGrid format: flat array of colour index primitives (e.g. "c0", "c1", or 0, 1, 2, ...)
      const flipY = Boolean(this.options.flipY);
      for (let y = 0; y < rows; y += 1) {
        const srcY = flipY ? (rows - 1 - y) : y;
        const row = [];
        for (let x = 0; x < cols; x += 1) {
          const cellIndex = srcY * cols + x;
          const colourId = grainCells[cellIndex] !== undefined ? grainCells[cellIndex] : (srcY * cols + x) % 16;
          row.push({ hasGrain: colourId !== null && colourId !== undefined, colourId });
        }
        this.board.push(row);
      }
    } else {
      // Fall back to original _initBoard behavior (deterministic positional colourIds)
      this.board = this._initBoard(cols, rows);
    }

// --- Build bucket position map from extracted buckets ---
 // Bucket positions take their colourId from the level's bucket values,
 // preserving real cell colours instead of artificial deterministic patterns.
 // Only set colourId on the board if the bucket has a valid string colour reference —
 // never overwrite customGrid grain colours with numeric bucket values.
 // Removed: previous code wrote bucketBoard colours onto the 32×32 sand grid,
 // corrupting grain colour totals and breaking conservation.


    // Picture locks (sealed sand pockets unlocked by hasKey: true buckets)
    this.pictureLocks = Array.isArray(this.descriptor?.pictureLocks)
      ? this.descriptor.pictureLocks.map((l, idx) => ({
          id: l.id ?? `lock-${idx}`,
          x: Math.floor(Number(l.x) || 0),
          y: Math.floor(Number(l.y) || 0),
          width: Math.max(1, Math.floor(Number(l.width) || 1)),
          height: Math.max(1, Math.floor(Number(l.height) || 1)),
          unlocked: Boolean(l.unlocked),
        }))
      : [];
    this.lastUnlockedPictureLocks = [];

    // Puffer Fish hazard state
    this.initPufferState(Boolean(this.descriptor?.pufferFish));

    // Live cellular-automata 1D Uint8Array grid (0 = empty, 1..N = color ID)
    this.caGrid = null;
    this._caPalette = [null];
    this._caColorToId = new Map();
    if (this.options.liveCellularMode) {
      this.caGrid = new Uint8Array(this.cols * this.rows);
      for (let y = 0; y < this.rows; y += 1) {
        for (let x = 0; x < this.cols; x += 1) {
          const cell = this.board[y]?.[x];
          if (!cell || !cell.hasGrain) continue;
          let id = this._caColorToId.get(cell.colourId);
          if (!id) {
            id = this._caPalette.length;
            this._caPalette.push(cell.colourId);
            this._caColorToId.set(cell.colourId, id);
          }
          this.caGrid[y * this.cols + x] = id;
        }
      }
      // Run `rows` settle steps immediately on init so floating sand drops to the bottom floor
      for (let s = 0; s < this.rows; s += 1) {
        this._stepCellularGrid();
      }
    }

    // Compute per-colour grain totals from actual board grains.
    // Count how many grains of each colour exist on the 32x32 board.
    this.colourGrainTotals = {};
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        const cell = this.board[y][x];
        if (cell && cell.hasGrain) {
          const cid = cell.colourId;
          this.colourGrainTotals[cid] = (this.colourGrainTotals[cid] || 0) + 1;
        }
      }
    }
    this.totalGrains = Object.values(this.colourGrainTotals).reduce((sum, n) => sum + n, 0);
    this.remainingGrains = this.totalGrains;

    if (this.descriptor?.isCustom && Number.isFinite(this.descriptor.beltCapacity)) {
      this.beltCapacity = Math.max(1, Math.min(8, Math.floor(this.descriptor.beltCapacity)));
    }

    // Initialize belt (5 seats, all empty) before seating pre-filled buckets
    this.belt = new Array(this.beltCapacity).fill(null);

    // --- Pre-filled belt buckets (beltBucketData) ---
    // Seated at level load per M6-SIM-03 / BCK-06.
    // Format from level data: [{slot: number, colorValue: number}].
    // Validation: 0 <= slot < beltCapacity, slot must be empty, colourValue maps to valid level colour.
    const preFilledEntries = [];
    if (Array.isArray(this.descriptor.beltBucketData)) {
      const slotCount = Math.max(1, this.beltCapacity);
      const claimedSlots = new Set();

      for (const bb of this.descriptor.beltBucketData) {
        const { slot, colorValue } = bb;
        if (!Number.isInteger(slot) || slot < 0 || slot >= slotCount) continue;
        if (claimedSlots.has(slot)) continue;
        const colourId = 'c' + colorValue;
        if (!this.colourGrainTotals[colourId]) continue;

        claimedSlots.add(slot);
        preFilledEntries.push({
          slot,
          bucket: {
            cellIndex: -(slot + 1),
            boardX: slot,
            boardY: 0,
            colorId: colourId,
          },
        });
      }
    }

    // Plan capacities across all tray buckets AND valid pre-filled belt buckets
    // so sum(tray capacities) + sum(belt capacities) === sum(colourGrainTotals) === 1024.
    const allBucketsForPlanning = [
      ...this.buckets,
      ...preFilledEntries.map((entry) => entry.bucket),
    ];
    this.capacities = planBucketCapacities(this.colourGrainTotals, allBucketsForPlanning);

    for (const entry of preFilledEntries) {
      this.belt[entry.slot] = {
        bucket: entry.bucket,
        filled: 0,
        capacity: this.capacities[entry.bucket.cellIndex] ?? 0,
      };
    }

    // Initialise tray with all buckets (ascending cellIndex order)
    this.tray = [...this.buckets];

    // Determine playing state after full initialization:
    // - allowZeroSuctionDefault option is set (test-only forces playing)
    if (this.options.allowZeroSuctionDefault) {
      this.state = STATE_PLAYING;
    } else {
      this.state = STATE_AUTHORIED_PREVIEW;
    }
  }

  _initBoard(cols, rows) {
    // Initialize a 2D board where each cell position has one grain with a colour.
    // board[y][x] = { hasGrain: true, colourId: colourIndex }
    // Grains are indexed by cell position; total = cols * rows = 1024
    // colourId is assigned per cell position for deterministic replay
    // Use actual grain colours from source data where available (bucket positions),
    // falling back to deterministic positional colourId otherwise.
    const board = [];
    for (let y = 0; y < rows; y += 1) {
      const row = [];
      for (let x = 0; x < cols; x += 1) {
        // Default: deterministic colourId based on position (fallback if no source data)
        const defaultColourId = (y * cols + x) % 16; // 16 colours cycling through 1024 grains
        row.push({ hasGrain: true, colourId: defaultColourId });
      }
      board.push(row);
    }
    return board;
  }

  // Map of cellIndex → { boardX, boardY } for quick lookup
  // Computed once from the descriptor cellData during initialization.
  // Used by _initBoardOverride to map bucket cell indices to board positions.

  initPufferState(enabled) {
    this.pufferFish = Boolean(enabled);
    this.pufferState = this.pufferFish
      ? { active: false, boardX: -1, boardY: -1, tapsRemaining: 0, hopCooldown: 6.5, justLanded: false }
      : null;
  }

  stepPufferFish(dtSeconds, rng = Math.random) {
    if (!this.pufferFish || !this.pufferState) return;
    if (this.pufferState.active) return;
    const dtSec = Number.isFinite(dtSeconds) && dtSeconds > 0 ? dtSeconds : 0;
    this.pufferState.hopCooldown = Math.max(0, this.pufferState.hopCooldown - dtSec);
    if (this.pufferState.hopCooldown > 0) return;

    const candidates = (this.tray || []).filter(
      (b) => b && (b.iceLayers || 0) === 0 && this._checkBucketEligibility(b),
    );
    if (candidates.length === 0) {
      this.pufferState.hopCooldown = 1.5;
      return;
    }
    const chosen = candidates[Math.floor(rng() * candidates.length)];
    this.pufferState.active = true;
    this.pufferState.boardX = chosen.boardX;
    this.pufferState.boardY = chosen.boardY;
    this.pufferState.tapsRemaining = 2;
    this.pufferState.justLanded = true;
  }

  tapPufferFish() {
    if (!this.pufferFish || !this.pufferState || !this.pufferState.active) {
      return { hit: false };
    }
    this.pufferState.tapsRemaining -= 1;
    if (this.pufferState.tapsRemaining <= 0) {
      this.pufferState.active = false;
      this.pufferState.boardX = -1;
      this.pufferState.boardY = -1;
      this.pufferState.tapsRemaining = 0;
      this.pufferState.hopCooldown = 7.0;
      this.pufferState.justLanded = false;
      return { hit: true, chasedAway: true, tapsRemaining: 0 };
    }
    return { hit: true, chasedAway: false, tapsRemaining: this.pufferState.tapsRemaining };
  }

  _isBucketCoveredByPuffer(bucket) {
    return Boolean(
      this.pufferFish
      && this.pufferState?.active
      && bucket
      && bucket.boardX === this.pufferState.boardX
      && bucket.boardY === this.pufferState.boardY,
    );
  }

  step(dt, iterations = 1) {
    this.lastDrainEvents = [];
    if (this.state === STATE_AUTHORIED_PREVIEW && this.options.liveCellularMode && this.caGrid) {
      this._stepCellularGrid();
      return this.state;
    }
    if (this.state !== STATE_PLAYING) return this.state;

    if (this.pufferFish && this.pufferState) {
      const dtSec = Number.isFinite(dt) && dt > 0 ? (dt > 1 ? dt / 1000 : dt) : 0;
      this.stepPufferFish(dtSec);
    }

    this.stepCount += iterations;

    if (this.options.liveCellularMode && this.caGrid) {
      this._checkBucketExits();
      const grainsBeforeCollection = this.remainingGrains;
      this._collectAtBeltStep();
      const caSteps = Math.max(2, Number.isFinite(iterations) ? iterations : 1);
      for (let s = 0; s < caSteps; s += 1) {
        this._stepCellularGrid();
      }
      this._checkWinLose();

      if (this.isJamming && this.loseDelayRemainingMs > 0) {
        this.loseDelayRemainingMs -= dt;
        if (this.loseDelayRemainingMs <= 0) {
          this.state = STATE_LOST;
          this.isJamming = false;
        }
      }
      const grainsCollectedThisStep = grainsBeforeCollection - this.remainingGrains;
      const beltFull = this.belt.every(s => s !== null);
      if (beltFull && grainsCollectedThisStep === 0) {
        this.loseCheckFrames += 1;
        if (this.loseCheckFrames >= 4 && !this.isJamming) {
          this.loseDelayRemainingMs = this.options.secondChanceEnabled ? 600 : 1200;
          this.isJamming = true;
        }
      } else {
        this.loseCheckFrames = 0;
        if (grainsCollectedThisStep > 0 && this.isJamming) {
          this.isJamming = false;
        }
      }
      return this.state;
    }

    // 1. Settling: deterministic bottom-up sweep; straight/diagonal bounded by authored steps
    this._settleGrains();

    // 2. Bucket exits at capacity
    this._checkBucketExits();

    // 3. Capture grain count BEFORE collection (for jam detection & conservation)
    const grainsBeforeCollection = this.remainingGrains;

    // 4. Sand collection from bottom-edge only
    this._collectAtBeltStep();

    // In live paced mode, settle immediately after collection so drained bottom cells
    // collapse smoothly from the top without leaving internal holes in the sand pile.
    if (Number.isFinite(this.options.maxCollectPerSeatPerStep) && this.options.maxCollectPerSeatPerStep > 0) {
      for (let pass = 0; pass < 24; pass += 1) {
        if (!this._settleGrains()) break;
      }
    }

    // 5. Check win/lose conditions
    this._checkWinLose();

    // 6. Decrement lose delay timer if jamming — use elapsed dt, not iterations
    if (this.isJamming && this.loseDelayRemainingMs > 0) {
      this.loseDelayRemainingMs -= dt;
      if (this.loseDelayRemainingMs <= 0) {
        this.state = STATE_LOST;
        this.isJamming = false;
      }
    }

    // 7. After collection, determine how many grains were collected this step.
    //    This enables jam cancellation and debounce advancement.
    const grainsAfterCollection = this.remainingGrains;
    const grainsCollectedThisStep = grainsBeforeCollection - grainsAfterCollection;

    // 8. Lose debounce: advance only when belt full and no collection this step.
    //    Reset when collection happens, cancelling any active jam.
    const beltFull = this.belt.every(s => s !== null);
    if (beltFull && grainsCollectedThisStep === 0) {
      // No collection this step and belt is full — advance debounce
      this.loseCheckFrames += 1;
      if (this.loseCheckFrames >= 4 && !this.isJamming) {
        this.loseDelayRemainingMs = this.options.secondChanceEnabled ? 600 : 1500;
        this.isJamming = true;
      }
    } else {
      // Collection happened or belt not full — reset debounce
      this.loseCheckFrames = 0;
      // If we were jamming but collection happened now, cancel the jam
      if (grainsCollectedThisStep > 0 && this.isJamming) {
        this.isJamming = false;
      }
    }

    return this.state;
  }

  _checkBucketExits() {
    // If a bucket's filled count reaches its capacity, it exits the belt and frees the slot.
    // Grain accounting is handled by _collectAtBeltStep; no additional drainedTotal increment here.
    for (let i = 0; i < this.belt.length; i += 1) {
      const seat = this.belt[i];
      if (!seat || !seat.bucket) continue;
      if (seat.filled >= (seat.capacity ?? this.capacities[seat.bucket.cellIndex] ?? 0)) {
        // bucket exits: free slot
        this.belt[i] = null;
      }
    }
  }

  _collectAtBeltStep() {
    // Collect matching-colour grains from the bottom-edge rows only.
    // effectiveSuctionRows = authored suctionRowCount when >0, else experimental 6 only with gate open.
    let effectiveSuctionRows = this.descriptor.suctionRowCount > 0
      ? this.descriptor.suctionRowCount
      : (this.options.experimentalSuctionRowsWhenZero || 6);
    // Clamp to grid height
    effectiveSuctionRows = Math.min(effectiveSuctionRows, this.rows);

    // For each belt seat, collect matching-colour grains from the collection zone
    for (let i = 0; i < this.belt.length; i += 1) {
      const seat = this.belt[i];
      if (!seat || !seat.bucket) continue;

      const bucket = seat.bucket;
      const colourId = bucket.colorId ?? 0;

      // Determine the starting row for collection (bottom edge, up effectiveSuctionRows rows up)
      const collectionStart = Math.max(this.rows - effectiveSuctionRows, 0);

      // Maximum grains we can collect this seat this step
      const rawMaxCollect = seat.capacity - (seat.filled || 0);
      const stepCap = this.options.proportionalDrain
        ? computeProportionalDrainRate(seat.capacity)
        : (Number.isFinite(this.options.maxCollectPerSeatPerStep) && this.options.maxCollectPerSeatPerStep > 0
            ? Math.floor(this.options.maxCollectPerSeatPerStep)
            : rawMaxCollect);
      const maxCollect = Math.min(rawMaxCollect, stepCap);

      // grainsToCollect tracked per seat
      let grainsToCollect = 0;
      seat._blockedUnderSand = false;

      // For each belt seat, collect matching-colour grains strictly from the bottom floor (y = rows - 1),
      // only checking y = rows - 2 if the floor pixel in that column is already empty.
      if (this.options.liveCellularMode && this.caGrid) {
        if (Number.isInteger(seat._gridMinX) && Number.isInteger(seat._gridMaxX)) {
          const minX = Math.max(0, seat._gridMinX);
          const maxX = Math.min(this.cols - 1, seat._gridMaxX);
          let hasAnySandAbove = false;
          const tryDrainColumn = (x) => {
            if (x < minX || x > maxX || grainsToCollect >= maxCollect) return;
            const bottomY = this.rows - 1;
            const bottomIdx = bottomY * this.cols + x;
            const bottomVal = this.caGrid[bottomIdx];
            let targetY = -1;
            let targetIdx = -1;
            let targetVal = 0;

            if (bottomVal !== 0) {
              if (this._isCellInLockedPictureLock(x, bottomY)) return;
              hasAnySandAbove = true;
              if (this._caPalette[bottomVal] !== colourId) return;
              targetY = bottomY;
              targetIdx = bottomIdx;
              targetVal = bottomVal;
            } else if (this.rows >= 2) {
              const aboveY = this.rows - 2;
              const aboveIdx = aboveY * this.cols + x;
              const aboveVal = this.caGrid[aboveIdx];
              if (aboveVal === 0 || this._isCellInLockedPictureLock(x, aboveY)) return;
              hasAnySandAbove = true;
              if (this._caPalette[aboveVal] !== colourId) return;
              targetY = aboveY;
              targetIdx = aboveIdx;
              targetVal = aboveVal;
            }

            if (targetVal === 0) return;
            this.caGrid[targetIdx] = 0;
            const cell = this.board[targetY]?.[x];
            if (cell) cell.hasGrain = false;
            grainsToCollect += 1;
            if (this.lastDrainEvents.length < 24) {
              this.lastDrainEvents.push({ x, y: targetY, colorId: colourId, seatIndex: i });
            }
          };
          const midX = Math.floor((minX + maxX) / 2);
          const halfSpan = Math.max(0, maxX - minX);
          for (let r = 0; r <= halfSpan && grainsToCollect < maxCollect; r += 1) {
            tryDrainColumn(midX + r);
            if (r > 0) tryDrainColumn(midX - r);
          }
          if (grainsToCollect === 0 && hasAnySandAbove) {
            seat._blockedUnderSand = true;
          }
        }
      } else {
        const startX = Number.isFinite(this.options.maxCollectPerSeatPerStep)
          ? (this.stepCount * 7 + i * 11) % this.cols
          : 0;
        for (let y = this.rows - 1; y >= collectionStart; y -= 1) {
          for (let dx = 0; dx < this.cols; dx += 1) {
            const x = (startX + dx) % this.cols;
            const cell = this.board[y]?.[x];
            if (!cell || !cell.hasGrain) continue;
            if (this._isCellInLockedPictureLock(x, y)) continue;
            if (cell.colourId !== colourId) continue;

            // Collect this grain: remove from board if we still have capacity
            if (grainsToCollect >= maxCollect) break;

            // Collect this grain: remove from board
            cell.hasGrain = false;
            grainsToCollect += 1;
            if (this.lastDrainEvents.length < 18) {
              this.lastDrainEvents.push({ x, y, colorId: colourId, seatIndex: i });
            }
          }
          if (grainsToCollect >= maxCollect) break;
        }
      }

      // Update bucket fill and grain accounting
      if (grainsToCollect > 0) {
        seat.filled += grainsToCollect;
        this.remainingGrains -= grainsToCollect;
        this.drainedTotal += grainsToCollect;
      }
    }
  }

  _isCellInLockedPictureLock(x, y) {
    if (!Array.isArray(this.pictureLocks) || this.pictureLocks.length === 0) return false;
    for (const lock of this.pictureLocks) {
      if (!lock || lock.unlocked) continue;
      if (
        x >= lock.x &&
        x < lock.x + lock.width &&
        y >= lock.y &&
        y < lock.y + lock.height
      ) {
        return true;
      }
    }
    return false;
  }

  _stepCellularGrid() {
    const grid = this.caGrid;
    const w = this.cols;
    const h = this.rows;
    const isEmpty = (x, y) => {
      if (x < 0 || x >= w || y < 0 || y >= h) return false;
      if (this._isCellInLockedPictureLock(x, y)) return false;
      return grid[y * w + x] === 0;
    };
    const move = (sx, sy, dx, dy) => {
      const sIdx = sy * w + sx;
      const dIdx = dy * w + dx;
      const val = grid[sIdx];
      grid[dIdx] = val;
      grid[sIdx] = 0;
      const sCell = this.board[sy]?.[sx];
      const dCell = this.board[dy]?.[dx];
      if (sCell && dCell) {
        dCell.hasGrain = true;
        dCell.colourId = this._caPalette[val];
        sCell.hasGrain = false;
      }
    };

    for (let y = h - 2; y >= 0; y -= 1) {
      const leftToRight = Math.random() < 0.5;
      for (let i = 0; i < w; i += 1) {
        const x = leftToRight ? i : (w - 1 - i);
        if (grid[y * w + x] === 0) continue;
        if (this._isCellInLockedPictureLock(x, y)) continue;
        if (isEmpty(x, y + 1)) {
          move(x, y, x, y + 1);
        } else {
          const dir = Math.random() < 0.5 ? -1 : 1;
          if (isEmpty(x + dir, y + 1)) {
            move(x, y, x + dir, y + 1);
          } else if (isEmpty(x - dir, y + 1)) {
            move(x, y, x - dir, y + 1);
          }
        }
      }
    }
    this.settlingTicks += 1;
  }

  _settleGrains() {
    // M5: Void-driven grain settling with bottom-edge suction.
    // Snapshot the board at tick start to resolve occupancy conflicts
    // when grains move into destinations earlier in the same tick.
    const boardSnapshot = this.board.map(row =>
      row.map(cell => ({ hasGrain: cell.hasGrain, colourId: cell.colourId })),
    );

    // Identify void positions: board cells where a bucket just departed.
    // Only mark buckets that have actually departed (removed from tray) as voids.
    const voidPositions = new Set();
    for (let i = 0; i < this.buckets.length; i += 1) {
      if (this.tray[i] === null) {
        const bucket = this.buckets[i];
        voidPositions.add(`${bucket.boardX},${bucket.boardY}`);
      }
    }

    // Determine the collection zone start row (bottom-edge suction).
    // Grains above this zone should be able to settle toward it.
    const effectiveSuctionRows =
      this.descriptor.suctionRowCount > 0
        ? this.descriptor.suctionRowCount
        : 6;
    const collectionStart = Math.max(this.rows - effectiveSuctionRows, 0);

    // Track destinations claimed this tick to prevent two grains
    // from moving into the same cell.
    const destinationClaims = new Set();

    // Perform deterministic bottom-up grain shift.
    // Iterate rows from bottom to top (row = rows-1 down to 1).
    // Grains shift toward the collection edge (bottom/positive y direction).

    // Track which grains moved this tick for deterministic replay.
    const movedGrains = new Set();

    // Read movement step limits from descriptor level data, with safe defaults.
    const stepStraight = this.descriptor.straightMoveStep != null ? this.descriptor.straightMoveStep : 4;
    const stepDiagonal = this.descriptor.diagonallyMoveStep != null ? this.descriptor.diagonallyMoveStep : 3;

    // Bottom-up sweep: start from the row just above the collection edge
    // and move grains toward the bottom (collection edge).
    for (let y = this.rows - 1; y >= 0; y -= 1) {
      for (let x = 0; x < this.cols; x += 1) {
        const cell = this.board[y][x];
        if (!cell || !cell.hasGrain) continue;

        // A grain is affected if there is a void in the path below it (same column),
        // if it sits directly on a void position, or if it is above the collection
        // zone and can settle toward the bottom-edge suction.
        const cellKey = `${x},${y}`;
        const grainIsOnVoid = voidPositions.has(cellKey);

        // Check if any cell below this grain (same column) is a void
        let voidBelow = false;
        for (let vy = y + 1; vy < this.rows; vy += 1) {
          if (voidPositions.has(`${x},${vy}`)) {
            voidBelow = true;
            break;
          }
        }

        // Allow any grain with an empty or void cell below/diagonal to settle downward.
        // Untouched full grids still remain static because every below/diagonal cell is occupied.

        // Try straight down first (within straightMoveStep).
        // Calculate candidate first, validate ALL conditions, THEN commit shift.
        let shiftDist = 0;
        while (shiftDist < stepStraight) {
          const candidateY = y + shiftDist + 1;
          // Validate board bounds - candidate must be strictly within the board.
          if (candidateY >= this.rows) break; // would move off board

          // Check type-2 blocker collision at candidate.
          const cellTypesMap = this._getCellTypesMap();
          const belowType = cellTypesMap[`${x},${candidateY}`];
          if (belowType === 2) break; // blocker never traversable

          // Check destination occupancy using snapshot + claims this tick.
          // A destination is occupied if it has a grain in the snapshot AND it is
          // not a void AND it has not already been claimed by another grain moving
          // there this tick. A destination that is a void, or is empty, is valid.
          const belowCell = boardSnapshot[candidateY]?.[x];
          const destHasGrainSnapshot = belowCell && belowCell.hasGrain;
          const destIsVoid = voidPositions.has(`${x},${candidateY}`);
          const destAlreadyClaimed = destinationClaims.has(`${x},${candidateY}`);

          // Stop if destination was occupied at tick start OR already claimed this tick
          if (destHasGrainSnapshot || destAlreadyClaimed) {
            break; // occupied or claimed - stop
          }

          // Valid empty/void destination: commit this shift distance.
          shiftDist += 1;
        }

        if (shiftDist > 0) {
          // Move the grain down by shiftDist cells.
          const targetY2 = y + shiftDist;
          // Remove grain from original position.
          cell.hasGrain = false;
          movedGrains.add(`${x},${y}`);
          // Claim the destination so no other grain moves here this tick.
          destinationClaims.add(`${x},${targetY2}`);

          // Place grain at new position - only if target cell exists within board.
          if (targetY2 < this.rows) {
            const targetCell = this.board[targetY2]?.[x];
            if (targetCell) {
              targetCell.hasGrain = true;
              targetCell.colourId = cell.colourId;
            }
          }

          // Mark as moved for deterministic replay.
          movedGrains.add(`${x},${targetY2}`);
        } else {
          // Try diagonal down-left (within diagonallyMoveStep).
          // Calculate candidate first, validate before incrementing shift.
          let diagShift = 0;
          let diagTargetX = x;
          let diagTargetY = y;
          const cellTypesMap = this._getCellTypesMap();
          while (diagShift < stepDiagonal) {
            // Check candidate boundaries: candidateX must be >= 0, candidateY < this.rows.
            const candidateX = diagTargetX - 1;
            const candidateY = diagTargetY + 1;
            if (candidateX < 0 || candidateY >= this.rows) break; // would move off board

            // Check type-2 blocker collision at candidate.
            const diagType = cellTypesMap[`${candidateX},${candidateY}`];
            if (diagType === 2) break; // blocker never traversable

            // Check destination occupancy using snapshot + claims this tick.
            const diagCell = boardSnapshot[candidateY]?.[candidateX];
            const diagHasGrainSnapshot = diagCell && diagCell.hasGrain;
            const diagIsVoid = voidPositions.has(`${candidateX},${candidateY}`);
            const diagAlreadyClaimed = destinationClaims.has(`${candidateX},${candidateY}`);

            if (diagHasGrainSnapshot || diagAlreadyClaimed) {
              break; // occupied or claimed - stop
            }

            // Valid move: commit this shift.
            diagShift += 1;
            diagTargetX = candidateX;
            diagTargetY = candidateY;
          }

          if (diagShift > 0) {
            // Move the grain diagonally down-left.
            cell.hasGrain = false;
            movedGrains.add(`${x},${y}`);
            destinationClaims.add(`${diagTargetX},${diagTargetY}`);

            const targetCell = this.board[diagTargetY]?.[diagTargetX];
            if (targetCell) {
              targetCell.hasGrain = true;
              targetCell.colourId = cell.colourId;
            }

            movedGrains.add(`${diagTargetX},${diagTargetY}`);
          } else {
            // Try diagonal down-right.
            diagShift = 0;
            diagTargetX = x;
            diagTargetY = y;
            const cellTypesMap = this._getCellTypesMap();
            while (diagShift < stepDiagonal) {
              // Check candidate boundaries: candidateX must be < this.cols, candidateY < this.rows.
              const candidateX = diagTargetX + 1;
              const candidateY = diagTargetY + 1;
              if (candidateX >= this.cols || candidateY >= this.rows) break; // would move off board

              // Check type-2 blocker collision at candidate.
              const diagType = cellTypesMap[`${candidateX},${candidateY}`];
              if (diagType === 2) break; // blocker never traversable

              // Check destination occupancy using snapshot + claims this tick.
              const diagCell = boardSnapshot[candidateY]?.[candidateX];
              const diagHasGrainSnapshot = diagCell && diagCell.hasGrain;
              const diagIsVoid = voidPositions.has(`${candidateX},${candidateY}`);
              const diagAlreadyClaimed = destinationClaims.has(`${candidateX},${candidateY}`);

              if (diagHasGrainSnapshot || diagAlreadyClaimed) {
                break; // occupied or claimed - stop
              }

              // Valid move: commit this shift.
              diagShift += 1;
              diagTargetX = candidateX;
              diagTargetY = candidateY;
            }

            if (diagShift > 0) {
              // Move the grain diagonally down-right.
              cell.hasGrain = false;
              movedGrains.add(`${x},${y}`);
              destinationClaims.add(`${diagTargetX},${diagTargetY}`);

              const targetCell = this.board[diagTargetY]?.[diagTargetX];
              if (targetCell) {
                targetCell.hasGrain = true;
                targetCell.colourId = cell.colourId;
              }

              movedGrains.add(`${diagTargetX},${diagTargetY}`);
            }
          }
        }
      }
    }
    return movedGrains.size > 0;
  }

  _checkWinLose() {
    // Win: all grains collected (and caGrid empty when liveCellularMode is active)
    if (this.options.liveCellularMode && this.caGrid) {
      let anyLeft = false;
      for (let i = 0; i < this.caGrid.length; i += 1) {
        if (this.caGrid[i] !== 0) {
          anyLeft = true;
          break;
        }
      }
      if (!anyLeft && !this.isPictureComplete) {
        this.remainingGrains = 0;
        this.isPictureComplete = true;
        this.state = STATE_WON;
      }
      return;
    }
    if (this.remainingGrains <= 0 && !this.isPictureComplete) {
      this.isPictureComplete = true;
      this.state = STATE_WON;
    }
  }

  hasActiveBeltMatch() {
    if (this.options.liveCellularMode && this.caGrid) {
      const caStart = Math.max(0, this.rows - 6);
      const activeColors = new Set();
      for (let i = 0; i < this.belt.length; i += 1) {
        const seat = this.belt[i];
        if (seat && seat.bucket && seat.filled < seat.capacity) {
          activeColors.add(seat.bucket.colorId);
        }
      }
      if (activeColors.size === 0) return false;
      for (let y = this.rows - 1; y >= caStart; y -= 1) {
        for (let x = 0; x < this.cols; x += 1) {
          const val = this.caGrid[y * this.cols + x];
          if (val !== 0 && activeColors.has(this._caPalette[val])) return true;
        }
      }
      return false;
    }
    return false;
  }

  isDeadlocked() {
    return this.belt.every((s) => s !== null) && !this.hasActiveBeltMatch();
  }

  sendBucketToBelt(trayIndex) {
    if (this.state !== STATE_PLAYING) return false;

    if (this.tray === undefined) {
      // Diagnostic: simulation not fully initialised
      return false;
    }

    const bucket = this.tray[trayIndex];
    if (!bucket) return false;

    const partnerIdx = bucket.linkId
      ? this.tray.findIndex((b, idx) => idx !== trayIndex && b && b.linkId === bucket.linkId)
      : -1;
    const partner = partnerIdx !== -1 ? this.tray[partnerIdx] : null;

    if (this._isBucketCoveredByPuffer(bucket) || (partner && this._isBucketCoveredByPuffer(partner))) {
      this.lastBlockedTap = { trayIndex, reason: 'puffer_fish' };
      return false;
    }

    if (partner) {
      if (
        (bucket.iceLayers || 0) > 0
        || (partner.iceLayers || 0) > 0
        || !this._checkBucketEligibility(bucket)
        || !this._checkBucketEligibility(partner)
      ) {
        this.lastBlockedTap = {
          trayIndex,
          partnerIndex: partnerIdx,
          linkId: bucket.linkId,
          reason: 'linked_blocked',
        };
        return false;
      }

      const freeSeats = [];
      for (let i = 0; i < this.beltCapacity && freeSeats.length < 2; i += 1) {
        if (this.belt[i] === null) freeSeats.push(i);
      }
      if (freeSeats.length < 2) {
        this.lastBlockedTap = {
          trayIndex,
          partnerIndex: partnerIdx,
          linkId: bucket.linkId,
          reason: 'need_2_slots',
        };
        return false;
      }

      this.tray[trayIndex] = null;
      this.tray[partnerIdx] = null;
      this.belt[freeSeats[0]] = {
        bucket,
        filled: 0,
        capacity: this.capacities[bucket.cellIndex] ?? 0,
        orientation: 'upright',
      };
      this.belt[freeSeats[1]] = {
        bucket: partner,
        filled: 0,
        capacity: this.capacities[partner.cellIndex] ?? 0,
        orientation: 'upright',
      };
      this.lastBlockedTap = null;
      this.lastIceCracks = [
        ...this._crackAdjacentIce(bucket.boardX, bucket.boardY),
        ...this._crackAdjacentIce(partner.boardX, partner.boardY),
      ];
      this.lastTunnelSpawns = [];
      this._dispenseTunnelsForClearedCell(bucket.boardX, bucket.boardY, trayIndex);
      this._dispenseTunnelsForClearedCell(partner.boardX, partner.boardY, partnerIdx);
      this._unlockNextPictureLockForBucket(bucket);
      this._unlockNextPictureLockForBucket(partner);
      this._revealEligibleMysteryBuckets();
      return true;
    }

    if ((bucket.iceLayers || 0) > 0) {
      this.lastBlockedTap = { trayIndex, reason: 'frozen' };
      return false;
    }

    // Validate eligibility: 4-dir BFS to y===0
    const eligibility = this._checkBucketEligibility(bucket);
    if (!eligibility) {
      this.lastBlockedTap = { trayIndex, reason: 'not eligible' };
      return false;
    }

    // Seat in a free belt slot (first available, circular)
    let seatIndex = -1;
    for (let i = 0; i < this.beltCapacity; i += 1) {
      if (this.belt[i] === null) {
        seatIndex = i;
        break;
      }
    }
    if (seatIndex === -1) return false; // no free slots

    // Remove from tray, seat in belt
    this.tray[trayIndex] = null;
    const capacity = this.capacities[bucket.cellIndex] ?? 0;
    this.belt[seatIndex] = {
      bucket,
      filled: 0,
      capacity,
      orientation: 'upright',
    };

    // Crack orthogonally adjacent frozen buckets, dispense tunnels, unlock any pictureLock if bucket hasKey, and reveal mystery buckets
    this.lastIceCracks = this._crackAdjacentIce(bucket.boardX, bucket.boardY);
    this.lastTunnelSpawns = [];
    this._dispenseTunnelsForClearedCell(bucket.boardX, bucket.boardY, trayIndex);
    this._unlockNextPictureLockForBucket(bucket);
    this._revealEligibleMysteryBuckets();

    return true;
  }

  _dispenseTunnelsForClearedCell(clearedX, clearedY, trayIndex) {
    if (!Array.isArray(this.tunnels) || this.tunnels.length === 0) return null;
    for (const tunnel of this.tunnels) {
      if (!tunnel || !Array.isArray(tunnel.queue) || tunnel.queue.length === 0) continue;
      const [ex, ey] = getTunnelExitCoord(tunnel.boardX, tunnel.boardY, tunnel.dir);
      if (ex !== clearedX || ey !== clearedY) continue;

      const next = tunnel.queue.shift();
      const trayW = this.descriptor?.bucketBoard?.width || 5;
      const cellIndex = clearedY * trayW + clearedX;
      const value = next.value ?? (Number(String(next.colorId).replace(/^c/, '')) || 0);
      const spawned = {
        cellIndex,
        boardX: clearedX,
        boardY: clearedY,
        value,
        colorId: next.colorId,
        direction: 1,
        mystery: false,
        iceLayers: 0,
        hasKey: false,
        linkId: null,
      };
      this.tray[trayIndex] = spawned;
      this.capacities[cellIndex] = next.capacity ?? 80;
      const bIdx = this.buckets.findIndex((b) => b && b.cellIndex === cellIndex);
      if (bIdx !== -1) this.buckets[bIdx] = spawned;
      else this.buckets.push(spawned);

      const boardCells = this.descriptor?.bucketBoard?.cells;
      if (Array.isArray(boardCells)) {
        boardCells[cellIndex] = { type: 1, value, direction: 1 };
        if (boardCells[tunnel.cellIndex]) {
          boardCells[tunnel.cellIndex] = {
            ...boardCells[tunnel.cellIndex],
            queue: tunnel.queue.map((q) => ({ ...q })),
          };
        }
      }

      const ev = {
        tunnelCellIndex: tunnel.cellIndex,
        tunnelX: tunnel.boardX,
        tunnelY: tunnel.boardY,
        dir: tunnel.dir,
        exitX: clearedX,
        exitY: clearedY,
        cellIndex,
        trayIndex,
        bucket: spawned,
      };
      this.lastTunnelSpawns.push(ev);
      return ev;
    }
    return null;
  }

  _unlockNextPictureLockForBucket(bucket) {
    if (!bucket || !bucket.hasKey) return null;
    bucket.hasKey = false;
    if (!Array.isArray(this.pictureLocks)) return null;
    const lock = this.pictureLocks.find((l) => l && !l.unlocked);
    if (!lock) return null;
    lock.unlocked = true;
    const ev = { ...lock };
    if (!Array.isArray(this.lastUnlockedPictureLocks)) {
      this.lastUnlockedPictureLocks = [];
    }
    this.lastUnlockedPictureLocks.push(ev);
    if (this.options.liveCellularMode && this.caGrid) {
      for (let s = 0; s < this.rows; s += 1) {
        this._stepCellularGrid();
      }
    }
    return ev;
  }

  _crackAdjacentIce(boardX, boardY) {
    const cracks = [];
    if (!Array.isArray(this.tray)) return cracks;
    for (let i = 0; i < this.tray.length; i += 1) {
      const b = this.tray[i];
      if (!b || (b.iceLayers || 0) <= 0) continue;
      const dist = Math.abs(b.boardX - boardX) + Math.abs(b.boardY - boardY);
      if (dist === 1) {
        b.iceLayers = Math.max(0, b.iceLayers - 1);
        cracks.push({
          cellIndex: b.cellIndex,
          boardX: b.boardX,
          boardY: b.boardY,
          remainingLayers: b.iceLayers,
        });
      }
    }
    return cracks;
  }

  _revealEligibleMysteryBuckets() {
    const revealed = [];
    if (!Array.isArray(this.tray)) return revealed;
    for (let i = 0; i < this.tray.length; i += 1) {
      const b = this.tray[i];
      if (!b || !b.mystery) continue;
      if (this._checkBucketEligibility(b)) {
        b.mystery = false;
        revealed.push(b.cellIndex);
      }
    }
    this.lastRevealedMysteryIds = revealed;
    return revealed;
  }

  _checkBucketEligibility(bucket) {
    // 4-directional BFS from bucket's board position to row y===0
    // Walkable = empty cells; blockers never walkable; live buckets block passage.
    // The target bucket itself does not block its own eligibility path.
    // Null entries in the active tray are skipped safely.
    const cellTypesMap = this._getCellTypesMap();
    const startX = bucket.boardX;
    const startY = bucket.boardY;
    const visited = new Set();
    const queue = [[startX, startY]];
    visited.add(`${startX},${startY}`);
    const trayW = this.descriptor?.bucketBoard?.width || 5;
    const trayH = this.descriptor?.bucketBoard?.height || 4;
    const width = Math.max(trayW, ...this.buckets.map((b) => (b?.boardX ?? 0) + 1));
    const height = Math.max(trayH, ...this.buckets.map((b) => (b?.boardY ?? 0) + 1));
    // Exclude only the target bucket from blocking; all other live buckets block.
    const targetCellIndex = bucket.cellIndex;

    while (queue.length > 0) {
      const [x, y] = queue.shift();
      if (y === 0) return true;

      const directions = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (const [dx, dy] of directions) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        const posKey = `${nx},${ny}`;
        if (visited.has(posKey)) continue;
        const cellType = cellTypesMap[posKey];
        if (cellType === 2 || cellType === 'tunnel' || cellType === 3) continue; // blocker/tunnel never walkable
        // Live bucket cells block passage, but exclude the target bucket itself
        const isLiveBucket = this.tray.some(
          (b) => b !== null && b.cellIndex !== targetCellIndex && b.boardX === nx && b.boardY === ny,
        );
        if (isLiveBucket) continue;
        // type 0 (empty) or undefined → walkable
        visited.add(posKey);
        queue.push([nx, ny]);
      }
    }
    return false;
  }

  _getCellTypesMap() {
    // Build a map of board position → type from descriptor cellData.
    // Simplified: returns a map based on this.buckets, this.blockers, this.empties.
    const map = {};
    for (const b of this.buckets) {
      map[`${b.boardX},${b.boardY}`] = 1;
    }
    for (const bl of this.blockers) {
      map[`${bl.boardX},${bl.boardY}`] = 2;
    }
    for (const t of this.tunnels || []) {
      map[`${t.boardX},${t.boardY}`] = 'tunnel';
    }
    for (const e of this.empties) {
      map[`${e.boardX},${e.boardY}`] = 0;
    }
    return map;
  }

  applyClearBooster(seatIndex) {
    if (this.state !== STATE_PLAYING) return false;
    if (this.clearStock <= 0) return false;
    if (!Number.isInteger(seatIndex) || seatIndex < 0 || seatIndex >= this.belt.length) return false;

    const seat = this.belt[seatIndex];
    if (!seat || !seat.bucket) return false;

    const colourId = seat.bucket.colorId;
    let grainsCollected = 0;
    const maxCollect = Math.max(0, seat.capacity - seat.filled);

    if (maxCollect > 0) {
      for (let y = this.rows - 1; y >= 0; y -= 1) {
        for (let x = 0; x < this.cols; x += 1) {
          const cell = this.board[y]?.[x];
          if (!cell || !cell.hasGrain) continue;
          if (cell.colourId !== colourId) continue;

          cell.hasGrain = false;
          if (this.caGrid) this.caGrid[y * this.cols + x] = 0;
          grainsCollected += 1;
          if (grainsCollected >= maxCollect) break;
        }
        if (grainsCollected >= maxCollect) break;
      }
    }

    seat.filled += grainsCollected;
    this.remainingGrains -= grainsCollected;
    this.drainedTotal += grainsCollected;
    this.clearStock -= 1;

    if (seat.filled >= seat.capacity) {
      this.belt[seatIndex] = null;
    }

    return true;
  }

  /**
   * Magnet target-pick: pulls ANY chosen tray bucket (even buried/blocked ones)
   * directly onto the first open conveyor belt slot.
   */
  sendBucketViaMagnet(trayIndex) {
    if (this.state !== STATE_PLAYING) return false;
    if (!Array.isArray(this.tray)) return false;
    const bucket = this.tray[trayIndex];
    if (!bucket || bucket.isMechanicLocked) return false;

    const emptyIndex = this.belt.findIndex((seat) => seat === null);
    if (emptyIndex === -1) return false;

    const capacity = this.capacities[bucket.cellIndex] ?? 0;
    const cracks = [];
    if (bucket.mystery) {
      bucket.mystery = false;
    }
    if ((bucket.iceLayers || 0) > 0) {
      bucket.iceLayers = 0;
      cracks.push({
        cellIndex: bucket.cellIndex,
        boardX: bucket.boardX,
        boardY: bucket.boardY,
        remainingLayers: 0,
      });
    }
    if (bucket.linkId) {
      const partner = this.tray.find((b, idx) => idx !== trayIndex && b && b.linkId === bucket.linkId);
      if (partner) partner.linkId = null;
      bucket.linkId = null;
    }
    if (this._isBucketCoveredByPuffer(bucket)) {
      this.pufferState.active = false;
      this.pufferState.boardX = -1;
      this.pufferState.boardY = -1;
      this.pufferState.tapsRemaining = 0;
      this.pufferState.hopCooldown = 7.0;
      this.pufferState.justLanded = false;
    }
    this.belt[emptyIndex] = {
      bucket,
      filled: 0,
      capacity,
      orientation: 'upright',
    };
    this.tray[trayIndex] = null;
    this.lastBlockedTap = null;
    this.lastIceCracks = [...cracks, ...this._crackAdjacentIce(bucket.boardX, bucket.boardY)];
    this.lastTunnelSpawns = [];
    this._dispenseTunnelsForClearedCell(bucket.boardX, bucket.boardY, trayIndex);
    this._unlockNextPictureLockForBucket(bucket);
    this._revealEligibleMysteryBuckets();
    return true;
  }

  /**
   * Magnet power-up: finds the most common color in the bottom 6 rows,
   * pulls a matching waiting bucket onto an open belt slot (or uses an existing
   * matching belt bucket), and fills up to 50% of its capacity from those bottom grains.
   */
  applyMagnetPowerUp() {
    if (this.state !== STATE_PLAYING) return { success: false, reason: 'not_playing' };
    const startY = Math.max(0, this.rows - 6);
    const counts = new Map();
    for (let y = this.rows - 1; y >= startY; y -= 1) {
      for (let x = 0; x < this.cols; x += 1) {
        const cid = this.caGrid
          ? this._caPalette[this.caGrid[y * this.cols + x]]
          : (this.board[y]?.[x]?.hasGrain ? this.board[y][x].colourId : null);
        if (!cid) continue;
        counts.set(cid, (counts.get(cid) || 0) + 1);
      }
    }
    if (counts.size === 0) return { success: false, reason: 'no_grains' };

    const sortedColors = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([cid]) => cid);
    let targetSeatIdx = -1;
    let targetColorId = null;

    for (const cid of sortedColors) {
      const openIdx = this.belt.findIndex((s) => s === null);
      if (openIdx !== -1) {
        // Prioritize buried/blocked bottom-key buckets (row 2-3 pockets) before eligible front buckets
        const matchingCandidates = [];
        for (let ti = 0; ti < this.tray.length; ti += 1) {
          const b = this.tray[ti];
          if (!b || b.colorId !== cid || b.isMechanicLocked) continue;
          const isElig = this._checkBucketEligibility(b);
          matchingCandidates.push({ ti, b, buriedScore: (isElig ? 0 : 100) + (b.boardY ?? 0) * 10 });
        }
        matchingCandidates.sort((a, b) => b.buriedScore - a.buriedScore);
        const bestCand = matchingCandidates[0];
        if (bestCand && this.sendBucketViaMagnet(bestCand.ti)) {
          targetSeatIdx = this.belt.findIndex((s) => s && s.bucket && s.bucket.cellIndex === bestCand.b.cellIndex);
          if (targetSeatIdx === -1) targetSeatIdx = openIdx;
          targetColorId = cid;
          break;
        }
      }
      const existingIdx = this.belt.findIndex((s) => s && s.bucket && s.bucket.colorId === cid && s.filled < s.capacity);
      if (existingIdx !== -1) {
        targetSeatIdx = existingIdx;
        targetColorId = cid;
        break;
      }
    }

    if (targetSeatIdx === -1 || !targetColorId) {
      return { success: false, reason: 'no_matching_bucket' };
    }

    const seat = this.belt[targetSeatIdx];
    const halfCap = Math.max(1, Math.floor(seat.capacity * 0.5));
    const maxDrain = Math.min(halfCap, seat.capacity - seat.filled);
    let drained = 0;

    for (let y = this.rows - 1; y >= startY && drained < maxDrain; y -= 1) {
      for (let x = 0; x < this.cols && drained < maxDrain; x += 1) {
        const cell = this.board[y]?.[x];
        if (!cell || !cell.hasGrain || cell.colourId !== targetColorId) continue;
        cell.hasGrain = false;
        if (this.caGrid) this.caGrid[y * this.cols + x] = 0;
        drained += 1;
        this.lastDrainEvents.push({ x, y, colorId: targetColorId, seatIndex: targetSeatIdx });
      }
    }

    seat.filled += drained;
    this.remainingGrains -= drained;
    this.drainedTotal += drained;
    if (seat.filled >= seat.capacity) {
      this.belt[targetSeatIdx] = null;
    }
    this._checkWinLose();
    const eligibilityMap = this.getBucketEligibilityMap();
    return { success: true, colorId: targetColorId, seatIndex: targetSeatIdx, drained, eligibilityMap };
  }

  /**
   * Shuffle power-up: randomly permutes colorId/value/capacity assignments
   * of all waiting buckets in the staging tray while preserving capacity conservation.
   */
  applyShufflePowerUp(rng = Math.random) {
    if (this.state !== STATE_PLAYING) return { success: false, reason: 'not_playing' };
    const indices = [];
    for (let i = 0; i < this.tray.length; i += 1) {
      if (this.tray[i] && !this.tray[i].isMechanicLocked) indices.push(i);
    }
    if (indices.length < 2) return { success: false, reason: 'insufficient_buckets' };

    const payloads = indices.map((idx) => {
      const b = this.tray[idx];
      return {
        colorId: b.colorId,
        value: b.value,
        capacity: this.capacities[b.cellIndex],
      };
    });
    for (let i = payloads.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      [payloads[i], payloads[j]] = [payloads[j], payloads[i]];
    }
    indices.forEach((idx, k) => {
      const b = this.tray[idx];
      b.colorId = payloads[k].colorId;
      b.value = payloads[k].value;
      if (payloads[k].capacity !== undefined) {
        this.capacities[b.cellIndex] = payloads[k].capacity;
      }
    });
    return { success: true, shuffledCount: indices.length };
  }

  /**
   * Clear (Instant Fill) power-up: picks the active belt bucket with the highest
   * current fill percentage (or front eligible tray bucket) and drains its remaining
   * matching grains bottom-to-top.
   */
  applyClearBestPowerUp() {
    if (this.state !== STATE_PLAYING) return { success: false, reason: 'not_playing' };
    let bestSeatIdx = -1;
    let bestRatio = -1;
    for (let i = 0; i < this.belt.length; i += 1) {
      const s = this.belt[i];
      if (!s || !s.bucket || s.filled >= s.capacity) continue;
      const ratio = s.capacity > 0 ? s.filled / s.capacity : 0;
      if (ratio > bestRatio) {
        bestRatio = ratio;
        bestSeatIdx = i;
      }
    }
    if (bestSeatIdx === -1) {
      const trayIdx = this.tray.findIndex((b, idx) => b && this._checkBucketEligibility(b));
      if (trayIdx !== -1 && this.sendBucketToBelt(trayIdx)) {
        bestSeatIdx = this.belt.findIndex((s) => s && s.bucket && s.filled < s.capacity);
      }
    }
    if (bestSeatIdx === -1) return { success: false, reason: 'no_target_bucket' };

    const seat = this.belt[bestSeatIdx];
    const colourId = seat.bucket.colorId;
    const maxCollect = Math.max(0, seat.capacity - seat.filled);
    let drained = 0;
    for (let y = this.rows - 1; y >= 0 && drained < maxCollect; y -= 1) {
      for (let x = 0; x < this.cols && drained < maxCollect; x += 1) {
        const cell = this.board[y]?.[x];
        if (!cell || !cell.hasGrain || cell.colourId !== colourId) continue;
        if (this._isCellInLockedPictureLock(x, y)) continue;
        cell.hasGrain = false;
        if (this.caGrid) this.caGrid[y * this.cols + x] = 0;
        drained += 1;
      }
    }
    if (drained === 0) return { success: false, reason: 'ineffective' };

    seat.filled += drained;
    this.remainingGrains -= drained;
    this.drainedTotal += drained;
    if (seat.filled >= seat.capacity) {
      this.belt[bestSeatIdx] = null;
    }
    this._checkWinLose();
    return { success: true, seatIndex: bestSeatIdx, colorId: colourId, drained };
  }

  applyAddSlotBooster() {
    if (this.state !== STATE_PLAYING) return false;
    const maxSlots = AUTHORED_RUNTIME_CONFIG.maxConveyorSlotCount.value;
    if (this.beltCapacity >= maxSlots) return false;

    this.beltCapacity += 1;
    this.belt.push(null);
    getSpacingForSlotCount(this.beltCapacity);

    return true;
  }

  applyClearRevive() {
    if (this.state !== STATE_LOST) return false;

    const targetCount = AUTHORED_RUNTIME_CONFIG.revive.bucketCount.value;
    let cleared = 0;
    for (let i = 0; i < this.belt.length && cleared < targetCount; i += 1) {
      const seat = this.belt[i];
      if (!seat || !seat.bucket) continue;

      const colourId = seat.bucket.colorId;
      const maxDrain = Math.max(0, seat.capacity - seat.filled);
      let drained = 0;
      if (maxDrain > 0) {
        for (let y = this.rows - 1; y >= 0; y -= 1) {
          for (let x = 0; x < this.cols; x += 1) {
            const cell = this.board[y]?.[x];
            if (!cell || !cell.hasGrain || cell.colourId !== colourId) continue;
            cell.hasGrain = false;
            drained += 1;
            if (drained >= maxDrain) break;
          }
          if (drained >= maxDrain) break;
        }
      }
      this.remainingGrains -= drained;
      this.drainedTotal += drained;
      this.belt[i] = null;
      cleared += 1;
    }

    if (cleared === 0) return false;

    this.paidRevivesUsed += 1;
    this.isJamming = false;
    this.isLose = false;
    this.loseCheckFrames = 0;
    this.loseDelayRemainingMs = 0;
    this.state = STATE_PLAYING;

    return true;
  }

  getBucketEligibilityMap() {
    const eligibilityMap = {};
    for (let i = 0; i < this.tray.length; i += 1) {
      const bucket = this.tray[i];
      if (!bucket) continue;
      eligibilityMap[bucket.cellIndex] = this._checkBucketEligibility(bucket);
    }
    return eligibilityMap;
  }
}
