/**
 * Importer: extracted level database -> normalized authored levels.
 *
 * Reads `reverse-engineering/level_database.json` (untouched evidence) and
 * produces normalized levels in funnel (campaign) order. It never
 * generates levels procedurally and never mutates its input.
 *
 * Documented transformations (source wrapper -> normalized level):
 *  - Funnel order comes from each level's `appearances[]` entry for the
 *    selected catalog asset, sorted by its 1-based index. Levels are NOT
 *    merged across funnels and repeated GUIDs keep every position.
 *  - `obstacles{...}` (extraction grouping) is flattened back to the
 *    original top-level mechanic fields under `mechanics{...}`, deep-copied.
 *  - Dropped (extraction-derived, recomputable): bucketCount_type1,
 *    bucketValues_type1, distinctColors_colorsDict, totalSandGrains.
 *  - Dropped (null placeholders added by extraction; not in the original
 *    schema): conveyorCapacity(+Evidence), bucketCapacity(+Evidence),
 *    timeLimit, moveLimit. The validator rejects these keys if present.
 *  - `pathID` + the selected appearance collapse into `provenance`
 *    { sourcePathID, funnelName, catalogAsset, campaignIndex }.
 *  - Any other source field is preserved verbatim under `extensions`.
 */
import { MECHANIC_FIELDS, KNOWN_SOURCE_FIELDS } from './originalLevelSchema.js';
import { validateAuthoredLevel, validateCampaign } from './levelValidator.js';

function deepCopy(value) {
  return value === undefined ? undefined : structuredClone(value);
}

function findCatalog(db, funnelName) {
  const catalogs = (db && db.catalogs) || [];
  return catalogs.find((c) => c.funnelName === funnelName) || null;
}

/** Campaign positions for a funnel: [{ sourceIndex, level }] in funnel order. */
export function selectFunnelEntries(db, funnelName) {
  const catalog = findCatalog(db, funnelName);
  if (!catalog) {
    throw new Error(`Funnel "${funnelName}" not found in extracted level database`);
  }
  const entries = [];
  for (const sourceLevel of db.levels || []) {
    // One source object can occupy several positions in the same funnel
    // (191 GUIDs repeat in Control-20261117); emit an entry per appearance.
    for (const appearance of sourceLevel.appearances || []) {
      if (appearance.catalog === catalog.catalogAsset) {
        entries.push({ campaignIndex: appearance.index, sourceLevel });
      }
    }
  }
  entries.sort((a, b) => a.campaignIndex - b.campaignIndex);
  return { catalog, entries };
}

/**
 * Normalize one extracted level object for a given campaign position.
 * Throws nothing; callers validate the result.
 */
export function normalizeAuthoredLevel(sourceLevel, { funnelName, catalogAsset, campaignIndex }) {
  const mechanics = {};
  for (const field of MECHANIC_FIELDS) {
    const fromObstacles = sourceLevel.obstacles ? sourceLevel.obstacles[field] : undefined;
    const value = fromObstacles !== undefined ? fromObstacles : sourceLevel[field];
    mechanics[field] = value === undefined ? [] : deepCopy(value);
  }

  const extensions = {};
  for (const [key, value] of Object.entries(sourceLevel)) {
    if (!KNOWN_SOURCE_FIELDS.has(key) && key !== 'obstacles') {
      extensions[key] = deepCopy(value);
    }
  }

  return {
    guid: sourceLevel.guid,
    name: sourceLevel.name,
    funnelName: sourceLevel.funnelName,
    levelDifficulty: sourceLevel.levelDifficulty,
    tutorialType: sourceLevel.tutorialType,
    tutorialText: sourceLevel.tutorialText,
    suctionRowCount: sourceLevel.suctionRowCount,
    checkRowCount: sourceLevel.checkRowCount,
    isActiveLogicDifficulty: sourceLevel.isActiveLogicDifficulty,
    active_Difficult_Logic_Ver_2_Only_Stack: sourceLevel.active_Difficult_Logic_Ver_2_Only_Stack,
    isCreativeLevel: sourceLevel.isCreativeLevel,
    minLoseStreakToActive: sourceLevel.minLoseStreakToActive,
    commonData: sourceLevel.commonData === undefined ? undefined : deepCopy(sourceLevel.commonData),
    chunkGrid: deepCopy(sourceLevel.chunkGrid),
    chunkSize: sourceLevel.chunkSize,
    straightMoveStep: sourceLevel.straightMoveStep,
    diagonallyMoveStep: sourceLevel.diagonallyMoveStep,
    chunks: deepCopy(sourceLevel.chunks),
    colors: deepCopy(sourceLevel.colors),
    gridSize: deepCopy(sourceLevel.gridSize),
    cellData: deepCopy(sourceLevel.cellData),
    mechanics,
    extensions,
    provenance: {
      sourcePathID: sourceLevel.pathID ?? null,
      funnelName,
      catalogAsset,
      campaignIndex,
    },
  };
}

/**
 * Import one funnel from the extracted database.
 * Invalid levels are reported in `rejected` (never silently skipped) and
 * excluded from `levels`; their campaign positions then show up as gaps
 * in the campaign validation stats.
 */
export function importFunnel(db, funnelName) {
  const { catalog, entries } = selectFunnelEntries(db, funnelName);
  const levels = [];
  const rejected = [];

  for (const { campaignIndex, sourceLevel } of entries) {
    const level = normalizeAuthoredLevel(sourceLevel, {
      funnelName: catalog.funnelName,
      catalogAsset: catalog.catalogAsset,
      campaignIndex,
    });
    const result = validateAuthoredLevel(level);
    if (result.valid) {
      levels.push(level);
    } else {
      rejected.push({
        campaignIndex,
        guid: sourceLevel.guid ?? null,
        name: sourceLevel.name ?? null,
        errors: result.errors,
      });
    }
  }

  const campaign = validateCampaign(levels);
  return {
    funnelName: catalog.funnelName,
    catalogAsset: catalog.catalogAsset,
    levels,
    rejected,
    campaignValidation: campaign,
    report: {
      sourceLevelObjects: (db.levels || []).length,
      funnelPositions: entries.length,
      importedLevels: levels.length,
      rejectedLevels: rejected.length,
      uniqueGuids: campaign.stats.uniqueGuids,
      repeatedGuidCount: campaign.stats.repeatedGuidCount,
      repeatedGuids: campaign.stats.repeatedGuids,
      missingIndices: campaign.stats.missingIndices,
    },
  };
}

/**
 * Load a single authored level by 1-based campaign position.
 * Authored data only — no procedural generation is involved.
 */
export function loadAuthoredLevel(db, funnelName, campaignIndex) {
  const { catalog, entries } = selectFunnelEntries(db, funnelName);
  const entry = entries.find((e) => e.campaignIndex === campaignIndex);
  if (!entry) {
    throw new Error(`No level at campaign index ${campaignIndex} in funnel "${funnelName}"`);
  }
  const level = normalizeAuthoredLevel(entry.sourceLevel, {
    funnelName: catalog.funnelName,
    catalogAsset: catalog.catalogAsset,
    campaignIndex,
  });
  const result = validateAuthoredLevel(level);
  if (!result.valid) {
    const summary = result.errors.map((e) => `${e.code} at ${e.path}`).join('; ');
    throw new Error(`Authored level ${campaignIndex} (${level.name}) failed validation: ${summary}`);
  }
  return level;
}

export function parseAuthoredLevelJSON(jsonText, funnelName, campaignIndex) {
  return loadAuthoredLevel(JSON.parse(jsonText), funnelName, campaignIndex);
}
