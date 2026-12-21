# Sand Loop — M7 Implementation Plan

**Project:** `D:\sandloop`  
**Prerequisite:** M6 Accepted with Limitations (`162/162` tests pass; `npm run build` passes)  
**Rule:** Phases are ordered so research uncertainties are resolved before any risky gameplay implementation begins. No M5/M6 accepted behavior may be replaced.

---

## Phase 7.1 — Runtime E2E & Curated Campaign Verification (Ready Now)

- **Objective:** Close M6's static-only UI verification gap and fulfill `M5_M6_M7_AUDIT_CRITERIA.md §3` automated level validation.
- **Files Expected to Change:**
  - `tests/e2e.mjs` (extend)
  - `tests/m7_curated_validation.test.js` (new)
- **Dependencies:** M6 (`src/main.js`, `src/game/terminalState.js`, `src/game/flowScreens.js`, `src/data/original/control-20261117.json`).
- **Implementation Tasks:**
  1. Extend `tests/e2e.mjs` to boot `vite preview` and verify live PixiJS `main.js` flows: `Victory → Home → Map → Back` (no duplicate coins), `Loss → Home → Map → Back` (no modal reopen / duplicate heart loss), `OUT OF SLOT` peek & outside-click non-dismissal, `Clear` dim/cancel/apply, `AddSlot` spacing, and `VQA-01..06`.
  2. Add `tests/m7_curated_validation.test.js` covering all 80 levels in `M4_CURATED_80_LEVELS.md` and all `86` playable levels (under explicit test-only suction flag for the `77` zero-suction levels) for `1,024`-grain conservation and `authored-preview` gating of `1,654` non-playable levels.
- **Acceptance Test IDs:** `AT-M7-E2E-01..04`, `AT-M7-CUR-01..03`.
- **Risks:** Headless WebGL/Canvas rendering timing differences in Playwright; mitigate with deterministic `window.__sandloop` state assertions alongside visual checks.
- **Exit Criteria:** `npm test`, `npm run build`, and `node tests/e2e.mjs` all pass with 0 failures and 0 skipped assertions.
- **Rollback:** Revert test files only; zero production code touched.

---

## Phase 7.2 — Native & Device Research Gate (Mandatory Before Phases 7.3–7.4)

- **Objective:** Resolve all M7-blocking `Inferred` / `Unknown` mechanics from original v1.20.0 artifacts (`libil2cpp.so`, `lib_burst_generated.so`, `data.unity3d`, or controlled device runs).
- **Files Expected to Change:** `reverse-engineering/` research reports only (zero `src/` or `tests/` edits).
- **Dependencies:** `reverse-engineering/m3/native/dump_Assembly-CSharp.cs`, `libil2cpp.so`, `M7_RESEARCH_AUDIT.md`.
- **Research Tasks:**
  1. Decompile `LoadColorCollectionDataIJob::CollectBasket` (`0x04218870`) & `SandCollector::RunCollectPullCadence` (`0x0424564c`) to resolve `suctionRowCount === 0` (`pixelCollectRange = 6` unit).
  2. Decompile/observe `isLock` (`L5`), `Stack` (`type=30`, `L10`), and `Ice` (`type=40`, `L15`) exact state transitions and BFS interactions.
  3. Decompile/observe `CollectBoosterIJob::Execute` (`0x04216c00`) & `ShuffleBaskets` / `IsShuffleBlockedByMechanicLock` to resolve `Magnet` and `Shuffle` exact mechanics.
  4. Verify `AddSlot` maxCount (`7` vs `8`) on device at L16+ and resolve `SandCollector::CheckLoseGame` indirect delegates (`checkRowCount`).
- **Acceptance Test IDs:** `AT-M7-RES-01..04` (evidence-completeness review gates).
- **Risks:** Obfuscated/Burst-compiled jobs (`lib_burst_generated.so`) may require device observation if static decompilation is incomplete.
- **Exit Criteria:** Every mechanic scheduled for Phases 7.3–7.4 is upgraded from `Unknown`/`Inferred` to `Directly Verified` or `Runtime Observed` in updated M7 research docs. Any mechanic remaining `Unknown` stays gated/deferred.
- **Rollback:** N/A (documentation-only phase).

---

## Phase 7.3 — Verified Early-Campaign Mechanics & Zero-Suction Gate (Conditional on Phase 7.2)

- **Objective:** Enable verified `suctionRowCount === 0` default (`77` playable levels) and verified early-campaign mechanics (`isLock` L5, `Stack` `type=30` L10, `Ice` `type=40` L15).
- **Files Expected to Change:**
  - `src/game/runtimeConfig.js` (only verified config updates)
  - `src/game/authoredCampaign.js` (update `assessLevelCapability` exemptions only for verified handlers)
  - `src/game/authoredMechanics.js` (new)
  - `src/game/authoredSandSim.js`, `src/game/authoredBoard.js` (hook `authoredMechanics.js`)
  - `src/main.js`, `src/game/railwayView.js` (render lock/stack/ice visual states)
  - `tests/m7_early_mechanics.test.js` (new)
- **Dependencies:** Phase 7.2 (`AT-M7-RES-01..02` resolved).
- **Implementation Tasks:**
  1. Update `sandCollection` default only per verified `AT-M7-RES-01` evidence.
  2. Implement verified `isLock`, `Stack`, and `Ice` handlers in `authoredMechanics.js` with `1,024`-grain conservation preserved.
  3. Update `assessLevelCapability()` only for verified mechanics; keep all other `partially_supported`/`unsupported` levels preview-gated.
- **Acceptance Test IDs:** `AT-M7-SUC-01..02`, `AT-M7-MECH-01..04`, `AT-M7-REG-01`.
- **Risks:** Regression to M5 `L1`/`L14`/`L16` conservation or capability classification counts; mitigated by keeping `M5` core tests and `AT-CAMP-01` strict.
- **Exit Criteria:** All M5/M6 tests + new Phase 7.3 tests pass; exact updated capability counts documented and verified.
- **Rollback:** Revert `authoredMechanics.js`, capability exemption additions, and `experimentalAllowZeroSuctionDefault` toggle back to `false`.

---

## Phase 7.4 — Magnet (`L8`) & Shuffle (`L11`) Boosters (Conditional on Phase 7.2)

- **Objective:** Implement and enable `Magnet` (`L8`, `1800` coins) and `Shuffle` (`L11`, `1800` coins) in simulation, economy, and live 4-button booster bar.
- **Files Expected to Change:**
  - `src/game/runtimeConfig.js` (`boosters.magnet.enabled` / `boosters.shuffle.enabled`)
  - `src/game/authoredBoosters.js` (new)
  - `src/game/authoredEconomy.js` (`applyAuthoredMagnetBooster`, `applyAuthoredShuffleBooster`)
  - `src/game/authoredSandSim.js`, `src/main.js`
  - `tests/m7_boosters.test.js` (new)
- **Dependencies:** Phase 7.2 (`AT-M7-RES-03` resolved), M6 `saveSystem.js` v3 booster schema (`magnet`, `shuffle` stock `2`).
- **Implementation Tasks:**
  1. Implement `applyMagnetBooster` and `applyShuffleBooster` per verified `AT-M7-RES-03` rules, preserving `1,024`-grain conservation and `IsShuffleBlockedByMechanicLock`.
  2. Add atomic `authoredEconomy.js` wrappers (no stock/coin deduction on ineffective/blocked/insufficient-coins calls).
  3. Wire `Magnet` and `Shuffle` buttons in `src/main.js`.
- **Acceptance Test IDs:** `AT-M7-BST-01..06`, `AT-M7-REG-02`.
- **Risks:** Non-atomic coin/stock deduction or breaking grain conservation; mitigated by reusing `applyAuthoredClearBooster` atomic pattern.
- **Exit Criteria:** All M5/M6/M7 tests + `vite build` + `tests/e2e.mjs` pass.
- **Rollback:** Set `AUTHORED_RUNTIME_CONFIG.boosters.{magnet,shuffle}.enabled.value = false` and revert `authoredBoosters.js` / `main.js` wiring.
