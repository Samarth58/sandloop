# Sand Loop — M5 Final Verification (Post-Fourth-Repair)

**Auditor:** Independent Verification Workstream  
**Date:** 2026-12-20  
**Targets:** `src/game/authoredSandSim.js`, `tests/m5_dedicated.test.js`  
**M5 Final Verdict:** **ACCEPTED**

---

## Verification Checklist & Actual Evidence

| # | Requirement | Command / Method | Observed Evidence | Status |
|---|---|---|---|---|
| 1 | `node --test tests/*.test.js` | Executed full test suite | `126` total, `126` passed, `0` failed, `0` skipped, `0` cancelled (`18,702.5 ms`) | **PASS** |
| 2 | `npm run build` | Executed Vite production build | Exit code `0` (`786` modules transformed, `8.82s`) | **PASS** |
| 3 | All 3 collision conditions in `_settleGrains()` | Inspected `authoredSandSim.js:409, 460, 505` | Straight (`destHasGrainSnapshot \|\| destAlreadyClaimed`), down-left (`diagHasGrainSnapshot \|\| diagAlreadyClaimed`), down-right (`diagHasGrainSnapshot \|\| diagAlreadyClaimed`) all block overwrites | **PASS** |
| 4 | Occupied-void, claimed-dest, blocker, diagonal, boundary | Independent adversarial script + `M5-ADV` | Occupied void (`20===20`), diagonal & boundary (`7===7`), competing claims (`19===19`), `type === 2` blockers (`blockersOccupied=false`) | **PASS** |
| 5–7 | 10-step L1 & L14 `step(16)` with direct board & per-colour counts | Independent 10-step script | **L1:** `board + drained === 1,024`, `board === remainingGrains`, `perColourSum = {"c0":608,"c1":416}` on all 10 steps. **L14:** `board + drained === 1,024`, `board === remainingGrains`, `perColourSum = {"c0":549,"c1":146,"c2":92,"c3":237}` on all 10 steps | **PASS** |
| 8 | Row sweep `y >= 0` on untouched board | 5 × `step(16)` on untouched L1 | `JSON.stringify(sim.board)` before === after (`true`, 0 unintended moves) | **PASS** |
| 9 | Jam cancellation, re-jamming, win/loss, M3/M4 regression | `M5-ADV` + full suite | 4-frame debounce, collection cancels `isJamming`, re-jamming transitions to `lost`, full collection transitions to `won`, all 85 M0–M4 tests pass | **PASS** |
| 10 | Conservation evidence in tests | Inspected `tests/m5_dedicated.test.js` | `M5-L1/L14: ten-step conservation table` (`lines 634-680`) and `M5-ADV` (`lines 715+`) count actual `sim.board` cells directly; earlier helper tests (`lines 225-249, 450-577, 606, 626, 686-705`) still check `sim.remainingGrains + sim.drainedTotal` | **PASS (with note)** |

---

## Remaining Inferred Mechanics (Preserved for M6/M7)
- Zero-suction levels (`suctionRowCount === 0`, 77/86 playable levels) default to `6` rows when `allowZeroSuctionDefault` is enabled.
- Bottom-edge suction-driven settling across `y < collectionStart` is inferred to enable continuous L1/L14 draining.
- Continuous per-seat conveyor angle/revolution timing is deferred to M6 presentation/runtime integration.
