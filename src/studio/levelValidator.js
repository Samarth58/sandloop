import { COLORS } from '../game/colors.js';
import { SandSimulation } from '../game/sandSim.js';
import { validateTrolleyPlan } from './trolleyPlanner.js';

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

  while (sim.state === 'playing' && steps < maxSimSteps) {
    if (sim.belt.length < sim.beltCapacity && sim.tray.length > 0) {
      const bottomY = sim.rows - 1;
      const bottomCounts = {};
      for (let x = 0; x < sim.cols; x++) {
        const c = sim.grid[sim.idx(x, bottomY)];
        if (c) bottomCounts[c] = (bottomCounts[c] || 0) + 1;
      }

      const onBeltCounts = {};
      for (const b of sim.belt) {
        onBeltCounts[b.colorId] = (onBeltCounts[b.colorId] || 0) + 1;
      }

      // Respect the 8-slot visible tray window from the actual game UI
      const visibleLimit = Math.min(8, sim.tray.length);
      let pickIdx = -1;
      for (let i = 0; i < visibleLimit; i++) {
        const c = sim.tray[i].colorId;
        if (bottomCounts[c] && !onBeltCounts[c]) {
          pickIdx = i;
          break;
        }
      }

      if (pickIdx === -1 && sim.belt.length === 0) {
        pickIdx = 0;
      }

      if (pickIdx !== -1) {
        sim.sendBucketToBelt(pickIdx);
      }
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
