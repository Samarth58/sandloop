# M3 — Bucket Eligibility & Ordering

Evidence classes: **Static asset** (level typetrees), **Extracted config**
(RemoteConfig), **Decompiled method name** (global-metadata.dat strings —
symbol exists, body unavailable), **Inferred**, **Unknown**.
No runtime observation was possible (no device; base APK has no native
libs) — see `runtime_experiment_log.md`. Machine-readable mirror:
`mechanics_database.json`.

## Confirmed (static data)

### Board model
Every level is a 32×32 sand picture plus a bucket board
(`gridSize` × `cellData`, 4×4…8×8). Each cell:
`{type, value, isLock, isSticky, isDouble, isSwitch, isMix, bagState, direction, note}`.
`value` is the colour index for buckets, −1 for empty/filler.
`bagState` is 0 in all 69,348 cells (unused/reserved).
Empty cells exist in normal play (L1: 14 type-0 cells of 20);
type-2/value−1 cells in the L16 tutorial are non-bucket filler.

### Introductions by campaign position (computed over all 1,740 levels)
| Feature | First position | Note |
|---|---|---|
| type 2 cells | 2 | |
| isLock | 5 (`tut_hidden`) | |
| type 30 | 10 (`SL_0011`, tut_stack) | |
| type 40 | 15 (`SL_0021`, tut_ice) | |
| type 50/60 | 21 (`SL_0031`, tut_pin) | |
| type 70/80 | 31 (`SL_0041`, tut_key) | |
| isSticky | 41 | also drag-blacklisted (config) |
| isSwitch | 51 | switch tutorial key at map index 71 |
| type 110 | 61 (`SL_0091`, tut_basket) | |
| type 250 | 101 (`SL_1501`) | painting-lock era |
| type 120/130 | 121 | JumboBucket lock-state level |
| type 220 | 142 (4 cells total) | |

Tutorial map (extracted config `TutorialLevelMapConfig`): hidden@5,
stack@11, ice@21, pin@31, lock@41, sticky@51, switch@71, basket@91,
cloth@141, treadmill@311, elevator@411, chain@511, picture_lock@1501,
pufferfish@1521 (indices in the shipped map; funnel positions differ
for some entries — e.g. elevator tutorial level sits at position 91).

## Strongly supported (method-name evidence)

- **`EligibleFromRow` property + getter** and **`CanPromote` /
  `HandlePromote` / `Promote`** exist on bucket/board types, alongside
  **`PlacementTiers`, `BuildPlacementTiers`, `TiersOfRow`, `TierOf`,
  `MinTier`, `Tier`**. Eligibility/promotion is therefore structured by
  **row/tier** in code — consistent with "topmost/uncovered buckets
  first", but the exact rule (which rows start eligible, whether
  direction or neighbours matter, whether promotion is automatic on
  removal) has no recoverable body.
- **`DetachBucketFromBoard`, `SpawnStackBucket`, `BucketsByCell`,
  `IsBucket`** — buckets are board cells that detach when used.
- **`HopIntoSeatAsync`, `IsSeated`, `IsSeatedCollectable`,
  `OnBucketSeated`, `SeatBeltBucket`, `SeatDroppedBucket`,
  `SeatIndex`, `BySeatNumber`** — a sent bucket hops into a numbered
  belt seat and becomes collectable once seated. Doc string: tap hop
  follows "the bowed path from the finger to the seat over the hop
  time… Arrival always lands in the seat" (OutCubic default ease).
- **`IBucketCollectLock` / `AddCollectLock` / `IBucketMechanicLock`** —
  mechanics can lock collection as well as movement (lid/shell/ice
  families have their own partial classes).
- **Sticky buckets are excluded from dragging**:
  `GameplayInputConfig.dragBlacklist = ["Sticky"]` (extracted config,
  Confirmed). Whether sticky also blocks tap-to-belt is unobserved.

## Inferred

- **Direction (0–3) is not eligibility.** Cross-tabs over 69,348 cells:
  direction 1 is ~77% of type-1 cells in *every* row, from top and
  from bottom, and regardless of the cell above. Direction correlates
  instead with special types (type-30 nearly uniform 0–3; type-120
  skews to 3). Likely facing/launch orientation from mechanic
  placement. Recreation note: M2 renders direction as a rotated arrow
  (visual only) — semantics remain Unknown.
- Buried buckets become usable as those above leave (tiers settle:
  "Reseat (tier settle)" string) — the *existence* of a settle step is
  supported; whether the player sees a flip/rotate animation on
  promotion is **Unknown** (no flip verb for buckets in metadata;
  `UIFlip.cs` is a UI effect).

## Unknown / outstanding questions

1. Exact eligibility rule: initial eligible rows/tiers per level?
   Neighbour/column conditions? Direction interaction?
2. Promotion sequence after a bucket leaves: immediate? Animated?
   Does a newly exposed bucket flip, rotate, or just unlock?
3. Per-type (≥30) eligibility modifiers and lock unlock conditions.
4. Whether eligibility can be revoked (switch/lid/elevator moves).

**Unblock:** device play (tap each row/tier in L1, L5 lock, L10 stack)
or `libil2cpp.so` decompilation of `EligibleFromRow`/`CanPromote.

---

## Runtime addendum (2026-12-20, device RMX3571, game v1.20.0, Level 14)

Evidence: `runtime/15_after_wake.png` (fresh L14 baseline),
`runtime/16–22` (single-command tap experiments), M1 data position 14
(`SL_0013`, 5x4) aligned cell-by-cell.

- **Upright = eligible, inverted = not.** Tapping an inverted bucket
  (col3 row2) produced no state change (counter stayed 1/5) —
  Runtime-observed/Confirmed for this level.
- **Initial eligible set** = type-1 buckets that are topmost bucket in
  their column with only type-0 (empty) cells above: L14 uprights at
  (col1,row0), (col5,row0), (col2,row1), (col4,row1); cols 2/4 have
  type-0 empties in row0. The type-2 cell at (col3,row0) renders as a
  solid blocker and the type-1 bucket below it starts inverted.
- **Promotion**: when a bucket is sent, the bucket below it in the
  column flips upright **in place** (observed col1 red, col2 sky).
  Buckets do not slide up a row; empty cells accumulate at column tops.
- **Cascade/tier settle**: after later sends, the col3 orange bucket
  under the blocker also flipped upright — eligibility is recomputed
  beyond the sent column ("tier settle"), exact condition still
  partially Unknown (blocker-clearing vs global tier recomputation
  not isolated).
- Direction: all L14 cells have direction=1 in data, yet both upright
  and inverted buckets exist — direction alone does not encode
  eligibility (consistent with the static cross-tabs).

Outstanding: exact settle rule, blocker-cell (type-2) semantics over
time, per-type eligibility overrides.
