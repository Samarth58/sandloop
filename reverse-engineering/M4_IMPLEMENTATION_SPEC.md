# Sand Loop — M4 Implementation Specification (Consolidated M1–M3 Evidence)

This document consolidates M1 (level data), M2 (authored campaign integration), M3 runtime experiments (v1.20.0), M3 native IL2CPP decompilation (`libil2cpp.so` + `global-metadata.dat` v39 + `lib_burst_generated.so`), and M3 configuration recovery (`base.apk` `data.unity3d`).

**Evidence classifications** (inferred or unknown findings are never promoted to verified):
- **Runtime verified**: Directly observed in controlled v1.20.0 device experiments (`reverse-engineering/m3/runtime/`).
- **Native verified**: Directly observed in ARM64 instructions / metadata / Burst symbols (`reverse-engineering/m3/native/`).
- **Configuration verified**: Directly read from serialized v1.20.0 `base.apk` assets / `data.unity3d` / `control-20261117.json` (`reverse-engineering/m3/configuration/`).
- **Inferred**: Deduced from surrounding fields, callers, or partial observations; requires explicit verification or gating.
- **Unknown**: Not recovered from static assets, native code, or runtime observations.

---

## 1. Board Bucket Eligibility & Tier Settling

1. **Behaviour**:
   - A board bucket (`BasketElement` on `GridCell`) is eligible to be sent to the conveyor belt iff `!IsBlock` (`_blockers.Count == 0`), `!IsBucketMechanicLocked`, and `status == 0`.
   - `CheckMoveIJob` / `MultiCheckMoveIJob` computes eligibility via a **4-directional BFS** (`directions = 4`) through walkable/empty cells (`type == 0`), succeeding when reaching the top exit row `y == 0` (`currentNodeIndex < gridWidth`).
   - When an eligible bucket is sent, its cell becomes empty/walkable; buried buckets do **not** slide up rows—instead, newly reachable buckets flip upright **in place** ("tier settle") when 4-directional BFS finds a path (including lateral paths around `type-2` blockers) to `y == 0`.
   - If `status == 1`, tapping plays stuck audio + haptics + `PlayStuckAnim(true)` without sending.
2. **Evidence source**:
   - Native: `BaseElementInSlot::get_IsBlock` (`0x0421e874`), `BasketElement::OnPointerClick` (`0x042346cc`), `CheckMoveIJob::LoadResult` (`0x04216560`), `MultiCheckMoveIJob` (`lib_burst_generated.so` `0x0003639c..0x00036c00`).
   - Runtime: L14 (`runtime/15..22`), upright vs inverted taps and in-place flip + cascade around `(col3, row0)` blocker.
3. **Confidence classification**: **Native verified & Runtime verified** (4-dir BFS to `y == 0`, in-place orientation flip, lateral cascade around blockers).
4. **Exact recovered configuration**: `gridSize` (`4×4..8×8`) and `cellData` (`type=0` empty, `type=1` standard bucket, `type=2` solid blocker, `type>=30` mechanic types) per level in `control-20261117.json` (**Configuration verified**). Note: `EligibleFromRow` belongs to `CoreStreak.ShovelDig.ShovelSelection`, not board buckets (**Native verified**).
5. **Remaining unknowns**:
   - Per-mechanic (`type >= 30`, e.g. elevator, treadmill, cloth, lid, jelly, shell, pufferfish, coral, laser, windmill, pillar, brick, box, multi, ice, pin, chain) `nodeMap` walkability and `IBucketMechanicLock` unlock rules (**Unknown**).
   - Semantics of `cell.direction` (`0..3`) — confirmed not to encode eligibility (**Runtime verified & Configuration verified**), exact facing/visual semantics **Unknown**.
6. **Implementation requirements**:
   - Implement 4-directional BFS from each bucket cell to `y == 0` over walkable (`type == 0`) cells.
   - Keep buckets in their authored `(x, y)` grid coordinates when other buckets depart; recompute BFS eligibility after every departure and update upright vs inverted state in place.
   - Reject taps on blocked (`!eligible`) buckets with stuck feedback and no belt consumption.
7. **Acceptance tests**: `AT-ELIG-01` through `AT-ELIG-04` (Mandatory).

---

## 2. Conveyor Belt (5-Slot Default, Spacing, Entry & Loop)

1. **Behaviour**:
   - Default conveyor spawns `5` slots (`0/5`).
   - Tapped bucket hops into a free seat on the conveyor loop; runtime L14 observed first bucket seating at centre seat (seat 3 of 5) and travelling continuously in a loop (exiting right, re-entering left).
   - Authored pre-filled belt buckets (`beltBucketData`) are validated (`0 <= slot < beltSlotCount`, `!IsBeltSlotClaimed`, valid level colour) and seated at level load.
   - `AddSlot` adds `+1` slot mid-level while `totalSlots < maxCount`, compressing slot spacing via `SpacingFor(slotCount)`.
2. **Evidence source**:
   - Native: `ConveyorManager::.ctor` (`0x0467397c`, `[x19+0x98]=5`), `SlotsController::get_BeltSlotCount` (`0x04257f4c`), `MazeController::CollectEligibleBeltBuckets` (`0x044d5fa8`), `WarpedPathConveyorBelt::SpacingFor` (`0x04564cf0`), `AddSlotBoosterService::get_CanAddSlot` (`0x0447d1e0`), `ConveyorManager::ReportSlotStateToService` (`0x04671410`).
   - Config: `data.unity3d` `Belt V1` (`pid=923`) & `Belt V3` (`pid=922`).
   - Runtime: L12/L13/L14 (`0/5` belt, loop wrap-around).
3. **Confidence classification**:
   - Default `5` slots: **Native verified & Runtime verified**.
   - `m_SpacingBetweenSlots` (`3..8`): **Configuration verified**.
   - Pre-fill validation & `total < maxCount` gate: **Native verified**.
   - `maxSlotCount = 7` (from `ConveyorManager` raw `pid=895 +0x84`): **Inferred** (`m_SpacingBetweenSlots` defines up to `8`).
   - `defaultSpacing` fallback (`[_beltConfig+0x40]`): **Unknown**.
4. **Exact recovered configuration**:
   - `slotInitSpawn = 5` (**Native verified & Runtime verified**)
   - `m_SpacingBetweenSlots = { 3: 1.0, 4: 1.0, 5: 0.9, 6: 0.75, 7: 0.64, 8: 0.64 }` (**Configuration verified**)
   - `AddSlotBoosterConfig`: `enabled = true`, `unlockLevelWhenInBoosterRow = 16`, `coinBoosterAddSlotCost = 900` (**Configuration verified & Native verified**)
5. **Remaining unknowns**: Authoritative `maxSlotCount` (`7` vs `8`, **Inferred**), `defaultSpacing` fallback scalar (**Unknown**), compression animation duration (**Unknown**), exact belt travel speed (**Unknown**).
6. **Implementation requirements**:
   - Parameterize `conveyorSlotCount = 5`, `spacingBySlotCount`, and `maxConveyorSlotCount` (gated/tagged as **Inferred** in `runtimeConfig.js`).
   - Seat sent buckets onto the conveyor loop, support wrap-around, render fill `%` under each seated bucket, and support `beltBucketData` at load (e.g., L16).
   - Use conveyor-belt and bucket rendering only; remove all train, trolley, and railway gameplay/visuals.
7. **Acceptance tests**: `AT-BELT-01` through `AT-BELT-04` (Mandatory).

---

## 3. Bucket-Specific Capacity & Fill Percentage

1. **Behaviour**:
   - Each `colorCollection` group computes `baseCapacityPerBucket = floor(totalColorGrains / bucketCount)` and `remainder = totalColorGrains % bucketCount`.
   - In `BasketElement::SpawnFromCellData`, each spawned bucket decrements `remainingBuckets`; the last spawned bucket (`remainingBuckets <= 0`) receives `baseCapacityPerBucket + remainder`.
   - On grain collection (`BasketElement::OnCollected` -> `AddCount`), `collectedCount = min(collectedCount + count, capacitySize)`, `targetFillRatio = (float)collectedCount / (float)capacitySize`.
   - Display percentage (`SlotOnElement::BasketValueFillChange`) is `min((int)(fill * 100.0f), 100)` (truncated toward zero).
   - When `collectedCount >= capacitySize`, `OnReachedCapacity()` fires and the bucket exits the belt.
2. **Evidence source**:
   - Native: `BasketElement::SpawnFromCellData` (`0x042378d0`), `BasketElement::AddCount` (`0x04234048`), `BasketElement::LoadFill` (`0x042321dc`), `SlotOnElement::BasketValueFillChange` (`0x0422f600`).
   - Runtime: L14 (`runtime/22..28`), fill % increments and exit at 100%.
3. **Confidence classification**: **Native verified & Runtime verified** (capacity formula, remainder on last bucket, fill ratio, percentage truncation, exit at capacity).
4. **Exact recovered configuration**: Derived per level & colour from `totalColorGrains` (`1,024` total across `32×32` chunks) and `bucketCount` (`cellData`) (**Configuration verified**).
5. **Remaining unknowns**: Capacity modifiers for special multi-layer/jumbo buckets (`type >= 110`, `JumboBucketConfig.mergeCount = 3` at L151+, **Unknown**).
6. **Implementation requirements**:
   - Replace global `bucketCapacity` for authored levels with per-colour `baseCapacityPerBucket` + `remainder` on the last bucket of that colour.
   - Track `collectedCount` / `capacitySize` per bucket, compute `fillRatio`, format `Math.min(Math.floor(fill * 100), 100)`, and trigger exit on reaching capacity.
7. **Acceptance tests**: `AT-CAP-01` through `AT-CAP-03` (Mandatory).

---

## 4. Sand Collection, Bottom-Edge Suction & Diagonal Cascading

1. **Behaviour**:
   - Every authored level has a `32×32` sand grid (`1,024` grains). Untouched grids do not slump.
   - Collection occurs **only at the bottom edge** of the picture as matching-colour belt buckets pass underneath (`LoadColorCollectionDataIJob::CollectBasket`, `maxCollectY`, 2-queue BFS over matching-colour 4-neighbors).
   - Removing bottom grains causes sand above to settle downward and diagonally (`straightMoveStep`, `diagonallyMoveStep`), shearing the picture.
   - `SandCollector::RunCollectPullCadence(pulls, suctionRows)` schedules collection jobs and `PictureController.SweepOnce`.
2. **Evidence source**:
   - Native: `SandCollector::CollectedColorStart` (`0x04241f2c`), `RunCollectPullCadence` (`0x0424564c`), `LoadColorCollectionDataIJob::CollectBasket` (`0x04218870`), `CheckAndEnqueueNeighbor` (`0x04218d4c`), `PixelCollectCheck` (`TypeDef[802]`).
   - Config: `GameCoreConfig` & `LevelDesignConfig` (`pixelCollectRange=6`, `pixelSearchRange=6`, `adjust*=0`), level JSON (`suctionRowCount`, `checkRowCount`, `straightMoveStep`, `diagonallyMoveStep`).
   - Runtime: L14 (`runtime/22..28`), bottom-only collection and diagonal slump.
3. **Confidence classification**:
   - Bottom-edge collection, 2-queue BFS, diagonal/straight slump: **Native verified & Runtime verified**.
   - `pixelCollectRange = 6`, `pixelSearchRange = 6`, `adjust* = 0`: **Configuration verified**.
   - Exact unit of `pixelCollectRange = 6` (grid rows vs texture pixels = 1.5 grains) and `suctionRowCount == 0` default (`6` vs `1`): **Inferred / Unknown**.
4. **Exact recovered configuration**:
   - `pixelCollectRange = 6`, `pixelSearchRange = 6`, `adjustPixelCollectRange = 0`, `adjustPixelSearchRange = 0` (**Configuration verified**).
   - Per-level overrides: `suctionRowCount`, `checkRowCount`, `straightMoveStep` (4/1/5), `diagonallyMoveStep` (3/1) (**Configuration verified**).
5. **Remaining unknowns**: Exact `suctionRowCount == 0` default mapping (`6` vs `1`, **Inferred**), exact unit of `6` (**Unknown**), orphan-colour handling (`62` levels in `control-20261117.json` where `chunk_colors - bucket_colors` is non-empty, all `62` overlapping with special cells/flags/mechanics, **Unknown**).
6. **Implementation requirements**:
   - Constrain collection to bottom-edge / suction rows for seated, matching-colour belt buckets with remaining capacity. When `level.suctionRowCount > 0`, use `level.suctionRowCount` (**Configuration verified**); when `level.suctionRowCount === 0` (`77` of `86` `playable` levels), keep `experimentalSuctionRowsWhenZero` explicitly tagged **Inferred / Experimental** behind `experimentalAllowZeroSuctionDefault: false` (disabled by default) in `runtimeConfig.js` rather than claiming it as verified original behaviour.
   - Implement straight + diagonal gravity settling when bottom grains are drained, respecting `straightMoveStep` / `diagonallyMoveStep`.
7. **Acceptance tests**: `AT-SAND-01`, `AT-SAND-02`, `AT-SAND-03`, `AT-SAND-04` (Mandatory) and `AT-PROV-SAND-01` (Provisional).

---

## 5. Jam / Failure Detection

1. **Behaviour**:
   - Reaching a full belt (`_occupiedSlotCount >= _slots.Count`, e.g. `5/5`) does **not** immediately fail while buckets can still collect.
   - `SandCollector::CheckLoseGame` (`0x042422e8`) guards on:
     1. `_delayCheckLoseTimer <= 0`
     2. `!IsBoardSequenceRunning`, `!HasUnlockingShellBucket`, `!HasPendingShellUnlock`
     3. **`_loseCheckFrames >= 4`** (4-frame debounce)
     4. `!Picture.isComplete` and `!_isLose`
     5. 5 sequential stall resolvers (`TryResolveCircularShellLock`, `TryResolveMultiBucketSoftLock`, `TryResolveJellyBucketStall`, `TryResolveCoralStall`, `TryResolveLidBucketStall`) all returning `false`
     6. 3 indirect fail-predicate delegates and `!isEndGame`.
   - `BeginJamLose()` (`0x04242cd4`) stops all belt slots, disables hold-speed, triggers camera shake (`0.6f`), and calls `LoseAfterDelay` (`0.6s` if SecondChance enabled, else `1.5s`).
2. **Evidence source**:
   - Native: `SlotsController::CheckIsFullSlot` (`0x04252b3c`), `SandCollector::CheckLoseGame` (`0x042422e8`), `GetLoseDelaySeconds` (`0x04242550`), `BeginJamLose` (`0x04242cd4`).
   - Runtime: E3 (`runtime/23..28`, `5/5` full belt did not instant-fail while collecting), fail modal (`runtime/50..53`).
3. **Confidence classification**:
   - No instant full-belt fail: **Runtime verified & Native verified**.
   - 4-frame debounce, 5 stall resolvers, `0.6s`/`1.5s` delay: **Native verified**.
   - Exact boolean inside the 3 indirect delegates (`checkRowCount` stranded-sand role): **Unknown**.
4. **Exact recovered configuration**: `_loseCheckFrames >= 4`, `GetLoseDelaySeconds = 0.6f` (SecondChance) / `1.5f` (standard) (**Native verified**).
5. **Remaining unknowns**: Exact boolean inside the 3 indirect fail-predicate delegates (`0x4242450..0x42424bc`) and `checkRowCount` semantics (**Unknown**).
6. **Implementation requirements**:
   - Never fail immediately when `belt.length === beltSlotCount`.
   - Trigger jam/fail only when belt is full, no seated bucket can collect, no drain/sequence is active, and condition persists for `4` check ticks + delay (`600ms` / `1500ms`).
7. **Acceptance tests**: `AT-FAIL-01`, `AT-FAIL-02` (Mandatory) and `AT-PROV-FAIL-01` (Provisional).

---

## 6. Revive Architecture

1. **Behaviour**:
   - On jam/fail, `SecondChanceScreen` / fail modal offers Continue (coins or rewarded ad where gated) and Restart/Quit (`-1` heart).
   - `FailScreenBootstrap::CreateReviveDelivery` (`0x043d5078`) selects `SandBankReviveDelivery` if `sandBank.Enabled` (`false` in shipped snapshot), else `ClearReviveDelivery`.
   - `ClearReviveDelivery` resolves `ReviveBucketCount = Math.Clamp(config.reviveBucketCount, 1, 4)` target buckets (`SandCollector::ResolveReviveTargets`, `CollectReviveBuckets`, `RunReviveDrainCycles`) and drains matching sand.
   - Paid revive increments `paidRevivesUsed` and persists `min(baseCost + stepCost * paidRevivesUsed, maxCost)`.
2. **Evidence source**:
   - Native: `FailScreenBootstrap::CreateReviveDelivery` (`0x043d5078`), `ReviveCostService::get_ReviveBucketCount` (`0x043d34f8`), `PersistCurrentCost` (`0x043d5cec`), `SandCollector::ResolveReviveTargets` (`0x042435bc`).
   - Config: `GameEconomyConfig` (`coinReviveCost=900`, `coinLoseStreak=1000`, `coinLoseStreakMax=2900`, `reviveBucketCount=1`).
   - Runtime: `runtime/50..53` (fail modal, hold-to-peek, outside-tap non-dismissal, `1900` coin cost displayed).
3. **Confidence classification**:
   - Cost formula, config constants, `[1, 4]` clamp, delivery arm selection: **Native verified & Configuration verified**.
   - Fail modal UI, hold-to-peek, outside-tap non-dismissal, `1900` displayed: **Runtime verified**.
   - Why L16 first fail showed `1900` (`paidRevivesUsed = 1` vs remote VoodooTune override) and exact post-revive board state on device: **Inferred / Unknown**.
4. **Exact recovered configuration**: `baseCost = 900`, `stepCost = 1000`, `maxCost = 2900`, `reviveBucketCount = 1` (**Configuration verified**).
5. **Remaining unknowns**: Remote VoodooTune `ConfigPlayerPrefsConfigPlayerPrefs` override precedence (**Unknown**); post-revive device state (**Unknown**).
6. **Implementation requirements**:
   - Implement `ClearReviveDelivery` (clearing `reviveBucketCount` belt buckets and crediting/draining matching sand) with config-driven cost ladder `min(baseCost + stepCost * paidRevivesUsed, maxCost)`.
   - Support hold-to-peek and non-dismissal on outside tap; Restart deducts `1` heart.
7. **Acceptance tests**: `AT-REV-01`, `AT-REV-02`, `AT-REV-03` (Mandatory) and `AT-PROV-REV-01` (Provisional).

---

## 7. Boosters (Clear, Magnet, Shuffle, AddSlot)

1. **Behaviour**:
   - **Clear** (unlock L6, stock ×2, 1800 coins): Tap Clear -> dim board + tooltip -> tap a belt bucket -> vacuums matching sand from picture into bucket, credits sand, bucket completes & exits, consumes 1 stock on apply (cancellable via X).
   - **Magnet** (unlock L8, stock ×2, 1800 coins): `CollectBoosterIJob` / `pixelCollectRange=6`; exact targeting UX and sand destination **Inferred / Unknown**.
   - **Shuffle** (unlock L11, stock ×2, 1800 coins): Reshuffles board bucket assignments; blocked when a mechanic lock is active (`IsShuffleBlockedByMechanicLock`); exact permutation scope **Inferred / Unknown**.
   - **AddSlot** (unlock L16, 900 coins): Adds +1 belt slot mid-level while `totalSlots < maxCount`, compresses slot spacing via `SpacingFor(slotCount)`.
2. **Evidence source**:
   - Config: `GameCoreConfig`, `GameEconomyConfig`, `AddBoosterConfig`, `AddSlotBoosterConfig`.
   - Runtime: `runtime/29..32` (Clear booster observed).
   - Native: `SandCollector::ClearBucketBooster`, `AddSlotBoosterService::get_CanAddSlot`.
3. **Confidence classification**:
   - Costs, unlocks, starting stocks: **Configuration verified**.
   - Clear effect & consumption: **Runtime verified**.
   - AddSlot `total < maxCount` gate & spacing compression: **Native verified & Configuration verified**.
   - `maxCount = 7`, Magnet targeting/destination, Shuffle permutation scope: **Inferred**.
4. **Exact recovered configuration**:
   - `levelUnlockClear = 6`, `levelUnlockMagnet = 8`, `levelUnlockShuffle = 11`, `unlockLevelWhenInBoosterRow = 16` (**Configuration verified**).
   - `initialBoosterClearCount = 2`, `initialBoosterMagnetCount = 2`, `initialBoosterShuffleCount = 2` (**Configuration verified**).
   - `coinBoosterClearCost = 1800`, `coinBoosterMagnetCost = 1800`, `coinBoosterShuffleCost = 1800`, `coinBoosterAddSlotCost = 900` (**Configuration verified**).
5. **Remaining unknowns**: Magnet targeting & sand destination (**Inferred**); Shuffle colours-only vs positions (**Inferred**); `AddSlot` max cap (`7` vs `8`, **Inferred**); `UseClearBoosterOnBank` (**Unknown**).
6. **Implementation requirements**:
   - Implement Clear (belt bucket instant-fill + sand credit + cancel path) and AddSlot (config-driven unlock, cost, `SpacingFor` update, gated by configurable `maxConveyorSlotCount`).
   - Keep Magnet and Shuffle behind explicit provisional/experimental config gates rather than claiming unverified original parity.
7. **Acceptance tests**: `AT-BST-01`, `AT-BST-02` (Mandatory) and `AT-PROV-BST-01`, `AT-PROV-BST-02` (Provisional).

---

## 8. Hearts & Regeneration

1. **Behaviour**:
   - Hearts regenerate over time; restarting a level costs `1` heart.
   - Runtime v1.20.0 observed `5 FULL` at cap, `-1 heart` on retry popup, and `4` hearts with countdown `27:40 → 14:46` (~30 minutes per heart).
   - `GameEconomyConfig` sets `coinRefillLifeCost = 900`.
2. **Evidence source**:
   - Config: `GameEconomyConfig.coinRefillLifeCost = 900`.
   - Runtime: `runtime/01`, `runtime/05`, `runtime/34..53` (`~30 min` countdown, `-1 heart` on retry, `5 FULL`).
3. **Confidence classification**:
   - `coinRefillLifeCost = 900`: **Configuration verified**.
   - `~30 min` regen countdown, `5 FULL` display, `-1 heart` on restart: **Runtime verified** (exact `DefaultMaxLives` static scalar **Unknown**).
4. **Exact recovered configuration**: `MAX_HEARTS = 5` (**Runtime verified** display / **Unknown** static scalar), `HEART_REGEN_INTERVAL_MS = 30 * 60 * 1000` (**Runtime verified**), `HEART_FULL_COST = 900` (**Configuration verified**).
5. **Remaining unknowns**: Exact `DefaultMaxLives` static scalar in native config (**Unknown**).
6. **Implementation requirements**:
   - Move heart constants (`MAX_HEARTS`, `HEART_REGEN_INTERVAL_MS`, `HEART_FULL_COST`) to `runtimeConfig.js` so `heartsSystem.js` uses recovered v1.20.0 values while preserving save compatibility (`hearts`, `lastHeartAt`).
7. **Acceptance tests**: `AT-HRT-01` through `AT-HRT-02` (Mandatory).

---

## 9. Win Conditions & Rewards

1. **Behaviour**:
   - Level completes when all `1,024` grains are collected (`Picture.isComplete` / `totalGrains` drained).
   - Rewards by `levelDifficulty`: Normal = `25` coins, Hard = `50` coins, SuperHard = `75` coins (with rewarded ad ×2: `50 / 100 / 150`).
2. **Evidence source**:
   - Config: `GameEconomyConfig` (`coinWinReward*`), `LevelDifficultyConfig`.
   - Runtime: L12 & L13 completion (`+25` coins).
   - Native: `SandCollector::CheckLoseGame` checks `Picture.isComplete` (`[x0+0x152]`).
3. **Confidence classification**: **Configuration verified & Native verified & Runtime verified** (coin rewards, completion on picture drained).
4. **Exact recovered configuration**: `coinStart = 1000`, `coinWinReward = 25`, `coinWinRewardHard = 50`, `coinWinRewardSuperHard = 75`, `coinWinRewardWithAds = 50/100/150` (**Configuration verified**).
5. **Remaining unknowns**: Exact meaning of the win-screen `%` gem (`60%` L12, `80%` L13, **Unknown**).
6. **Implementation requirements**:
   - Trigger win when `remainingGrains === 0` (all `1,024` grains collected) and award difficulty-scaled coins from `runtimeConfig.js`.
7. **Acceptance tests**: `AT-WIN-01` through `AT-WIN-02` (Mandatory).
