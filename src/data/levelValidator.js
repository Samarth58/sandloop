/**
 * Integrity validator for ORIGINAL (authored) levels.
 *
 * This validates the extracted data model only (sand picture, colour
 * frequencies, bucket board, schema hygiene). It does NOT judge
 * solvability/playability — that needs runtime rules that are still
 * Unknown (see unknown_runtime_parameters.md) — and it does not import
 * or invoke any procedural level generation.
 */
import { SAND_GRID, SAND_GRAIN_COUNT, MECHANIC_FIELDS, FORBIDDEN_LEVEL_KEYS } from './originalLevelSchema.js';

function err(code, path, message) {
  return { code, path, message };
}

function isInt(v) {
  return Number.isInteger(v);
}

function deepScanForbiddenKeys(value, path, errors) {
  if (Array.isArray(value)) {
    value.forEach((item, i) => deepScanForbiddenKeys(item, `${path}[${i}]`, errors));
  } else if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      if (FORBIDDEN_LEVEL_KEYS.includes(key)) {
        errors.push(err('INVENTED_CAPACITY_FIELD_PRESENT', `${path}.${key}`,
          `"${key}" is not part of the original authored level schema`));
      }
      deepScanForbiddenKeys(value[key], `${path}.${key}`, errors);
    }
  }
}

/**
 * Validate one normalized authored level.
 * @returns {{ valid: boolean, errors: Array, warnings: Array }}
 */
export function validateAuthoredLevel(level) {
  const errors = [];
  const warnings = [];
  if (!level || typeof level !== 'object' || Array.isArray(level)) {
    return { valid: false, errors: [err('LEVEL_NOT_OBJECT', '$', 'Level must be an object')], warnings };
  }

  // Schema hygiene: invented capacity/limit fields must not appear anywhere.
  deepScanForbiddenKeys(level, 'level', errors);

  // Identity
  if (typeof level.guid !== 'string' || level.guid.length === 0) {
    errors.push(err('MISSING_GUID', 'level.guid', 'Level guid is required'));
  }
  if (typeof level.name !== 'string' || level.name.length === 0) {
    errors.push(err('MISSING_NAME', 'level.name', 'Level name is required'));
  }
  if (![0, 1, 2].includes(level.levelDifficulty)) {
    errors.push(err('INVALID_LEVEL_DIFFICULTY', 'level.levelDifficulty',
      `levelDifficulty must be 0, 1 or 2, got ${JSON.stringify(level.levelDifficulty)}`));
  }

  // Sand picture: exactly 32x32 = 1024 grains.
  const cg = level.chunkGrid || {};
  if (cg.x !== SAND_GRID.x || cg.y !== SAND_GRID.y) {
    errors.push(err('INVALID_CHUNK_GRID', 'level.chunkGrid',
      `chunkGrid must be ${SAND_GRID.x}x${SAND_GRID.y}, got ${cg.x}x${cg.y}`));
  }
  if (!Array.isArray(level.chunks) || level.chunks.length !== SAND_GRAIN_COUNT) {
    errors.push(err('INVALID_SAND_GRAIN_COUNT', 'level.chunks',
      `Expected exactly ${SAND_GRAIN_COUNT} sand grains, got ${Array.isArray(level.chunks) ? level.chunks.length : typeof level.chunks}`));
  }

  // Colours: ordered list; index i corresponds to sand colour index i.
  const colors = level.colors;
  if (!Array.isArray(colors) || colors.length === 0) {
    errors.push(err('INVALID_COLORS', 'level.colors', 'colors must be a non-empty ordered array'));
  } else {
    colors.forEach((entry, i) => {
      const key = entry && entry.Key;
      if (!key || ![key.r, key.g, key.b, key.a].every((n) => typeof n === 'number' && n >= 0 && n <= 1)) {
        errors.push(err('INVALID_COLOR_KEY', `level.colors[${i}].Key`, 'Colour key must be RGBA numbers in [0,1]'));
      }
      if (!entry || !isInt(entry.Value) || entry.Value <= 0) {
        errors.push(err('INVALID_COLOR_COUNT', `level.colors[${i}].Value`, 'Colour count must be a positive integer'));
      }
    });
  }

  // Sand integrity: indices valid, frequencies match the colours table,
  // and the table totals exactly 1024.
  if (Array.isArray(level.chunks) && Array.isArray(colors)) {
    const freq = new Array(colors.length).fill(0);
    level.chunks.forEach((value, i) => {
      if (!isInt(value) || value < 0 || value >= colors.length) {
        errors.push(err('INVALID_SAND_COLOR_INDEX', `level.chunks[${i}]`,
          `Sand colour index ${JSON.stringify(value)} outside 0..${colors.length - 1}`));
      } else {
        freq[value] += 1;
      }
    });
    colors.forEach((entry, i) => {
      if (freq[i] !== entry.Value) {
        errors.push(err('COLOR_FREQUENCY_MISMATCH', `level.colors[${i}].Value`,
          `Colour ${i} appears ${freq[i]}x in sand but table says ${entry.Value}`));
      }
    });
    const total = colors.reduce((sum, c) => sum + (isInt(c.Value) ? c.Value : 0), 0);
    if (total !== SAND_GRAIN_COUNT) {
      errors.push(err('COLOR_TOTAL_MISMATCH', 'level.colors',
        `Colour counts total ${total}, expected ${SAND_GRAIN_COUNT}`));
    }
  }

  // Bucket board: dimensions must match cell-data length exactly.
  const gs = level.gridSize || {};
  if (!isInt(gs.x) || !isInt(gs.y) || gs.x <= 0 || gs.y <= 0) {
    errors.push(err('INVALID_GRID_SIZE', 'level.gridSize', 'gridSize must be positive integers'));
  }
  if (!Array.isArray(level.cellData)) {
    errors.push(err('MISSING_CELL_DATA', 'level.cellData', 'cellData must be an array'));
  } else if (isInt(gs.x) && isInt(gs.y) && level.cellData.length !== gs.x * gs.y) {
    errors.push(err('CELL_DATA_LENGTH_MISMATCH', 'level.cellData',
      `cellData length ${level.cellData.length} != gridSize ${gs.x}x${gs.y}=${gs.x * gs.y}`));
  }
  if (Array.isArray(level.cellData) && Array.isArray(colors)) {
    level.cellData.forEach((cell, i) => {
      if (!cell || typeof cell !== 'object') {
        errors.push(err('INVALID_CELL', `level.cellData[${i}]`, 'Cell must be an object'));
        return;
      }
      if (!isInt(cell.type)) {
        errors.push(err('INVALID_CELL_TYPE', `level.cellData[${i}].type`, 'Cell type must be an integer'));
      }
      if (!isInt(cell.value)) {
        errors.push(err('INVALID_CELL_VALUE', `level.cellData[${i}].value`, 'Cell value must be an integer'));
      } else if (cell.type === 1 && (cell.value < 0 || cell.value >= colors.length)) {
        // type 1 = normal bucket; its value is a colour index.
        errors.push(err('INVALID_BUCKET_COLOR_INDEX', `level.cellData[${i}].value`,
          `Bucket colour index ${cell.value} outside 0..${colors.length - 1}`));
      }
      for (const flag of ['isLock', 'isSticky', 'isDouble', 'isSwitch', 'isMix']) {
        if (cell[flag] !== undefined && ![0, 1, true, false].includes(cell[flag])) {
          errors.push(err('INVALID_CELL_FLAG', `level.cellData[${i}].${flag}`, 'Mechanic flag must be 0/1'));
        }
      }
      if (cell.direction !== undefined && !isInt(cell.direction)) {
        errors.push(err('INVALID_CELL_DIRECTION', `level.cellData[${i}].direction`, 'Direction must be an integer'));
      }
    });
  }

  // Mechanics must be present (empty lists are fine) and carried verbatim.
  const mechanics = level.mechanics || {};
  for (const field of MECHANIC_FIELDS) {
    if (!(field in mechanics)) {
      warnings.push({ code: 'MISSING_MECHANIC_FIELD', path: `level.mechanics.${field}`, message: 'Mechanic field absent; importer normally fills it with the source value or []' });
    }
  }

  return { valid: errors.length === 0, errors, warnings };
}

/**
 * Validate a whole campaign: indices must be contiguous 1..N with no gaps
 * and no duplicate positions. Repeated GUIDs are legal in the original
 * funnel (same authored level reused at later positions) and are reported
 * as information, never silently deduplicated.
 */
export function validateCampaign(levels) {
  const errors = [];
  const warnings = [];
  const seenIndex = new Set();
  const guidPositions = new Map();
  let maxIndex = 0;

  for (const level of levels) {
    const idx = level && level.provenance ? level.provenance.campaignIndex : undefined;
    if (!isInt(idx) || idx < 1) {
      errors.push(err('INVALID_CAMPAIGN_INDEX', 'level.provenance.campaignIndex', `Bad campaign index ${JSON.stringify(idx)}`));
      continue;
    }
    if (seenIndex.has(idx)) {
      errors.push(err('DUPLICATE_CAMPAIGN_INDEX', `campaign[${idx}]`, `Campaign index ${idx} appears more than once`));
    }
    seenIndex.add(idx);
    maxIndex = Math.max(maxIndex, idx);
    if (!guidPositions.has(level.guid)) guidPositions.set(level.guid, []);
    guidPositions.get(level.guid).push(idx);
  }

  const missing = [];
  for (let i = 1; i <= maxIndex; i += 1) {
    if (!seenIndex.has(i)) missing.push(i);
  }
  if (missing.length > 0) {
    errors.push(err('CAMPAIGN_INDEX_GAP', 'campaign', `Missing campaign positions: ${missing.slice(0, 20).join(', ')}${missing.length > 20 ? ', ...' : ''}`));
  }

  const repeatedGuids = [...guidPositions.entries()]
    .filter(([, positions]) => positions.length > 1)
    .map(([guid, positions]) => ({ guid, positions }));

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    stats: {
      entries: levels.length,
      uniqueGuids: guidPositions.size,
      repeatedGuidCount: repeatedGuids.length,
      repeatedGuids,
      missingIndices: missing,
    },
  };
}
