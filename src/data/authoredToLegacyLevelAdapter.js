/**
 * Adapter: normalized authored level -> legacy SandSimulation level input.
 *
 * M1 scope note: the existing simulation still consumes the legacy shape
 * ({ cols, rows, palette, customGrid, beltCapacity, bucketCapacity }).
 * The original game has NO such capacity fields (see originalLevelSchema),
 * so this adapter REFUSES to invent them: the caller must explicitly
 * supply runtime parameters, which remain marked Unknown in
 * UNKNOWN_RUNTIME_PARAMETERS until device testing recovers them.
 * Supplying a value here is a local runtime choice, not a claim about
 * the original game.
 */
import { unknownParameter } from './originalLevelSchema.js';

function requireRuntimeParam(runtimeParameters, name) {
  const value = runtimeParameters ? runtimeParameters[name] : undefined;
  if (value === undefined || value === null) {
    const known = unknownParameter(name);
    throw new Error(
      `Cannot adapt authored level: runtime parameter "${name}" is ${known.status} (${known.evidence}) ` +
      'Pass an explicit runtimeParameters value to acknowledge the unknown.',
    );
  }
  return value;
}

/**
 * @param {object} authoredLevel normalized level from levelImporter
 * @param {object} runtimeParameters explicit caller-supplied values:
 *   { conveyorSlotCount, bucketCapacity } — both required, both Unknown
 *   in the original game (see UNKNOWN_RUNTIME_PARAMETERS).
 */
export function authoredLevelToLegacyInput(authoredLevel, runtimeParameters) {
  const conveyorSlotCount = requireRuntimeParam(runtimeParameters, 'conveyorSlotCount');
  const bucketCapacity = requireRuntimeParam(runtimeParameters, 'bucketCapacity');

  // Legacy palette entries are string ids; authored colours are RGBA
  // entries addressed by index. Map index i -> `c{i}` (data only; the
  // legacy renderer colour lookup is out of M1 scope).
  const palette = authoredLevel.colors.map((_, i) => `c${i}`);
  const customGrid = authoredLevel.chunks.map((colorIndex) => palette[colorIndex]);

  return {
    id: authoredLevel.provenance.campaignIndex,
    name: authoredLevel.name,
    cols: authoredLevel.chunkGrid.x,
    rows: authoredLevel.chunkGrid.y,
    beltCapacity: conveyorSlotCount,
    bucketCapacity,
    palette,
    customGrid,
    // Authored-only data the legacy sim does not consume, carried for
    // later milestones instead of being discarded:
    authoredRef: {
      guid: authoredLevel.guid,
      levelDifficulty: authoredLevel.levelDifficulty,
      gridSize: authoredLevel.gridSize,
      cellData: authoredLevel.cellData,
      mechanics: authoredLevel.mechanics,
    },
  };
}
