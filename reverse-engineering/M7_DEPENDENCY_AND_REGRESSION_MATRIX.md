# Sand Loop — M7 Dependency & Regression Protection Matrix

**Project:** `D:\sandloop`  
**Policy:** M5 and M6 are frozen. Any M7 module that depends on an M5/M6 interface MUST preserve its contract and is guarded by the existing passing test suite (`162/162` tests).

---

## 1. Frozen M5/M6 Interfaces & Regression Guards

| Protected Milestone | Module / Interface | Protected Behavior | M7 Dependency | Protecting Regression Tests (Existing) |
|---|---|---|---|---|
| **M0–M4** | `src/game/runtimeConfig.js` (`AUTHORED_RUNTIME_CONFIG`, `getSpacingForSlotCount`, `getReviveCost`, `getWinRewardCoins`) | Verified config values, `Inferred`/`Unknown` labels, `experimentalAllowZeroSuctionDefault: false`, `magnet/shuffle.enabled: false`, throw on unknown spacing | Phase 7.3 & 7.4 read config seams | `tests/phase1ConfigAndCapability.test.js`, `tests/phase2Guard.test.js`, `tests/authoredIntegration.test.js` |
| **M4** | `src/game/authoredCampaign.js` (`assessLevelCapability`, `getAuthoredLevelDescriptors`, `getAuthoredLevelFull`) | `1,740`-level partition (`86` playable: `9` eligible + `77` zero-suction, `1,592` partially_supported, `62` unsupported); throws on bad index | Phase 7.1 validates; Phase 7.3 updates only verified exemptions | `tests/phase1ConfigAndCapability.test.js` (`AT-CAMP-01`), `tests/phase2Guard.test.js`, `tests/authoredIntegration.test.js` |
| **M5** | `src/game/authoredBoard.js` (`computeBoardEligibility`, `planBucketCapacities`) | 4-dir BFS to `y == 0`, per-colour `floor(total/count)` + remainder on last bucket | Phase 7.3 hooks `authoredMechanics.js` walkability/unlock checks without altering `type=0/1/2` core | `tests/authoredBoard.test.js` (`AT-ELIG-01..04`, `AT-CAP-01..02`), `tests/bucketEligibility.test.js` |
| **M5** | `src/game/authoredSandSim.js` (`AuthoredSandSimulation`) | 32×32 (`1,024`-grain) conservation, bottom-edge suction, slump, 4-frame jam debounce + delay, 5 stall resolvers | Phase 7.1 stresses; Phase 7.3 & 7.4 extend via clean hooks only | `tests/m5_dedicated.test.js` (`M5-L1`, `M5-L14`), `tests/authoredSimulation.test.js` |
| **M6.1** | `src/game/authoredSandSim.js` (`beltBucketData`, `getBucketEligibilityMap`, `applyClearBooster`, `applyAddSlotBooster`, `applyClearRevive`) | L16 `slots 0..3` prefill, Clear vacuum, AddSlot `5→7`, Revive `1` bucket | Phase 7.1 E2E verifies; Phase 7.4 adds Magnet/Shuffle alongside | `tests/m6_phase6_1.test.js` (`AT-M6-SIM-01..04`, `AT-M6-BST-01..03`, `AT-M6-REV-01`, `AT-M6-CONS-01..03`, `AT-M6-REPAIR-01..03`) |
| **M6.2A** | `src/game/heartsSystem.js`, `src/game/saveSystem.js`, `src/game/flowScreens.js` | `30 min` authored / `5 min` legacy regen, `900`-coin full refill, v3 booster defaults/sanitization, legacy v2 shape, `OutOfSlotModal` | Phase 7.4 uses v3 `boosters.magnet` & `boosters.shuffle` | `tests/m6_phase6_2.test.js` (`AT-6.2-HRT-01..03`, `AT-6.2-ECON-01..02`, `AT-6.2-REV-01..02`, `AT-6.2-SAVE-01..03`), `tests/saveSystem.test.js`, `tests/heartsAndQuality.test.js` |
| **M6.2B** | `src/game/authoredEconomy.js`, `src/game/terminalState.js`, `src/main.js` | Atomic booster/revive transactions, `25/50/75` rewards, zero-grain Clear rejection, single-resolution terminal guard (`Victory/Loss → Home → Back`) | Phase 7.1 E2E verifies `main.js`; Phase 7.4 reuses atomic transaction pattern | `tests/m6_phase6_2_stage_b.test.js` (`AT-6.2-INT-01..07`), `tests/m6_phase6_2_stage_b_fixes.test.js` (`Stage B fix 1..5`) |
| **Legacy** | `src/game/levels.js`, `src/game/sandSim.js` (`?mode=legacy-dev`) | Legacy 20 levels, `5 min` / `150` hearts, `50` coin win, `+2 slots` fail modal | Completely isolated from all M7 changes | `tests/originalLevels.test.js`, `tests/progression.test.js`, `tests/solvability.test.js`, `tests/studio.test.js`, `tests/phase2Guard.test.js` |

---

## 2. Phase-to-Dependency Flow

- **Phase 7.1** depends only on frozen M5/M6 code and adds zero production risk.
- **Phase 7.2** is strictly read-only research against v1.20.0 native/device evidence.
- **Phase 7.3** is blocked on `AT-M7-RES-01` and `AT-M7-RES-02` and must preserve `M5` conservation (`remainingGrains + drainedTotal === 1024`).
- **Phase 7.4** is blocked on `AT-M7-RES-03` and must preserve `M6.2` atomic economy transactions and `v3` save compatibility.
