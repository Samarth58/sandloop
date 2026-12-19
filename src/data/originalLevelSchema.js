/**
 * Authoritative schema for ORIGINAL (extracted, authored) Sand Loop levels.
 *
 * Source of truth: reverse-engineering/level_database.json (extracted from
 * the shipped APK; DO NOT MODIFY). This module defines the normalized
 * runtime representation built from it by levelImporter.js. Every
 * transformation is documented in docs/original_level_data_architecture.md.
 *
 * There are intentionally NO beltCapacity / bucketCapacity fields here:
 * the original level schema has none (see level_construction_analysis.md).
 * Runtime parameters that were not recovered live, marked Unknown, in
 * UNKNOWN_RUNTIME_PARAMETERS below — never as invented level fields.
 */

export const SCHEMA_VERSION = 1;

/** Funnel selected as the active campaign (RemoteConfig mainFunnelPath). */
export const ACTIVE_FUNNEL_NAME = 'Control-20261117';
export const ACTIVE_CATALOG_ASSET = 'Assets/Levels/Catalogs/Control-20261117.asset';

/** Sand picture is always 32x32 = 1024 grains in every extracted level. */
export const SAND_GRID = Object.freeze({ x: 32, y: 32 });
export const SAND_GRAIN_COUNT = SAND_GRID.x * SAND_GRID.y; // 1024

/** Mechanic lists carried verbatim on every level (17 in the original schema). */
export const MECHANIC_FIELDS = Object.freeze([
  'obstacleDatas',
  'clothData',
  'treadMillData',
  'elevatorData',
  'pictureLockData',
  'pufferfishData',
  'sandShellData',
  'shellBucketLockData',
  'brickWallData',
  'multiBucketData',
  'boxBlockerData',
  'beltBucketData',
  'laserData',
  'windmillData',
  'pillarData',
  'jellyBucketData',
  'coralData',
  'lidBucketData',
]);

/**
 * Top-level fields of the extracted level objects (level_database.json
 * `levels[]` entries) that this schema understands. Anything else found
 * during import is preserved verbatim under `extensions` — never dropped.
 */
export const KNOWN_SOURCE_FIELDS = Object.freeze(new Set([
  'guid', 'name', 'funnelName', 'levelDifficulty', 'tutorialType', 'tutorialText',
  'suctionRowCount', 'checkRowCount', 'isActiveLogicDifficulty',
  'active_Difficult_Logic_Ver_2_Only_Stack', 'isCreativeLevel', 'minLoseStreakToActive',
  'chunkGrid', 'chunkSize', 'straightMoveStep', 'diagonallyMoveStep',
  'chunks', 'colors', 'gridSize', 'cellData', 'obstacles',
  // Derived/wrapper fields added by the extraction step (documented
  // transformations in levelImporter.js): recognised, then dropped or
  // collapsed into `provenance` — never carried into the level body.
  'bucketCount_type1', 'bucketValues_type1', 'distinctColors_colorsDict',
  'totalSandGrains', 'conveyorCapacity', 'conveyorCapacityEvidence',
  'bucketCapacity', 'bucketCapacityEvidence', 'timeLimit', 'moveLimit',
  'pathID', 'appearances',
]));

/**
 * Fields that must NOT exist on a normalized authored level. The original
 * schema has no per-level belt/bucket capacity, move limit or time limit;
 * null placeholders for them exist only in the extraction wrapper
 * (level_database.json) and are stripped at import.
 */
export const FORBIDDEN_LEVEL_KEYS = Object.freeze([
  'beltCapacity', 'bucketCapacity', 'conveyorCapacity', 'timeLimit', 'moveLimit',
]);

/**
 * Runtime parameters that reverse engineering could NOT recover. Each is
 * configurable by the caller (e.g. the legacy adapter) but is explicitly
 * Unknown — no value here is claimed to match the original game.
 * See docs/unknown_runtime_parameters.md.
 */
export const UNKNOWN_RUNTIME_PARAMETERS = Object.freeze({
  conveyorSlotCount: Object.freeze({
    status: 'unknown', value: null,
    evidence: 'No belt-slot-count field exists in any level object; BeltSlotCount is a runtime property. Only hint: L16 tutorial pre-fills slots 0-3.',
  }),
  maxConveyorSlotCount: Object.freeze({
    status: 'unknown', value: null,
    evidence: 'AddSlot booster is refused "at maxCount" (metadata strings); the number was not recovered.',
  }),
  bucketCapacity: Object.freeze({
    status: 'unknown', value: null,
    evidence: 'No bucket capacity field in original schema; sand-per-bucket ratios vary ~20-260 per colour, so derivation is runtime-side and unknown.',
  }),
  suctionSemantics: Object.freeze({
    status: 'unknown', value: null,
    evidence: 'suctionRowCount/checkRowCount exist per level (mostly 0); exact collect/fail-check semantics not recovered. pixelSearchRange/pixelCollectRange=6 from RemoteConfig.',
  }),
  maxLives: Object.freeze({
    status: 'unknown', value: null,
    evidence: 'MaxLives/DefaultMaxLives exist in code; no numeric value recovered.',
  }),
  lifeRefillSeconds: Object.freeze({
    status: 'unknown', value: null,
    evidence: 'No refill duration recovered (coinRefillLifeCost=900 is recovered).',
  }),
  bucketEligibilityRule: Object.freeze({
    status: 'unknown', value: null,
    evidence: 'Which board buckets are sendable/flip order is runtime logic; not recovered without native code or device play.',
  }),
  winLoseTrigger: Object.freeze({
    status: 'unknown', value: null,
    evidence: 'Lose flow/revive services exist; the exact full-belt fail trigger is not recovered.',
  }),
});

export function unknownParameter(name) {
  const param = UNKNOWN_RUNTIME_PARAMETERS[name];
  if (!param) throw new Error(`Unknown runtime parameter "${name}" is not registered`);
  return param;
}

/**
 * Export a normalized authored level back towards the extracted shape:
 * mechanic lists are flattened back to top-level fields and `extensions`
 * are spread back verbatim. Used by the round-trip integrity test to prove
 * that unknown data survives import -> export unchanged.
 */
export function exportNormalizedLevel(level) {
  const { mechanics = {}, extensions = {}, provenance, ...rest } = level;
  return {
    ...rest,
    ...structuredClone(mechanics),
    ...structuredClone(extensions),
    _provenance: structuredClone(provenance),
  };
}
