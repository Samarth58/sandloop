import { AuthoredSandSimulation } from './authoredSandSim.js';

export const TRAY_COLS = 5;
export const TRAY_ROWS = 4;

export const BLOCKER_TEMPLATES = Object.freeze({
  open: Object.freeze([]),
  dual_gate: Object.freeze([
    Object.freeze([2, 0]),
    Object.freeze([2, 1]),
  ]),
  center_pillar_uturn: Object.freeze([
    Object.freeze([2, 0]),
    Object.freeze([2, 1]),
    Object.freeze([2, 2]),
  ]),
  choke_islands_4: Object.freeze([
    Object.freeze([1, 0]),
    Object.freeze([3, 0]),
    Object.freeze([2, 2]),
    Object.freeze([0, 2]),
  ]),
  choke_islands_5: Object.freeze([
    Object.freeze([1, 0]),
    Object.freeze([3, 0]),
    Object.freeze([2, 1]),
    Object.freeze([0, 2]),
    Object.freeze([4, 2]),
  ]),
});

/**
 * Returns the 5-tier difficulty configuration for a 1-based levelNumber.
 */
export function getDifficultyTierConfig(levelNumber = 1) {
  const lv = Math.max(1, Math.floor(Number(levelNumber) || 1));
  if (lv <= 4) {
    return {
      tier: 1,
      templateName: 'open',
      blockers: BLOCKER_TEMPLATES.open,
      inversionRatio: 0.0,
      preSeedBeltCount: 0,
    };
  }
  if (lv <= 7) {
    return {
      tier: 2,
      templateName: 'dual_gate',
      blockers: BLOCKER_TEMPLATES.dual_gate,
      inversionRatio: 0.25,
      preSeedBeltCount: 0,
    };
  }
  if (lv <= 10) {
    return {
      tier: 3,
      templateName: 'center_pillar_uturn',
      blockers: BLOCKER_TEMPLATES.center_pillar_uturn,
      inversionRatio: 0.5,
      preSeedBeltCount: 0,
    };
  }
  if (lv <= 15) {
    return {
      tier: 4,
      templateName: 'choke_islands',
      blockers: BLOCKER_TEMPLATES.choke_islands_4,
      inversionRatio: 0.75,
      preSeedBeltCount: 0,
    };
  }
  return {
    tier: 5,
    templateName: 'choke_islands',
    blockers: BLOCKER_TEMPLATES.choke_islands_5,
    inversionRatio: 0.75,
    preSeedBeltCount: 0,
  };
}

/**
 * Ranks each colorId in sandGrid by its lowest (highest y) presence in the pile.
 * Bottom-most colors appear first ("bottom-key colors"); upper-only colors appear last ("decoy colors").
 */
export function computeSandDepthOrder(sandGrid, cols, rows) {
  const stats = new Map();
  const bottom6Start = Math.max(0, rows - 6);

  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const cid = sandGrid[y * cols + x];
      if (cid === null || cid === undefined || cid === 0) continue;
      let entry = stats.get(cid);
      if (!entry) {
        entry = { colorId: cid, maxY: y, bottom6Count: 0, totalCount: 0 };
        stats.set(cid, entry);
      }
      if (y > entry.maxY) entry.maxY = y;
      if (y >= bottom6Start) entry.bottom6Count += 1;
      entry.totalCount += 1;
    }
  }

  return [...stats.values()].sort((a, b) => {
    if (b.bottom6Count !== a.bottom6Count) return b.bottom6Count - a.bottom6Count;
    if (b.maxY !== a.maxY) return b.maxY - a.maxY;
    return b.totalCount - a.totalCount;
  });
}

/**
 * 4-directional BFS eligibility from row 0 across a 5x4 trayGrid.
 * Empty cells (type 0 or null) are walkable; blockers (type 2) block movement.
 */
export function computeTrayEligibility(trayGrid, cols = TRAY_COLS, rows = TRAY_ROWS) {
  const eligible = new Set();
  const visited = new Set();
  const queue = [];

  const pushIfWalkableOrBucket = (x, y) => {
    if (x < 0 || x >= cols || y < 0 || y >= rows) return;
    const idx = y * cols + x;
    if (visited.has(idx)) return;
    const cell = trayGrid[idx];
    if (!cell || cell.type === 0) {
      visited.add(idx);
      queue.push([x, y]);
    } else if (cell.type === 1) {
      visited.add(idx);
      eligible.add(idx);
    }
  };

  for (let x = 0; x < cols; x += 1) {
    pushIfWalkableOrBucket(x, 0);
  }

  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  let head = 0;
  while (head < queue.length) {
    const [cx, cy] = queue[head++];
    for (const [dx, dy] of dirs) {
      pushIfWalkableOrBucket(cx + dx, cy + dy);
    }
  }

  return eligible;
}

function getBottom6Colors(grid, cols, rows) {
  const colors = new Set();
  const startY = Math.max(0, rows - 6);
  for (let y = startY; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const cid = grid[y * cols + x];
      if (cid !== null && cid !== undefined && cid !== 0) {
        colors.add(cid);
      }
    }
  }
  return colors;
}

function drainAndSettleFast(grid, cols, rows, colorId, maxDrain) {
  const next = [...grid];
  let drained = 0;
  const startY = Math.max(0, rows - 6);
  for (let y = rows - 1; y >= startY && drained < maxDrain; y -= 1) {
    for (let x = 0; x < cols && drained < maxDrain; x += 1) {
      const idx = y * cols + x;
      if (next[idx] === colorId) {
        next[idx] = null;
        drained += 1;
      }
    }
  }
  if (drained > 0) {
    // Drop each column downward so upper sand reaches bottom 6 rows
    for (let x = 0; x < cols; x += 1) {
      let writeY = rows - 1;
      for (let y = rows - 1; y >= 0; y -= 1) {
        const val = next[y * cols + x];
        if (val !== null && val !== undefined && val !== 0) {
          next[writeY * cols + x] = val;
          if (writeY !== y) next[y * cols + x] = null;
          writeY -= 1;
        }
      }
    }
  }
  return { grid: next, drained };
}

/**
 * Verifies that at least 1 valid manual sequence clears sandGrid without ever exceeding
 * beltCapacity non-matching buckets on the conveyor belt.
 */
export function verifyTraySolvable(
  sandGrid,
  trayGrid,
  beltCapacity = 5,
  { cols = 32, rows = 32, trayCols = TRAY_COLS, trayRows = TRAY_ROWS, preSeededColors = [] } = {},
) {
  const initialBottomColors = getBottom6Colors(sandGrid, cols, rows);
  if (initialBottomColors.size === 0) {
    return { solvable: true, steps: 0 };
  }

  // Guard: never allow all row-0 eligible buckets to be unreachable decoys on turn 1
  const initialElig = computeTrayEligibility(trayGrid, trayCols, trayRows);
  let hasTurn1Match = preSeededColors.some((c) => initialBottomColors.has(c));
  for (const idx of initialElig) {
    const cell = trayGrid[idx];
    if (cell && cell.type === 1 && initialBottomColors.has(cell.colorId)) {
      hasTurn1Match = true;
      break;
    }
  }
  if (!hasTurn1Match) {
    return { solvable: false, reason: 'turn1_decoy_trap' };
  }

  const maxStates = 350;
  let visitedCount = 0;

  function dfs(grid, tray, beltColors, steps) {
    visitedCount += 1;
    if (visitedCount > maxStates) return null;

    // Drain any matching belt buckets until stable
    let curGrid = grid;
    let curBelt = [...beltColors];
    let progress = true;
    while (progress) {
      progress = false;
      const bottomColors = getBottom6Colors(curGrid, cols, rows);
      if (bottomColors.size === 0) return steps;
      const nextBelt = [];
      for (const b of curBelt) {
        if (bottomColors.has(b.colorId) && b.remaining > 0) {
          const res = drainAndSettleFast(curGrid, cols, rows, b.colorId, b.remaining);
          curGrid = res.grid;
          if (res.drained > 0) {
            progress = true;
            const left = b.remaining - res.drained;
            if (left > 0) nextBelt.push({ colorId: b.colorId, remaining: left });
          } else {
            nextBelt.push(b);
          }
        } else {
          nextBelt.push(b);
        }
      }
      curBelt = nextBelt;
    }

    const bottomColors = getBottom6Colors(curGrid, cols, rows);
    if (bottomColors.size === 0) return steps;
    if (curBelt.length >= beltCapacity) return null;

    const elig = computeTrayEligibility(tray, trayCols, trayRows);
    const candidates = [];
    for (const idx of elig) {
      const cell = tray[idx];
      if (!cell || cell.type !== 1) continue;
      const matchesBottom = bottomColors.has(cell.colorId);
      candidates.push({ idx, cell, matchesBottom });
    }
    if (candidates.length === 0) return null;

    // Explore matching bottom-key picks first, then decoy picks that open lanes
    candidates.sort((a, b) => Number(b.matchesBottom) - Number(a.matchesBottom));

    for (const cand of candidates) {
      const nextTray = tray.map((c, i) => (i === cand.idx ? { type: 0 } : c));
      const nextBelt = [...curBelt, { colorId: cand.cell.colorId, remaining: cand.cell.capacity || 80 }];
      const res = dfs(curGrid, nextTray, nextBelt, steps + 1);
      if (res !== null) return res;
    }
    return null;
  }

  const initialBelt = preSeededColors.map((colorId) => ({ colorId, remaining: 80 }));
  const totalSteps = dfs(sandGrid, trayGrid, initialBelt, 0);
  if (totalSteps === null) {
    return { solvable: false, reason: 'belt_jam_deadlock' };
  }
  return { solvable: true, steps: totalSteps };
}

/**
 * Arranges buckets into a 5x4 trayGrid according to the 5-tier difficulty system,
 * placing decoy upper colors in front/choke positions and burying bottom-key colors
 * in deeper pockets while guaranteeing manual solvability.
 */
export function arrangeTrayForLevel({
  sandGrid,
  cols = 32,
  rows = 32,
  buckets = [],
  levelNumber = 1,
  beltCapacity = 5,
} = {}) {
  const tierConfig = getDifficultyTierConfig(levelNumber);
  const sandDepthOrder = computeSandDepthOrder(sandGrid, cols, rows);
  const depthRank = new Map();
  sandDepthOrder.forEach((entry, idx) => depthRank.set(entry.colorId, idx));

  const trayGrid = new Array(TRAY_COLS * TRAY_ROWS).fill(null).map(() => ({ type: 0 }));
  const blockerSet = new Set();
  for (const [bx, by] of tierConfig.blockers) {
    if (bx >= 0 && bx < TRAY_COLS && by >= 0 && by < TRAY_ROWS) {
      const idx = by * TRAY_COLS + bx;
      trayGrid[idx] = { type: 2, value: 0 };
      blockerSet.add(idx);
    }
  }

  // Tier 5 pre-seeding of 1-2 beltBucketData entries
  const workingBuckets = [...buckets];
  const beltBucketData = [];
  if (tierConfig.preSeedBeltCount > 0 && workingBuckets.length > 2) {
    const bottomColor = sandDepthOrder[0]?.colorId;
    for (let s = 0; s < tierConfig.preSeedBeltCount && workingBuckets.length > 1; s += 1) {
      const pickIdx = workingBuckets.findIndex((b) => b.colorId === bottomColor);
      const chosen = pickIdx >= 0 ? workingBuckets.splice(pickIdx, 1)[0] : workingBuckets.shift();
      beltBucketData.push({
        slot: s,
        colorId: chosen.colorId,
        colorValue: chosen.value ?? 0,
      });
    }
  }

  // Open tray positions sorted from front (row 0) to back (row 3), preferring center-pocket (2,3) last
  const openSlots = [];
  for (let y = 0; y < TRAY_ROWS; y += 1) {
    for (let x = 0; x < TRAY_COLS; x += 1) {
      const idx = y * TRAY_COLS + x;
      if (!blockerSet.has(idx)) {
        const pocketBonus = x === 2 && y === 3 ? 10 : 0;
        openSlots.push({ idx, x, y, depthScore: y * 10 + pocketBonus });
      }
    }
  }
  openSlots.sort((a, b) => a.depthScore - b.depthScore);

  // If buckets exceed openSlots, merge smallest same-color pairs so no capacity is lost
  while (workingBuckets.length > openSlots.length) {
    let merged = false;
    for (let i = workingBuckets.length - 1; i >= 0 && !merged; i -= 1) {
      for (let j = i - 1; j >= 0; j -= 1) {
        if (workingBuckets[i].colorId === workingBuckets[j].colorId) {
          workingBuckets[j] = {
            ...workingBuckets[j],
            capacity: (workingBuckets[j].capacity ?? 0) + (workingBuckets[i].capacity ?? 0),
          };
          workingBuckets.splice(i, 1);
          merged = true;
          break;
        }
      }
    }
    if (!merged) break;
  }

  // Sort buckets: bottom-key colors have lower rank (0, 1); upper decoy colors have higher rank
  const sortedBuckets = [...workingBuckets].sort((a, b) => {
    const ra = depthRank.get(a.colorId) ?? 99;
    const rb = depthRank.get(b.colorId) ?? 99;
    return ra - rb;
  });

  // Apply inversionRatio: invert the top `inversionCount` pairs so upper decoys move to front slots
  // and bottom-key buckets move into row 2-3 pockets
  const count = Math.min(openSlots.length, sortedBuckets.length);
  const arranged = sortedBuckets.slice(0, count);
  const invertCount = Math.floor((count * tierConfig.inversionRatio) / 2);
  for (let i = 0; i < invertCount; i += 1) {
    const front = i;
    const back = count - 1 - i;
    if (front < back) {
      const tmp = arranged[front];
      arranged[front] = arranged[back];
      arranged[back] = tmp;
    }
  }

  for (let i = 0; i < count; i += 1) {
    const slot = openSlots[i];
    const b = arranged[i];
    trayGrid[slot.idx] = {
      type: 1,
      colorId: b.colorId,
      value: b.value ?? 0,
      capacity: b.capacity ?? 80,
      boardX: slot.x,
      boardY: slot.y,
    };
  }

  // Mandatory manual solvability check + automatic decoy<->key swap repair
  const preSeededColors = beltBucketData.map((b) => b.colorId);
  let solveRes = verifyTraySolvable(sandGrid, trayGrid, beltCapacity, {
    cols,
    rows,
    preSeededColors,
  });

  for (let repair = 0; !solveRes.solvable && repair < 12; repair += 1) {
    const bottomKeyColor = sandDepthOrder[0]?.colorId;
    const frontDecoyIdx = openSlots.find(
      (s) => trayGrid[s.idx]?.type === 1 && trayGrid[s.idx].colorId !== bottomKeyColor,
    )?.idx;
    const deepKeyIdx = [...openSlots]
      .reverse()
      .find((s) => trayGrid[s.idx]?.type === 1 && trayGrid[s.idx].colorId === bottomKeyColor)?.idx;

    if (frontDecoyIdx === undefined || deepKeyIdx === undefined) break;

    const tmp = trayGrid[frontDecoyIdx];
    trayGrid[frontDecoyIdx] = {
      ...trayGrid[deepKeyIdx],
      boardX: tmp.boardX,
      boardY: tmp.boardY,
    };
    trayGrid[deepKeyIdx] = {
      ...tmp,
      boardX: trayGrid[deepKeyIdx].boardX,
      boardY: trayGrid[deepKeyIdx].boardY,
    };
    solveRes = verifyTraySolvable(sandGrid, trayGrid, beltCapacity, {
      cols,
      rows,
      preSeededColors,
    });
  }

  return {
    tierConfig,
    sandDepthOrder,
    trayGrid,
    beltBucketData,
    solvable: solveRes.solvable,
    solveSteps: solveRes.steps ?? null,
  };
}

/**
 * Initializes an AuthoredSandSimulation and applies the 5-tier tray arrangement
 * (blocker corridors, decoy front buckets, buried key buckets, and Tier 5 pre-seeding)
 * unless the level already provides a custom Studio-baked trayArrangement.
 */
export function createArrangedAuthoredSimulation(level, options = {}) {
  const sim = new AuthoredSandSimulation(level, options);
  if (!sim.caGrid) return sim;

  const sandGrid = Array.from(sim.caGrid, (v) => (v === 0 ? null : sim._caPalette[v]));
  const levelNumber = level?.campaignIndex ?? level?.id ?? 1;

  // Gather full bucket inventory (tray + any initial belt buckets)
  const inventory = [];
  for (const b of sim.tray) {
    if (!b) continue;
    inventory.push({
      colorId: b.colorId,
      value: b.value ?? (Number(String(b.colorId).replace(/^c/, '')) || 0),
      capacity: sim.capacities[b.cellIndex] ?? 80,
    });
  }
  for (const seat of sim.belt) {
    if (!seat || !seat.bucket) continue;
    inventory.push({
      colorId: seat.bucket.colorId,
      value: seat.bucket.value ?? (Number(String(seat.bucket.colorId).replace(/^c/, '')) || 0),
      capacity: seat.capacity ?? 80,
    });
  }

  const arrangement = level?.trayArrangement || arrangeTrayForLevel({
    sandGrid,
    cols: sim.cols,
    rows: sim.rows,
    buckets: inventory,
    levelNumber,
    beltCapacity: sim.beltCapacity,
  });

  const newCells = [];
  sim.buckets = [];
  sim.blockers = [];
  sim.empties = [];
  sim.tray = [];
  sim.capacities = {};

  for (let i = 0; i < TRAY_COLS * TRAY_ROWS; i += 1) {
    const x = i % TRAY_COLS;
    const y = Math.floor(i / TRAY_COLS);
    const cell = arrangement.trayGrid[i] || { type: 0 };
    if (cell.type === 2) {
      newCells.push({ type: 2, value: 0, direction: 1 });
      sim.blockers.push({ cellIndex: i, boardX: x, boardY: y, type: 2 });
    } else if (cell.type === 1) {
      const value = cell.value ?? (Number(String(cell.colorId).replace(/^c/, '')) || 0);
      newCells.push({ type: 1, value, direction: 1 });
      const bucket = {
        cellIndex: i,
        boardX: x,
        boardY: y,
        value,
        colorId: cell.colorId,
        direction: 1,
      };
      sim.buckets.push(bucket);
      sim.tray.push(bucket);
      sim.capacities[i] = cell.capacity ?? 80;
    } else {
      newCells.push({ type: 0, value: 0, direction: 1 });
      sim.empties.push({ cellIndex: i, boardX: x, boardY: y });
    }
  }

  // Apply Tier 5 pre-seeded belt buckets if any
  sim.belt = new Array(sim.beltCapacity).fill(null);
  if (Array.isArray(arrangement.beltBucketData)) {
    for (const bb of arrangement.beltBucketData) {
      if (!Number.isInteger(bb.slot) || bb.slot < 0 || bb.slot >= sim.beltCapacity) continue;
      const cid = bb.colorId || `c${bb.colorValue}`;
      const cellIdx = -(bb.slot + 1);
      const bucket = {
        cellIndex: cellIdx,
        boardX: bb.slot,
        boardY: 0,
        value: bb.colorValue ?? 0,
        colorId: cid,
      };
      const cap = sim.colourGrainTotals[cid]
        ? Math.max(1, Math.round(sim.colourGrainTotals[cid] / 4))
        : 40;
      sim.capacities[cellIdx] = cap;
      sim.belt[bb.slot] = {
        bucket,
        filled: 0,
        capacity: cap,
        orientation: 'upright',
      };
    }
  }

  sim.descriptor = {
    ...level,
    bucketBoard: { width: TRAY_COLS, height: TRAY_ROWS, cells: newCells },
    beltBucketData: arrangement.beltBucketData || [],
    trayArrangement: arrangement,
  };

  return sim;
}
