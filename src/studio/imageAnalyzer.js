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

export function computeCropRect(srcW, srcH, { aspect = '1:1', zoom = 1, offsetX = 0, offsetY = 0 } = {}) {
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

function srgbToLinear(c) {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function rgbToOklab(r, g, b) {
  const lr = srgbToLinear(r);
  const lg = srgbToLinear(g);
  const lb = srgbToLinear(b);

  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);

  return [
    0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
  ];
}

const OKLAB_COLORS = Object.fromEntries(
  Object.entries(COLORS).map(([id, c]) => {
    const [r, g, b] = hexToRgb(c.hex);
    return [id, rgbToOklab(r, g, b)];
  }),
);

function oklabDistanceSq(lab1, lab2) {
  const dL = (lab1[0] - lab2[0]) * 0.7;
  const da = lab1[1] - lab2[1];
  const db = lab1[2] - lab2[2];
  return dL * dL + da * da + db * db;
}

export function nearestSandColor(r, g, b, allowedPalette = Object.keys(COLORS)) {
  let bestId = allowedPalette[0] || 'gold';
  let bestDist = Infinity;
  const targetLab = rgbToOklab(r, g, b);

  for (const id of allowedPalette) {
    const lab = OKLAB_COLORS[id];
    if (!lab) continue;
    const dist = oklabDistanceSq(targetLab, lab);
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
  {
    cols = 56,
    rows = 56,
    crop = null,
    maxColors = 5,
    allowedColors = Object.keys(COLORS),
    bottomAlign = true,
    transparentBg = 'auto',
  } = {},
) {
  const rect = crop || { x: 0, y: 0, width: srcW, height: srcH };
  const totalCells = cols * rows;
  const cellR = new Float32Array(totalCells);
  const cellG = new Float32Array(totalCells);
  const cellB = new Float32Array(totalCells);
  const isTransparent = new Uint8Array(totalCells);
  const rowHasOpaque = new Uint8Array(rows);

  let minLum = 255;
  let maxLum = 0;
  let opaqueCellCount = 0;

  for (let gy = 0; gy < rows; gy++) {
    const sy0 = rect.y + Math.floor((gy / rows) * rect.height);
    const sy1 = Math.max(sy0 + 1, rect.y + Math.floor(((gy + 1) / rows) * rect.height));

    for (let gx = 0; gx < cols; gx++) {
      const sx0 = rect.x + Math.floor((gx / cols) * rect.width);
      const sx1 = Math.max(sx0 + 1, rect.x + Math.floor(((gx + 1) / cols) * rect.width));

      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let opaqueCount = 0;
      let totalCount = 0;

      for (let py = sy0; py < sy1 && py < srcH; py++) {
        for (let px = sx0; px < sx1 && px < srcW; px++) {
          const offset = (py * srcW + px) * 4;
          const alpha = rgba[offset + 3] ?? 255;
          if (alpha >= 32) {
            rSum += rgba[offset];
            gSum += rgba[offset + 1];
            bSum += rgba[offset + 2];
            opaqueCount++;
          }
          totalCount++;
        }
      }

      const idx = gy * cols + gx;
      if (opaqueCount === 0 || opaqueCount * 2 < totalCount) {
        isTransparent[idx] = 1;
      } else {
        rowHasOpaque[gy] = 1;
        const r = rSum / opaqueCount;
        const g = gSum / opaqueCount;
        const b = bSum / opaqueCount;
        cellR[idx] = r;
        cellG[idx] = g;
        cellB[idx] = b;
        const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        if (lum < minLum) minLum = lum;
        if (lum > maxLum) maxLum = lum;
        opaqueCellCount++;
      }
    }
  }

  // Light auto-contrast normalization for low-contrast images
  const lumSpan = maxLum - minLum;
  if (opaqueCellCount > 0 && lumSpan > 12 && lumSpan < 165) {
    const scale = 235 / lumSpan;
    const blend = 0.55;
    for (let i = 0; i < totalCells; i++) {
      if (isTransparent[i]) continue;
      const sr = Math.max(0, Math.min(255, (cellR[i] - minLum) * scale + 10));
      const sg = Math.max(0, Math.min(255, (cellG[i] - minLum) * scale + 10));
      const sb = Math.max(0, Math.min(255, (cellB[i] - minLum) * scale + 10));
      cellR[i] = cellR[i] * (1 - blend) + sr * blend;
      cellG[i] = cellG[i] * (1 - blend) + sg * blend;
      cellB[i] = cellB[i] * (1 - blend) + sb * blend;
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
      for (let gy = rows - 1; gy >= 0; gy--) {
        const srcRow = gy - shift;
        for (let gx = 0; gx < cols; gx++) {
          const dstIdx = gy * cols + gx;
          if (srcRow >= 0) {
            const srcIdx = srcRow * cols + gx;
            cellR[dstIdx] = cellR[srcIdx];
            cellG[dstIdx] = cellG[srcIdx];
            cellB[dstIdx] = cellB[srcIdx];
            isTransparent[dstIdx] = isTransparent[srcIdx];
          } else {
            cellR[dstIdx] = 0;
            cellG[dstIdx] = 0;
            cellB[dstIdx] = 0;
            isTransparent[dstIdx] = 1;
          }
        }
      }
    }
  }

  // Quantize opaque cells to full allowedColors first to pick dominant palette
  const rawGrid = new Array(totalCells).fill(null);
  const rawCounts = {};
  let hasTransparent = false;

  for (let i = 0; i < totalCells; i++) {
    if (isTransparent[i]) {
      hasTransparent = true;
      continue;
    }
    const colorId = nearestSandColor(cellR[i], cellG[i], cellB[i], allowedColors);
    rawGrid[i] = colorId;
    rawCounts[colorId] = (rawCounts[colorId] || 0) + 1;
  }

  const sortedColors = Object.entries(rawCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id);
  const palette = sortedColors.slice(0, Math.max(1, Math.min(maxColors, sortedColors.length)));

  // Resolve transparent background color
  let bgFillColor = null;
  if (hasTransparent && transparentBg !== 'empty') {
    if (COLORS[transparentBg]) {
      bgFillColor = transparentBg;
    } else {
      // 'auto': pick the allowed color with maximum OKLab distance from dominant sprite colors
      const unused = allowedColors.filter((id) => COLORS[id] && !palette.includes(id));
      const candidates = unused.length > 0 ? unused : allowedColors.filter((id) => COLORS[id]);
      let bestBg = candidates[0] || 'sky';
      let bestMinDist = -1;
      for (const cid of candidates) {
        const lab = OKLAB_COLORS[cid];
        let minDist = Infinity;
        for (const p of palette) {
          if (!OKLAB_COLORS[p]) continue;
          const d = oklabDistanceSq(lab, OKLAB_COLORS[p]);
          if (d < minDist) minDist = d;
        }
        if (minDist > bestMinDist) {
          bestMinDist = minDist;
          bestBg = cid;
        }
      }
      bgFillColor = bestBg;
    }
    if (bgFillColor && !palette.includes(bgFillColor)) {
      palette.push(bgFillColor);
    }
  }

  // Re-quantize dropped colors directly from original averaged [r, g, b] (no double-quantization)
  const grid = new Array(totalCells).fill(null);
  const colorCounts = {};
  for (const c of palette) colorCounts[c] = 0;

  for (let i = 0; i < totalCells; i++) {
    if (isTransparent[i]) {
      grid[i] = bgFillColor;
      if (bgFillColor) colorCounts[bgFillColor] = (colorCounts[bgFillColor] || 0) + 1;
      continue;
    }
    const original = rawGrid[i];
    if (palette.includes(original)) {
      grid[i] = original;
    } else {
      grid[i] = nearestSandColor(cellR[i], cellG[i], cellB[i], palette);
    }
    colorCounts[grid[i]] = (colorCounts[grid[i]] || 0) + 1;
  }

  const activePalette = palette.filter((c) => (colorCounts[c] || 0) > 0);
  const { regionCount, boundaryRatio } = detectConnectedRegions(grid, cols, rows);
  const bottomColors = [...new Set(grid.slice((rows - 1) * cols, rows * cols).filter(Boolean))];

  return {
    cols,
    rows,
    grid,
    palette: activePalette,
    dominantColors: activePalette.map((id) => ({
      id,
      count: colorCounts[id],
      ratio: colorCounts[id] / totalCells,
    })),
    colorCounts,
    regionCount,
    boundaryRatio,
    bottomColors,
  };
}
