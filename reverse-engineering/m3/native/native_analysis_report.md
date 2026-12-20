# Sand Loop v1.20.0 — Native Method Analysis & Recovered Mechanics

Confidence tags used throughout:
- **Confirmed**: Directly observed in ARM64 instructions / metadata / Burst symbols of v1.20.0 `libil2cpp.so` + `global-metadata.dat` + `lib_burst_generated.so`.
- **Strongly Supported**: Observed across multiple collaborating methods/fields in native code and aligned with runtime observations.
- **Inferred**: Reasonable deduction from surrounding fields/callers where an indirect delegate/asset table was not statically resolved.
- **Unknown**: Not determinable from static native code alone (e.g., remote config / ScriptableObject asset values).

---

## 1. `EligibleFromRow` (and Actual Board Bucket Eligibility)

### Key Finding on `EligibleFromRow`
- **Confirmed**: `get_EligibleFromRow` (`MD[182994]`, token `0x060000cc`, backing field `<EligibleFromRow>k__BackingField`) belongs to **`SandLoop.CoreStreak.Core.Mechanics.ShovelDig.ShovelSelection`**, which is part of the **CoreStreak ShovelDig** LiveOps mini-game, **not** the main Sand Loop board bucket eligibility system.

### Actual Board Bucket Eligibility (`BaseElementInSlot::get_IsBlock`, `BasketElement::OnPointerClick`, `CheckMoveIJob`)
- **Confirmed**:
  - `BaseElementInSlot::get_IsBlock` (`0x0421e874`) checks `this._blockers.Count > 0` (`[x19, #0x38]` list count at `+0x20`).
  - `BasketElement::OnPointerClick` (`0x042346cc`):
    1. If `IsBlock` (`0x0421e874`) -> returns immediately (no-op).
    2. If `IsBucketMechanicLocked` (`0x04230d74`) -> calls `NotifyBlockedTap()` (`0x042313b4`) and returns.
    3. Checks tutorial/sequence/input gates (`showTutorialBooster == 4`, `basketTutorial`, `!IsBoardSequenceRunning || currentBoosterType != 0`, `IsInputAllowed`, `!IsMagnetPickClaimed`).
    4. Checks `this._status` (`[x19, #0x4c]`): if `status == 1`, plays stuck audio + haptic + `PlayStuckAnim(true)` and returns; if `status == 0`, sends bucket to belt.
  - **`_PROJECT.Scripts.GamePlay.JOB.CheckMoveIJob::LoadResult`** (`0x04216560`) + **`AddNeighbors`** (`0x042169c4`) (and `MultiCheckMoveIJob` in `lib_burst_generated.so` at `0x0003639c..0x00036c00`):
    - Runs a **4-directional BFS** (`directions.Length == 4`) from the cell index through walkable/empty cells (`nodeMap`).
    - Succeeds (`result = true`) as soon as `currentNodeIndex < gridWidth` (i.e., **reaching row `y == 0`, the top exit row**).
- **Cross-check with runtime**: Matches M3 runtime observation that upright/topmost-with-empty-above buckets are eligible, and explains cascade unblocking via 4-neighbor BFS to row `0`.

```csharp
// Recovered pseudocode: CheckMoveIJob.LoadResult (0x04216560)
bool CanReachExit(int startIndex, int gridWidth, NativeArray<int> nodeMap) {
    queue.Enqueue(startIndex);
    while (!queue.IsEmpty) {
        int curr = queue.Dequeue();
        if (curr < gridWidth) return true; // y == 0 (top exit row)
        AddNeighbors(curr, queue, visited, nodeMap, 4_DIRECTIONS);
    }
    return false;
}
```

---

## 2. `CanPromote` (Clans vs Level Promotion)

### Key Finding on `CanPromote`
- **Confirmed**: `CanPromote` (`MD[167259]`, token `0x060000bc`) and `get_CanPromote` (`MD[167222]`, token `0x06000097`) belong to **`SandLoop.Services.Clans.ClansPermissions`** and **`SandLoop.Services.Clans.ClansMemberActions`** (social Clans role promotion), **not** gameplay bucket or level promotion.
- Gameplay stage promotion methods exist in `SandLoop.Gameplay.LevelStage.InPlaceLevelSwapper::StartPromotedLevel` (`0x044fa024`) and `IsReadyToPromote` / `Promote` (`MD[15390]`, `MD[15391]`).

---

## 3. `BeltSlotCount` and Belt Spacing Calculations

### Belt Slot Count
- **Confirmed**:
  - `SlotsController::get_BeltSlotCount` (`0x04257f4c`): returns `this._slots.Count` (`ldr x8, [x19, #0xa0]; ldr w0, [x8, #0x18]`).
  - `MazeContext::get_BeltSlotCount` (`0x044d5b18`): returns `this._beltSlotCount` (`ldr w0, [x0, #0x20]`).
  - `MazeController::BeltSlotCountForBuild` (`0x044d5f20`):
    ```csharp
    int BeltSlotCountForBuild() {
        return (_belt != null) ? _belt.BeltSlotCount : _fallbackBeltSlotCount; // [x19+0x148] vs [x19+0x28]
    }
    ```
  - `AddSlotBoosterService::get_CanAddSlot` (`0x0447d1e0`):
    ```csharp
    bool CanAddSlot => _addedCount < _maxAddCount; // [x0+0x1c] < [x0+0x20]
    ```
  - `MazeController::CollectEligibleBeltBuckets(beltBuckets, beltSlotCount)` (`0x044d5fa8`): filters pre-filled authored belt buckets by `0 <= authoredSlot < beltSlotCount && !IsBeltSlotClaimed(authoredSlot)`.
- **Cross-check with runtime**: Default runtime belt slot count is `5` (observed in v1.20.0); `AddSlot` increments `_slots` while `_addedCount < _maxAddCount` (exact `_maxAddCount` is data-driven via `AddSlotBoosterConfig`).

### Belt Spacing Calculations
- **Confirmed**:
  - `WarpedPathConveyorBelt::SpacingFor(int slotCount)` (`0x04564cf0`) (and `LegacyConveyorBelt::SpacingFor` `0x04562bc8`, `PathConveyorBelt::SpacingFor` `0x045634d8`):
    ```csharp
    float SpacingFor(int slotCount) {
        var entry = _spacingEntries.FirstOrDefault(x => x.slotCount == slotCount); // [x19+0x78]
        if (entry != null) return entry.spacing; // [entry+0x14]
        Debug.LogWarning(...);
        return _beltConfig.defaultSpacing; // [x19+0x58] -> +0x40
    }
    ```
  - The per-`slotCount` spacing table is **not hardcoded** in C#; it is serialized in the conveyor/level asset (`m_SpacingBetweenSlots`) with a config fallback.

---

## 4. `SandCollector`

### Architecture & Update Loop
- **Confirmed**:
  - `SandCollector::UpdateAfterInit` (`0x04241e48`):
    1. If `ControllerSceneGame.currentBoosterType == 1` -> returns early.
    2. Calls `PictureController.TickDescendingItems()`.
    3. If `!IsBoardSequenceRunning && !isEndGame && IsInputAllowed` -> calls `CollectedColorStart()` (`0x04241f2c`).
    4. Calls `PictureController.MoveStart()`.
    5. If `_loseCheckFrames >= 1` (`[x19, #0xac]`), increments `_loseCheckFrames += 1`.
  - `SandCollector::CollectedColorStart` (`0x04241f2c`):
    - Guards on `!Picture.isComplete` (`[x0+0x152]`), `_isLose <= 0` (`[x19+0xd4]`), and `_collectDirtyFlag` (`[x19+0xd0]`).
    - Calls `StartLoadCollection()`, `SlotsController.CheckBasketSetAllFull()`, `SlotsController.OnLoadSlotCollectionInfoNativeDict(...)`, `PictureController.RefreshCollectableColors(...)`, and `SlotsController.CheckHasSlotCanCollect()`.
  - `SandCollector::RunCollectPullCadence(int pulls, int suctionRows)` (`0x0424564c`):
    - Executes `pulls` synchronous iterations; each iteration schedules the collection job (`IJobExtensions.Schedule` -> `JobHandle.Complete()`) with `suctionRows` and calls `PictureController.SweepOnce(...)`, then `MarkGridDirty()` and `SetSimGate(true)`.
  - `SandCollector::TryGetCollectZoneBounds(ref Bounds bounds)` (`0x04241010`): retrieves `Collider` bounds from `FindCollectZoneCollider()`.
  - `SandCollector::GetBatchIndexCollect(float posX)` (`0x04242efc`): delegates directly to `PictureController.GetBatchIndexCollect(posX)`.

---

## 5. `PixelCollectCheck` and Sand Collection Geometry

### `PixelCollectCheck` Struct
- **Confirmed**: `_PROJECT.Scripts.GamePlay.Controller.PixelCollectCheck` (`TypeDef[802]`) is a 4-field native struct (`methodCount = 0`) used in `UnsafeList<PixelCollectCheck>` / `NativeList<PixelCollectCheck>`:
  1. `int color` (`Field[4516]`)
  2. `int count` (`Field[4517]`)
  3. `int countCollect` (`Field[4518]`)
  4. `int minY` (`Field[4519]`)

### Collection Geometry (`LoadColorCollectionDataIJob`)
- **Confirmed**:
  - `LoadColorCollectionDataIJob::CollectBasket` (`0x04218870`) & `CheckAndEnqueueNeighbor` (`0x04218d4c`):
    - Uses a **2-queue BFS** (`queue0`, `queue1`) over the 2D sand grid (`JobHelper.GridPosToIndex(x, y, width)`).
    - **Vertical bound**: stops if `y >= maxCollectY` (`ldr w8, [x24, #0x88]; cmp w8, w27; b.le exit`).
    - **Slot matching**: calls `TryGetSlotIndexCollect(slotIndexSet, slotCollectCountDict, pos, ref slotIndex)` to assign the pixel to a matching belt bucket slot that still has remaining capacity.
    - **Pixel consumption**: sets `colorGrid[idx] = -1` and `collectedMask[idx] = 1.0f` (`0x3f800000`), records position for `slotIndex`, increments `slotCollectCountDict[slotIndex]`, and enqueues matching-color 4-neighbors (`colorGrid[nIdx] == colorCheck && !visited.Contains(nIdx)`), bounded by `maxTotalCollect - collectedCount` (`[x24, #0x94]`) and `maxCountNeighbor`.
  - RemoteConfig / `GameConfig` fields (`Field[13384..13387]`): `pixelCollectRange`, `pixelSearchRange`, `adjustPixelCollectRange`, `adjustPixelSearchRange` (`int`s).

---

## 6. Bucket Capacity & Fill Percentage Calculations

### Bucket Capacity Derivation (Resolves M3 Blocker #3)
- **Confirmed**: `BasketElement::SpawnFromCellData` (`0x042378d0`):
  - Looks up `cell.colorCollection` (`[x19, #0x14]`) in `MazeController._colorCollectionDict` (`[x21, #0x1e0]`).
  - Decrements `entry.remainingBuckets` (`[entry, #0x10] -= 1`).
  - Base capacity: `capacity = entry.baseCapacityPerBucket` (`[entry, #0x28]`).
  - **Remainder distribution**: if `entry.remainingBuckets <= 0` (the last bucket of that `colorCollection` group), adds `entry.remainder` (`[entry, #0x2c]`):
    ```csharp
    entry.remainingBuckets -= 1;
    int capacity = entry.baseCapacityPerBucket;
    if (entry.remainingBuckets <= 0) {
        capacity += entry.remainder;
    }
    ```
  - Passes `capacity` to `BasketElement::Init(...)` (`0x04220f18`).
- **Cross-check with runtime**: Explains why M3 rejected a single global constant `K`—capacities are `floor(totalColorGrains / bucketCount)` per color group with the remainder added to the last spawned bucket!

### Fill Ratio & Percentage Display
- **Confirmed**:
  - `BasketElement::OnCollected(int count)` (`0x04234028`) -> `BasketElement::AddCount(int count)` (`0x04234048`):
    ```csharp
    // Clamps count to [0, _queuedCount], decrements _queuedCount, then:
    _collectedCount = Math.Min(_collectedCount + count, _capacitySize); // [x19+0xcc], [x19+0xc8]
    _targetFillRatio = (float)_collectedCount / (float)_capacitySize;   // [x19+0x1f0]
    if (_collectedCount >= _capacitySize) {
        OnReachedCapacity(); // virtual call
    }
    ```
  - `BasketElement::LoadFill()` (`0x042321dc`):
    - Smoothly interpolates `_currentVisualFill` (`[x19+0x1ec]`) toward `_targetFillRatio` (`[x19+0x1f0]`) using `BucketPresentationAccess.Current` (`minSpeed`, `maxSpeed`, `useMaxAtFull`, `useUnscaledTime`), updating `FillMoveRangeY` and `FillScaleRange`.
  - `SlotOnElement::BasketValueFillChange(float fill)` (`0x0422f600`):
    ```csharp
    int percent = Math.Min((int)(fill * 100.0f), 100); // fcvtzs truncation, capped at 100
    _percentText.SetText(percent.ToString());
    ```

---

## 7. Failure Detection & Revive Logic

### Failure Detection (`CheckLoseGame`, `GetLoseDelaySeconds`, `BeginJamLose`, `CheckIsFullSlot`)
- **Confirmed**:
  - `SlotsController::CheckIsFullSlot()` (`0x04252b3c`):
    ```csharp
    bool CheckIsFullSlot() => _occupiedSlotCount >= _slots.Count; // [x19+0xa8] >= [x8+0x18]
    ```
  - `SandCollector::CheckLoseGame()` (`0x042422e8`):
    1. If `_delayCheckLoseTimer > 0.0f` (`[x19+0x120]`): decrements by `Time.deltaTime`; when it crosses `<= 0.0f` (and `!Picture.isComplete && !_isLose`), resets `_loseCheckFrames = 0` and sets `PictureController.CanUpdate = true`.
    2. Otherwise (`_delayCheckLoseTimer <= 0.0f`):
       - Guards: returns if `IsBoardSequenceRunning`, `HasUnlockingShellBucket`, or `HasPendingShellUnlock`.
       - **Frame debounce**: requires `_loseCheckFrames >= 4` (`cmp w8, #4; b.lt return`) (incremented in `UpdateAfterInit`).
       - Guards: returns if `Picture.isComplete` (`[x0+0x152]`) or `_isLose != 0` (`[x19+0xd4]`).
       - Resets `_loseCheckFrames = 0` and runs **5 sequential stall resolvers** (returning if any resolves):
         1. `SlotsController.TryResolveCircularShellLock()` (`0x042427b4`)
         2. `SlotsController.TryResolveMultiBucketSoftLock()` (`0x042428bc`)
         3. `SlotsController.TryResolveJellyBucketStall()` (`0x042429e0`)
         4. `SlotsController.TryResolveCoralStall()` (`0x04242b04`)
         5. `SlotsController.TryResolveLidBucketStall()` (`0x04242c1c`)
       - Evaluates fail predicates (belt full, no collectable baskets, no active drain) and if `!ControllerSceneGame.isEndGame`, triggers `BeginJamLose()`.
  - `SandCollector::GetLoseDelaySeconds()` (`0x04242550`):
    ```csharp
    float GetLoseDelaySeconds() => FailScreenService.ShouldShowSecondChanceScreen ? 0.6f : 1.5f;
    ```
  - `SandCollector::BeginJamLose()` (`0x04242cd4`):
    - Checks `GameLifeCycle.CheckLife(1)` (if not protected), triggers `SimpleCameraShake.Shake(0.6f, ...)`, plays lose audio, calls `ConveyorManager.StopAllSlot(true)`, `HoldToAddSpeed.SetActiveHoldToAddSpeed(false)`, and starts `LoseAfterDelay(run)`.

### Revive Logic (`FailScreenBootstrap`, `ReviveCostService`, `SandCollector`)
- **Confirmed**:
  - **Revive Arm Selection** (`FailScreenBootstrap::CreateReviveDelivery`, `0x043d5078`):
    - If `sandBank.Enabled` (`[x19+0x5d]`): uses **`SandBankReviveDelivery`**.
    - Otherwise: uses **`ClearReviveDelivery`**.
  - **Revive Bucket Count** (`ReviveCostService::get_ReviveBucketCount`, `0x043d34f8`):
    ```csharp
    int ReviveBucketCount => Math.Clamp(config.reviveBucketCount, 1, 4);
    ```
  - **Revive Cost Ladder** (`ReviveCostService::RegisterPaidReviveUsed` `0x043d5dac` -> `PersistCurrentCost` `0x043d5cec`):
    ```csharp
    void RegisterPaidReviveUsed() {
        _paidRevivesUsed += 1; // [x19+0x10]
        int cost = Math.Min(_baseCost + _stepCost * _paidRevivesUsed, _maxCost);
        UserDataManager.data.currentReviveCost = cost; // [data+0x1a4]
        UserDataManager.SaveDataUser();
    }
    ```
  - **Revive Execution** (`SandCollector::ResolveReviveTargets` `0x042435bc`, `CollectReviveBuckets` `0x04243870`, `RunReviveDrainCycles` `0x04244b28`):
    - Resolves `ReviveBucketCount` target buckets (`ReviveTarget`), collects/drains matching sand from the picture via `RunReviveDrainCycles()`, and opens lids (`SlotsController.OpenAllLidsForRevive()`).

---

## 8. Remaining Unresolved Questions (Data / Remote Config Driven)
These values are **Unknown** from static IL2CPP code because they are loaded from Unity ScriptableObjects / Addressables / RemoteConfig rather than hardcoded in C#:
1. Exact `m_SpacingBetweenSlots` table entries (`slotCount -> spacing`) for `LegacyConveyorBelt` / `WarpedPathConveyorBelt`.
2. Exact `AddSlotBoosterConfig._maxAddCount` (`[x0+0x20]`).
3. Exact `ReviveCostService` remote/config constants (`_baseCost`, `_stepCost`, `_maxCost`, `reviveBucketCount` — `1900` was observed at runtime on first fail).
4. Exact `pixelCollectRange` / `pixelSearchRange` runtime values (defaults vs RemoteConfig overrides).
