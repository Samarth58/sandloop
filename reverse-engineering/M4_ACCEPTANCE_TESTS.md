# Sand Loop — M4 Executable Acceptance Tests

Tests are strictly divided into **Mandatory (Verified-Core)** and **Provisional (Evidence-Gated / Blocked)**. No provisional test may be treated as a verified original-parity requirement until the underlying unknown is resolved.

---

## Part I — Mandatory Tests (Verified-Core)

### 1. Campaign Loading & Capability Assessment (`AT-CAMP`)
- **`AT-CAMP-01` (Campaign load & 3-tier capability classification)**
  - **Setup**: Boot in default `authored` mode with `control-20261117.json`.
  - **Action**: Call `assessLevelCapability` on:
    1. A verified-core `playable` level (`L1`),
    2. A zero-suction `playable` level (`L16`),
    3. `partially_supported` levels (`L5`, `L14`, `L181` multiBucket, `L241` laser, `L401` jellyBucket), and
    4. An `unsupported` orphan-colour level (`L29`, `L92`), plus all `1,740` campaign positions.
  - **Expected Result**: `L1` is `'playable'` (`gameplayEligible: true, previewOnly: false`); `L16` is `'playable'` (`requiresExperimentalSuctionDefault: true, gameplayEligible: false, previewOnly: true`); `L5/L14/L181/L241/L401` are `'partially_supported'` (`previewOnly: true`); `L29/L92` are `'unsupported'` (`previewOnly: true`); exhaustive counts across all `1,740` levels sum to `86 + 1,592 + 62 = 1,740`.
  - **Evidence Classification**: **Configuration verified** (`control-20261117.json` schema & M2 integration).

### 2. Eligibility & Tier Settling (`AT-ELIG`)
- **`AT-ELIG-01` (Initial 4-dir BFS)**
  - **Setup**: Load authored L14 (`5×4` board, `type-2` blocker at `(col3, row0)`).
  - **Action**: Inspect initial `computeBoardEligibility()`.
  - **Expected Result**: `(col1, row0)`, `(col5, row0)`, `(col2, row1)`, `(col4, row1)` have `eligible === true`; `(col3, row2)` and all buried buckets have `eligible === false`.
  - **Evidence Classification**: **Native verified & Runtime verified** (`CheckMoveIJob::LoadResult` + L14 `runtime/15`).
- **`AT-ELIG-02` (Blocked tap rejection)**
  - **Setup**: Load authored L14.
  - **Action**: Call `sendBucketToBelt` on inverted bucket `(col3, row2)`.
  - **Expected Result**: Returns `false`, belt occupied count remains unchanged, and stuck feedback event is emitted.
  - **Evidence Classification**: **Native verified & Runtime verified** (`BasketElement::OnPointerClick` + L14 `runtime/19`).
- **`AT-ELIG-03` (In-place flip, no row slide)**
  - **Setup**: Load authored L14 with free belt slot.
  - **Action**: Send `(col1, row0)` to belt.
  - **Expected Result**: `(col1, row1)` remains at `y === 1` (does not slide to `y === 0`) and flips to `eligible === true`.
  - **Evidence Classification**: **Native verified & Runtime verified** (`CheckMoveIJob` + L14 `runtime/16..18`).
- **`AT-ELIG-04` (Lateral cascade around blocker)**
  - **Setup**: Load authored L14.
  - **Action**: Clear adjacent column cells to open a 4-connected path from `(col3, row2)` around `(col3, row0)` to `y === 0`.
  - **Expected Result**: `(col3, row2)` flips to `eligible === true` in place.
  - **Evidence Classification**: **Native verified & Runtime verified** (`CheckMoveIJob` 4-dir BFS + L14 `runtime/20..22`).

### 3. Conveyor Belt & Spacing (`AT-BELT`)
- **`AT-BELT-01` (Default 5 slots)**
  - **Setup**: Load any `playable` authored level (e.g. L14).
  - **Action**: Inspect `sim.beltCapacity` and `getSpacingForSlotCount(5)`.
  - **Expected Result**: `beltCapacity === 5` and spacing `=== 0.9`.
  - **Evidence Classification**: **Native verified & Runtime verified & Configuration verified**.
- **`AT-BELT-02` (Loop wrap)**
  - **Setup**: Seat 1 bucket on the 5-slot belt.
  - **Action**: Step simulation through a full belt revolution.
  - **Expected Result**: Bucket position wraps continuously from right end to left start without leaving valid slot bounds.
  - **Evidence Classification**: **Runtime verified** (L14 loop wrap).
- **`AT-BELT-03` (Pre-filled `beltBucketData`)**
  - **Setup**: Load authored L16 (which has `beltBucketData` slots `0..3`, colours `[2, 1, 1, 1]`).
  - **Action**: Inspect initial belt slots; also test invalid slot index `>= beltCapacity` or duplicate slot.
  - **Expected Result**: Valid slots `0..3` are seated at init; out-of-range or duplicate slots are skipped.
  - **Evidence Classification**: **Native verified & Configuration verified** (`MazeController::CollectEligibleBeltBuckets`).
- **`AT-BELT-04` (Spacing lookup table)**
  - **Setup**: Import `runtimeConfig.js` spacing helper.
  - **Action**: Query `getSpacingForSlotCount(n)` for `n ∈ {3, 4, 5, 6, 7, 8}`.
  - **Expected Result**: Returns `{ 3: 1.0, 4: 1.0, 5: 0.9, 6: 0.75, 7: 0.64, 8: 0.64 }`.
  - **Evidence Classification**: **Configuration verified** (`data.unity3d` `Belt V1`/`Belt V3`).

### 4. Bucket Capacity & Fill Percentage (`AT-CAP`)
- **`AT-CAP-01` (Per-colour capacity + remainder)**
  - **Setup**: Load authored L14 (`orange` has `549` grains, `7` `type=1` buckets).
  - **Action**: Spawn all 7 orange buckets via `SpawnFromCellData` semantics.
  - **Expected Result**: First 6 buckets receive `capacity = 78` (`floor(549/7)`), 7th bucket receives `capacity = 81` (`78 + 3`), and sum equals `549`.
  - **Evidence Classification**: **Native verified** (`BasketElement::SpawnFromCellData` `0x042378d0`).
- **`AT-CAP-02` (Fill % truncation)**
  - **Setup**: Bucket with `capacity = 78`.
  - **Action**: Collect `77` grains, then `78` grains.
  - **Expected Result**: Displays `98%` (`floor(77/78 * 100)`) at 77, and `100%` at 78.
  - **Evidence Classification**: **Native verified** (`BasketElement::AddCount` `0x04234048`, `SlotOnElement::BasketValueFillChange` `0x0422f600`).
- **`AT-CAP-03` (Exit on capacity)**
  - **Setup**: Seated belt bucket with `collected === capacity - 1`.
  - **Action**: Collect 1 more matching grain.
  - **Expected Result**: `collected === capacity`, bucket exits belt, and its slot becomes free.
  - **Evidence Classification**: **Native verified & Runtime verified**.

### 5. Sand Collection & Diagonal Cascading (`AT-SAND`)
- **`AT-SAND-01` (Untouched stability)**
  - **Setup**: Load authored L14 with `0` buckets on belt.
  - **Action**: Step simulation 60 ticks.
  - **Expected Result**: All `1,024` grains remain at their initial `(x, y)` coordinates.
  - **Evidence Classification**: **Runtime verified** (L14 baseline).
- **`AT-SAND-02` (Bottom-edge only collection)**
  - **Setup**: Grid with red sand only in top rows (`y < 16`) and non-red sand filling bottom rows, with explicit `suctionRowCount = 1` (from L1–L5 verified level data, not `suctionRowCount = 0` experimental default); seated red bucket on belt.
  - **Action**: Step simulation 30 ticks.
  - **Expected Result**: Red bucket `collected === 0` while non-red sand blocks the bottom edge.
  - **Evidence Classification**: **Native verified & Runtime verified & Configuration verified** (`LoadColorCollectionDataIJob`, L14, L1–L5 `suctionRowCount`).
- **`AT-SAND-03` (Diagonal slump)**
  - **Setup**: Full `32×32` grid; drain bottom-center grains.
  - **Action**: Step gravity/settle ticks.
  - **Expected Result**: Upper grains settle straight and diagonally into voided cells.
  - **Evidence Classification**: **Runtime verified** (L14 `runtime/22..28`).
- **`AT-SAND-04` (Grain conservation)**
  - **Setup**: Any `playable` authored level.
  - **Action**: Run partial collection + exit sequence.
  - **Expected Result**: `remainingGrains + totalCollectedGrains === 1024` at every step.
  - **Evidence Classification**: **Configuration verified & Native verified**.

### 6. Jam / Failure Detection (`AT-FAIL`)
- **`AT-FAIL-01` (No instant full-belt fail)**
  - **Setup**: Fill all `5/5` belt slots where at least 1 seated bucket matches bottom-edge sand.
  - **Action**: Step simulation 10 ticks.
  - **Expected Result**: Simulation remains in `playing` state (does not fail).
  - **Evidence Classification**: **Runtime verified & Native verified** (E3 `runtime/23..28`, `CheckLoseGame`).
- **`AT-FAIL-02` (Debounced jam fail)**
  - **Setup**: Fill all `5/5` belt slots with non-matching buckets, no active drain, no board sequence running.
  - **Action**: Step through `>= 4` check ticks + lose delay (`600ms` SecondChance / `1500ms` standard).
  - **Expected Result**: Transitions to fail state only after debounce + delay elapse.
  - **Evidence Classification**: **Native verified** (`CheckLoseGame` `0x042422e8`, `GetLoseDelaySeconds` `0x04242550`).

### 7. Revive, Boosters, Hearts, Win & Regression (`AT-REV`, `AT-BST`, `AT-HRT`, `AT-WIN`, `AT-REG`)
- **`AT-REV-01` (Cost ladder)**
  - **Setup**: `ReviveCostService` initialized with `baseCost=900, stepCost=1000, maxCost=2900`.
  - **Action**: Compute cost for `paidRevivesUsed = 0, 1, 2, 3`.
  - **Expected Result**: Returns `900, 1900, 2900, 2900`.
  - **Evidence Classification**: **Native verified & Configuration verified** (`0x043d5cec`, `GameEconomyConfig`).
- **`AT-REV-02` (Restart heart deduction)**
  - **Setup**: Trigger fail modal with `hearts = 5`.
  - **Action**: Choose Restart.
  - **Expected Result**: `hearts` decrements to `4` and level resets.
  - **Evidence Classification**: **Runtime verified** (L12/L16 retry popup `-1 heart`).
- **`AT-BST-01` (Clear booster)**
  - **Setup**: Seated belt bucket at `0%`, Clear stock `= 2`.
  - **Action**: Activate Clear and tap the belt bucket (and separately test cancelling via X).
  - **Expected Result**: On apply, matching picture sand is credited/drained, bucket fills & exits, stock becomes `1`. On cancel, stock stays `2`.
  - **Evidence Classification**: **Runtime verified** (L14 `runtime/29..32`).
- **`AT-BST-02` (AddSlot gate & cost)**
  - **Setup**: Deterministic test fixture at level `>= 16` with `coins = 5000` (sufficient for repeated `900`-coin purchases), `beltCapacity = 5`, and an explicit caller-supplied `maxConveyorSlotCount = 7` (testing the gate mechanism without asserting `7` as verified config).
  - **Action**: Purchase AddSlot until `beltCapacity === maxConveyorSlotCount`, then attempt one more.
  - **Expected Result**: Deducts `900` coins per add, updates spacing via `getSpacingForSlotCount`, and refuses when `beltCapacity >= maxConveyorSlotCount`.
  - **Evidence Classification**: **Native verified & Configuration verified** (`AddSlotBoosterService::get_CanAddSlot`, `GameEconomyConfig`).
- **`AT-HRT-01` (Hearts config & regen)**
  - **Setup**: Save with `hearts = 4`, `lastHeartAt = t0`.
  - **Action**: Advance clock by `30 * 60 * 1000` ms (`syncHeartsRegen`).
  - **Expected Result**: `hearts` regenerates to `5`; coin refill costs `900`.
  - **Evidence Classification**: **Runtime verified & Configuration verified**.
- **`AT-WIN-01` (Win & difficulty coin rewards)**
  - **Setup**: `playable` authored levels with `levelDifficulty = 0` (Normal), `1` (Hard), `2` (SuperHard).
  - **Action**: Drain all `1,024` grains.
  - **Expected Result**: State transitions to `won`; awards `25`, `50`, or `75` coins respectively.
  - **Evidence Classification**: **Configuration verified & Runtime verified**.
- **`AT-REG-01` (Save v3 & legacy-dev preservation)**
  - **Setup**: Legacy v2 save and `?mode=legacy-dev` URL.
  - **Action**: Run existing `tests/*.test.js` suite (`saveSystem`, `progression`, `heartsAndQuality`, `authoredIntegration`).
  - **Expected Result**: v2 -> v3 migration preserves coins, hearts, sound, campaign index & GUID; `?mode=legacy-dev` remains functional.
  - **Evidence Classification**: **Configuration verified** (existing M2 test suite).

---

## Part II — Provisional Tests (Evidence-Gated / Blocked)

These tests depend on **Inferred** or **Unknown** parameters and must **not** gate M4 core sign-off until resolved:
- **`AT-PROV-BELT-01` (Exact `maxSlotCount` = 7 vs 8)**: Blocked on device `AddSlot` spam at L16+ (**Inferred** `7`).
- **`AT-PROV-SAND-01` (Exact `pixelCollectRange = 6` unit & `suctionRowCount = 0` default)**: Blocked on device/native isolation of `6` grid cells vs `1.5` chunks (**Inferred / Unknown**).
- **`AT-PROV-FAIL-01` (`checkRowCount` stranded-sand fail)**: Blocked on resolving the 3 indirect delegates in `CheckLoseGame` (`0x4242450..0x42424bc`, **Unknown**).
- **`AT-PROV-REV-01` (Post-revive board/belt state on device)**: `ClearReviveDelivery` is **Native verified**, but post-revive visual/board state is **Unknown** on device.
- **`AT-PROV-BST-01` / `AT-PROV-BST-02` (Magnet & Shuffle behaviour)**: Blocked on device play with non-zero Magnet/Shuffle stock (**Inferred**).
- **`AT-PROV-MECH-01` (`type >= 30` mechanics & 62 orphan-colour levels)**: Blocked on per-feature decompilation / device play (**Unknown**).
