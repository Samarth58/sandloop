import { arrangeStudioTray, generateTrolleyPlan } from './trolleyPlanner.js';
import { getNextCustomLevelId } from '../game/levelRegistry.js';

export function smoothGridForGameplay(grid, cols, rows, passes = 2) {
  let current = [...grid];

  for (let p = 0; p < passes; p++) {
    const next = [...current];
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const idx = y * cols + x;
        const c = current[idx];
        if (c === null) continue;
        const neighborCounts = {};
        let sameCount = 0;

        const dirs = [
          [x - 1, y],
          [x + 1, y],
          [x, y - 1],
          [x, y + 1],
        ];
        for (const [nx, ny] of dirs) {
          if (nx >= 0 && nx < cols && ny >= 0 && ny < rows) {
            const nc = current[ny * cols + nx];
            if (nc === c) sameCount++;
            if (nc) neighborCounts[nc] = (neighborCounts[nc] || 0) + 1;
          }
        }

        // Replace isolated 1-cell speckles with majority neighbor
        if (sameCount === 0) {
          let best = c;
          let bestCnt = 0;
          for (const [nc, cnt] of Object.entries(neighborCounts)) {
            if (cnt > bestCnt) {
              bestCnt = cnt;
              best = nc;
            }
          }
          next[idx] = best;
        }
      }
    }
    current = next;
  }

  return current;
}

export function extractActivePalette(grid) {
  const counts = {};
  for (const c of grid) {
    if (c) counts[c] = (counts[c] || 0) + 1;
  }
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id);
}

export function generateLevel(
  analysis,
  { baseName = 'Custom Image', beltCapacity = 5, referenceMeta = null, levelNumber = 1 } = {},
) {
  const { cols, rows, grid } = analysis;
  const totalGrains = cols * rows;
  const baseId = getNextCustomLevelId();

  const optimizedGrid = smoothGridForGameplay(grid, cols, rows, 2);
  const optimizedPalette = extractActivePalette(optimizedGrid);
  const optimizedBucketCap = Math.max(360, Math.round(totalGrains / 5.2));
  const optimizedTrolleys = generateTrolleyPlan(optimizedGrid, cols, rows, {
    beltCapacity,
    bucketCapacity: optimizedBucketCap,
    mode: 'optimized',
  });

  const optimizedTray = arrangeStudioTray(optimizedGrid, cols, rows, optimizedTrolleys, {
    levelNumber,
    beltCapacity,
  });

  return {
    id: baseId,
    name: baseName,
    variant: 'optimized',
    pattern: 'custom',
    cols,
    rows,
    beltCapacity,
    bucketCapacity: optimizedBucketCap,
    palette: optimizedPalette,
    customGrid: optimizedGrid,
    trolleyPlan: optimizedTrolleys,
    trayArrangement: optimizedTray,
    referenceMeta,
  };
}

export function generateDualLevels(
  analysis,
  { baseName = 'Custom Image', beltCapacity = 5, referenceMeta = null, levelNumber = 1 } = {},
) {
  const { cols, rows, grid } = analysis;
  const totalGrains = cols * rows;
  const baseId = getNextCustomLevelId();

  // 1. Faithful Recreation
  const faithfulBucketCap = Math.max(320, Math.round(totalGrains / 6));
  const faithfulPalette = extractActivePalette(grid);
  const faithfulTrolleys = generateTrolleyPlan(grid, cols, rows, {
    beltCapacity,
    bucketCapacity: faithfulBucketCap,
    mode: 'faithful',
  });

  const faithful = {
    id: baseId,
    name: `${baseName} (Faithful)`,
    variant: 'faithful',
    pattern: 'custom',
    cols,
    rows,
    beltCapacity,
    bucketCapacity: faithfulBucketCap,
    palette: faithfulPalette,
    customGrid: [...grid],
    trolleyPlan: faithfulTrolleys,
    referenceMeta,
  };

  // 2. Gameplay Optimized
  const optimizedGrid = smoothGridForGameplay(grid, cols, rows, 2);
  const optimizedPalette = extractActivePalette(optimizedGrid);
  const optimizedBucketCap = Math.max(360, Math.round(totalGrains / 5.2));
  const optimizedTrolleys = generateTrolleyPlan(optimizedGrid, cols, rows, {
    beltCapacity,
    bucketCapacity: optimizedBucketCap,
    mode: 'optimized',
  });

  const optimizedTray = arrangeStudioTray(optimizedGrid, cols, rows, optimizedTrolleys, {
    levelNumber,
    beltCapacity,
  });

  const optimized = {
    id: baseId + 1,
    name: `${baseName} (Optimized)`,
    variant: 'optimized',
    pattern: 'custom',
    cols,
    rows,
    beltCapacity,
    bucketCapacity: optimizedBucketCap,
    palette: optimizedPalette,
    customGrid: optimizedGrid,
    trolleyPlan: optimizedTrolleys,
    trayArrangement: optimizedTray,
    referenceMeta,
  };

  return { faithful, optimized };
}
