# M3 — Sand Collection Mechanics

No runtime observation possible. Mirror: `mechanics_database.json`.

## Confirmed (extracted config / static data)

- **Collection ranges**: `LevelDesignConfig` (RemoteConfig):
  `pixelSearchRange=6`, `pixelCollectRange=6`, adjustments 0.
  `GameCoreConfig` repeats both = 6. **Unit ambiguity**: 6 sand-grid
  cells (of 32) or 6 texture pixels (chunkSize=4 → 1.5 grains) cannot
  be distinguished from shipped data — flagged, not guessed.
- **Sand totals**: every level has exactly 1,024 grains (32×32);
  `colors` counts equal chunk frequencies exactly (verified M1).
- **Suction/check rows** (level data, computed): `suctionRowCount`
  nonzero in only 192/1,740 levels, concentrated early (avg 4.75 in
  positions 1–20; 0.32 after 500). Positions 1–5: suction=10,
  check=1; pos 6: 8/1; pos 7: 7/1; pos 9: 7/7; pos 91: 8/8. In
  1,710 levels suction == check (0/0 in 1,548 = presumably runtime
  default). 
- **Sand move steps**: `straightMoveStep ∈ {4×1504, 1×131, 5×105}`,
  `diagonallyMoveStep ∈ {3×1505, 1×235}` levels.

## Strongly supported (method-name evidence)

- Collection is a **job pipeline**: `LoadColorCollectionDataIJob`,
  `LoadColorTypeCanCollectIJob`, `LoadColorCollectionAccumulateIJob`,
  `CollectBoosterIJob`; runtime `SandCollector` partials
  (`Queries`, `SandQuery`, `LevelReset`, `DetachedBucket`),
  `PixelCollectCheck`, `SlotCollectionInfo`, `ColorCollectionMap`,
  `CollectColorInSlot`.
- A per-level **"can collect" determination per colour type** exists
  (job name). Data shows why it must: **58 colour slots have grains>0
  but zero bucket cells of any type** (85 lack type-1 buckets;
  e.g. pos 29 colour 4 = 47 grains, pos 92 colour 4 = 143 grains).
  Those grains must be collected via special buckets, multi-bucket
  `modifierColors`, switch recolouring, shells, or sand settling into
  another colour's zone — which mechanism covers which case is
  **Unknown** per case.
- **Speed substeps**: `GameSpeedConfig.substepCollectionWithSpeed=true`,
  `substepPullCadence=true`, `substepSimWithSpeed=true` — collection
  cadence scales with the speed multiplier; multiple grains per frame
  are therefore expected, exact per-substep counts Unknown.
- **Detached buckets can collect** (`SandCollector.DetachedBucket`,
  `DetachBucketFromBoard`, per-feature `SlotsController` partials);
  nested `ReviveDrain` suggests collection also animates revive.

## Inferred

- `suctionRowCount` = rows of sand (from the bottom/collect edge) a
  belt bucket may pull from; `checkRowCount` = rows inspected for the
  fail condition. Early FTUE levels pair large suction (10) with
  check=1: generous collection, strict fail-check — a tutorial ramp.
  The 0/0 majority likely means "use runtime default rows".
- `straightMoveStep`/`diagonallyMoveStep` parametrise how far sand
  grains step per settle tick (4/3 standard; 1 = provably different
  slow levels). Internal representation (per-grain accumulator vs
  grid moves) Unknown.

## Unknown / outstanding

1. Search/collect geometry: radius vs square vs rows; unit of "6".
2. Competition when two belt buckets match nearby grains; priority
   order; whether a grain can be pulled toward a non-matching bucket.
3. What happens when a bucket's colour is absent from the collect
   zone (idle? targeted movement? nothing observed).
4. Internal collected-sand representation (`ColorCollectionMap`
   accumulation semantics) and how fill % is computed (see capacity
   report).
5. Suction/check row semantics and the meaning of 0.

**Unblock:** device play at L1/L6/L9/L91 with before/after captures;
native `SandCollector`/`PixelCollectCheck` bodies.

---

## Runtime addendum (device, v1.20.0, Level 14)

- **Collection only happens at the sand's bottom edge**: a red bucket
  sat at 0% for seconds while red grains were visible higher in the
  picture; sky buckets stayed 0% while the bottom rows were
  orange/yellow sand. Buckets collect matching grains as they pass
  underneath the picture.
- **Sand cascades after drainage**: removing bottom grains makes the
  sand above slump diagonally (straight + diagonal steps), shearing
  the picture — visible in `runtime/22–28`. A full, untouched picture
  does not settle (L14 baseline unchanged over seconds with no sends).
- **Fill-and-exit**: an orange bucket visibly vacuumed orange grains
  (particle stream from sand into bucket), reached full, and exited
  the belt within ~5s of sending (counter 3/5→2/5). Partial fills
  show percentages (2%, 4%, 17%, 25%, 32%, 98% all observed).
- Suction rows for L14 are 0/0 in data: collection still works from
  the bottom rows only in these observations — consistent with
  "0 = runtime default bottom-row suction", not yet isolated.
