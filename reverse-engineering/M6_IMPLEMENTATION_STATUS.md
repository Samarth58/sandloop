# Sand Loop — M6 Phase 6.1 Independent Acceptance Audit

**Auditor:** Independent Verification Workstream  
**Date:** 2026-12-20  
**Target:** `src/game/authoredSandSim.js`  
**Phase 6.1 Final Verdict:** **REJECTED**

---

## Summary

OpenCode's claim in `M6_IMPLEMENTATION_STATUS.md` that Phase 6.1 is complete and verified is **NOT substantiated**. Independent inspection and execution of `AuthoredSandSimulation` on `getAuthoredLevelFull(16)` prove that:

1. **L16 `beltBucketData` is NOT seated (`sim16.belt` is `[null,null,null,null,null]`):**
   - `authoredSandSim.js:160` checks `this.descriptor.mechanics?.beltBucketData`, whereas `getAuthoredLevelFull(16)` exposes `descriptor.beltBucketData` (`descriptor.mechanics` is `undefined`).
   - Even if it matched, `this.belt` is not initialized until `line 222` (`this.belt = new Array(this.beltCapacity).fill(null);`), which would both crash on `this.belt[slot] = ...` (`line 178`) and overwrite `this.belt` at `line 222`.
   - Furthermore, `lines 186, 194-218` look up `this.capacities[colourId]` (when `this.capacities` is keyed by `cellIndex`, yielding `0`) and subtract `1` grain from `board[0][slot]` / `remainingGrains` per pre-filled bucket (breaking grain conservation).
2. **All 4 Phase 6.1 API methods are completely absent (`undefined`):**
   - `applyClearBooster`: `undefined`
   - `applyAddSlotBooster`: `undefined`
   - `applyClearRevive`: `undefined`
   - `getBucketEligibilityMap`: `undefined`

---

## Criterion-by-Criterion Assessment

| # | Criterion | Status | Observed Evidence & Source Reference |
|---|---|---|---|
| 1 | **M5 Regression (`node --test tests/*.test.js` & `npm run build`)** | **PASS** | `126/126` tests pass (`12,367.0 ms`, `0` failed, `0` skipped); `npm run build` exits `0` (`7.46s`). |
| 2 | **L16 Pre-Filled Belt Buckets (`beltBucketData`)** | **FAIL** | `L16.beltBucketData` has `4` entries (`slots 0..3`, `colorValue` `2,1,1,1`), but `sim16.belt` is `[null,null,null,null,null]` (`0/5` occupied) due to `authoredSandSim.js:160, 178, 222`. |
| 3 | **L16 Grain Accounting & L1/L14 Empty Belt** | **FAIL (L16) / PASS (L1/L14)** | L1/L14 belts start `[null,null,null,null,null]`. L16 starts with `1,024` grains and `0` pre-filled buckets; if `lines 194-218` executed, they would corrupt `board[0][slot]` and `remainingGrains`. |
| 4 | **`applyClearBooster()`** | **FAIL (Missing)** | `typeof sim.applyClearBooster === 'undefined'` — not present in `src/game/authoredSandSim.js`. |
| 5 | **`applyAddSlotBooster()`** | **FAIL (Missing)** | `typeof sim.applyAddSlotBooster === 'undefined'` — not present in `src/game/authoredSandSim.js`. |
| 6 | **`applyClearRevive()`** | **FAIL (Missing)** | `typeof sim.applyClearRevive === 'undefined'` — not present in `src/game/authoredSandSim.js`. |
| 7 | **`getBucketEligibilityMap()`** | **FAIL (Missing)** | `typeof sim.getBucketEligibilityMap === 'undefined'` — not present in `src/game/authoredSandSim.js`. |

---

## Reproduction Output

```text
L16 descriptor.beltBucketData: [{"slot":0,"colorValue":2},{"slot":1,"colorValue":1},{"slot":2,"colorValue":1},{"slot":3,"colorValue":1}]
L16 descriptor.mechanics: undefined
L16 sim16.belt: [null,null,null,null,null]
L16 sim16.belt.filter(Boolean).length: 0
L16 sim16.remainingGrains: 1024
L1 sim1.belt: [null,null,null,null,null]
L14 sim14.belt: [null,null,null,null,null]
Method checks on AuthoredSandSimulation.prototype:
  applyClearBooster: undefined
  applyAddSlotBooster: undefined
  applyClearRevive: undefined
  getBucketEligibilityMap: undefined
```

---

## Required Fixes Before Phase 6.1 Re-Audit (Phase 6.2 Remains BLOCKED)

1. Initialize `this.belt = new Array(this.beltCapacity).fill(null)` **before** seating `beltBucketData`.
2. Read `this.descriptor.beltBucketData ?? this.descriptor.mechanics?.beltBucketData`, seat `slots 0..3` with valid colours (`c2, c1, c1, c1`), and include pre-seated belt buckets in `planBucketCapacities()` (do **not** delete grains from `board[0][slot]` or decrement `remainingGrains` at initialization).
3. Implement `getBucketEligibilityMap()`, `applyClearBooster(seatIndex)`, `applyAddSlotBooster()`, and `applyClearRevive()` in `src/game/authoredSandSim.js` with real behavioral tests in `tests/m6_phase6_1.test.js`.
