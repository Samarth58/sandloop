import { AuthoredSandSimulation } from './authoredSandSim.js';
import { getTunnelExitCoord, isTunnelCell, TUNNEL_DIRS } from './authoredBoard.js';

export const TRAY_COLS = 5;
export const TRAY_ROWS = 4;

export const BLOCKER_TEMPLATES = Object.freeze({
  open: Object.freeze([]),
  dual_gate: Object.freeze([
    Object.freeze([2, 1]),
    Object.freeze([2, 2]),
  ]),
  center_pillar_uturn: Object.freeze([
    Object.freeze([2, 0]),
    Object.freeze([2, 1]),
    Object.freeze([2, 2]),
  ]),
  choke_islands_4: Object.freeze([
    Object.freeze([1, 1]),
    Object.freeze([3, 1]),
    Object.freeze([2, 2]),
    Object.freeze([0, 2]),
  ]),
  choke_islands_5: Object.freeze([
    Object.freeze([1, 1]),
    Object.freeze([3, 1]),
    Object.freeze([2, 2]),
    Object.freeze([0, 2]),
    Object.freeze([4, 3]),
  ]),
});

/**
 * Returns the 5-tier difficulty configuration for a 1-based levelNumber.
 */
export function getDifficultyTierConfig(levelNumber = 1) {
  const lv = Math.max(1, Math.floor(Number(levelNumber) || 1));
  if (lv <= 2) {
    return {
      tier: 1,
      templateName: 'open',
      blockers: BLOCKER_TEMPLATES.open,
      inversionRatio: 0.0,
      preSeedBeltCount: 0,
    };
  }
  if (lv <= 5) {
    return {
      tier: 2,
      templateName: 'dual_gate',
      blockers: BLOCKER_TEMPLATES.dual_gate,
      inversionRatio: 0.25,
      preSeedBeltCount: 0,
    };
  }
  if (lv <= 9) {
    return {
      tier: 3,
      templateName: 'center_pillar_uturn',
      blockers: BLOCKER_TEMPLATES.center_pillar_uturn,
      inversionRatio: 0.5,
      preSeedBeltCount: 0,
    };
  }
  if (lv <= 14) {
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

function getMinRow0Drainable(levelNumber) {
  const lv = Math.max(1, Math.floor(Number(levelNumber) || 1));
  return lv <= 9 ? 3 : 2;
}

function createSeededRng(seed) {
  let s = (Math.floor(Number(seed) || 1) * 1664525 + 1013904223) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function seededShuffle(items, rng) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function hasAnyObstacle(cell) {
  return Boolean(cell && (cell.mystery || (cell.iceLayers || 0) > 0 || cell.hasKey || cell.linkId));
}

function countRow0Drainable(trayGrid, bottomColors, cols = TRAY_COLS) {
  let count = 0;
  for (let x = 0; x < cols; x += 1) {
    const cell = trayGrid[x];
    if (!cell || cell.type !== 1 || (cell.iceLayers || 0) > 0) continue;
    if (!bottomColors.has(cell.colorId)) continue;
    if (cell.linkId) {
      const partner = trayGrid.find((c, i) => i !== x && c && c.type === 1 && c.linkId === cell.linkId);
      if (partner && !bottomColors.has(partner.colorId)) continue;
    }
    count += 1;
  }
  return count;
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

  // Guard: never allow all row-0 eligible buckets to be unreachable decoys, frozen, or un-dispatchable linked pairs on turn 1
  const initialElig = computeTrayEligibility(trayGrid, trayCols, trayRows);
  let hasTurn1Match = preSeededColors.some((c) => initialBottomColors.has(c));
  for (const idx of initialElig) {
    const cell = trayGrid[idx];
    if (!cell || cell.type !== 1 || (cell.iceLayers || 0) > 0) continue;
    if (!initialBottomColors.has(cell.colorId)) continue;
    if (cell.linkId) {
      const partnerIdx = trayGrid.findIndex(
        (c, i) => i !== idx && c && c.type === 1 && c.linkId === cell.linkId,
      );
      if (partnerIdx !== -1) {
        const partner = trayGrid[partnerIdx];
        if (!initialElig.has(partnerIdx) || (partner.iceLayers || 0) > 0 || preSeededColors.length + 2 > beltCapacity) {
          continue;
        }
      }
    }
    hasTurn1Match = true;
    break;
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
      if (!cell || cell.type !== 1 || (cell.iceLayers || 0) > 0) continue;
      let partnerIdx = -1;
      if (cell.linkId) {
        partnerIdx = tray.findIndex((c, i) => i !== idx && c && c.type === 1 && c.linkId === cell.linkId);
        if (partnerIdx !== -1) {
          const partner = tray[partnerIdx];
          if (!elig.has(partnerIdx) || (partner.iceLayers || 0) > 0) continue;
          if (curBelt.length + 2 > beltCapacity) continue;
        }
      }
      const matchesBottom = bottomColors.has(cell.colorId)
        || (partnerIdx !== -1 && bottomColors.has(tray[partnerIdx].colorId));
      candidates.push({ idx, partnerIdx, cell, matchesBottom });
    }
    if (candidates.length === 0) return null;

    // Explore matching bottom-key picks first, then decoy picks that open lanes
    candidates.sort((a, b) => Number(b.matchesBottom) - Number(a.matchesBottom));

    for (const cand of candidates) {
      const clearedIndices = cand.partnerIdx !== -1 ? [cand.idx, cand.partnerIdx] : [cand.idx];
      const nextTray = tray.map((c, i) => {
        if (clearedIndices.includes(i)) return { type: 0 };
        if (isTunnelCell(c)) return { ...c, queue: Array.isArray(c.queue) ? c.queue.map((q) => ({ ...q })) : [] };
        if (!c || c.type !== 1 || (c.iceLayers || 0) <= 0) return c;
        const nx = i % trayCols;
        const ny = Math.floor(i / trayCols);
        let cracks = 0;
        for (const ci of clearedIndices) {
          const cx = ci % trayCols;
          const cy = Math.floor(ci / trayCols);
          if (Math.abs(nx - cx) + Math.abs(ny - cy) === 1) cracks += 1;
        }
        return cracks > 0 ? { ...c, iceLayers: Math.max(0, (c.iceLayers || 0) - cracks) } : c;
      });
      for (let ti = 0; ti < nextTray.length; ti += 1) {
        const tc = nextTray[ti];
        if (!isTunnelCell(tc) || !tc.queue || tc.queue.length === 0) continue;
        const [ex, ey] = getTunnelExitCoord(ti % trayCols, Math.floor(ti / trayCols), tc.dir);
        if (ex < 0 || ex >= trayCols || ey < 0 || ey >= trayRows) continue;
        const exitIdx = ey * trayCols + ex;
        if (clearedIndices.includes(exitIdx)) {
          const spawned = tc.queue.shift();
          nextTray[exitIdx] = {
            type: 1,
            colorId: spawned.colorId,
            value: spawned.value ?? 0,
            capacity: spawned.capacity || 80,
            boardX: ex,
            boardY: ey,
          };
        }
      }
      const nextBelt = [
        ...curBelt,
        { colorId: cand.cell.colorId, remaining: cand.cell.capacity || 80 },
        ...(cand.partnerIdx !== -1
          ? [{ colorId: tray[cand.partnerIdx].colorId, remaining: tray[cand.partnerIdx].capacity || 80 }]
          : []),
      ];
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

  // Enforce minimum immediately-drainable row 0 buckets per tier before solvability check
  const lv = Math.max(1, Math.floor(Number(levelNumber) || 1));
  const initialBottomColors = getBottom6Colors(sandGrid, cols, rows);
  const minRow0Drainable = getMinRow0Drainable(lv);
  while (countRow0Drainable(trayGrid, initialBottomColors, TRAY_COLS) < minRow0Drainable) {
    const decoySlot = openSlots.find(
      (s) => s.y === 0 && trayGrid[s.idx]?.type === 1 && !initialBottomColors.has(trayGrid[s.idx].colorId),
    );
    const keySlot = [...openSlots]
      .reverse()
      .find((s) => s.y > 0 && trayGrid[s.idx]?.type === 1 && initialBottomColors.has(trayGrid[s.idx].colorId));
    if (!decoySlot || !keySlot) break;
    const tmp = trayGrid[decoySlot.idx];
    trayGrid[decoySlot.idx] = { ...trayGrid[keySlot.idx], boardX: decoySlot.x, boardY: decoySlot.y };
    trayGrid[keySlot.idx] = { ...tmp, boardX: keySlot.x, boardY: keySlot.y };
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

  // Auto-mark up to 2 buried buckets in rows 1-2 (fallback row 3) as mystery: true starting on levelNumber >= 7
  // (never mark row 0 starting gatekeeper buckets as mystery and never stack obstacle flags).
  if (lv >= 7) {
    const eligAfterRepair = computeTrayEligibility(trayGrid, TRAY_COLS, TRAY_ROWS);
    const buriedRow1To2 = [];
    const fallbackRow1To3 = [];
    for (let y = 1; y < TRAY_ROWS; y += 1) {
      for (let x = 0; x < TRAY_COLS; x += 1) {
        const idx = y * TRAY_COLS + x;
        const cell = trayGrid[idx];
        if (!cell || cell.type !== 1 || hasAnyObstacle(cell)) continue;
        if (!eligAfterRepair.has(idx) && y <= 2) {
          buriedRow1To2.push(idx);
        } else {
          fallbackRow1To3.push(idx);
        }
      }
    }
    const pool = buriedRow1To2.length >= 2 ? buriedRow1To2 : [...buriedRow1To2, ...fallbackRow1To3];
    const markCount = Math.min(2, pool.length);
    for (let i = 0; i < markCount; i += 1) {
      trayGrid[pool[i]].mystery = true;
    }
  }

  // Auto-encase 1 bucket in ice on Lv 10-18, 1-2 on Lv 19+, preferring row 1-2 behind row 0 gatekeepers,
  // never stacking obstacle flags, never placing >1 ice on row 0, and preserving minRow0Drainable.
  if (lv >= 10) {
    const targetIceCount = lv >= 19 ? 2 : 1;
    const iceCandidates = [];
    for (let y = 0; y < TRAY_ROWS; y += 1) {
      for (let x = 0; x < TRAY_COLS; x += 1) {
        const idx = y * TRAY_COLS + x;
        const cell = trayGrid[idx];
        if (!cell || cell.type !== 1 || hasAnyObstacle(cell)) continue;
        const hasBucketNeighbor = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || nx >= TRAY_COLS || ny < 0 || ny >= TRAY_ROWS) return false;
          return trayGrid[ny * TRAY_COLS + nx]?.type === 1;
        });
        if (hasBucketNeighbor) {
          const rowPriority = y === 1 ? 0 : y === 2 ? 1 : y === 3 ? 2 : 3;
          iceCandidates.push({ idx, y, rowPriority });
        }
      }
    }
    iceCandidates.sort((a, b) => a.rowPriority - b.rowPriority || a.idx - b.idx);

    let placed = 0;
    let row0IcePlaced = 0;
    for (let i = 0; i < iceCandidates.length && placed < targetIceCount; i += 1) {
      const { idx, y } = iceCandidates[i];
      if (y === 0 && row0IcePlaced >= 1) continue;
      const layers = lv >= 14 && placed % 2 === 0 ? 2 : 1;
      trayGrid[idx].iceLayers = layers;
      if (y === 0 && countRow0Drainable(trayGrid, initialBottomColors, TRAY_COLS) < minRow0Drainable) {
        delete trayGrid[idx].iceLayers;
        continue;
      }
      const check = verifyTraySolvable(sandGrid, trayGrid, beltCapacity, {
        cols,
        rows,
        preSeededColors,
      });
      if (check.solvable) {
        solveRes = check;
        placed += 1;
        if (y === 0) row0IcePlaced += 1;
      } else {
        delete trayGrid[idx].iceLayers;
      }
    }
  }

  // Auto-link 1 pair of orthogonally adjacent clean buckets starting on levelNumber >= 16
  // without linking a drainable row-0 bucket to a decoy or dropping below minRow0Drainable.
  if (lv >= 16) {
    let linkedPairs = 0;
    for (let y = 0; y < TRAY_ROWS && linkedPairs < 1; y += 1) {
      for (let x = 0; x < TRAY_COLS && linkedPairs < 1; x += 1) {
        const idxA = y * TRAY_COLS + x;
        const cellA = trayGrid[idxA];
        if (!cellA || cellA.type !== 1 || hasAnyObstacle(cellA)) continue;
        const neighborCoords = [[x + 1, y], [x, y + 1]];
        for (const [nx, ny] of neighborCoords) {
          if (nx < 0 || nx >= TRAY_COLS || ny < 0 || ny >= TRAY_ROWS) continue;
          const idxB = ny * TRAY_COLS + nx;
          const cellB = trayGrid[idxB];
          if (!cellB || cellB.type !== 1 || hasAnyObstacle(cellB)) continue;
          const aDrain = initialBottomColors.has(cellA.colorId);
          const bDrain = initialBottomColors.has(cellB.colorId);
          if ((y === 0 && aDrain && !bDrain) || (ny === 0 && bDrain && !aDrain)) continue;
          cellA.linkId = 'link-0';
          cellB.linkId = 'link-0';
          if (countRow0Drainable(trayGrid, initialBottomColors, TRAY_COLS) < minRow0Drainable) {
            delete cellA.linkId;
            delete cellB.linkId;
            continue;
          }
          const check = verifyTraySolvable(sandGrid, trayGrid, beltCapacity, {
            cols,
            rows,
            preSeededColors,
          });
          if (check.solvable) {
            solveRes = check;
            linkedPairs += 1;
            break;
          } else {
            delete cellA.linkId;
            delete cellB.linkId;
          }
        }
      }
    }
  }

  // Auto-generate 1-2 pictureLocks and varied, depth-aware hasKey: true buckets starting on levelNumber >= 13
  const pictureLocks = [];
  if (lv >= 13) {
    const rng = createSeededRng(lv * 97 + 13);
    const lockCount = lv >= 16 && workingBuckets.length >= 10 ? 2 : 1;
    const lockW = Math.max(4, Math.min(cols, Math.floor(cols * 0.35)));
    const lockH = Math.max(4, Math.min(rows, Math.floor(rows * 0.3)));
    if (lockCount === 1) {
      pictureLocks.push({
        id: 'lock-0',
        x: Math.max(0, Math.floor((cols - lockW) / 2)),
        y: Math.max(0, Math.floor(rows * 0.12)),
        width: lockW,
        height: lockH,
        unlocked: false,
      });
    } else {
      pictureLocks.push({
        id: 'lock-0',
        x: Math.max(0, Math.floor(cols * 0.1)),
        y: Math.max(0, Math.floor(rows * 0.12)),
        width: lockW,
        height: lockH,
        unlocked: false,
      });
      pictureLocks.push({
        id: 'lock-1',
        x: Math.max(0, cols - lockW - Math.floor(cols * 0.1)),
        y: Math.max(0, Math.floor(rows * 0.18)),
        width: lockW,
        height: lockH,
        unlocked: false,
      });
    }

    const eligForKeys = computeTrayEligibility(trayGrid, TRAY_COLS, TRAY_ROWS);
    const row0Pool = [];
    const midRowPool = [];
    for (let y = 0; y < TRAY_ROWS; y += 1) {
      for (let x = 0; x < TRAY_COLS; x += 1) {
        const idx = y * TRAY_COLS + x;
        const cell = trayGrid[idx];
        if (!cell || cell.type !== 1 || hasAnyObstacle(cell)) continue;
        if (y === 0 && eligForKeys.has(idx)) {
          row0Pool.push({ idx, x, y });
        } else if (y === 1 || y === 2) {
          midRowPool.push({ idx, x, y });
        }
      }
    }

    const shuffledRow0 = seededShuffle(row0Pool, rng);
    const shuffledMid = seededShuffle(midRowPool, rng);
    let placedKeys = 0;
    let firstKeyX = -1;

    if (lv === 15) {
      for (const cand of shuffledMid) {
        trayGrid[cand.idx].hasKey = true;
        const check = verifyTraySolvable(sandGrid, trayGrid, beltCapacity, { cols, rows, preSeededColors });
        if (check.solvable) {
          placedKeys += 1;
          firstKeyX = cand.x;
          break;
        }
        delete trayGrid[cand.idx].hasKey;
      }
    }

    if (placedKeys === 0 && shuffledRow0.length > 0) {
      const pick = shuffledRow0[0];
      trayGrid[pick.idx].hasKey = true;
      placedKeys += 1;
      firstKeyX = pick.x;
    }

    if (lockCount === 2 && placedKeys < 2) {
      const secondPool = [
        ...shuffledMid.filter((c) => c.x !== firstKeyX),
        ...shuffledMid,
        ...shuffledRow0.filter((c) => c.x !== firstKeyX && !trayGrid[c.idx].hasKey),
      ];
      for (const cand of secondPool) {
        if (trayGrid[cand.idx].hasKey) continue;
        trayGrid[cand.idx].hasKey = true;
        const check = verifyTraySolvable(sandGrid, trayGrid, beltCapacity, { cols, rows, preSeededColors });
        if (check.solvable) {
          placedKeys += 1;
          break;
        }
        delete trayGrid[cand.idx].hasKey;
      }
    }
  }

  // Auto-place 1-2 Tunnels (holding 2-3 queued buckets each) starting on levelNumber >= 12
  // when there are >= 10 buckets, conserving total bucket capacity and verifying solvability.
  if (lv >= 12 && workingBuckets.length >= 10) {
    const targetTunnels = lv >= 18 ? 2 : 1;
    let placedTunnels = 0;
    const dirOrder = ['down', 'right', 'left', 'up'];
    for (let y = 1; y < TRAY_ROWS - 1 && placedTunnels < targetTunnels; y += 1) {
      for (let x = 0; x < TRAY_COLS && placedTunnels < targetTunnels; x += 1) {
        const tIdx = y * TRAY_COLS + x;
        const tCell = trayGrid[tIdx];
        if (!tCell || tCell.type !== 1 || hasAnyObstacle(tCell)) continue;
        for (const dir of dirOrder) {
          const [ex, ey] = getTunnelExitCoord(x, y, dir);
          if (ex < 0 || ex >= TRAY_COLS || ey < 0 || ey >= TRAY_ROWS) continue;
          const eIdx = ey * TRAY_COLS + ex;
          const eCell = trayGrid[eIdx];
          if (!eCell || (eCell.type !== 0 && (eCell.type !== 1 || hasAnyObstacle(eCell)))) continue;

          const donorIndices = [];
          for (let dy = TRAY_ROWS - 1; dy >= 2 && donorIndices.length < 2; dy -= 1) {
            for (let dx = TRAY_COLS - 1; dx >= 0 && donorIndices.length < 2; dx -= 1) {
              const dIdx = dy * TRAY_COLS + dx;
              if (dIdx === tIdx || dIdx === eIdx) continue;
              const dc = trayGrid[dIdx];
              if (dc && dc.type === 1 && !hasAnyObstacle(dc)) {
                donorIndices.push(dIdx);
              }
            }
          }
          if (donorIndices.length === 0) continue;

          const savedTunnel = { ...tCell };
          const savedDonors = donorIndices.map((di) => ({ idx: di, cell: { ...trayGrid[di] } }));
          const queue = [
            { colorId: savedTunnel.colorId, value: savedTunnel.value ?? 0, capacity: savedTunnel.capacity ?? 80 },
            ...savedDonors.map((d) => ({
              colorId: d.cell.colorId,
              value: d.cell.value ?? 0,
              capacity: d.cell.capacity ?? 80,
            })),
          ];
          trayGrid[tIdx] = { type: 'tunnel', dir, queue };
          for (const d of savedDonors) trayGrid[d.idx] = { type: 0 };

          const check = verifyTraySolvable(sandGrid, trayGrid, beltCapacity, {
            cols,
            rows,
            preSeededColors,
          });
          if (check.solvable && countRow0Drainable(trayGrid, initialBottomColors, TRAY_COLS) >= minRow0Drainable) {
            solveRes = check;
            placedTunnels += 1;
            break;
          } else {
            trayGrid[tIdx] = savedTunnel;
            for (const d of savedDonors) trayGrid[d.idx] = d.cell;
          }
        }
      }
    }
  }

  return {
    tierConfig,
    sandDepthOrder,
    trayGrid,
    beltBucketData,
    pictureLocks,
    pufferFish: lv >= 19,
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

  // Keep mid/late trays visually full (12-16 buckets on Lv 6+) by splitting largest buckets in half
  if (!level?.trayArrangement && levelNumber >= 6) {
    const tierCfg = getDifficultyTierConfig(levelNumber);
    const maxSlots = TRAY_COLS * TRAY_ROWS - tierCfg.blockers.length;
    const targetMinBuckets = Math.min(12, maxSlots);
    while (inventory.length < targetMinBuckets) {
      let bestIdx = -1;
      let bestCap = 1;
      for (let i = 0; i < inventory.length; i += 1) {
        if ((inventory[i].capacity ?? 0) > bestCap) {
          bestCap = inventory[i].capacity;
          bestIdx = i;
        }
      }
      if (bestIdx === -1) break;
      const target = inventory[bestIdx];
      const halfA = Math.floor(bestCap / 2);
      const halfB = bestCap - halfA;
      inventory[bestIdx] = { ...target, capacity: halfA };
      inventory.push({ ...target, capacity: halfB });
    }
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
  sim.tunnels = [];
  sim.lastTunnelSpawns = [];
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
    } else if (isTunnelCell(cell)) {
      const dir = TUNNEL_DIRS[cell.dir] ? cell.dir : 'down';
      const queue = Array.isArray(cell.queue) ? cell.queue.map((q) => ({ ...q })) : [];
      newCells.push({ type: 'tunnel', dir, queue });
      sim.tunnels.push({ cellIndex: i, boardX: x, boardY: y, dir, queue });
    } else if (cell.type === 1) {
      const value = cell.value ?? (Number(String(cell.colorId).replace(/^c/, '')) || 0);
      const mystery = Boolean(cell.mystery);
      const iceLayers = Math.max(0, Math.min(2, Math.floor(Number(cell.iceLayers) || 0)));
      const hasKey = Boolean(cell.hasKey);
      const linkId = cell.linkId ? String(cell.linkId) : null;
      newCells.push({
        type: 1,
        value,
        direction: 1,
        ...(mystery ? { mystery: true } : {}),
        ...(iceLayers > 0 ? { iceLayers } : {}),
        ...(hasKey ? { hasKey: true } : {}),
        ...(linkId ? { linkId } : {}),
      });
      const bucket = {
        cellIndex: i,
        boardX: x,
        boardY: y,
        value,
        colorId: cell.colorId,
        direction: 1,
        mystery,
        iceLayers,
        hasKey,
        linkId,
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

  const activeLocks = Array.isArray(level?.pictureLocks) && level.pictureLocks.length > 0
    ? level.pictureLocks
    : (Array.isArray(arrangement.pictureLocks) ? arrangement.pictureLocks : []);
  sim.pictureLocks = activeLocks.map((l, idx) => ({
    id: l.id ?? `lock-${idx}`,
    x: Math.floor(Number(l.x) || 0),
    y: Math.floor(Number(l.y) || 0),
    width: Math.max(1, Math.floor(Number(l.width) || 1)),
    height: Math.max(1, Math.floor(Number(l.height) || 1)),
    unlocked: Boolean(l.unlocked),
  }));

  const pufferFish = Boolean(level?.pufferFish || arrangement?.pufferFish);
  if (typeof sim.initPufferState === 'function') {
    sim.initPufferState(pufferFish);
    if (pufferFish && sim.pufferState) {
      sim.pufferState.hopCooldown = 10.0;
    }
  }
  sim.descriptor = {
    ...level,
    bucketBoard: { width: TRAY_COLS, height: TRAY_ROWS, cells: newCells },
    beltBucketData: arrangement.beltBucketData || [],
    pictureLocks: sim.pictureLocks,
    pufferFish,
    trayArrangement: arrangement,
  };

  return sim;
}
