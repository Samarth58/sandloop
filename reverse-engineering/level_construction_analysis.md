# Level Construction Analysis

All findings **Direct** unless labelled. Source: UnityPy typetree dump of
`manager_assets_all_…bundle` (`extracted/all_unique_levels_raw.json`,
`extracted/catalogs_summary.json`); 1,874 unique level objects recovered,
0 failures.

## Catalogs / funnels (Direct)

Levels are *not* in one file. Each catalog is a `LevelDataSO`
MonoBehaviour `{ funnelName, tutorialLevelMap, exportTutorialMap, levels[] }`
where `levels[]` is an ordered list of PPtrs to individual `LevelDataInfoSO`
objects. 13 catalogs ship in the bundle:

| Catalog asset | funnelName | Levels |
|---|---|---|
| `Levels/Catalogs/Control-20261117` | Control-20261117 | **1740 (primary, per RemoteConfig)** |
| `Levels/Catalogs/Control-20261110` | Control-20261110 | 1700 |
| `Levels/Catalogs/Control-20261028` | Control-20261028 | 1640 |
| `Levels/Catalogs/v3-500-Funnel-20260824` | v3-500-Funnel-20260824 | 1620 |
| `_PROJECT/Data/Control-20260828` | Control-20260828 | 1620 |
| `_PROJECT/Data/Control-20260818` | Control-20260818 | 1620 |
| `_PROJECT/Data/Control-20260812` | Control-20260812 | 1600 |
| `_PROJECT/Data/Control-20260623` | Control-20260623 | 1560 |
| `_PROJECT/Data/Control-20260724` | Control-20260724 | 1560 |
| `LevelDataSO - V1` | 20260227_-_v.1.2.2_-_Base_Funnel | 1500 |
| `LevelDataSO - V2 - 20260411` | 20260413_-_v.1.3.1_-_Base_Funnel | 1500 |
| `LevelDataSO - V3 - 20260423` | 20260423_-_v1.3.1_-_Base_Funnel | 1500 |
| `Levels/Catalogs/Loop-20260623` | Loop-20260623 | 1152 |

Catalogs overlap heavily (e.g. Control-20260623 ⊂ Control-20260724, 1560
shared; primary shares 1,505 with Control-20261110). Conclusion: **authored
level objects arranged into dated funnels for A/B/segment testing**, exported
at runtime as JSON via CCD (`funnels/<name>.json.gz`, see
`CloudContent/Catalogue.json`) and prefetched (`RemoteLevelsConfig`:
enabled, useLive, batchSize 15, prefetchLead 10, startFromIndex 0).
Not procedural generation at runtime (Inferred from authored GUIDs/names and
exportTutorialMap flag; a generator would not need 13 overlapping catalogs).

After the main funnel, `LoopingLevelConfig` (`isLoopingLevelsEnabled=true`,
`loopingLevelStart=-1`) lists level numbers from 150 upward
(150…~1800, with small gaps) to loop from (Direct values; exact semantics
Inferred: endless replay pool after funnel exhaustion).

## Per-level schema (Direct — exact field names from typetree)

```
m_Name ("SL_0001"…), guid, funnelName,
levelDifficulty (0|1|2), tutorialType (0|10|20), tutorialText,
suctionRowCount, checkRowCount,
isActiveLogicDifficulty, active_Difficult_Logic_Ver_2_Only_Stack,
isCreativeLevel, minLoseStreakToActive,
commonData {name, description, icon},
obstacleDatas[], clothData[], treadMillData[], elevatorData[],
pictureLockData[], pufferfishData[], sandShellData[], shellBucketLockData[],
brickWallData {gridWidth, gridHeight, walls[{id,cells[],colorId,clearThreshold}]},
multiBucketData[], boxBlockerData[], beltBucketData[], laserData[],
windmillData[], pillarData[], jellyBucketData[], coralData[], lidBucketData[],
chunkGrid {x:32,y:32}, straightMoveStep, diagonallyMoveStep,
chunks[1024], chunkSize=4, gridSize {x,y}, cellData[], colors{_RGBA -> count}
```

## Sand field (Direct, verified on sampled levels)

- `chunkGrid` is always 32×32; `chunks` always length 1024, values are
  **color indices 0..7** — this is the sand picture, one grain per cell.
- `colors` dict order == color-index order, and each value == frequency of
  that index in `chunks` (verified exactly, e.g. L1: chunks {0:608, 1:416}).
- Total sand is therefore **always exactly 1,024 grains** in every level.
- `chunkSize=4` always. `straightMoveStep` ∈ {4 (1504 lvls), 1 (131), 5 (105)};
  `diagonallyMoveStep` ∈ {3 (1505), 1 (235)} (primary funnel counts).

## Bucket field (Direct)

- `gridSize` = bucket-board dimensions; `cellData` length == x·y.
  Distribution (primary): (6,6)×460, (7,7)×448, (6,7)×196, (7,6)×189,
  (5,5)×156, (6,5)×115, (5,6)×83, (8,8)×35, (7,8)×27, (5,4)×13, (8,7)×12,
  (4,4)×2, (4,5)×2, (5,7)×2. Range 4×4 … 8×8.
- Cell: `{type, value, isLock, isSticky, isDouble, isSwitch, isMix, bagState,
  direction, note}`. `value` = color index for buckets, −1 for empty.
  `bagState` is 0 in all 69,348 cells (unused/reserved).
- Cell `type` distribution (primary, cell counts): 1=36,227 normal buckets
  (the only type in L1), 2=11,777, 0=4,687 empty, 30=1,286, 40=1,129,
  110=533, 60=480, 120=446, 50=231, 70=205, 80=190, 130=146, 250=99, 220=4.
  Exact enum semantics for types ≥30 are **Unknown** (Inferred: special
  bucket variants keyed to mechanics — e.g. 30 first appears L10
  `tut_stack`, 40 at L15 `tut_ice`, 50/60 at L21 `tut_pin`, 70/80 at L31
  `tut_key`, 110 at L61 `tut_basket`, 120/130 at L121, 250 at L101
  `tut_painting_lock`). Type 2 first appears L2; cellData JSON in the
  AddSlot tutorial level shows type-2 cells with value −1 (Inferred:
  non-bucket filler/blocked cell).
- Bucket `direction` (type-1 cells): 1×36,227? — across all cells measured:
  dir1 dominant, dir0/2/3 present from later levels (Inferred: orientation/
  facing of the bucket on the board).
- Flags: `isLock` first at L5 (`tut_hidden`; 2,856 cells / 701 levels),
  `isSticky` first L41 (2,015 cells), `isSwitch` first L51 (1,783 cells);
  `isDouble`/`isMix` never used in primary funnel.

## Conveyor / capacity (Direct absence + Inferred)

There is **no belt/conveyor capacity, bucket capacity, move limit or time
limit field in any level object**. Per-level capacities therefore do not
exist in original data:
- Belt slot count is a runtime/global property (`BeltSlotCount`,
  `BeltSlotCountForBuild`, `AddSlotBoosterService`… in metadata). Its
  numeric default was **not recovered** (no libil2cpp.so; no scalar in
  RemoteConfig). Only hint: the L16 tutorial level pre-fills belt slots
  0–3 via `beltBucketData` and teaches "+1 slot" (see booster doc).
- Bucket fill capacity likewise has no per-level field; sand-per-bucket
  ratios vary wildly (Direct computation: e.g. L1 608 grains/3 buckets,
  L10 521/2), so a fixed global bucket capacity is also doubtful —
  **Unknown** how runtime derives per-bucket capacity (Inferred: computed
  from sand totals per color at level build).
- `suctionRowCount` (0 in 1,548/1,740 levels; else 3–10, concentrated in
  early levels) and `checkRowCount` (0 in 1,550; else mirrors suction in
  most sampled cases) are the only capacity-like fields. Semantics
  **Unknown**; Inferred: rows of sand a belt bucket can suction/collect
  from, and rows checked for the lose condition. 0 likely = runtime default.

## Objectives / restrictions (Direct absence)

No objective text, star thresholds, move caps or timers exist in level data.
`commonData` is empty in sampled levels. Win/lose logic is code-level
(Unknown without native code; see `bucket_mechanics.md` for the
metadata-supported picture).
