# Sand Loop — M3 Remaining Unknowns & Blockers

This document lists only the parameters and behaviours that remain **Inferred** or **Unknown** after M3 runtime experiments, native IL2CPP decompilation (v1.20.0), and configuration recovery (`base.apk` `data.unity3d`).

## 1. Configuration / Scalar Unknowns
1. **`defaultSpacing` (`[_beltConfig+0x40]`) — Unknown**:
   - Used in `WarpedPathConveyorBelt::SpacingFor` (`0x04564cf0`) only as an error-logged fallback when `slotCount` is outside `3..8`.
   - Unblock: Full Assembly-CSharp type-tree parse of `data.unity3d` or runtime memory read.
2. **`ConveyorManager._maxSlotCount` (`[x19+0x8c]`) — Inferred (`7` vs `8`)**:
   - Raw `ConveyorManager` `MonoBehaviour` (`pid=895`) has `7` at `+0x84`, while `m_SpacingBetweenSlots` defines entries `3..8`.
   - Unblock: Use `AddSlot` repeatedly on device at L16+ until refusal (`"the conveyor is already at maxCount."`).
3. **Opaque `ConfigPlayerPrefsConfigPlayerPrefs` (`blackboardData.json`) — Unknown**:
   - Server-side VoodooTune A/B overrides on top of `data.unity3d` `config` TextAsset (e.g., whether `1900` on first fail in L16 was `paidRevivesUsed=1` or a remote `coinReviveCost=1900` experiment).
   - Unblock: Trigger a second revive in the same session on device to observe `1900 → 2900` vs another step.
4. **Max Lives Static Scalar (`DefaultMaxLives`) — Unknown**:
   - Runtime verified `5 FULL` display and `~30 min` countdown; exact static config scalar not recovered.

## 2. Gameplay / Mechanic Unknowns
1. **Per-mechanic (`type >= 30` & 17 `mechanics` keys) Runtime Rules — Unknown (18 mechanic families, `1,654` of `1,740` campaign levels total: `1,592` `partially_supported` + `62` overlapping with orphan colours)**:
   - Elevator, treadmill, cloth, lid, jelly, shell, pufferfish, coral, laser, windmill, pillar, brick, box, multi-bucket, ice, pin, chain, basket.
   - Only `CheckMoveIJob` BFS walkability and `IBucketMechanicLock` / `IBucketCollectLock` interfaces are **Native verified**; per-mechanic state transitions and unlock triggers require targeted device play or per-feature class decompilation.
2. **Orphan-Colour Collection (`62` levels in `control-20261117.json` where `chunk_colors - bucket_colors` is non-empty, all `62` overlapping with special cells/flags/mechanics) — Unknown per case**:
   - Levels where a sand colour has zero `type=1` bucket cells rely on special mechanics (`modifierColors`, switch recolouring, shells, etc.).
   - *Exhaustive campaign partition*: `86` `playable` (`9` with `suctionRowCount > 0`, `77` with `suctionRowCount == 0`) + `1,592` `partially_supported` + `62` `unsupported` = `1,740`.
3. **Unit Ambiguity of `pixelCollectRange = 6` / `pixelSearchRange = 6` & `suctionRowCount = 0` Default — Inferred / Unknown**:
   - `suctionRowCount = 0` in `1,548 / 1,740` levels means "use runtime default", and whether `6` is sand-grid rows or texture pixels (`6 / 4 = 1.5`) is not resolved from static config alone.
4. **Magnet & Shuffle Exact Behaviour — Inferred**:
   - Magnet targeting UX, pull radius, and sand destination (belt bucket vs vanish) are unverified on device.
   - Shuffle permutation scope (colours-only vs board positions) and tier preservation are unverified on device.
5. **Post-Revive Board/Belt State & `checkRowCount` Fail Predicate — Inferred / Unknown**:
   - Native `ClearReviveDelivery` and `SandCollector::ResolveReviveTargets` are **Native verified**, but post-revive state has not been observed on device after a paid/ad revive.
   - The 3 indirect delegates inside `SandCollector::CheckLoseGame` (`0x4242450..0x42424bc`) were not resolved to concrete target methods, leaving `checkRowCount` semantics in fail detection **Unknown**.
6. **Speed System Composition & Drag-to-Slot Live Gating — Unknown**:
   - `GameSpeedConfig` flags (`substepCollectionWithSpeed`, `substepPullCadence`, `substepSimWithSpeed`) are **Configuration verified**, but toggle `×2` vs hold `×5` vs endgame `×1.6` composition is unverified on device.
