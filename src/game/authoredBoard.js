export const TUNNEL_DIRS = Object.freeze({
  down: [0, 1],
  up: [0, -1],
  left: [-1, 0],
  right: [1, 0],
});

export function getTunnelExitCoord(x, y, dir = 'down') {
  const delta = TUNNEL_DIRS[dir] || TUNNEL_DIRS.down;
  return [x + delta[0], y + delta[1]];
}

const DIR_INDEX_TO_NAME = ['down', 'up', 'left', 'right'];
const TUNNEL_CELL_TYPES = new Set(['tunnel', 3, 30, 110, 220]);

export function isTunnelCell(cell) {
  return Boolean(cell && TUNNEL_CELL_TYPES.has(cell.type));
}

function parseTunnelQueue(cell) {
  if (Array.isArray(cell.queue) && cell.queue.length > 0) {
    return cell.queue.map((q) => ({ ...q }));
  }
  if (typeof cell.note === 'string' && cell.note.trim().length > 0) {
    const vals = cell.note
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n >= 0);
    if (vals.length > 0) {
      return vals.map((v) => ({ value: v, colorId: `c${v}` }));
    }
  }
  return [];
}

function resolveTunnelDir(cell) {
  if (cell.dir && TUNNEL_DIRS[cell.dir]) return cell.dir;
  if (Number.isInteger(cell.direction) && DIR_INDEX_TO_NAME[cell.direction]) {
    return DIR_INDEX_TO_NAME[cell.direction];
  }
  return 'down';
}

export function extractAuthoredBoard(fullLevel) {
  const { cellData, cols, rows } = fullLevel;
  const width = cols;
  const height = rows;

  if (cellData.length !== width * height) {
    throw new Error(
      `authoredBoard: cellData length ${cellData.length} does not match width*height ${width * height}`,
    );
  }

  const buckets = [];
  const blockers = [];
  const tunnels = [];
  const empties = [];
  const specialCells = [];
  const bucketCellsByIndex = [];

  for (let cellIndex = 0; cellIndex < cellData.length; cellIndex += 1) {
    const cell = cellData[cellIndex];
    const type = cell?.type;
    const value = cell?.value;

    if (type === 1 || type === 40 || type === 50 || type === 60 || type === 70 || type === 80 || type === 120 || type === 130 || type === 250) {
      const boardX = cellIndex % width;
      const boardY = Math.floor(cellIndex / width);
      const safeValue = typeof value === 'number' && value >= 0 ? value : 0;
      const mappedIce = Math.max(
        0,
        Math.min(
          2,
          Math.floor(Number(cell.iceLayers) || 0) ||
            (cell.isDouble ? 2 : cell.isLock ? 1 : 0) ||
            (type === 40 || type === 250 ? (Number(cell.note) >= 5 ? 2 : 1) : 0),
        ),
      );
      const mappedMystery = Boolean(
        cell.mystery ||
          cell.isSwitch ||
          cell.isMix ||
          (cell.bagState ?? 0) !== 0 ||
          type === 120 ||
          type === 130,
      );
      const mappedHasKey = Boolean(cell.hasKey || type === 50 || type === 60);
      const mappedLinkId = cell.linkId
        ? String(cell.linkId)
        : cell.isSticky
          ? 'sticky-group'
          : type === 70 || type === 80
            ? `link-${Math.floor(type / 10)}`
            : null;
      buckets.push({
        cellIndex,
        boardX,
        boardY,
        value: safeValue,
        colorId: cell.colorId,
        direction: cell.direction,
        mystery: mappedMystery,
        iceLayers: mappedIce,
        hasKey: mappedHasKey,
        linkId: mappedLinkId,
      });
      bucketCellsByIndex.push(cellIndex);
    } else if (isTunnelCell(cell)) {
      const boardX = cellIndex % width;
      const boardY = Math.floor(cellIndex / width);
      tunnels.push({
        cellIndex,
        boardX,
        boardY,
        dir: resolveTunnelDir(cell),
        queue: parseTunnelQueue(cell),
      });
    } else if (type === 2) {
      blockers.push({ cellIndex, boardX: cellIndex % width, boardY: Math.floor(cellIndex / width), value });
    } else if (type === 0) {
      empties.push({ cellIndex, boardX: cellIndex % width, boardY: Math.floor(cellIndex / width), value });
    } else if (type !== undefined && type >= 30) {
      specialCells.push({ cellIndex, boardX: cellIndex % width, boardY: Math.floor(cellIndex / width), type, value });
    }
  }

  return {
    width,
    height,
    buckets,
    blockers,
    tunnels,
    empties,
    specialCells,
    bucketCellsByIndex,
  };
}

export function computeBoardEligibility(boardState) {
  const { width, height, cellTypes, buckets } = boardState;

  const eligibilityMap = new Map();

  for (let i = 0; i < buckets.length; i += 1) {
    const bucket = buckets[i];
    const startX = bucket.boardX;
    const startY = bucket.boardY;
    const visited = new Set();
    const queue = [[startX, startY]];

    visited.add(`${startX},${startY}`);

    let reachedRow0 = false;

    while (queue.length > 0) {
      const [x, y] = queue.shift();

      if (y === 0) {
        reachedRow0 = true;
        break;
      }

      const directions = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (const [dx, dy] of directions) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        const posKey = `${nx},${ny}`;
        if (visited.has(posKey)) continue;
        const cellType = cellTypes?.[posKey];
        if (cellType === 2 || cellType === 'tunnel' || cellType === 3) continue; // blocker/tunnel never walkable
        // Live bucket cells other than the start bucket block passage
        const isLiveBucket = buckets.some(
          (b, idx) => idx !== i && b.boardX === nx && b.boardY === ny,
        );
        if (isLiveBucket) continue;
        // type 0 (empty) or undefined → walkable
        visited.add(posKey);
        queue.push([nx, ny]);
      }
    }

    eligibilityMap.set(bucket.cellIndex, reachedRow0);
  }

  return Object.fromEntries(eligibilityMap);
}

export function planBucketCapacities(grainsByColor, buckets) {
  const capacities = {};
  const bucketByColor = {};

  for (const b of buckets) {
    const colorId = b.colorId;
    if (!bucketByColor[colorId]) bucketByColor[colorId] = [];
    bucketByColor[colorId].push(b);
  }

  for (const colorId of Object.keys(grainsByColor)) {
    const colorGrains = grainsByColor[colorId];
    const colorBuckets = bucketByColor[colorId] || [];
    const bucketCount = colorBuckets.length;
    const base = Math.floor(colorGrains / bucketCount);
    const remainder = colorGrains % bucketCount;

    colorBuckets.forEach((b, idx) => {
      capacities[b.cellIndex] = idx === colorBuckets.length - 1 ? base + remainder : base;
    });
  }

  return capacities;
}
