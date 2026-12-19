# Original Level Data Architecture (M1)

## Layers (strictly separated)

| Layer | File(s) | Responsibility |
|---|---|---|
| Extracted evidence (read-only) | `reverse-engineering/level_database.json` | Untouched APK extraction. Never written by any code in this milestone. |
| Schema | `src/data/originalLevelSchema.js` | Authoritative normalized schema constants, mechanic field list, forbidden invented fields, `UNKNOWN_RUNTIME_PARAMETERS`, export helper. No parsing, no I/O, no rendering. |
| Validation | `src/data/levelValidator.js` | Integrity checks for one authored level and for a whole campaign. No generation, no solvability judgement. |
| Import / normalization | `src/data/levelImporter.js` | Funnel selection by appearance index, normalization transformations, reject reporting. Pure functions over parsed JSON; input never mutated. |
| Campaign registry | `src/data/campaignRegistry.js` | Active funnel identity, funnel listing, campaign construction, 1-based lookup. Data-source agnostic. |
| Runtime data (generated) | `src/data/original/control-20261117.json` | Normalized active campaign, produced by `scripts/build-original-campaign.mjs` from the extracted DB. Regenerate, don't hand-edit. |
| Legacy adapter | `src/data/authoredToLegacyLevelAdapter.js` | Bridges an authored level into the existing `SandSimulation` input shape. Refuses to invent Unknown runtime parameters. |
| Runtime state / rendering | `src/game/*` (unchanged in M1) | Existing conveyor-belt-and-bucket gameplay. Not modified by this milestone. |

## Active funnel: Control-20261117

Selected because the shipped APK's baked RemoteConfig snapshot (fetched
2026-11-27) sets `SandLoop.RemoteConfig.RemoteLevelsFunnelConfig.mainFunnelPath =
"Control-20261117"` (see `reverse-engineering/original_game_architecture.md`).
The other 12 catalogs in the extracted bundle are alternate A/B funnels;
they are **not** merged into the campaign. Selection is by catalog asset
`Assets/Levels/Catalogs/Control-20261117.asset` and each level's
`appearances[]` entry for that asset, sorted by its 1-based index.

Result: **1,740 campaign positions, 1,545 unique GUIDs, 191 GUIDs reused at
later positions** (original design — repeats preserved, never deduplicated).

## Normalized level shape

```js
{
  guid, name, funnelName,                 // identity (original names kept)
  levelDifficulty,                        // 0|1|2 authored label
  tutorialType, tutorialText,
  suctionRowCount, checkRowCount,         // preserved; semantics Unknown
  isActiveLogicDifficulty, active_Difficult_Logic_Ver_2_Only_Stack,
  isCreativeLevel, minLoseStreakToActive,
  commonData,                             // preserved verbatim if present
  chunkGrid {x:32,y:32}, chunkSize,       // sand picture geometry
  straightMoveStep, diagonallyMoveStep,
  chunks[1024],                           // colour indices 0..n-1, verbatim
  colors[{Key:{r,g,b,a}, Value}],         // ordered; Value = frequency in chunks
  gridSize {x,y},                         // bucket board dimensions
  cellData[{type,value,isLock,...direction,note}],
  mechanics { /* 17 original lists, verbatim deep copies */ },
  extensions { /* any unrecognised source field, verbatim */ },
  provenance { sourcePathID, funnelName, catalogAsset, campaignIndex }
}
```

## Transformations applied at import (all documented, all lossless or explicitly dropped)

1. **Ordering:** funnel order from `appearances[]` index for the selected
   catalog only. The extracted `levels[]` array order is ignored.
2. **Mechanic regrouping:** the extraction grouped the 17 mechanic lists
   under `obstacles{}`; import restores them as top-level fields grouped
   under `mechanics{}`, deep-copied. Missing lists default to `[]` only
   when absent in source (none are absent in Control-20261117 objects).
3. **Dropped (extraction-derived, recomputable):** `bucketCount_type1`,
   `bucketValues_type1`, `distinctColors_colorsDict`, `totalSandGrains`.
4. **Dropped (null placeholders added by extraction, absent from the
   original schema):** `conveyorCapacity`, `conveyorCapacityEvidence`,
   `bucketCapacity`, `bucketCapacityEvidence`, `timeLimit`, `moveLimit`.
   The validator *rejects* these keys (and `beltCapacity`) if they ever
   reappear (`INVENTED_CAPACITY_FIELD_PRESENT`).
5. **Collapsed into provenance:** `pathID` → `provenance.sourcePathID`;
   the selected appearance → `provenance.{funnelName,catalogAsset,campaignIndex}`.
   Other appearances (other funnels) are not carried into runtime data.
6. **Preserved verbatim:** `chunks`, `colors`, `cellData`, all mechanic
   lists, and any unrecognised field under `extensions{}`.
   `exportNormalizedLevel()` flattens `mechanics`/`extensions` back to
   top-level fields; round-trip tests prove unknown data survives.

## Integrity rules enforced (`levelValidator.js`)

- Exactly 1,024 sand grains; `chunkGrid` 32×32.
- Every sand/bucket colour index in `0..colors.length-1`.
- Per-colour frequencies in `chunks` equal `colors[i].Value`; total = 1,024.
- `cellData.length === gridSize.x * gridSize.y`; cell fields well-typed.
- `levelDifficulty ∈ {0,1,2}`; no invented capacity/limit keys anywhere.
- Campaign: positions contiguous 1..N, no duplicates, no gaps. Repeated
  GUIDs are reported as information, not errors.
- Invalid levels are returned in `rejected[]` with error codes (never
  silently skipped); a rejection opens a detectable index gap.

## Verification

`tests/originalLevels.test.js` (18 tests) covers all rules above plus:
ordering vs source funnel, no-mutation of source, corrupt-level rejection,
no-procedural-generation guard, and a smoke load of an authored level into
the existing `SandSimulation` via the legacy adapter (which requires
explicit, still-Unknown runtime parameters — see
`unknown_runtime_parameters.md`). Run: `npm test`.

Regenerate runtime data after any source change:
`node scripts/build-original-campaign.mjs` (reads the extracted DB,
writes only `src/data/original/control-20261117.json`).
