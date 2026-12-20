export class SandSimulation {
  constructor(level) {
    this.level = level;
    this.cols = level.cols;
    this.rows = level.rows;
    this.grid = new Array(this.cols * this.rows).fill(null);
    this.belt = []; // { id, colorId, filled, capacity, slotIndex, pos }
    this.beltOffset = 0;
    // Authored levels have no beltCapacity/bucketCapacity in the
    // original schema (runtime values Unknown — see runtimeConfig.js).
    // They run in 'authored-preview': sand renders/settles, but belt
    // collection and win/lose are blocked rather than invented.
    this.isAuthored = Boolean(level.isAuthored);
    this.beltCapacity = this.isAuthored ? null : level.beltCapacity || 5;
    this.trayCols = level.bucketBoard ? level.bucketBoard.width : 5;
    this.tray = []; // array of buckets in waiting grid
    this.drainedTotal = 0;
    this.totalGrains = 0;
    this.state = this.isAuthored ? 'authored-preview' : 'playing';
    this.init();
  }

  idx(x, y) {
    return y * this.cols + x;
  }

  init() {
    const { cols, rows, palette, pattern, bucketCapacity, customGrid, trolleyPlan } = this.level;
    const colorCounts = {};
    const firstSeenFromBottom = {};
    for (const c of palette) colorCounts[c] = 0;

    if (Array.isArray(customGrid) && customGrid.length === cols * rows) {
      for (let i = 0; i < customGrid.length; i++) {
        const colorId = customGrid[i];
        this.grid[i] = colorId || null;
        if (colorId) {
          colorCounts[colorId] = (colorCounts[colorId] || 0) + 1;
          this.totalGrains++;
          const y = Math.floor(i / cols);
          const dist = rows - 1 - y;
          if (firstSeenFromBottom[colorId] === undefined || dist < firstSeenFromBottom[colorId]) {
            firstSeenFromBottom[colorId] = dist;
          }
        }
      }
    } else {
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          let colorId = palette[0];
          const nx = (x / (cols - 1)) * 2 - 1; // -1..1
          const ny = (y / (rows - 1)) * 2 - 1; // -1..1

        if (pattern === 'heart') {
          // Heart implicit equation: (x^2 + y^2 - 1)^3 - x^2 * y^3 <= 0
          const hx = nx * 1.25;
          const hy = -ny * 1.25 + 0.15;
          const a = hx * hx + hy * hy - 0.55;
          const inside = a * a * a - hx * hx * hy * hy * hy <= 0;
          colorId = inside ? palette[1] : palette[0];
        } else if (pattern === 'star') {
          const r = Math.hypot(nx, ny);
          const angle = Math.atan2(ny, nx);
          const starR = 0.55 + 0.22 * Math.cos(5 * angle - Math.PI / 2);
          if (r < starR) {
            colorId = r < 0.28 ? palette[2] : palette[1];
          } else {
            colorId = palette[0];
          }
        } else if (pattern === 'diamond') {
          const d = Math.abs(nx) + Math.abs(ny);
          if (d < 0.55) colorId = palette[2];
          else if (d < 0.95) colorId = palette[1];
          else colorId = palette[0];
        } else if (pattern === 'waves') {
          const wave = Math.sin(x * 0.25) * 3 + y;
          const band = Math.abs(Math.floor(wave / 7)) % palette.length;
          colorId = palette[band];
        } else if (pattern === 'stripes') {
          const band = Math.floor(((x / cols) * palette.length) % palette.length);
          colorId = palette[band];
        } else if (pattern === 'rings') {
          const r = Math.hypot(nx, ny);
          const ringIdx = Math.min(palette.length - 1, Math.floor(r * palette.length * 0.85));
          colorId = palette[ringIdx];
        } else if (pattern === 'checker') {
          const tileX = Math.floor((x / cols) * 6);
          const tileY = Math.floor((y / rows) * 6);
          colorId = palette[(tileX + tileY) % palette.length];
        } else if (pattern === 'spiral') {
          const r = Math.hypot(nx, ny);
          const angle = Math.atan2(ny, nx) + Math.PI;
          const arm = Math.floor(((angle / (Math.PI * 2)) * palette.length + r * 3.5) % palette.length);
          colorId = palette[Math.abs(arm) % palette.length];
        } else if (pattern === 'chevron') {
          const v = Math.abs(nx) * 1.4 + (ny + 1) * 0.7;
          const band = Math.floor(v * palette.length * 0.9) % palette.length;
          colorId = palette[band];
        } else if (pattern === 'sunburst') {
          const r = Math.hypot(nx, ny);
          if (r < 0.28) {
            colorId = palette[1 % palette.length];
          } else {
            const angle = Math.atan2(ny, nx) + Math.PI;
            const ray = Math.floor((angle / (Math.PI * 2)) * 12) % 2;
            colorId = ray === 0 ? palette[2 % palette.length] : palette[r < 0.68 ? 0 : 3 % palette.length];
          }
        } else if (pattern === 'crescent') {
          const inOuter = Math.hypot(nx + 0.08, ny) < 0.68;
          const inCut = Math.hypot(nx - 0.22, ny + 0.08) < 0.54;
          const starDot = Math.hypot(nx - 0.42, ny + 0.35) < 0.14;
          if (inOuter && !inCut) colorId = palette[2 % palette.length];
          else if (starDot) colorId = palette[3 % palette.length];
          else if (Math.hypot(nx, ny) < 0.85) colorId = palette[1 % palette.length];
          else colorId = palette[0];
        } else if (pattern === 'butterfly') {
          const r = Math.hypot(nx, ny);
          const angle = Math.atan2(ny, nx);
          const wing = 0.42 + 0.28 * Math.sin(2 * angle) * Math.cos(angle);
          if (Math.abs(nx) < 0.09 && Math.abs(ny) < 0.55) {
            colorId = palette[4 % palette.length];
          } else if (r < Math.abs(wing) + 0.22) {
            const band = Math.floor(r * 4) % (palette.length - 1);
            colorId = palette[1 + band];
          } else {
            colorId = palette[0];
          }
        } else if (pattern === 'hourglass') {
          const inGlass = Math.abs(nx) < Math.abs(ny) * 0.72 + 0.12 && Math.abs(ny) < 0.86;
          if (!inGlass) {
            colorId = palette[0];
          } else if (ny < 0) {
            colorId = palette[1 + (Math.floor((ny + 1) * 3) % (palette.length - 1))];
          } else {
            colorId = palette[1 + (Math.floor(ny * 3 + 1) % (palette.length - 1))];
          }
        } else if (pattern === 'crosshair') {
          const r = Math.hypot(nx, ny);
          const onAxis = Math.abs(nx) < 0.14 || Math.abs(ny) < 0.14;
          const onDiag = Math.abs(Math.abs(nx) - Math.abs(ny)) < 0.1 && r < 0.75;
          if (r < 0.22) colorId = palette[2 % palette.length];
          else if (onAxis && r < 0.85) colorId = palette[1 % palette.length];
          else if (onDiag) colorId = palette[3 % palette.length];
          else if (r > 0.68 && r < 0.82) colorId = palette[4 % palette.length];
          else colorId = palette[0];
        } else if (pattern === 'ripples') {
          const d1 = Math.hypot(nx + 0.35, ny);
          const d2 = Math.hypot(nx - 0.35, ny);
          const wave = Math.sin(d1 * 10) + Math.sin(d2 * 10);
          const idx = Math.floor(((wave + 2) / 4) * palette.length);
          colorId = palette[Math.max(0, Math.min(palette.length - 1, idx))];
        } else if (pattern === 'diagonal') {
          const band = Math.floor(((x + y) / (cols + rows)) * palette.length * 2.2) % palette.length;
          colorId = palette[band];
        } else if (pattern === 'flower') {
          const r = Math.hypot(nx, ny);
          const angle = Math.atan2(ny, nx);
          const petalR = 0.45 + 0.32 * Math.cos(6 * angle);
          if (r < 0.2) colorId = palette[3 % palette.length];
          else if (r < petalR) colorId = r < 0.48 ? palette[2 % palette.length] : palette[1 % palette.length];
          else if (r > 0.82) colorId = palette[4 % palette.length];
          else colorId = palette[0];
        } else if (pattern === 'arch') {
          const r = Math.hypot(nx, ny - 0.55);
          if (ny > 0.55) {
            colorId = palette[0];
          } else {
            const band = Math.floor(r * palette.length * 0.9);
            colorId = palette[Math.min(palette.length - 1, band)];
          }
        } else if (pattern === 'gridframe') {
          const d = Math.max(Math.abs(nx), Math.abs(ny));
          const ring = Math.min(palette.length - 1, Math.floor(d * palette.length * 1.05));
          colorId = palette[ring];
        } else if (pattern === 'crown') {
          const base = ny > 0.15 && ny < 0.55 && Math.abs(nx) < 0.72;
          const peakL = ny <= 0.15 && ny > -0.45 && Math.abs(nx + 0.48) < (0.15 - ny) * 0.45;
          const peakC = ny <= 0.15 && ny > -0.62 && Math.abs(nx) < (0.15 - ny) * 0.42;
          const peakR = ny <= 0.15 && ny > -0.45 && Math.abs(nx - 0.48) < (0.15 - ny) * 0.45;
          const jewel =
            Math.hypot(nx, ny - 0.32) < 0.11 ||
            Math.hypot(nx + 0.42, ny - 0.32) < 0.09 ||
            Math.hypot(nx - 0.42, ny - 0.32) < 0.09;
          if (jewel) colorId = palette[2 % palette.length];
          else if (base || peakL || peakC || peakR) colorId = palette[1 % palette.length];
          else if (ny >= 0.55) colorId = palette[3 % palette.length];
          else colorId = palette[0];
        }

          this.grid[this.idx(x, y)] = colorId;
          colorCounts[colorId]++;
          this.totalGrains++;
          const dist = rows - 1 - y;
          if (firstSeenFromBottom[colorId] === undefined || dist < firstSeenFromBottom[colorId]) {
            firstSeenFromBottom[colorId] = dist;
          }
        }
      }
    }

    if (this.isAuthored) {
      // Tray = the authored bucket board, verbatim: every cell with a
      // colour value becomes a bucket at its authored board position,
      // preserving type, direction and mechanic flags. Eligibility is
      // Unknown in the original game, so no bucket is sendable here.
      const board = this.level.bucketBoard || { width: 0, height: 0, cells: [] };
      const flagsOf = (c) => ({
        isLock: c.isLock, isSticky: c.isSticky, isDouble: c.isDouble,
        isSwitch: c.isSwitch, isMix: c.isMix, bagState: c.bagState, note: c.note,
      });
      this.tray = (board.cells || [])
        .map((cell, i) => ({ cell, i }))
        .filter(({ cell }) => cell && cell.value >= 0)
        .map(({ cell, i }) => ({
          id: `authored-p${this.level.campaignIndex}-cell${i}`,
          colorId: `c${cell.value}`,
          filled: 0,
          capacity: null,
          col: board.width ? i % board.width : 0,
          row: board.width ? Math.floor(i / board.width) : 0,
          boardX: board.width ? i % board.width : 0,
          boardY: board.width ? Math.floor(i / board.width) : 0,
          cellIndex: i,
          cellType: cell.type,
          value: cell.value,
          direction: cell.direction,
          flags: flagsOf(cell),
          eligible: false,
          orientation: 'authored',
        }));
      return;
    }

    if (Array.isArray(trolleyPlan) && trolleyPlan.length > 0) {
      const trayBuckets = [];
      trolleyPlan.forEach((t, i) => {
        const item = {
          id: t.id || `${t.colorId}_${i}_${Math.random().toString(36).slice(2, 6)}`,
          colorId: t.colorId,
          filled: 0,
          capacity: t.capacity || bucketCapacity,
        };
        if (typeof t.startPos === 'number' && this.belt.length < this.beltCapacity) {
          this.belt.push({
            ...item,
            pos: Math.max(0, Math.min(1, t.startPos)),
          });
        } else {
          trayBuckets.push(item);
        }
      });
      this.tray = trayBuckets;
      this._assignTrayColumns();
      return;
    }

    // Build layer-aware solvable bucket tray (bottom-up order so early colors stay in the 8-slot visible window)
    const colorOrder = Object.keys(colorCounts)
      .filter((c) => colorCounts[c] > 0)
      .sort((a, b) => {
        const da = firstSeenFromBottom[a] ?? Infinity;
        const db = firstSeenFromBottom[b] ?? Infinity;
        if (da !== db) return da - db;
        return colorCounts[b] - colorCounts[a];
      });

    const remaining = {};
    let totalBuckets = 0;
    for (const colorId of colorOrder) {
      const needed = Math.ceil(colorCounts[colorId] / bucketCapacity);
      remaining[colorId] = needed;
      totalBuckets += needed;
    }

    const buckets = [];
    // Row 0: one bucket per color in bottom-up order so every color is immediately accessible
    for (const colorId of colorOrder) {
      if (remaining[colorId] > 0) {
        const idx = buckets.length;
        buckets.push({
          id: `${colorId}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
          colorId,
          filled: 0,
          capacity: bucketCapacity,
        });
        remaining[colorId]--;
      }
    }
    // Remaining rows: keep bottom-up colorOrder for row 1, then prioritize high-remaining colors
    let guard = 0;
    while (buckets.length < totalBuckets && guard < 10000) {
      guard++;
      const order = buckets.length < this.trayCols
        ? colorOrder
        : [...colorOrder].filter((c) => remaining[c] > 0).sort((a, b) => {
            const aMulti = remaining[a] > 1 ? 1 : 0;
            const bMulti = remaining[b] > 1 ? 1 : 0;
            if (aMulti !== bMulti) return bMulti - aMulti;
            return remaining[b] - remaining[a];
          });
      if (buckets.length >= this.trayCols && remaining[order[0]] > 1) {
        // Place multi-bucket colors before 1-bucket leftovers
        for (const colorId of order) {
          if (remaining[colorId] > 1) {
            const idx = buckets.length;
            buckets.push({
              id: `${colorId}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
              colorId,
              filled: 0,
              capacity: bucketCapacity,
            });
            remaining[colorId]--;
          }
        }
        continue;
      }
      for (const colorId of order) {
        if (remaining[colorId] > 0) {
          const idx = buckets.length;
          buckets.push({
            id: `${colorId}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
            colorId,
            filled: 0,
            capacity: bucketCapacity,
          });
          remaining[colorId]--;
        }
      }
    }

    // Light block-local shuffle after the first two rows so early rows stay color-balanced.
    // Deterministic (seeded by level identity) so a level's tray order — and
    // therefore its solvability — does not change between plays/loads.
    let seedState = (((this.level.id || 1) * 2654435761) ^ (cols * 97) ^ (rows * 131)) | 0;
    const seededRandom = () => {
      seedState = (Math.imul(seedState, 1664525) + 1013904223) | 0;
      return ((seedState >>> 0) % 100000) / 100000;
    };
    for (let start = this.trayCols * 2; start < buckets.length; start += 3) {
      const end = Math.min(buckets.length - 1, start + 2);
      for (let i = end; i > start; i--) {
        const j = start + Math.floor(seededRandom() * (i - start + 1));
        [buckets[i], buckets[j]] = [buckets[j], buckets[i]];
      }
    }

    this.tray = buckets;
    this._assignTrayColumns();
  }

  /**
   * Assign deterministic column/row layout and eligibility/orientation state.
   * Only the topmost bucket in each column (row === 0) is eligible and upright.
   */
  _assignTrayColumns() {
    const cols = Math.max(1, this.trayCols || 5);
    for (let i = 0; i < this.tray.length; i++) {
      const b = this.tray[i];
      const col = i % cols;
      const row = Math.floor(i / cols);
      b.col = col;
      b.row = row;
      b.eligible = row === 0;
      b.orientation = row === 0 ? 'upright' : 'inverted';
    }
  }

  /**
   * Return true only if the bucket at trayIndex is topmost and eligible to enter the belt.
   */
  isBucketEligible(trayIndex) {
    if (trayIndex < 0 || trayIndex >= this.tray.length) return false;
    const b = this.tray[trayIndex];
    return Boolean(b && b.eligible === true && b.row === 0 && b.orientation === 'upright');
  }

  /**
   * Return all currently eligible (topmost, upright) buckets in the tray.
   */
  getEligibleBuckets() {
    return this.tray.filter((b) => b.eligible === true && b.row === 0 && b.orientation === 'upright');
  }

  /**
   * Send an eligible topmost bucket from the waiting tray onto the conveyor belt.
   */
  sendBucketToBelt(trayIndex) {
    // Authored: conveyor slot count / eligibility are Unknown.
    if (this.isAuthored) return false;
    if (this.state !== 'playing') return false;
    if (this.belt.length >= this.beltCapacity) return false;
    if (!this.isBucketEligible(trayIndex)) return false;

    const target = this.tray[trayIndex];
    if (this.belt.some((b) => b.id === target.id)) return false;

    const minGap = Math.min(0.2, 0.9 / this.beltCapacity);
    const minPos = this.belt.reduce((min, b) => Math.min(min, b.pos), minGap);
    const spawnPos = Math.min(0, minPos - minGap);

    const [bucket] = this.tray.splice(trayIndex, 1);

    // Advance remaining buckets in the same column; only the new row === 0 becomes eligible/upright
    for (const other of this.tray) {
      if (other.col === bucket.col && other.row > bucket.row) {
        other.row -= 1;
        other.eligible = other.row === 0;
        other.orientation = other.eligible ? 'upright' : 'inverted';
      }
    }
    this.tray.sort((a, b) => (a.row - b.row) || (a.col - b.col));

    this.belt.push({
      ...bucket,
      pos: spawnPos,
    });
    return true;
  }

  /**
   * Step sand physics, move buckets along the belt, and drain matching sand.
   */
  _hash01(x, y) {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return n - Math.floor(n);
  }

  _stepSandGravity(iterations = 2) {
    for (let iter = 0; iter < iterations; iter++) {
      for (let y = this.rows - 2; y >= 0; y--) {
        const leftToRight = this._hash01(iter + 17, y) < 0.5;
        for (let i = 0; i < this.cols; i++) {
          const x = leftToRight ? i : this.cols - 1 - i;
          const color = this.grid[this.idx(x, y)];
          if (!color) continue;
          const below = this.idx(x, y + 1);
          if (!this.grid[below]) {
            this.grid[below] = color;
            this.grid[this.idx(x, y)] = null;
          } else {
            const dir = this._hash01(x + iter * 57, y) < 0.5 ? -1 : 1;
            const nx1 = x + dir;
            const nx2 = x - dir;
            if (nx1 >= 0 && nx1 < this.cols && !this.grid[this.idx(nx1, y + 1)]) {
              this.grid[this.idx(nx1, y + 1)] = color;
              this.grid[this.idx(x, y)] = null;
            } else if (nx2 >= 0 && nx2 < this.cols && !this.grid[this.idx(nx2, y + 1)]) {
              this.grid[this.idx(nx2, y + 1)] = color;
              this.grid[this.idx(x, y)] = null;
            }
          }
        }
      }
    }
  }

  step(dt, iterations = 2) {
    // Authored preview: sand settles visually, but collection and
    // win/lose triggers are Unknown — never drain, never end the level.
    if (this.state === 'authored-preview') {
      this._stepSandGravity(iterations);
      return [];
    }
    if (this.state !== 'playing') return [];
    const drainEvents = [];

    // 1. Move trolleys along the railway (0 -> 1, wrapping through the tunnel)
    const beltSpeed = 0.28; // full track width in ~3.5s
    const minGap = Math.min(0.2, 0.9 / this.beltCapacity);
    for (const b of this.belt) {
      b.pos += beltSpeed * dt;
      if (b.pos > 1) {
        b.pos -= 1;
      }
    }
    // Enforce mandatory gap between consecutive trolleys so they never overlap
    if (this.belt.length > 1) {
      const sorted = [...this.belt].sort((a, b) => a.pos - b.pos);
      for (let i = 1; i < sorted.length; i++) {
        if (sorted[i].pos - sorted[i - 1].pos < minGap) {
          sorted[i].pos = sorted[i - 1].pos + minGap;
        }
      }
    }

    // 2. Cellular automata sand gravity, interleaved with draining per iteration
    for (let iter = 0; iter < iterations; iter++) {
      this._stepSandGravity(1);

      // 3. Drain sand at each bucket's x-position on the belt
      const bottomY = this.rows - 1;
      for (let bi = this.belt.length - 1; bi >= 0; bi--) {
        const bucket = this.belt[bi];
        const centerCol = Math.floor(bucket.pos * this.cols);
        const radius = 2; // vacuum radius in columns

        for (let dx = -radius; dx <= radius; dx++) {
          if (bucket.filled >= bucket.capacity) break;
          const x = centerCol + dx;
          if (x < 0 || x >= this.cols) continue;

          const cellIdx = this.idx(x, bottomY);
          const color = this.grid[cellIdx];
          if (color === bucket.colorId) {
            this.grid[cellIdx] = null;
            bucket.filled++;
            this.drainedTotal++;
            drainEvents.push({ x, y: bottomY, colorId: color, bucketPos: bucket.pos });
          }
        }

        if (bucket.filled >= bucket.capacity) {
          this.belt.splice(bi, 1);
        }
      }
    }

    // 4. Win / Lose check
    if (this.drainedTotal >= this.totalGrains) {
      this.state = 'won';
    } else if (this.tray.length === 0 && this.belt.length === 0) {
      this.state = 'lost';
    } else if (this.belt.length >= this.beltCapacity) {
      const bottomY = this.rows - 1;
      let anyMatch = false;
      for (let x = 0; x < this.cols; x++) {
        const c = this.grid[this.idx(x, bottomY)];
        if (c && this.belt.some((b) => b.colorId === c && b.filled < b.capacity)) {
          anyMatch = true;
          break;
        }
      }
      if (!anyMatch) {
        this.state = 'lost';
      }
    }

    return drainEvents;
  }
}
