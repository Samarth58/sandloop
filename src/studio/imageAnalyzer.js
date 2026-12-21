import { COLORS } from '../game/colors.js';

export const SUPPORTED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
export const SUPPORTED_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp'];
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MIN_IMAGE_DIM = 16;
export const MAX_IMAGE_DIM = 4096;

export function validateImageFile({ name = '', type = '', size = 0, width = 0, height = 0 }) {
  const errors = [];
  const lowerName = String(name).toLowerCase();
  const hasValidExt = SUPPORTED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
  const hasValidMime = SUPPORTED_IMAGE_TYPES.includes(String(type).toLowerCase());

  if (!hasValidMime && !hasValidExt) {
    errors.push('Unsupported image format. Please use PNG, JPG, JPEG, or WebP.');
  }
  if (!Number.isFinite(size) || size <= 0) {
    errors.push('Image file appears to be empty.');
  } else if (size > MAX_IMAGE_BYTES) {
    errors.push(`Image exceeds ${Math.round(MAX_IMAGE_BYTES / (1024 * 1024))} MB limit.`);
  }
  if (width && height) {
    if (width < MIN_IMAGE_DIM || height < MIN_IMAGE_DIM) {
      errors.push(`Image dimensions must be at least ${MIN_IMAGE_DIM}x${MIN_IMAGE_DIM}px.`);
    }
    if (width > MAX_IMAGE_DIM || height > MAX_IMAGE_DIM) {
      errors.push(`Image dimensions must not exceed ${MAX_IMAGE_DIM}x${MAX_IMAGE_DIM}px.`);
    }
  }

  return { valid: errors.length === 0, errors };
}

export function computeCropRect(srcW, srcH, { aspect = '1:1', zoom = 1, offsetX = 0, offsetY = 1 } = {}) {
  const safeW = Math.max(1, Math.floor(srcW));
  const safeH = Math.max(1, Math.floor(srcH));
  const safeZoom = Math.max(1, Math.min(4, Number(zoom) || 1));

  let targetRatio = 1;
  if (aspect === '4:3') targetRatio = 4 / 3;
  else if (aspect === '3:4') targetRatio = 3 / 4;
  else if (aspect === 'original') targetRatio = safeW / safeH;

  let baseW = safeW;
  let baseH = Math.round(baseW / targetRatio);
  if (baseH > safeH) {
    baseH = safeH;
    baseW = Math.round(baseH * targetRatio);
  }

  const width = Math.max(1, Math.min(safeW, Math.round(baseW / safeZoom)));
  const height = Math.max(1, Math.min(safeH, Math.round(baseH / safeZoom)));

  const maxX = Math.max(0, safeW - width);
  const maxY = Math.max(0, safeH - height);
  const normX = Math.max(-1, Math.min(1, Number(offsetX) || 0));
  const normY = Math.max(-1, Math.min(1, Number(offsetY) || 0));

  const x = Math.round(((normX + 1) / 2) * maxX);
  const y = Math.round(((normY + 1) / 2) * maxY);

  return { x, y, width, height };
}

function hexToRgb(hex) {
  return [(hex >> 16) & 0xff, (hex >> 8) & 0xff, hex & 0xff];
}

export function nearestSandColor(r, g, b, allowedPalette = Object.keys(COLORS)) {
  let bestId = allowedPalette[0] || 'gold';
  let bestDist = Infinity;

  for (const id of allowedPalette) {
    const c = COLORS[id];
    if (!c) continue;
    const [cr, cg, cb] = hexToRgb(c.hex);
    const dr = r - cr;
    const dg = g - cg;
    const db = b - cb;
    const dist = 0.3 * dr * dr + 0.59 * dg * dg + 0.11 * db * db;
    if (dist < bestDist) {
      bestDist = dist;
      bestId = id;
    }
  }
  return bestId;
}

export function detectConnectedRegions(grid, cols, rows) {
  const visited = new Uint8Array(cols * rows);
  let regionCount = 0;
  let boundaryCells = 0;

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const idx = y * cols + x;
      const color = grid[idx];
      if (!color) continue;

      // Boundary check against 4-neighbors
      if (
        (x > 0 && grid[idx - 1] !== color) ||
        (x < cols - 1 && grid[idx + 1] !== color) ||
        (y > 0 && grid[idx - cols] !== color) ||
        (y < rows - 1 && grid[idx + cols] !== color)
      ) {
        boundaryCells++;
      }

      if (visited[idx]) continue;
      regionCount++;
      const queue = [idx];
      visited[idx] = 1;

      while (queue.length > 0) {
        const cur = queue.pop();
        const cx = cur % cols;
        const cy = Math.floor(cur / cols);

        const neighbors = [];
        if (cx > 0) neighbors.push(cur - 1);
        if (cx < cols - 1) neighbors.push(cur + 1);
        if (cy > 0) neighbors.push(cur - cols);
        if (cy < rows - 1) neighbors.push(cur + cols);

        for (const nIdx of neighbors) {
          if (!visited[nIdx] && grid[nIdx] === color) {
            visited[nIdx] = 1;
            queue.push(nIdx);
          }
        }
      }
    }
  }

  return {
    regionCount,
    boundaryRatio: cols * rows > 0 ? boundaryCells / (cols * rows) : 0,
  };
}

export function analyzeImagePixels(
  rgba,
  srcW,
  srcH,
  { cols = 56, rows = 56, crop = null, maxColors = 5, allowedColors = Object.keys(COLORS), bottomAlign = true } = {},
) {
  const rect = crop || { x: 0, y: 0, width: srcW, height: srcH };
  const rawGrid = new Array(cols * rows);
  const rawCounts = {};
  const rowHasOpaque = new Uint8Array(rows);

  for (let gy = 0; gy < rows; gy++) {
    const sy0 = rect.y + Math.floor((gy / rows) * rect.height);
    const sy1 = Math.max(sy0 + 1, rect.y + Math.floor(((gy + 1) / rows) * rect.height));

    for (let gx = 0; gx < cols; gx++) {
      const sx0 = rect.x + Math.floor((gx / cols) * rect.width);
      const sx1 = Math.max(sx0 + 1, rect.x + Math.floor(((gx + 1) / cols) * rect.width));

      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let count = 0;

      for (let py = sy0; py < sy1 && py < srcH; py++) {
        for (let px = sx0; px < sx1 && px < srcW; px++) {
          const offset = (py * srcW + px) * 4;
          const alpha = rgba[offset + 3] ?? 255;
          if (alpha < 32) {
            // Treat transparent pixels as light cream/sky background
            rSum += 220;
            gSum += 232;
            bSum += 245;
          } else {
            rowHasOpaque[gy] = 1;
            rSum += rgba[offset];
            gSum += rgba[offset + 1];
            bSum += rgba[offset + 2];
          }
          count++;
        }
      }

      const r = count > 0 ? rSum / count : 0;
      const g = count > 0 ? gSum / count : 0;
      const b = count > 0 ? bSum / count : 0;

      const colorId = nearestSandColor(r, g, b, allowedColors);
      rawGrid[gy * cols + gx] = colorId;
      rawCounts[colorId] = (rawCounts[colorId] || 0) + 1;
    }
  }

  // Bottom-align imported pixel art so opaque art rests on y = rows - 1
  if (bottomAlign) {
    let lastOpaqueRow = -1;
    for (let gy = rows - 1; gy >= 0; gy--) {
      if (rowHasOpaque[gy]) {
        lastOpaqueRow = gy;
        break;
      }
    }
    if (lastOpaqueRow >= 0 && lastOpaqueRow < rows - 1) {
      const shift = (rows - 1) - lastOpaqueRow;
      const bgColor = nearestSandColor(220, 232, 245, allowedColors);
      for (let gy = rows - 1; gy >= 0; gy--) {
        const srcRow = gy - shift;
        for (let gx = 0; gx < cols; gx++) {
          rawGrid[gy * cols + gx] = srcRow >= 0 ? rawGrid[srcRow * cols + gx] : bgColor;
        }
      }
      for (const k of Object.keys(rawCounts)) delete rawCounts[k];
      for (let i = 0; i < rawGrid.length; i++) {
        rawCounts[rawGrid[i]] = (rawCounts[rawGrid[i]] || 0) + 1;
      }
    }
  }

  // Select top dominant colors
  const sortedColors = Object.entries(rawCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id);
  const palette = sortedColors.slice(0, Math.max(1, Math.min(maxColors, sortedColors.length)));

  // Re-quantize grid strictly onto chosen palette
  const grid = new Array(cols * rows);
  const colorCounts = {};
  for (const c of palette) colorCounts[c] = 0;

  for (let i = 0; i < rawGrid.length; i++) {
    const original = rawGrid[i];
    if (palette.includes(original)) {
      grid[i] = original;
    } else {
      const [r, g, b] = hexToRgb(COLORS[original].hex);
      grid[i] = nearestSandColor(r, g, b, palette);
    }
    colorCounts[grid[i]]++;
  }

  const { regionCount, boundaryRatio } = detectConnectedRegions(grid, cols, rows);
  const bottomColors = [...new Set(grid.slice((rows - 1) * cols, rows * cols).filter(Boolean))];

  return {
    cols,
    rows,
    grid,
    palette,
    dominantColors: palette.map((id) => ({
      id,
      count: colorCounts[id],
      ratio: colorCounts[id] / (cols * rows),
    })),
    colorCounts,
    regionCount,
    boundaryRatio,
    bottomColors,
  };
}
