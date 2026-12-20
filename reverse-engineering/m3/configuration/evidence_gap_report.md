# Sand Loop v1.20.0 — Configuration Evidence Gap Report

## Resolved in This Pass
- `m_SpacingBetweenSlots` (`3→1.0, 4→1.0, 5→0.9, 6→0.75, 7→0.64, 8→0.64`) — **Configuration confirmed** from `data.unity3d` (`Belt V1` / `Belt V3`).
- `pixelCollectRange` (`6`), `pixelSearchRange` (`6`), `adjustPixelCollectRange` (`0`), `adjustPixelSearchRange` (`0`) — **Configuration confirmed** from `data.unity3d` `config` TextAsset.
- `ReviveCostService` parameters (`coinReviveCost=900`, `coinLoseStreak=1000`, `coinLoseStreakMax=2900`, `reviveBucketCount=1`) — **Configuration confirmed** from `data.unity3d` `config` TextAsset (`GameEconomyConfig`).
- `AddSlotBoosterConfig` (`enabled=true`, `unlockLevel=16`, `coinCost=900`) — **Configuration confirmed**.
- `baseCapacityPerBucket` + remainder distribution — **Native code confirmed** (`BasketElement::SpawnFromCellData`).
- Native BFS vs. runtime upright/cascade reconciliation — **Confirmed** (single 4-directional BFS to `y == 0`).

## Remaining Unresolved Configuration Dependencies
1. **`defaultSpacing` (`[_beltConfig+0x40]`) — Unknown**:
   - **Why unresolved**: `data.unity3d` has stripped `MonoBehaviour` type trees in the IL2CPP build, and `PathID`s are scoped per internal serialized file. `defaultSpacing` is only used as an error-logged fallback when `slotCount` is not in `3..8` (`m_SpacingBetweenSlots`).
   - **How to unblock**: Map `WarpedPathConveyorBelt`'s `_beltConfig` serialized `m_FileID`/`m_PathID` in `data.unity3d` with a full Assembly-CSharp type tree generator, or inspect `_beltConfig` in memory via Frida/debugger.
2. **`ConveyorManager._maxSlotCount` (`[x19+0x8c]`) — Inferred (`7`)**:
   - **Why unresolved**: Raw `ConveyorManager` `MonoBehaviour` (`pid=895`) contains `7` at `+0x84`, while `m_SpacingBetweenSlots` defines entries up to `8`. Without a full type-tree parse of `pid=895`, `+0x84 == 7` is **Inferred** rather than **Configuration confirmed**.
   - **How to unblock**: Trigger `AddSlot` twice on device at L16+ to observe whether the cap is `7` or `8` slots.
3. **Live VoodooTune RemoteConfig Overrides (`ConfigPlayerPrefsConfigPlayerPrefs`) — Unknown**:
   - **Why unresolved**: `blackboardData.json` stores `ConfigPlayerPrefsConfigPlayerPrefs` as an opaque encoded string, so any server-side A/B overrides on top of `data.unity3d`'s `config` TextAsset (e.g., whether `1900` on first fail in L16 was `paidRevivesUsed=1` or a remote `coinReviveCost=1900` experiment) cannot be directly read from `blackboardData.json` without decoding or runtime memory inspection.
   - **How to unblock**: Perform a second revive in the same session on device to observe whether the cost steps `1900 → 2900` (confirming `paidRevivesUsed=1` with `900/1000/2900`) or stays/steps from `1900`.
