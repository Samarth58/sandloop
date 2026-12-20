# Sand Loop v1.20.0 — Configuration Recovery & Evidence Reconciliation Report

## 1. Recovered Configuration Summary

| Parameter | Recovered Value | Label | Evidence Source |
|---|---|---|---|
| `m_SpacingBetweenSlots` | `3→1.0, 4→1.0, 5→0.9, 6→0.75, 7→0.64, 8→0.64` | **Configuration confirmed** | `base.apk` `data.unity3d`: `Belt V1` (`MonoBehaviour pid=923 +0x54`) & `Belt V3` (`MonoBehaviour pid=922 +0x74`) |
| `defaultSpacing` | Unresolved fallback (`[_beltConfig+0x40]`) | **Unknown** | Only used if `slotCount` is outside `3..8` (`WarpedPathConveyorBelt::SpacingFor`, `0x04564cf0`) |
| `slotInitSpawn` (initial belt slots) | `5` | **Native code confirmed & Runtime confirmed** | `ConveyorManager::.ctor` (`0x0467397c`, `[x19+0x98]=5`); runtime L12/L14/L16 = `5` |
| `AddSlotBoosterConfig._maxAddCount` / `maxSlotCount` | `7` (raw `ConveyorManager` `+0x84`) / `total < maxCount` | **Inferred** (formula **Native code confirmed**) | `AddSlotBoosterService::get_CanAddSlot` (`0x0447d1e0`) compares `total < maxCount` from `ConveyorManager::ReportSlotStateToService` (`0x04671410`, `[x19+0x8c]`) |
| `AddSlotBoosterConfig` unlock & cost | `enabled=true`, `unlockLevel=16`, `coinCost=900` | **Configuration confirmed & Native code confirmed & Runtime confirmed** | `data.unity3d` `config` TextAsset (`AddSlotBoosterConfig`, `GameEconomyConfig`), `AddSlotBoosterConfig::.ctor` (`0x0447cf9c`), runtime L16 |
| `baseCapacityPerBucket` & remainder | `floor(totalGrains / bucketCount)` + `remainder` on last bucket | **Native code confirmed** | `BasketElement::SpawnFromCellData` (`0x042378d0`) |
| `pixelCollectRange` | `6` | **Configuration confirmed** | `data.unity3d` `config` TextAsset (`GameCoreConfig` & `LevelDesignConfig`) |
| `pixelSearchRange` | `6` | **Configuration confirmed** | `data.unity3d` `config` TextAsset (`GameCoreConfig` & `LevelDesignConfig`) |
| `adjustPixelCollectRange` / `adjustPixelSearchRange` | `0` / `0` | **Configuration confirmed** | `data.unity3d` `config` TextAsset (`LevelDesignConfig`) |
| `ReviveCostService.baseCost` (`coinReviveCost`) | `900` | **Configuration confirmed** | `data.unity3d` `config` TextAsset (`GameEconomyConfig`) |
| `ReviveCostService.stepCost` (`coinLoseStreak`) | `1000` | **Configuration confirmed** | `data.unity3d` `config` TextAsset (`GameEconomyConfig`) |
| `ReviveCostService.maxCost` (`coinLoseStreakMax`) | `2900` | **Configuration confirmed** | `data.unity3d` `config` TextAsset (`GameEconomyConfig`) |
| `reviveBucketCount` | `1` (clamped `[1, 4]` in code) | **Configuration confirmed & Native code confirmed** | `GameEconomyConfig.reviveBucketCount=1`; `ReviveCostService::get_ReviveBucketCount` (`0x043d34f8`) |
| `GetLoseDelaySeconds` | `0.6s` (SecondChance) / `1.5s` (else) | **Native code confirmed** | `SandCollector::GetLoseDelaySeconds` (`0x04242550`) |

---

## 2. Detailed Notes on Overrides & Level-Specific Fields

1. **RemoteConfig / `config` TextAsset (`data.unity3d`, fetched `2026-12-08T10:06:34Z`, `tech` server)**:
   - `GameCoreConfig` has `fsLogicV2Enable: false`, whereas `FsLogicRemoteConfigByGroups` has `fsLogicV2Enable: true` (**Configuration confirmed**).
   - Live device `blackboardData.json` stores `ConfigPlayerPrefsConfigPlayerPrefs` / `VoodooTuneEtag` as serialized VoodooTune state; no separate plain-JSON overrides for `pixelCollectRange`, `coinReviveCost`, or `reviveBucketCount` were exposed at top-level keys.
   - **Revive cost reconciliation with runtime `1900` coins**: `ReviveCostService::PersistCurrentCost` (`0x043d5cec`) computes `min(900 + 1000 * paidRevivesUsed, 2900)`. The runtime observation of `1900` coins in `win_failure_revive_analysis.md` corresponds to `paidRevivesUsed = 1` (`900 + 1000 * 1 = 1900`) or a remote VoodooTune `coinReviveCost = 1900` override (**Inferred**).
2. **Per-Level Overrides (`pinned_level_snapshot.json` & `AddSlotBoosterConfig.tutorialLevelJson`)**:
   - Level JSONs carry `suctionRowCount` and `checkRowCount` (both `0` in `pinned_level_snapshot.json` / L16 tutorial, meaning use `GameCoreConfig`/`LevelDesignConfig` default `6` unless overridden per level) (**Configuration confirmed**).
   - Level JSONs also carry `beltBucketData` (pre-filled belt slots `0..3` in L16 tutorial), filtered by `MazeController::CollectEligibleBeltBuckets` (`0 <= slot < beltSlotCount && !IsBeltSlotClaimed(slot)`) (**Native code confirmed & Configuration confirmed**).

---

## 3. Reconciliation: Native BFS Eligibility vs. Runtime Upright/Topmost-Column Behaviour

### Question
Do `CheckMoveIJob` / `MultiCheckMoveIJob` (native BFS) and the runtime-observed "upright = topmost-with-empty-above + cascade/tier settle" rule describe the **same rule** or **different conditions**?

### Answer: **They describe the exact same rule.**
- **Native code confirmed**: `CheckMoveIJob::LoadResult` (`0x04216560`) and `MultiCheckMoveIJob` (`lib_burst_generated.so` `0x0003639c..0x00036c00`) perform a **4-directional BFS** over walkable/empty cells (`nodeMap`), marking a bucket eligible (`!IsBlock`) if and only if there exists a 4-connected path of empty cells to row `y == 0` (`curr < gridWidth`).
- **Runtime confirmed (L14, `runtime/15..22`)**:
  1. At level start, only `row0` (and empty cells above topmost buckets in `col2`/`col4`) are walkable, so 4-directional BFS reduces visually to *"topmost bucket in column with only empty cells above"*.
  2. `(col3, row0)` had a `type-2` solid blocker, so `(col3, row2)` beneath it started **inverted** (`IsBlock = true`).
  3. After buckets in adjacent columns were sent, their cells became empty (`walkable`), allowing the 4-directional BFS to route **laterally** around the `(col3, row0)` blocker to `row0`—causing `(col3, row2)` to flip upright in place (the "cascade/tier settle" observed at runtime).
- Thus, "topmost in column" (initial state) and "cascade/tier settle" (after adjacent sends) are both emergent consequences of the **single 4-directional BFS reachability rule to row `y == 0`**.
