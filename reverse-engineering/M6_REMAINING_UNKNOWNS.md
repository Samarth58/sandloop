# Sand Loop — M6 Remaining Unknowns & Implementation Constraints

**Project:** `D:\sandloop`  
**Sources:** `M3_REMAINING_UNKNOWNS.md`, `M4_MECHANIC_INVENTORY.md`, `M5_FINAL_INDEPENDENT_ACCEPTANCE.md`

---

## 1. Unknowns That Must Remain Gated in M6 (Do Not Invent)

1. **Zero-Suction Default (`suctionRowCount === 0`, 77/86 playable levels):**
   - `pixelCollectRange = 6` / `suctionRowCount = 0` runtime default unit (6 sand-grid rows vs. texture pixels) is **Inferred / Unknown**.
   - **M6 Rule:** Keep the `77` zero-suction levels gated to `authored-preview` by default (`experimentalAllowZeroSuctionDefault: false`), playable only when the explicit test/experimental gate is enabled.
2. **Magnet (`L8`) & Shuffle (`L11`) Boosters:**
   - Magnet targeting UX, pull radius unit, and sand destination (`belt bucket` vs. `vanish`) are **Inferred / Unknown**.
   - Shuffle permutation scope (colours-only vs. board positions, tier preservation) is **Inferred / Unknown**.
   - **M6 Rule:** Render `Magnet` and `Shuffle` in the 4-button booster bar as visibly gated/disabled until device runtime verification is completed.
3. **18 Special Obstacle/Mechanic Families (`1,592` `partially_supported` + `62` `unsupported` levels):**
   - `type >= 30` and 17 `mechanics` keys remain unverified at runtime.
   - **M6 Rule:** Keep all `1,654` non-playable levels gated to `authored-preview` (`sim.state === 'authored-preview'`).
4. **`ConveyorManager._maxSlotCount` (`7` vs. `8`):**
   - `pid=895` has `7` at `+0x84` while `m_SpacingBetweenSlots` has entries `3..8`.
   - **M6 Rule:** Cap `AddSlot` at `AUTHORED_RUNTIME_CONFIG.maxConveyorSlotCount.value` (`7`, labeled `Inferred`).
5. **Post-Revive `ClearReviveDelivery` Exact Target Selection & `checkRowCount`:**
   - Native `ClearReviveDelivery` clears `clamp(reviveBucketCount, 1, 4)` (`1` in config) belt buckets, but exact target-slot selection when multiple slots are occupied and `checkRowCount` fail predicate are **Inferred / Unknown**.
   - **M6 Rule:** Clear `1` occupied belt bucket deterministically (first occupied slot) and drain matching sand up to remaining capacity; document as `Inferred`.
6. **Game Speed Toggle (`L20`) & Drag-to-Slot (`L4`):**
   - Multi-source speed composition (`×2` toggle vs. `×5` hold vs. `×1.6` endgame) and `dragToSlotEnabled` live gating are **Unknown**.
   - **M6 Rule:** Defer speed toggle and drag-to-slot to post-M6 verification; use tap-to-belt (`CORE-04`) in M6.
