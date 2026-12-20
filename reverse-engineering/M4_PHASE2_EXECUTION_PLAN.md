# Sand Loop — M4 Phase 2 Execution Plan (Gameplay Integration)

**Status**: Planning only — awaiting approval. No production source files modified.
**Baseline**: `npm test` 70/70 pass; `npm run build` succeeds (vite, 6.69s, chunk-size warning only).
**Working-tree note**: M4 Phase 1 changes (`src/game/authoredCampaign.js`, `src/game/runtimeConfig.js`, `tests/phase1ConfigAndCapability.test.js`, M4 docs) are uncommitted on top of `7f18754`. Checkpoint commit/branch is Milestone 0 before any Phase 2 edit.

---

## 1. Current Architecture and Integration Points

### 1.1 Boot and level source
- `src/main.js:33-50` — default mode is `authored` (`resolveGameMode()` in `runtimeConfig.js:38-59`); the 15 MB `control-20261117.json` is dynamically imported, `initAuthoredCampaign()` runs, and `setActiveLevels(getAuthoredLevelDescriptors())` registers the 1,740 descriptors for save/progression/map. Boot fails loudly on load failure; there is no procedural fallback.
- `src/game/authoredCampaign.js:247-266` — light descriptors (`id` = 1-based campaign position, `guid`, `name`, `cols/rows`, `gridSize`, `capability`).
- `src/game/authoredCampaign.js:301-341` — full descriptor per position, cached: `palette` (`c0..cN`), `paletteRgb`, `customGrid` (1,024 `cN` strings), `bucketBoard {width, height, cells}` (the raw authored `cellData` objects), `beltBucketData`, `capability`, `authoredRef {guid, levelDifficulty, gridSize, cellData, mechanics}`.
- `src/game/saveSystem.js:87-139` — v3 save shape (`campaignFunnel`, `campaignIndex`, `currentCampaignGuid`, `authoredCompletedCampaignIndices`, `authoredStarsByCampaignIndex`, `authoredHighestUnlockedCampaignIndex`); key `sandloop_save_v1`.
- `src/game/progression.js:61-85, 99-143` — `selectLevel` / `completeLevel` mirror the authored fields when levels carry `isAuthored`.

### 1.2 Simulation and gameplay loop
- `src/game/sandSim.js:13-20` — `SandSimulation` constructor: authored levels get `isAuthored=true`, `beltCapacity=null`, `state='authored-preview'`; legacy levels keep the existing engine unchanged.
- `src/game/sandSim.js:201-232` — authored tray built verbatim from `bucketBoard.cells`, filtering `cell.value >= 0`, all `eligible:false`, `capacity:null`, `orientation:'authored'`.
- `src/game/sandSim.js:387-389` — `sendBucketToBelt` returns `false` for authored levels.
- `src/game/sandSim.js:457-463` — `step` in `authored-preview` only runs visual sand settling, never drains, never wins/loses (tested over 120 steps in `tests/authoredIntegration.test.js:133-143`).
- `src/game/sandSim.js:355-375` — legacy eligibility is `row === 0` only, not the verified 4-directional BFS.
- `src/game/sandSim.js:467-515` — legacy belt movement (`0.28`/s, gap clamp) and drain (`radius=2` columns of bottom row, global `bucketCapacity`).
- `src/game/sandSim.js:518-536` — legacy win/lose: `drainedTotal >= totalGrains` → `won`; empty tray+belt → `lost`; full belt with no matching bottom-row grain → `lost` immediately (not the verified debounced jam).
- `src/main.js:136-138, 853-869` — `loadLevel()` constructs `new SandSimulation(getAuthoredLevelByIndex0(idx))` in authored mode; resets `extraSlotsBought`, particles, `departingTrolleys`, `cartViews`, staging floor.
- `src/main.js:367-406` — slot pill shows `?/?` for `sim.isAuthored`; `+` button shows `AUTHORED_BLOCKER_TOAST`.
- `src/main.js:439-501` — authored board renderer; bucket `pointerdown` only shows `AUTHORED_BLOCKER_TOAST` (`:470-473`); creates `HollowFloorTrolleyView(..., 'upright')`.
- `src/main.js:503-599` — legacy staging/tray renderer and legacy tap → hop (`departingTrolleys`) → `:1353` `sim.sendBucketToBelt(idx)`.
- `src/main.js:889-901` — L16 `beltBucketData` is drawn as a static preview on the belt (`authored-beltbucket-*` views) until first tick replaces it.
- `src/main.js:1156-1245` — ticker: `authored-preview` branch steps sand only; `playing` branch runs `railway.updateBelt`, `sim.step(dt,2)`, drain particles, belt views with `filled / capacity`, slot pill colouring.
- `src/main.js:1246-1318` — win/lose flow: `completeLevel(..., { stars, rewardCoins: 50 })`, `VictoryScreen`; lose consumes 1 heart and shows `LevelFailedScreen` with legacy "Add +2 slots for 100 coins".
- `src/game/runtimeConfig.js:122-353` — `AUTHORED_RUNTIME_CONFIG` (per-field status/evidence) — the single source for recovered v1.20.0 values; helpers `getSpacingForSlotCount` (`:355-364`, throws outside 3..8), `getReviveCost` (`:366-370`), `getWinRewardCoins` (`:372-378`).
- `src/game/runtimeConfig.js:65-104` — legacy M2 preview blockers (`AUTHORED_GAMEPLAY_BLOCKERS`, `requireAuthoredRuntimeParameter`) retained until Phase 2 wires real runtime.

### 1.3 Existing tests (70 total)
- `tests/phase1ConfigAndCapability.test.js` (7 tests): config seam, 86/1,592/62 exhaustive classification, gating, malformed/unknown mechanic defect tests. **Line 166-177 source-scans that `sandSim.js` and `levels.js` do not contain `AUTHORED_RUNTIME_CONFIG`.**
- `tests/authoredIntegration.test.js` (15 tests): campaign loading, save v3, authored preview assertions (`:92-151` assume L1 is `authored-preview` with `beltCapacity === null` and tray `capacity === null`).
- Legacy suites: `bucketEligibility.test.js`, `heartsAndQuality.test.js`, `originalLevels.test.js`, `progression.test.js`, `saveSystem.test.js`, `solvability.test.js`, `studio.test.js`.

### 1.4 Verified classification baseline (must not change)
- `86` playable, `1,592` partially_supported, `62` unsupported (sum 1,740).
- Default-eligible `9`: `[1, 2, 3, 4, 9, 13, 251, 860, 1651]` (explicit `suctionRowCount > 0`: values 10, 10, 10, 10, 7, 7, 4, 4, 4).
- Zero-suction playable `77` (`suctionRowCount === 0`): preview-only by default (`experimentalAllowZeroSuctionDefault: false`). Eligibility is never promoted by Phase 2 code.

---

## 2. Investigation Findings (Directly Verified / Inferred / Unknown / Blocked)

### 2.1 Directly verified
- **Native/config/runtime verified mechanics** (from `M4_IMPLEMENTATION_SPEC.md`, `M3_REMAINING_UNKNOWNS.md`, `mechanics_database.json`, `recovered_configuration.json`):
  - Eligibility: 4-directional BFS from a bucket's cell to row `y == 0` through walkable (`type == 0`) cells (`CheckMoveIJob::LoadResult 0x04216560`, `MultiCheckMoveIJob`); tapped bucket departs; remaining buckets flip **in place** (no row slide); recompute after every departure; blocked tap is a no-op with stuck feedback (`BasketElement::OnPointerClick 0x042346cc`). Runtime L14 confirms upright=eligible, inverted=no-op, in-place flip, lateral cascade.
  - Conveyor: default `5` slots (`ConveyorManager` `[+0x98]=5`; runtime `0/5`); spacing table `{3:1.0,4:1.0,5:0.9,6:0.75,7:0.64,8:0.64}`; `AddSlot` needs `total < maxCount`; loop wrap; pre-filled `beltBucketData {slot,colorValue}` validated for `0 <= slot < slotCount`, unclaimed, colour in level (only L16 in campaign: slots 0-3 = colours `[2,1,1,1]`).
  - Capacity: per colour group, `base = floor(totalColorGrains / bucketCount)`, `remainder = totalColorGrains % bucketCount` added to the **last spawned** bucket (`BasketElement::SpawnFromCellData 0x042378d0`); fill ratio clamped to capacity; percentage `min(floor(fill*100), 100)` (`SlotOnElement::BasketValueFillChange 0x0422f600`); bucket exits on reaching capacity.
  - Sand: 32×32 = 1,024 grains; untouched picture does not settle; collection only at the **bottom edge**, matching colour, as belt buckets pass underneath; `suctionRowCount` rows when > 0; `pixelCollectRange=6`, `pixelSearchRange=6`, `adjust*=0` (unit ambiguous); removing bottom grains makes sand slump straight + diagonally; fill/exit observed.
  - Failure: reaching a full belt does **not** fail while buckets still collect; `CheckLoseGame` guards: `_delayCheckLoseTimer <= 0`, `!IsBoardSequenceRunning`, `!HasUnlockingShellBucket`, `!HasPendingShellUnlock`, `_loseCheckFrames >= 4`, `!Picture.isComplete`, `!_isLose`, `!isEndGame`; 5 stall-resolver hooks; delay `0.6s` (SecondChance) / `1.5s` (standard). Runtime: fail modal "OUT OF SLOT", "Clear 1 bucket…", 1900 coins, hold-to-peek, outside tap non-dismissal.
  - Win: all 1,024 grains collected; reward coins by difficulty `25/50/75` (`50/100/150` with ad).
  - Config seam: `AUTHORED_RUNTIME_CONFIG` exists with per-field evidence status; `getSpacingForSlotCount` throws for unknown counts.

- **Data facts computed over the 86 playable levels** (independent script, matches Phase 1 partition):
  - `straightMoveStep = 4`, `diagonallyMoveStep = 3` on **all 86**.
  - Difficulty: 79 Normal, 5 Hard, 2 SuperHard (L860 is superHard; the 9 default-eligible contain 8 Normal + L860 SuperHard).
  - Grid sizes: `5x5` ×51, `7x7` ×13, `5x4` ×5, `6x7` ×4, `6x6` ×3, `7x6` ×3, `5x6` ×3, `8x8` ×2, `6x5` ×2.
  - Type-1 buckets per level: 6..48; every colour present in `chunks` has `>= 1` type-1 bucket (no orphans); capacity plan per colour always sums exactly to that colour's grain total.
  - Cell semantics in playable data: `type=0` empty (value `-1` or, in **7 levels / 23 cells**, stale colour value), `type=1` bucket (always `value >= 0`), `type=2` solid blocker (`value=-1` in L16 only; **`value >= 0` in 42 levels / 269 cells**), `type>=30` absent in all 86.
  - Structural BFS drain check (type-0 walkable; live type-1 cells block except start; departed bucket cells become walkable; type-2 never walkable): every one of the 86 has `>= 1` initial eligible bucket (min 1, median 5, max 7) and can be drained to zero buckets with no stuck board.
  - Default-eligible 9 structural detail: L1 5×4/6 buckets/2 colours/t2col 0; L2 5×4/10/3/5; L3 5×4/9/3/6; L4 5×4/10/4/5; L9 5×5/23/5/2; L13 5×4/17/4/3; L251 7×7/45/5/4; L860 7×7/35/7/12 (+2 type-0 coloured); L1651 7×7/45/5/4.
  - Runtime L14 board semantics: lower board is `5×4`; `type-0` coloured cells `(x1,y0),(x3,y0)` behave as walkable empty; `type-2` coloured cells (`X2` at `(x2,y0),(x0,y3),(x4,y3)`) behave as solid blockers; a `type-30` cell sits at `(x2,y3)`. This matches "type 0 = empty, type 2 = blocker" irrespective of colour value.

### 2.2 Inferred
- **Type-2 coloured cells are blockers, not buckets** (runtime L14 shows coloured type-2 rendered as blocker and the bucket below it inverted; native `SpawnFromCellData` only spawns basket elements). Consequence: colour bucket counts use **type-1 cells only**; type-2/type-0 colour values are ignored for capacity. 42 of 86 playable levels contain coloured type-2 cells, so this must be explicit and tested.
- **Spawn order / remainder recipient**: deterministic row-major board order (ascending `cellIndex`), last bucket of the colour receives the remainder. Native confirms "last spawned"; spawn order itself not directly observed. Must be documented as an accepted deterministic convention.
- **`suctionRowCount` means the bottom N rows** of the 32×32 grid, from the collection edge, are the collectable zone; clamped to `[1, rows]`. `checkRowCount` bounds fail inspection rows (not implemented in Phase 2 — provisional).
- **`straightMoveStep`/`diagonallyMoveStep`** are gravity step limits/parameters (all playable levels use 4/3). Exact per-tick application unmeasured; pick one documented deterministic settling rule and lock it with tests.
- **Bucket horizontal collection window**: `pixelCollectRange=6` is Configuration verified as a value, but its unit (6 sand cells vs 1.5 chunks) is Unknown. Must be an explicit, labelled parameter in one adapter function; no claim of original parity.
- **Belt travel speed**: original speed Unknown. A deterministic seat/loop progression with a labelled inferred default (not claimed as verified) is required for animation + collection timing; simulation correctness should be tick-driven and independent of renderer frame rate.
- **Prefilled belt buckets (`beltBucketData`) start at 0% fill** (native confirms only `slot`/`colorValue`; fill state unobserved).
- **SecondChance default**: `FailScreenService.ShouldShowSecondChanceScreen` is runtime/config gated; Phase 2 exposes the delay choice as a constructor option (tested both 600 ms and 1500 ms), default explicitly tagged Inferred.
- **Win check timing**: after the drain step that empties the picture; a full capacity match per colour means no stranded grains are possible in playable levels.

### 2.3 Unknown
- Authoritative `maxConveyorSlotCount` (Inferred 7 vs 8) and `defaultSpacingFallback` — not needed for the 5-slot core; AddSlot is Phase 3.
- Exact `suctionRowCount == 0` default (6 vs 1) — the 77 zero-suction levels stay gated; `experimentalSuctionRowsWhenZero = 6` remains test-only/experimental.
- Exact unit/geometry of `pixelCollectRange = 6` (square, radius, connected flood), horizontal mapping of conveyor seats to picture columns, two-bucket competition priority, belt speed, filled-bucket exit motion.
- `type-2` coloured cell state over time (whether any playable mechanic mutates them — none present in the 86; treated as static blockers).
- `checkRowCount` stranded-sand fail predicate and the 3 indirect delegates in `CheckLoseGame` (`0x4242450..0x42424bc`).
- L16 FTUE tutorial input gate (`ftue_board_input_gate_L16`: taps are no-ops during the tutorial state) — L16 is zero-suction/gated anyway; do not claim L16 input parity.
- Post-revive board state; Magnet/Shuffle targeting; remote `ConfigPlayerPrefsConfigPlayerPrefs` overrides.

### 2.4 Blocked
- Device experiments for `maxSlotCount` (needs L16+ AddSlot spam), successful revive/cost ladder confirmation (needs balance ≥ 1,900), and fail-trigger isolation (needs controlled no-external-input device session).
- `1,592` partially_supported + `62` unsupported levels: blocked on per-mechanic (`type >= 30`, 17 `mechanics` keys) and orphan-colour rules; remain `authored-preview`.
- `77` zero-suction playable levels: blocked on the `suctionRowCount == 0` default semantics; remain `authored-preview` behind `experimentalAllowZeroSuctionDefault: false`.
- Provisional tests `AT-PROV-BELT-01`, `AT-PROV-SAND-01`, `AT-PROV-FAIL-01`, `AT-PROV-REV-01`, `AT-PROV-BST-01/02`, `AT-PROV-MECH-01` stay gated.

### 2.5 Exact runtime blockers (what stops authored play today)
1. `sandSim.js:13-20, 201-232, 387-389, 457-463` hard-code `authored-preview` (`beltCapacity=null`, tray `eligible:false`, `capacity:null`, `sendBucketToBelt` always `false`, `step` never collects/wins/loses).
2. `main.js:470-473` authored board taps only toast; `main.js:375-379` `+` only toasts; `main.js:369` slot pill is `?/?`; `main.js:889-901` pre-filled belt is a static preview only.
3. Full descriptor does not expose `suctionRowCount`, `checkRowCount`, `straightMoveStep`, `diagonallyMoveStep`, or top-level `levelDifficulty` (`authoredCampaign.js:309-338`).
4. **Bucket extraction defect in preview**: authored tray filter `cell.value >= 0` (`sandSim.js:211-214`) treats coloured `type-2` blockers and coloured `type-0` empties as buckets. Confirmed counts: L2 tray 15 vs 10 real type-1 buckets; L16 27 vs 23; L860 49 vs 35; L14 19 vs 14. The same filter drives `main.js:439-500` preview rendering. Phase 2 must use a type-aware extraction everywhere.
5. No authored eligibility BFS / in-place flip; no per-colour capacity derivation; no bottom-edge suction collection; no authored gravity driven only by drained voids; no debounced jam state machine; no authored win/lose wiring.
6. `main.js:1246-1318` win/lose uses legacy placeholders (hardcoded `rewardCoins: 50`, legacy "Add +2 slots for 100 coins", heart consumption on failure) — Phase 3 scope; must be fenced, not silently presented as verified for authored levels.
7. `tests/authoredIntegration.test.js:92-143` asserts L1 stays `authored-preview`; this conflicts with enabling L1 (a default-eligible playable level) and must be updated in the wiring milestone to assert preview on a gated level (e.g. L14 / L5 / L29) instead.
8. `tests/phase1ConfigAndCapability.test.js:166-177` asserts `sandSim.js` source does not contain `AUTHORED_RUNTIME_CONFIG`; the recommended architecture keeps `sandSim.js` untouched, so no Phase 1 test change is required.

---

## 3. Proposed Integration Architecture

### 3.1 Module boundaries
- **`src/game/authoredBoard.js` (new, pure)** — authored board interpretation and eligibility:
  - `extractAuthoredBoard(fullLevel)` → `{ width, height, buckets, blockers, empties, specialCells, bucketCellsByIndex }`
    - bucket = `type === 1` (preserve `cellIndex`, `boardX`, `boardY`, `value`, `colorId`, `direction`, flags; order = ascending `cellIndex`).
    - blocker = `type === 2` (solid, never walkable, never a bucket, regardless of `value`).
    - empty = `type === 0` (walkable regardless of `value`).
    - special = `type >= 30` (rejected for playable; defensive guard).
    - validates: `cellData.length === width*height`, no malformed cells, all values in palette range.
  - `computeBoardEligibility(boardState)` → 4-directional BFS per live bucket to `y === 0`; walkable = empty cells or departed-bucket cells; live bucket cells other than the start block; blockers never walkable; returns deterministic map `bucketId → boolean`. Primitive/synthetic board inputs allowed so L14 (partially_supported) can be used as a diagnostic fixture without changing production gating.
  - `planBucketCapacities(grainsByColor, buckets)` → `{ [bucketId]: capacity }` with `floor/remainder`; usable on L14 for `AT-CAP-01` as a pure diagnostic.
  - No imports from `sandSim.js`, no DOM, no random, no time.

- **`src/game/authoredSandSim.js` (new, pure deterministic core)** — `AuthoredSandSimulation`
  - Constructor: `new AuthoredSandSimulation(fullDescriptor, { allowZeroSuctionDefault, secondChanceEnabled, beltSpeed, collectRangeCols } = {})`.
  - Immediately validates the descriptor (`validateAuthoredSimulationInput`): capability tier + gate, board extraction, grain/bucket coverage, no special cells, prefilled belt validity. Any failure → `state = 'authored-preview'` with a `previewReason` and no gameplay (never partial play, never procedural fallback).
  - State machine: `'authored-preview' | 'playing' | 'won' | 'lost'`, plus internal jam fields (`loseCheckFrames`, `loseDelayRemainingMs`, `isJamming`, `isLose`, `isPictureComplete`).
  - Public API compatible with the subset `main.js` already uses: `level`, `isAuthored`, `cols`, `rows`, `grid`, `idx(x,y)`, `totalGrains`, `drainedTotal`, `remainingGrains`, `tray`, `belt`, `beltCapacity`, `state`, `step(dt, iterations)`, `sendBucketToBelt(trayIndex)`, `isBucketEligible(trayIndex)`, `getEligibleBuckets()`, plus new `fillPercent(bucket)`, `getSpacing()`, `snapshot()`, `validation`.
  - Consumes `AUTHORED_RUNTIME_CONFIG` for `conveyorSlotCount`, spacing lookup, zero-suction gate/experimental rows, fail debounce/delays. Reads per-level authored `suctionRowCount`, `straightMoveStep`, `diagonallyMoveStep` verbatim. Never imports legacy constants from `levels.js` or `sandSim.js`.
  - `tray` contains only live true buckets with fixed authored coordinates, `capacity`, `filled`, `eligible`, `orientation` (`upright` = eligible, `inverted` = not). `sendBucketToBelt` validates eligibility, seats in a free belt slot, removes from tray, marks the board cell departed/walkable, recomputes eligibility in place. Attempts on ineligible buckets return `false` and emit a stuck-feedback signal (`lastBlockedTap` / event) without touching belt.
  - Belt: `beltSeats` of length `beltCapacity` (5), occupied seat records; deterministic circular progression (`seatIndex`/`pos`, wrap) driven by accumulated fixed ticks; pre-filled `beltBucketData` validated and seated at init (`0 <= slot < beltCapacity`, unclaimed, colour in level else skipped). `beltCapacity` stays fixed at 5 in Phase 2 (`+` button remains gated; AddSlot is Phase 3).
  - Capacity: `planBucketCapacities` (type-1 buckets only); `filled` clamped to `capacity`; `fillPercent = min(floor(filled/capacity*100), 100)`; equality or exceeding triggers exit from belt and frees the slot.
  - Collection: `collectAtBeltStep()` — matching colour, only bottom `effectiveSuctionRows` rows; horizontal window from labelled inferred parameter; deterministic order; credit up to remaining capacity; record `drainEvents`. For `suctionRowCount === 0`: use `experimentalSuctionRowsWhenZero` **only** when the sim was constructed with the gate open; otherwise the sim never leaves preview (or, for explicit diagnostic option, remains labelled experimental). Exact geometry isolated in this one function; `pixelCollectRange` mapping is a named Inferred parameter.
  - Settling: only after drains; deterministic bottom-up sweep; straight move bounded by `straightMoveStep`, diagonal (down-left/down-right) bounded by `diagonallyMoveStep`; tie-break fixed; untouched full picture never changes (AT-SAND-01).
  - Win: `remainingGrains === 0` → `'won'` (also sets `isPictureComplete`).
  - Fail: per spec §5 — only when `belt.length >= beltCapacity`, no seated bucket has remaining capacity with a matching collectable grain in its collection geometry, no drain/settle activity in the current tick, `loseCheckFrames >= debounceTicks (4)`, `!isPictureComplete`, `!isLose`; then jam state, stop belt, start `loseDelay` (600/1500 ms), transition to `'lost'` when elapsed (unless picture completes first). `checkRowCount` predicate intentionally not implemented (Unknown / provisional). No instant full-belt fail.
  - Restart/lifecycle: no timers, no listeners, no module-level mutable state, no `Math.random`/`Date.now`; a new instance from the same descriptor + options is bit-identical. `step` accumulates fixed ticks to avoid frame-rate dependence; `snapshot()` returns a plain deterministic state object for tests.
  - Gated descriptors (`partially_supported`, `unsupported`, gated zero-suction playable): `state='authored-preview'`, `beltCapacity=null`, tray preview-only (no capacities/eligibility), no drain/win/lose — preserving M2 preview semantics while fixing bucket extraction (see 3.2).

### 3.2 Rendering/minimal wiring (no redesign)
- `main.js` simulation factory: authored mode → `new AuthoredSandSimulation(fullDescriptor)`; legacy-dev → existing `new SandSimulation(level)` unchanged. Gated authored descriptors remain preview inside `AuthoredSandSimulation` so the ticker branch `sim.state === 'authored-preview'` is unchanged.
- Authored board render: use `extractAuthoredBoard`/`sim.boardSummary` to draw only real buckets; blockers render as non-interactive blocker cells; empty type-0 cells render empty. For `state === 'playing'`, eligible buckets route through the existing hop flow (`departingTrolleys` → `sim.sendBucketToBelt(idx)` → refresh staging); ineligible tap → stuck feedback (toast/sfx) without belt change. For preview states, keep the current informational toast.
- Slot pill: `sim.beltCapacity == null ? '?/?' : `${sim.belt.length}/${sim.beltCapacity}``; authored `+` remains blocked (Phase 3). Pre-filled belt drawn from `sim.belt` (remove the static `authored-beltbucket-*` preview when `state === 'playing'` or make them the same seat records).
- Belt bucket views: pass `authoredPaletteOverride(b.colorId)` for authored buckets and use `capacity` (non-null) for `updateFill`; `sim.step` drives belt motion (the separate `railway.updateBelt` texture animation stays decorative).
- `flowScreens.js`, `railwayView.js`, `modals.js`: untouched in Phase 2 (Phase 4 renderer cleanup). Phases 3 economy items are explicitly fenced (open decision D2 below).

### 3.3 Alternative considered (not recommended)
Extending `SandSimulation` with an authored branch would violate the Phase 1 source-guard test at `tests/phase1ConfigAndCapability.test.js:166-177`, mix verified authored rules into the legacy engine, and raise regression risk. Keeping `sandSim.js` byte-identical is the cleanest rollback boundary.

### 3.4 Dependency graph
```
Phase 1 (AUTHORED_RUNTIME_CONFIG, capability, descriptors) [done, frozen]
        |
        v
M1 Descriptor fields + authoredBoard extraction (types 0/1/2/>=30)
        |
        +------------------------------+
        v                              v
M2 Eligibility BFS (pure)        M3 Capacity/belt model (pure-ish)
        |                              |
        +--------------+---------------+
                       v
M4 Sand collection (suction rows) + grouping candidate: [ 1, 2, 3, 4, 9, 13, 251, 860, 1651 ]; null if illegal/malformed else max(id)
                       |
                       v
M5 Win + jam/fail guards & delayed lose
                       |
                       v
M6 main.js runtime wiring (factory, taps, slot pill, belt views, preview preservation)
                       |
                       v
M7 Determinism, lifecycle, full 86-level validation, regression suite, docs/review
```
(No milestone depends on Unverified Phase 3/4 features.)

---

## 4. Required Code Changes (by file)

| File | Change | Milestone |
|---|---|---|
| `src/game/authoredCampaign.js` | **Additive only**: expose authored `suctionRowCount`, `checkRowCount`, `straightMoveStep`, `diagonallyMoveStep`, `levelDifficulty` (verbatim) on the full descriptor (and `authoredRef.colors` grain counts if useful). Do not touch `assessLevelCapability`, `UNIMPLEMENTED_MECHANIC_KEYS`, gate logic, caches or classification. | M1 |
| `src/game/authoredBoard.js` (new) | Board extraction, validation, 4-dir BFS eligibility, capacity plan, preview-count helpers. Pure. | M1/M2/M3 |
| `src/game/authoredSandSim.js` (new) | `AuthoredSandSimulation`: state machine, capacity/fill, belt seats/spacing, prefill validation, bottom-edge collection adapter, settling, win, jam/fail, deterministic ticks, snapshot, validation. | M2–M5 |
| `src/main.js` | Factory for authored simulation, authored board interaction (eligible tap → hop → send; blocked feedback), slot pill for eligible levels, belt view palette/fill, prefill from sim, preview state preservation; fence legacy authored win/lose placeholders per approved decision. | M6 |
| `tests/authoredIntegration.test.js` | Re-point authored-preview assertions from L1 to a gated fixture; keep all campaign/save/progression assertions unchanged. | M6 |
| `tests/authoredBoard.test.js`, `tests/authoredSimulation*.test.js` (new) | AT-ELIG, AT-BELT, AT-CAP, AT-SAND, AT-FAIL, AT-WIN(sim), determinism, multi-level structural validation, gate/regression tests. | M1–M7 |
| `src/game/runtimeConfig.js` | **Optional/additive only** (decision D3): evidence-tagged Inferred/Experimental entries for belt travel speed and collection horizontal geometry if these must live in the single config source. No change to any existing entry/value/status; Phase 1 tests must stay green. | M3/M4 |
| `tests/phase1ConfigAndCapability.test.js` | **Unchanged.** | — |
| `tests/e2e.mjs` / new e2e script | Optional browser smoke for authored L1 (tap → belt → collect → win) and preview gating; not a substitute for unit acceptance tests. | M7 |

### Files that MUST remain untouched in Phase 2
- `src/game/sandSim.js` (legacy engine; byte-identical), `src/game/levels.js`.
- `src/game/saveSystem.js`, `src/game/progression.js`, `src/game/heartsSystem.js` (save v3 format, progression, heart constants; Phase 3).
- `src/data/original/control-20261117.json`, `src/data/levelImporter.js`, `src/data/campaignRegistry.js`, `src/data/originalLevelSchema.js`.
- `src/game/runtimeConfig.js` existing entries/values/statuses, `AUTHORED_GAMEPLAY_BLOCKERS`, `requireAuthoredRuntimeParameter` (unless D3 approved additive entries only).
- `src/game/authoredCampaign.js` classification functions and gate.
- `src/game/railwayView.js`, `src/game/flowScreens.js`, `src/game/modals.js`, `src/game/designSystem.js`, `src/game/colors.js`; Studio and `src/data/*`.
- `tests/phase1ConfigAndCapability.test.js`, legacy test suites.
- No Phase 3 (revive economy, Clear/AddSlot/Magnet/Shuffle, reward changes, hearts config) and no Phase 4 (renderer/trolley cleanup) edits.

---

## 5. Proposed Implementation Order (Milestones), Acceptance Criteria, Effort

### M0 — Baseline & checkpoint (effort 0.25 dev-day)
- Verify `npm test` (70/70) and `npm run build`.
- Create a checkpoint branch/commit of the current working tree (Phase 1 uncommitted) **after approval to commit**.
- Add a Phase 2 guard test file capturing the frozen invariants: 86/1,592/62, 9 eligible, 77 zero-suction, mechanic exemptions, malformed rejection, `sandSim.js` untouched.
- **Acceptance**: baseline green; guard tests green; git checkpoint exists.

### M1 — Descriptor enrichment + authored board extraction (effort 0.75–1 dev-day)
- Add authored fields to `getAuthoredLevelFull` (additive). No gate/classification changes.
- Implement `authoredBoard.js` extraction + validation; expose counts.
- **Acceptance**: for all 1,740 descriptors, added fields equal raw authored values; for all 86 playable, `extractAuthoredBoard` returns exactly the type-1 bucket set (e.g. L1: 6; L2: 10 with 5 coloured blockers excluded; L16: 23 with 4 coloured blockers excluded; L860: 35 with 12 blockers + 2 coloured empties); coloured type-0 cells are empties; type-2 cells are blockers; special cells are detected; Phase 1 tests unchanged and green; preview rendering unchanged (module not yet wired).

### M2 — Eligibility BFS engine (effort 1–1.5 dev-days)
- Implement `computeBoardEligibility` (4-dir BFS to `y === 0`, walkable = empty + departed bucket cells, live buckets block except start, blockers never walkable, deterministic order). No row sliding.
- **Tests**: `AT-ELIG-01` (L14 board via pure diagnostic: 0-based `(0,0),(4,0),(1,1),(3,1)` eligible; `(2,2)` not), `AT-ELIG-02` (blocked tap returns false, belt unchanged, `lastBlockedTap` feedback recorded), `AT-ELIG-03` (send `(0,0)`; `(0,1)` becomes eligible in place at same board coordinates), `AT-ELIG-04` (open 4-connected path around the blocker → `(2,2)` flips eligible). Structural test over all 86: initial eligible 1..7, sequential BFS drain reaches zero buckets (no stuck board); type-0 coloured empties walkable; type-2 coloured/negative blockers never walkable.
- **Acceptance**: all above green; L14 stays `partially_supported`/preview in production (only diagnostic helper used).

### M3 — Belt, seats, spacing, capacity, fill (effort 1–1.5 dev-days)
- `AuthoredSandSimulation` constructor for eligible playable levels: grid init (deep-copied from `customGrid`), bucket board, capacities (floor/remainder, row-major last), belt 5 seats, spacing helper usage, prefill validation/seeding, `sendBucketToBelt` seating, `fillRatio`/`fillPercent`, `creditBucket`/exit-at-capacity interface.
- **Tests**: `AT-BELT-01` (beltCapacity 5, `getSpacingForSlotCount(5) === 0.9`, using playable fixture + config), `AT-BELT-02` (seat loop wrap-around over a full revolution, positions bounded), `AT-BELT-03` (L16 descriptor in test-only gate-open diagnostic: valid slots 0-3 seated with colours `[c2,c1,c1,c1]`, out-of-range/duplicate/invalid-colour skipped), `AT-BELT-04` (spacing table 3..8 exact), `AT-CAP-01` (L14 diagnostic: orange 549/7 → six `78` + last `81`, sum 549), `AT-CAP-02` (77/78 → 98%, 78/78 → 100%, clamp), capacity totals per colour = grain totals for all 86. Gate checks: 77 zero-suction and all 1,592/62 remain preview by default; L16 remains preview by default.
- **Acceptance**: green tests; no classification drift; deterministic capacities; `sandSim.js` untouched.

### M4 — Sand collection, suction rows, gravity settling, bucket exit (effort 2–3 dev-days)
- Implement collection adapter (bottom-edge only; `effectiveSuctionRows` = authored value when >0, else experimental 6 only with gate open; horizontal window labelled inferred; matching colour; remaining-capacity cap; deterministic order; optional connected-flood matching; `drainEvents`), gravity settling (straight/diagonal using authored steps; only void-driven; untouched stability), bucket exit at capacity.
- **Tests**: `AT-SAND-01` (L1 playable, 0 buckets on belt, 60 ticks → grid deep-equal to initial), `AT-SAND-02` (explicit `suctionRowCount = 1` synthetic/derived fixture: top-only red with non-red bottom → red bucket collects 0), `AT-SAND-03` (diagonal slump after bottom-center drain), `AT-SAND-04` (`gridCount + drainedTotal === 1024` every step; also capacity sums), `AT-CAP-03` (fill to capacity → exit, slot freed). Non-matching bucket stays 0%; bottom-only (grains above suction rows never collected directly); zero-suction gated production sim never drains; full drain possible for all 86 with deterministic strategy (77 only under test-only gate override, labelled experimental).
- **Acceptance**: all invariants green across a multi-level matrix; collection geometry documented as Inferred parameter; no claim of `pixelCollectRange` unit parity.

### M5 — Win, jam/fail guards, delayed loss (effort 1.5–2 dev-days)
- Implement win on `remainingGrains === 0`; fail state machine per native guards: full belt + no collectable bucket progress + no active drain/settle + `loseCheckFrames >= 4` + `!isPictureComplete` + `!isLose` + isEndGame false; hook list of 5 stall resolvers returning false; jam delay 600/1500 ms configurable; no instant full-belt fail; counter resets; belt stops on jam.
- **Tests**: `AT-FAIL-01` (5/5 full belt with a matching/collectable bucket → stays `playing` over 10+ ticks and while it collects), `AT-FAIL-02` (5/5 non-matching, no active drain → remains playing before 4 frames + delay; becomes `lost` only after debounce and 600/1500 ms), win precedence, provisional `checkRowCount` predicate absent. `AT-WIN-01 (sim part)`: draining the last grain → `won` in all tested playable levels; reward amount assertion deferred to Phase 3 (`getWinRewardCoins` already covered by Phase 1 test).
- **Acceptance**: green; provisional ATs explicitly documented as not implemented.

### M6 — Runtime integration in `main.js` + preview preservation (effort 2–3 dev-days)
- Wire factory, authored board rendering/taps, slot pill, belt views/prefill, palette; preserve `authored-preview` for gated levels; update `tests/authoredIntegration.test.js` preview assertions to gated fixtures; fence legacy authored win/lose affordances per decision D2.
- **Tests**: Node-level integration tests for the adapter helpers; browser/Playwright smoke on authored L1 (default-eligible): board shows real buckets only, tap eligible → belt 1/5, fill % increases, eventually 100% exit, win state; tap ineligible → no belt change + feedback; slot pill updates; `+` still blocked; gated level (L14/L5/L29/L16) still `authored-preview` with `?/?` and toast; `?mode=legacy-dev` regression smoke unchanged.
- **Acceptance**: 9 eligible levels activate; all gated levels unchanged; legacy path unchanged; existing 70 tests + new ones pass; build succeeds; `sandSim.js` untouched.

### M7 — Determinism, lifecycle, full validation, docs & final review (effort 1.5–2 dev-days)
- Determinism harness (two identical replays → identical `snapshot()` and drain events; tick-size independence via fixed-tick accumulator; no `Math.random`/`Date.now` in authored modules).
- Restart/refresh: fresh sim from descriptor equals initial snapshot; `loadLevel` leaves no stale views/cart entries; no timers/listeners.
- Full matrix over all 86 (structural invariants + end-to-end deterministic autoplay for the 9 default-eligible; 77 under labelled test-only gate override) and negative gate tests for the 1,654 non-playable + 77.
- Update execution notes/report; run `npm test`, `npm run build`, independent 86/1,592/62 recomputation; prepare review package.
- **Acceptance**: full acceptance table green, no scope violations, documented residual unknowns.

**Total estimate: ~10–14.5 dev-days** (single implementer; excludes device experiments).

---

## 6. Test Strategy

- **Framework**: existing Node test runner (`node --test tests/*.test.js`) and Vite build; no new deps. Simulation tests are pure Node, no Pixi/DOM.
- **Fixtures**: real campaign loaded once via `initAuthoredCampaign(runtimeData)`.
  - Playable fixtures: L1 (simple), L2/L3/L4 (coloured blockers), L9, L13, L251/L1651 (7×7, 45 buckets), L860 (7×7 superHard, 35 buckets, coloured empties).
  - Diagnostics/gated fixtures: L14 (board layout for AT-ELIG/AT-CAP; `partially_supported` because of a type-30 cell — **never** production-eligible), L16 (`beltBucketData`; gated zero-suction; used with explicit test-only gate-open option), L5/L29 (preview gating), L181/L241/L401 (mechanic keys), L16 for beltBucketData list.
  - Synthetic boards/grids for boundary rules (suction=1, diagonal tie-breaks, wrap-around, delay timing).
- **Test-only overrides** (e.g. `allowZeroSuctionDefault: true`, explicit `secondChanceEnabled`) must be explicit constructor/helper arguments; production defaults from `AUTHORED_RUNTIME_CONFIG` never change. Tests assert the production default gate stays closed.
- **Invariant checks** at every step: grain conservation (`grid + drainedTotal === 1024`), capacity sums per colour, no bucket over capacity, belt occupancy ≤ beltCapacity, slot uniqueness, board coordinates immutable, eligibility deterministic, no NaN.
- **Acceptance mapping** (M4_ACCEPTANCE_TESTS mandatory 25; Phase 2 owns core, Phase 3/4 own the rest):

| AT | Owner | Phase 2 milestone | Notes |
|---|---|---|---|
| AT-CAMP-01 | Phase 1 (done) | M0 guard | unchanged |
| AT-ELIG-01..04 | Phase 2 | M2 | L14 via pure diagnostic; production stays gated |
| AT-BELT-01..04 | Phase 2 | M3 | AT-BELT-03 uses L16 with labelled test-only gate-open diagnostic |
| AT-CAP-01..03 | Phase 2 | M3 (01/02), M4 (03) | L14 diagnostic for 549/7 capacity |
| AT-SAND-01..04 | Phase 2 | M4 | AT-SAND-02 explicit `suctionRowCount=1` fixture |
| AT-FAIL-01..02 | Phase 2 | M5 | no instant fail; debounce+delay |
| AT-WIN-01 | Phase 2 (sim) / Phase 3 (coins) | M5 | `won` state in Phase 2; difficulty coin award in Phase 3 |
| AT-REG-01 | Phase 2 guard | M0/M6/M7 | save v3/legacy suites untouched |
| AT-REV-01..02, AT-BST-01..02, AT-HRT-01 | Phase 3 | — | out of scope |
| AT-PROV-* | Blocked | — | not implemented/claimed |

- **Regression suites**: keep all 70 existing tests green; `authoredIntegration.test.js` preview tests re-pointed to gated levels only; Phase 1 capability test untouched.
- **Independent recomputation**: re-run the Phase 1 independent classifier after every milestone; must stay 86/1,592/62, 9 eligible, 77 zero-suction.
- **Browser**: optional Playwright smoke on built app for L1 progression/counter and preview gate; headless; no UI redesign assertions.

---

## 7. Regression Risks & Mitigations

| Risk | Mitigation |
|---|---|
| M2 preview tests assert L1 is `authored-preview` (`authoredIntegration.test.js:92-143`) | Rewrite only those assertions to gated fixtures (L14/L5/L29); add explicit new playable assertions for L1; review diff carefully. |
| Phase 1 source-guard test forbids `AUTHORED_RUNTIME_CONFIG` in `sandSim.js` | New modules only; `sandSim.js` byte-identical; test stays untouched. |
| Shared descriptor cell objects mutated (`bucketBoard.cells` cached) | Simulation uses immutable per-instance records; never writes into authored cells; test with `Object.freeze`/repeat-init comparison. |
| Preview rendering change (coloured type-2/type-0 cells no longer shown as buckets) alters existing M2 visuals for gated levels | Expected correction; document counts; verify preview states still non-playable and toasts/slot pill unchanged; screenshots reviewed. |
| main.js shared branches affect legacy-dev | Keep legacy `SandSimulation` path untouched; explicit `?mode=legacy-dev` test + legacy suites; no edits to `levels.js`. |
| Frame-rate / float nondeterminism | Fixed-tick accumulator inside sim; deterministic iteration and tie-breaks; tests drive ticks; snapshot hashing. |
| Classification or gate drift | Sim never reclassifies: consumes `capability` tier/hasExplicitSuctionRows + config default; guard tests assert 86/1,592/62, 9, 77 and preview invariants after each milestone. |
| Unknown mechanics leaking as verified | Inferred/Unknown parameters isolated in named config/adapter values with explicit labels; zero-suction off by default; provisional tests not claimed; L16 FTUE gate never assumed. |
| Phase 3 economy leakage | `+` stays blocked; no reward/heart/revive/booster change; decision D2 fences legacy authored win/lose placeholders. |
| Save/progression regression | No edits to `saveSystem.js` / `progression.js` / `heartsSystem.js`; v3 round-trip tests untouched. |
| Restart/lifecycle leaks (stale belt views, duplicated prefilled views) | `loadLevel` clears `cartViews`, `departingTrolleys`, staging; authored prefill comes from `sim.belt` only; add restart snapshot equality test. |
| `main.js` uses `sim.isAuthored` for slot pill / `+` / renderer switching | Introduce `sim.beltCapacity == null` check for pill; keep `isAuthored` branch for board renderer; verify both states in e2e. |

---

## 8. Rollback Strategy

1. **Checkpoint first**: Phase 1 work is uncommitted; on approval, create checkpoint commit/branch (e.g. `m4-phase2` from current state) before M1.
2. **Milestone commits**: one commit per milestone; all new logic lives in new modules until M6, so M0–M5 are non-observable in the app and revert trivially by deleting/ignoring the new modules and additive descriptor fields.
3. **M6 single switch**: main.js wiring is the only activation point. Keep the authored factory choice in one function with a local feature constant (e.g. `AUTHORED_SIM_ENABLED = true`) or config gate so setting it false restores the pre-Phase-2 preview path (`new SandSimulation(full)` → `authored-preview`) without touching data, save or legacy code. If validation fails at boot for an eligible level, fall back to `authored-preview` (loud console error), never to procedural/legacy.
4. **No data/save migration**: dataset and save key untouched, so rollback requires no data repair; existing v3 saves keep working in both directions.
5. **Kill criteria**: if any milestone exposes a contradiction in verified rules (e.g. capacity grouping must include type-2 cells) stop and re-review M4 spec before proceeding; do not patch around with invented rules.

---

## 9. Level Validation Strategy

- **Static (constructor + offline matrix script)**:
  - Tier/gate: allowed to run gameplay only if `capability.tier === 'playable'` AND (`hasExplicitSuctionRows` OR `allowZeroSuctionDefault === true`). Everything else → `authored-preview`.
  - Data integrity: 32×32 `customGrid` of 1,024 valid `cN`; `cellData.length === w*h`; no malformed cells; only types 0/1/2 for playable (special ≥30 → preview); every `chunks` colour has ≥1 type-1 bucket; all bucket values in palette range; capacity sums equal grain totals; prefilled belt entries valid (slot integer in range, unclaimed, colour present) else skipped per native log rules.
  - `validateAuthoredSimulationInput(fullDescriptor)` returns `{ok, reason}`; failure → preview-only with explicit `previewReason` (no partial play).
- **Dynamic (tests + debug asserts)**: invariants per step (§6); eligibility determinism; bucket coordinates fixed; belt occupancy; conservation; win/lose transitions only in correct state.
- **Matrix script** (Node, read-only) run in M2/M4/M7: over all 1,740 descriptors reports tier/gate, bucket/blocker/empty counts, capacity coverage, initial eligible count, structural BFS drain, and (for playable) end-to-end run result; expected summary 86 playable (9 default-eligible end-to-end; 77 gated, test-only experimental run), 1,592/62 preview.
- **Gated-level integrity**: verify preview rendering uses real bucket extraction (no coloured blocker/empty shown as bucket) while remaining non-playable.
- **No reclassification**: validation must not modify `capability` or promote levels.

---

## 10. Phase 2 Acceptance Criteria (overall)

1. All Phase 2 mandatory ATs (`AT-ELIG-01..04`, `AT-BELT-01..04`, `AT-CAP-01..03`, `AT-SAND-01..04`, `AT-FAIL-01..02`, `AT-WIN-01` sim part, `AT-REG-01`) pass in `npm test`.
2. Existing 70 tests (including all Phase 1 tests unchanged) pass; `npm run build` succeeds.
3. Independent classification recomputation still yields **86 playable / 1,592 partially_supported / 62 unsupported**, default-eligible **9** `[1,2,3,4,9,13,251,860,1651]`, zero-suction **77** preview-only by default; no classification or exemption change.
4. All 9 default-eligible levels execute end-to-end deterministically to `won` in automated tests; all 86 structurally pass BFS/capacity/collection invariants (77 only under explicit test-only gate override, production gate closed).
5. No instant full-belt fail; debounced jam + delay verified; no provisional/unknown predicate implemented as fact.
6. `src/game/sandSim.js`, `levels.js`, `saveSystem.js`, `progression.js`, `heartsSystem.js`, data files and Phase 1 test file are unchanged; v3 save and legacy-dev suites pass.
7. No Phase 3 (revive/boosters/rewards/hearts) and no Phase 4 (renderer/trolley) work; no UI redesign.
8. Determinism: identical input script → identical snapshot/drain events; fresh instance per restart; no timers/listeners/random/clock in sim.
9. Gated levels (1,592 + 62 + 77) remain `authored-preview` with `?/?` slot pill, blocked `+`, and safe toast; no partial gameplay.
10. Required code changes restricted to Section 4 table; every Inferred/Unknown parameter labelled; unresolved unknowns documented.

---

## 11. Decisions Requested Before Implementation

- **D1 — Module boundary**: approve new `authoredBoard.js` + `authoredSandSim.js` with `sandSim.js` untouched (recommended), instead of extending `sandSim.js`.
- **D2 — Win/lose UI boundary**: for authored playable levels in Phase 2, do we (a) wire the existing `VictoryScreen`/`LevelFailedScreen` with legacy placeholder economy (hardcoded 50-coin reward, heart loss, "Add +2 slots" button) while suppressing authored-specific unverified actions, or (b) stop at simulation state transitions with the existing screens only after Phase 3 economy is ready? Recommend (a) with suppression of legacy "Add +2 slots for 100 coins" and no new authored claims, or explicitly defer screen wiring to Phase 3.
- **D3 — Inferred parameters**: approve adding evidence-tagged Inferred/Experimental entries (belt travel speed, collection horizontal geometry) to `AUTHORED_RUNTIME_CONFIG` (additive; existing entries/statuses/tests unchanged), or keep them as named constants inside `authoredSandSim.js` with the same labels.
- **D4 — Capacity convention**: accept row-major spawn order with remainder to the last type-1 bucket of each colour (labelled Inferred), and type-2/type-0 colour values ignored for capacity (labelled Inferred, runtime-supported for blockers).
- **D5 — Zero-suction testing**: keep the 77 gated in production; tests may exercise them only via an explicit `allowZeroSuctionDefault: true` constructor/diagnostic override (mirrors `assessLevelCapability` option). Confirm.
- **D6 — Checkpoint commit**: confirm creating a checkpoint commit/branch of the current uncommitted Phase 1 work before M1.

**Not proceeding until explicit approval of the plan (and D1–D6).**
