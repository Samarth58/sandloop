import { COLORS } from '../game/colors.js';
import { SandSimulation } from '../game/sandSim.js';
import { TRAY_COLS, TRAY_ROWS, verifyTraySolvable } from '../game/trayArranger.js';
import { validateTrolleyPlan } from './trolleyPlanner.js';

export function pickNextPlaytestBucket(sim, idleSteps = 0) {
  if (!sim || sim.state !== 'playing') return { pickIdx: -1, beltDraining: false, resetIdle: false };

  const bottomY = sim.rows - 1;
  const bottomCounts = {};
  for (let x = 0; x < sim.cols; x++) {
    const c = sim.grid[sim.idx(x, bottomY)];
    if (c) bottomCounts[c] = (bottomCounts[c] || 0) + 1;
  }

  const beltDraining = sim.belt.some((b) => bottomCounts[b.colorId]);
  if (sim.belt.length >= sim.beltCapacity || sim.tray.length === 0) {
    return { pickIdx: -1, beltDraining, resetIdle: false };
  }

  const onBeltCounts = {};
  for (const b of sim.belt) {
    onBeltCounts[b.colorId] = (onBeltCounts[b.colorId] || 0) + 1;
  }

  const colHeights = {};
  for (const tb of sim.tray) {
    colHeights[tb.col] = (colHeights[tb.col] || 0) + 1;
  }

  // Respect eligible topmost buckets in the tray; prefer highest bottom-row grain count, tie-break by tallest column
  let pickIdx = -1;
  let bestScore = -1;
  for (let i = 0; i < sim.tray.length; i++) {
    if (!sim.isBucketEligible(i)) continue;
    const c = sim.tray[i].colorId;
    const count = bottomCounts[c] || 0;
    if (count > 0 && !onBeltCounts[c]) {
      const score = count * 100 + (colHeights[sim.tray[i].col] || 0);
      if (score > bestScore) {
        bestScore = score;
        pickIdx = i;
      }
    }
  }

  if (pickIdx === -1 && sim.belt.length <= 2 && !beltDraining && idleSteps >= 8) {
    for (let i = 0; i < sim.tray.length; i++) {
      if (!sim.isBucketEligible(i)) continue;
      const c = sim.tray[i].colorId;
      const count = bottomCounts[c] || 0;
      if (count > 0) {
        const score = count * 100 + (colHeights[sim.tray[i].col] || 0);
        if (score > bestScore) {
          bestScore = score;
          pickIdx = i;
        }
      }
    }
  }

  let resetIdle = false;
  if (pickIdx === -1 && (sim.belt.length === 0 || (!beltDraining && idleSteps >= 25 && sim.belt.length < sim.beltCapacity - 1))) {
    // Prefer an eligible bucket whose column uncovers a needed bottom-row color
    for (let i = 0; i < sim.tray.length; i++) {
      if (!sim.isBucketEligible(i)) continue;
      const col = sim.tray[i].col;
      const nextInCol = sim.tray.find((b) => b.col === col && b.row === 1);
      if (nextInCol && bottomCounts[nextInCol.colorId]) {
        pickIdx = i;
        break;
      }
    }
    if (pickIdx === -1) {
      for (let i = 0; i < sim.tray.length; i++) {
        if (sim.isBucketEligible(i)) {
          pickIdx = i;
          break;
        }
      }
    }
    if (pickIdx !== -1) resetIdle = true;
  }

  return { pickIdx, beltDraining, resetIdle };
}

export function validateLevel(levelDef, { maxSimSteps = 6000 } = {}) {
  const errors = [];
  const warnings = [];

  if (!levelDef || typeof levelDef !== 'object') {
    return {
      valid: false,
      playable: false,
      errors: ['Level definition is missing.'],
      warnings,
      stats: null,
    };
  }

  if (!Number.isFinite(levelDef.id) || levelDef.id < 1) {
    errors.push('Level id must be a positive number.');
  }
  if (typeof levelDef.name !== 'string' || levelDef.name.trim().length === 0) {
    errors.push('Level name must be a non-empty string.');
  }
  if (!Number.isFinite(levelDef.cols) || levelDef.cols < 16 || levelDef.cols > 128) {
    errors.push('Grid cols must be between 16 and 128.');
  }
  if (!Number.isFinite(levelDef.rows) || levelDef.rows < 16 || levelDef.rows > 128) {
    errors.push('Grid rows must be between 16 and 128.');
  }
  if (!Number.isFinite(levelDef.beltCapacity) || levelDef.beltCapacity < 1 || levelDef.beltCapacity > 8) {
    errors.push('beltCapacity must be between 1 and 8.');
  }
  if (!Number.isFinite(levelDef.bucketCapacity) || levelDef.bucketCapacity < 50) {
    errors.push('bucketCapacity must be at least 50.');
  }
  if (!Array.isArray(levelDef.palette) || levelDef.palette.length === 0) {
    errors.push('Palette must include at least one valid color.');
  } else {
    for (const c of levelDef.palette) {
      if (!COLORS[c]) {
        errors.push(`Palette contains unknown color "${c}".`);
      }
    }
  }

  if (levelDef.customGrid !== undefined) {
    if (!Array.isArray(levelDef.customGrid)) {
      errors.push('customGrid must be an array.');
    } else if (levelDef.customGrid.length !== levelDef.cols * levelDef.rows) {
      errors.push(
        `customGrid length (${levelDef.customGrid.length}) does not match cols * rows (${levelDef.cols * levelDef.rows}).`,
      );
    } else {
      for (let i = 0; i < levelDef.customGrid.length; i++) {
        const cell = levelDef.customGrid[i];
        if (cell !== null && !COLORS[cell]) {
          errors.push(`customGrid cell ${i} has invalid color "${cell}".`);
          break;
        }
      }
    }
  }

  if (Array.isArray(levelDef.trolleyPlan)) {
    const trolleyCheck = validateTrolleyPlan(
      levelDef.trolleyPlan,
      levelDef.customGrid,
      levelDef.beltCapacity,
      levelDef.bucketCapacity,
    );
    errors.push(...trolleyCheck.errors);
    warnings.push(...trolleyCheck.warnings);
  }

  if (levelDef.trayArrangement !== undefined && levelDef.trayArrangement !== null) {
    const trayGrid = levelDef.trayArrangement.trayGrid;
    if (!Array.isArray(trayGrid) || trayGrid.length !== TRAY_COLS * TRAY_ROWS) {
      errors.push(`trayArrangement.trayGrid must contain ${TRAY_COLS * TRAY_ROWS} cells.`);
    } else if (Array.isArray(levelDef.customGrid)) {
      const preSeededColors = Array.isArray(levelDef.trayArrangement.beltBucketData)
        ? levelDef.trayArrangement.beltBucketData.map((b) => b.colorId)
        : [];
      const solveRes = verifyTraySolvable(
        levelDef.customGrid,
        trayGrid,
        levelDef.beltCapacity || 5,
        {
          cols: levelDef.cols,
          rows: levelDef.rows,
          preSeededColors,
        },
      );
      if (!solveRes.solvable) {
        warnings.push(`Tray layout has belt jam risk (${solveRes.reason || 'unsolvable'}).`);
      }
    }
  }

  if (errors.length > 0) {
    return {
      valid: false,
      playable: false,
      errors,
      warnings,
      stats: null,
    };
  }

  // Run headless playtest using the actual SandSimulation with layer-aware dispatch
  const sim = new SandSimulation(levelDef);
  const dt = 1 / 30;
  let steps = 0;
  let idleSteps = 0;

  while (sim.state === 'playing' && steps < maxSimSteps) {
    const { pickIdx, beltDraining, resetIdle } = pickNextPlaytestBucket(sim, idleSteps);
    idleSteps = beltDraining || resetIdle ? 0 : idleSteps + 1;

    if (pickIdx !== -1) {
      sim.sendBucketToBelt(pickIdx);
    }

    sim.step(dt, 2);
    steps++;
  }

  const playable = sim.state === 'won';
  if (!playable) {
    errors.push(
      `Simulation did not complete (${sim.state}) after ${steps} steps (${sim.drainedTotal}/${sim.totalGrains} grains drained).`,
    );
  }

  return {
    valid: playable,
    playable,
    errors,
    warnings,
    stats: {
      totalGrains: sim.totalGrains,
      drainedTotal: sim.drainedTotal,
      steps,
      trayCount: sim.tray.length,
      won: playable,
    },
  };
}
