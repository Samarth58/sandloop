# Sand Loop — Independent M5 / M6 / M7 Audit Criteria

**Role:** Independent Auditor (separate from OpenCode implementation).  
**Rule:** Never approve based solely on a self-reported test summary. Independently inspect code diffs, run unit/E2E tests, verify grain conservation & invariants, and check visual parity against `M8_VISUAL_QA_BASELINE.md`.

---

## 1. M5 — Grain Simulation & Conservation (Acceptance Criteria)

**PASS requires ALL of the following verified in `src/game/authoredBoard.js`, `src/game/authoredSandSim.js`, and `tests/`:**

1. **Exact 32×32 Grain Conservation (`AT-SAND-01..04`):**
   - Initial grid has `1,024` grains matching `level.chunks` and `level.colors` per-colour totals exactly.
   - At **every** simulation step `t`: `remainingGrains + drainedTotal === 1024`, and per-colour `remainingByColor[c] + collectedByColor[c] === initialColorTotals[c]`.
   - Zero grain duplication, zero silent grain loss, zero negative counts.
2. **Bottom-Edge Suction & `suctionRowCount` Gating:**
   - Collection occurs **only** within the bottom `suctionRows` rows of the 32×32 grid (no mid-picture teleportation).
   - `suctionRowCount > 0` uses `level.suctionRowCount`; `suctionRowCount === 0` (`77/86` playable levels) stays gated behind `experimentalAllowZeroSuctionDefault: false` by default.
3. **Gravity & Diagonal Slump:**
   - Untouched grid (`no drain`) does not slump.
   - Draining bottom grains triggers straight + diagonal settling respecting `straightMoveStep` / `diagonallyMoveStep`.
4. **Eligibility, Capacity, Belt & Debounced Fail:**
   - `AT-ELIG-01..04`: 4-dir BFS to `y == 0`, in-place orientation flip, blocked tap feedback.
   - `AT-CAP-01..03`: `floor(total / count)` + remainder on last bucket, truncated `Math.floor(fill * 100)`, exit on capacity.
   - `AT-BELT-01..04`: `5` default slots, loop wrap, `beltBucketData` validation, `SpacingFor` table.
   - `AT-FAIL-01..02`: Full belt ≠ instant fail while collecting; `4`-frame debounce + `600ms`/`1500ms` delay + 5 stall-resolver hooks.
   - `AT-WIN-01`: Win triggers iff `remainingGrains === 0`.

**Current M5 Audit Snapshot (2026-12-20):**
- `node --test tests/authoredBoard.test.js tests/authoredSimulation.test.js tests/phase2Guard.test.js`: **15/15 passing** (`AT-ELIG-01..04`, `AT-BELT-01..03`, `AT-CAP-01..02`, M0/Phase1/Phase2 guards).
- **Pending for full M5 PASS:** `AT-SAND-01..04` (grain conservation + bottom-edge suction + slump), `AT-CAP-03` (exit on capacity), `AT-FAIL-01..02` (debounce + stall resolvers), `AT-WIN-01`, `AT-BST-01..02` (Clear + AddSlot).

---

## 2. M6 — Actual Gameplay Integration (Acceptance Criteria)

**PASS requires ALL of the following:**
1. **Live Campaign Wiring (`src/main.js`, `src/game/sandSim.js`, `src/game/flowScreens.js`, `src/game/railwayView.js`):**
   - Default `authored` mode boots `AuthoredSandSimulation` for `playable` (`suctionRowCount > 0`) levels (`9` levels by default; `77` zero-suction if flag enabled) and safely gates `partially_supported` (`1,592`) and `unsupported` (`62`) to `authored-preview` without soft-locks.
   - `?mode=legacy-dev` remains strictly isolated (`levels.js` + legacy `SandSimulation`).
2. **Economy, Hearts, Revive & Boosters (`heartsSystem.js`, `progression.js`, `modals.js`, `saveSystem.js`):**
   - Hearts: `5` max, `30 min` regen, `900` coins full refill, `-1` heart on restart/decline revive (`AT-HRT-01`).
   - Win rewards: `25` (Normal), `50` (Hard), `75` (SuperHard) from `AUTHORED_RUNTIME_CONFIG`.
   - Revive: `OUT OF SLOT` modal, `ClearReviveDelivery` (`1` bucket, `900/1000/2900` ladder), hold-to-peek, outside tap does not dismiss (`AT-REV-01..02`).
   - Boosters: `Clear` (L6, `1800` coins, dim + tooltip + `X` cancel, instant-fill + credit) and `AddSlot` (L16, `900` coins, spacing compression); `Magnet` and `Shuffle` remain gated (`AT-BST-01..02`).
   - Save v3 migration (`sandloop_save_v1`) preserves existing fields.
3. **Visual QA Parity (`M8_VISUAL_QA_BASELINE.md`):**
   - `type=2` rendered as grey solid blocker (no `t2` red-bucket bug).
   - Ineligible buckets rendered inverted (upside-down); eligible buckets upright.
   - `5` circular belt seats, `N/M` counter, `%` under buckets, zero train/trolley/railway references.

---

## 3. M7 — Full Regression & Level Validation (Acceptance Criteria)

**PASS requires ALL of the following:**
1. **100% Existing Test Suite Pass:** All `tests/*.test.js` and `tests/e2e.mjs` pass with **0** skipped/weakened assertions.
2. **Curated 80-Level Validation (`M4_CURATED_80_LEVELS.md`):**
   - Every `playable` level in the curated set (`suctionRowCount > 0` and `suctionRowCount === 0` under test flag) loads, simulates, and conserves all `1,024` grains cleanly.
   - Every `partially_supported` and `unsupported` level in the curated set hits the `authored-preview` gate cleanly with zero runtime exceptions.
3. **Playwright E2E Visual & Interaction Check:** Fresh screenshots captured for Gameplay, Booster Clear, `OUT OF SLOT` Fail/Revive, Victory, Settings, and Desktop (`1280x800`) and verified against `M8_VISUAL_QA_BASELINE.md`.
