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

export function isTunnelCell(cell) {
  return Boolean(cell && (cell.type === 'tunnel' || cell.type === 3));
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

    if (type === 1) {
      const boardX = cellIndex % width;
      const boardY = Math.floor(cellIndex / width);
      buckets.push({
        cellIndex,
        boardX,
        boardY,
        value,
        colorId: cell.colorId,
        direction: cell.direction,
        mystery: Boolean(cell.mystery),
        iceLayers: Math.max(0, Math.min(2, Math.floor(Number(cell.iceLayers) || 0))),
        hasKey: Boolean(cell.hasKey),
        linkId: cell.linkId ? String(cell.linkId) : null,
      });
      bucketCellsByIndex.push(cellIndex);
    } else if (isTunnelCell(cell)) {
      const boardX = cellIndex % width;
      const boardY = Math.floor(cellIndex / width);
      tunnels.push({
        cellIndex,
        boardX,
        boardY,
        dir: TUNNEL_DIRS[cell.dir] ? cell.dir : 'down',
        queue: Array.isArray(cell.queue) ? cell.queue.map((q) => ({ ...q })) : [],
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
