import { COLORS } from '../game/colors.js';
import { arrangeTrayForLevel } from '../game/trayArranger.js';

export const TROLLEY_MIN_GAP = 0.2;

export function arrangeStudioTray(grid, cols, rows, trolleyPlan, { levelNumber = 1, beltCapacity = 5 } = {}) {
  return arrangeTrayForLevel({
    sandGrid: grid,
    cols,
    rows,
    buckets: trolleyPlan,
    levelNumber,
    beltCapacity,
  });
}

export function generateTrolleyPlan(
  grid,
  cols,
  rows,
  { beltCapacity = 5, bucketCapacity = 520, mode = 'optimized' } = {},
) {
  const colorCounts = {};
  const firstSeenRowFromBottom = {};

  // Scan bottom-up so trolleys match the order sand becomes drainable
  for (let y = rows - 1; y >= 0; y--) {
    const distFromBottom = rows - 1 - y;
    for (let x = 0; x < cols; x++) {
      const colorId = grid[y * cols + x];
      if (!colorId) continue;
      colorCounts[colorId] = (colorCounts[colorId] || 0) + 1;
      if (firstSeenRowFromBottom[colorId] === undefined) {
        firstSeenRowFromBottom[colorId] = distFromBottom;
      }
    }
  }

  const remainingBuckets = {};
  const colorOrder = Object.keys(colorCounts).sort((a, b) => {
    const da = firstSeenRowFromBottom[a] ?? Infinity;
    const db = firstSeenRowFromBottom[b] ?? Infinity;
    if (da !== db) return da - db;
    return (colorCounts[b] || 0) - (colorCounts[a] || 0);
  });

  let totalBuckets = 0;
  for (const colorId of colorOrder) {
    const count = colorCounts[colorId] || 0;
    const needed = Math.ceil(count / bucketCapacity);
    remainingBuckets[colorId] = needed;
    totalBuckets += needed;
  }

  // Round-robin interleave weighted by bottom-up accessibility
  const plan = [];
  let safety = 0;
  while (plan.length < totalBuckets && safety < 10000) {
    safety++;
    for (const colorId of colorOrder) {
      if (remainingBuckets[colorId] > 0) {
        plan.push({
          id: `${colorId}_${plan.length}`,
          colorId,
          capacity: bucketCapacity,
          startPos: null,
        });
        remainingBuckets[colorId]--;
      }
    }
  }

  // In optimized mode, pre-place up to 2 initial trolleys on the railway with valid >= 0.2 gap
  if (mode === 'optimized' && plan.length > 0 && beltCapacity >= 2) {
    const prePlaceCount = Math.min(2, beltCapacity, plan.length);
    for (let i = 0; i < prePlaceCount; i++) {
      plan[i].startPos = Number((0.08 + i * (TROLLEY_MIN_GAP + 0.08)).toFixed(2));
    }
  }

  return plan;
}

export function validateTrolleyPlan(trolleyPlan, grid, beltCapacity = 5, defaultBucketCapacity = 520) {
  const errors = [];
  const warnings = [];

  if (!Array.isArray(trolleyPlan) || trolleyPlan.length === 0) {
    errors.push('Trolley plan must contain at least one trolley.');
    return { valid: false, errors, warnings };
  }

  const prePlaced = [];
  const capacityByColor = {};

  trolleyPlan.forEach((t, idx) => {
    if (!t || !COLORS[t.colorId]) {
      errors.push(`Trolley #${idx + 1} has invalid color "${t?.colorId}".`);
      return;
    }
    const cap = Number.isFinite(t.capacity) && t.capacity > 0 ? t.capacity : defaultBucketCapacity;
    capacityByColor[t.colorId] = (capacityByColor[t.colorId] || 0) + cap;

    if (typeof t.startPos === 'number') {
      if (t.startPos < 0 || t.startPos > 1) {
        errors.push(`Trolley #${idx + 1} startPos (${t.startPos}) must be between 0 and 1.`);
      } else {
        prePlaced.push({ idx, pos: t.startPos });
      }
    }
  });

  if (prePlaced.length > beltCapacity) {
    errors.push(`Pre-placed trolleys (${prePlaced.length}) exceed beltCapacity (${beltCapacity}).`);
  }

  // Check pairwise gap >= TROLLEY_MIN_GAP (0.2) to prevent overlapping trolleys
  const sorted = [...prePlaced].sort((a, b) => a.pos - b.pos);
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].pos - sorted[i - 1].pos < TROLLEY_MIN_GAP - 1e-6) {
      errors.push(
        `Trolleys #${sorted[i - 1].idx + 1} and #${sorted[i].idx + 1} overlap (gap < ${TROLLEY_MIN_GAP}).`,
      );
    }
  }

  // Verify every color in the sand grid has enough total bucket capacity
  if (Array.isArray(grid)) {
    const gridCounts = {};
    for (const c of grid) {
      if (c) gridCounts[c] = (gridCounts[c] || 0) + 1;
    }
    for (const [colorId, grainCount] of Object.entries(gridCounts)) {
      const cap = capacityByColor[colorId] || 0;
      if (cap < grainCount) {
        errors.push(
          `Insufficient ${colorId} bucket capacity (${cap}) for ${grainCount} sand grains.`,
        );
      }
    }
  }

  return { valid: errors.length === 0, errors, warnings };
}
