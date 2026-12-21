# Sand Loop — M7 Phase 7.1 Implementation Report

**Date:** 2026-12-21  
**Project:** `D:\sandloop`  
**Branch / HEAD:** `m2-authored-integration` @ `f394d93`  
**Scope:** M7 Phase 7.1 — runtime E2E verification and curated/campaign validation only.  
**Verdict:** **ACCEPTED WITH LIMITATIONS** (Phase 7.1 test deliverables complete; two E2E acceptance IDs still FAIL due to pre-existing application defects that are frozen in Phase 7.1; see `M7_PHASE_7_1_TEST_RESULTS.md`).

---

## 1. Starting Tree and Preservation

The starting working tree already contained uncommitted M5/M6/M7 work and many untracked artifacts. All were preserved.

**Pre-existing modified tracked files (still present, unmodified this session):**

- `src/game/authoredCampaign.js`
- `src/game/flowScreens.js`
- `src/game/heartsSystem.js`
- `src/game/modals.js`
- `src/game/saveSystem.js`
- `src/main.js`

**Pre-existing untracked source/test/docs files (all preserved):**

- `src/game/authoredBoard.js`, `src/game/authoredEconomy.js`, `src/game/authoredSandSim.js`, `src/game/terminalState.js`
- Existing test files including `tests/authoredBoard.test.js`, `tests/authoredSimulation.test.js`, `tests/m5_dedicated.test.js`, `tests/m6_phase6_1.test.js`, `tests/m6_phase6_2.test.js`, `tests/m6_phase6_2_stage_b.test.js`, `tests/m6_phase6_2_stage_b_fixes.test.js`, `tests/m7_curated_validation.test.js`, `tests/phase2Guard.test.js`
- All pre-existing `reverse-engineering/*.md`, root `*.mjs`/`*.txt` diagnostics and output artifacts, `run_tests.bat`, etc.

**Freeze verification performed by SHA-256 comparison against the starting working tree:**

- Every file under `src/**` and `tests/**` was hashed at the start and again at the end of the session.
- The **only** file that changed relative to the starting working tree is `tests/e2e.mjs`.
- All existing `tests/*.test.js` files (including the 162 existing M0–M6 tests and `tests/m7_curated_validation.test.js`) are byte-identical to the starting tree.
- All production files under `src/**` are byte-identical to the starting tree (zero Phase 7.1 edits to frozen gameplay code).
- `src/game/runtimeConfig.js` flags remain unchanged: `sandCollection.experimentalAllowZeroSuctionDefault.value === false`, `boosters.magnet.enabled.value === false`, `boosters.shuffle.enabled.value === false`, `maxConveyorSlotCount.value === 7`.

No commits were made.

---

## 2. Work Performed

### 2.1 Test instrumentation cleanup

- Removed all **20** temporary `console.log('M7-03 step1')` … `console.log('M7-03 step20')` statements from `tests/e2e.mjs`.
- Verified no `M7-03` / `step1..20` references remain in `src/**` or `tests/**`.
- Verified no temporary watchdog, debug logging, progress-file writer, heartbeat, or profiling instrumentation remains in `src/**` or `tests/**`.
  - `src/**` contains no `console.log` / `console.debug` / `console.info` / `console.warn` calls.
  - `tests/e2e.mjs` retains only legitimate harness result lines (`E2E PASS ...`) and error reporting.
- Preserved failure diagnostics under `test-results/m7-e2e/`:
  - `AT-M7-E2E-03-0.png`, `AT-M7-E2E-03-1.png`
  - `AT-M7-E2E-04-0.png`
  - `AT-M7-E2E-04-tundefined-repro.png`

### 2.2 Browser E2E verification (`tests/e2e.mjs`)

- Rebuilt production bundle (`npm run build`) and ran `node tests/e2e.mjs` against `vite preview` with a 300-second timeout.
- All M7 scenarios use isolated browser pages with explicit `sandloop_save_v1` seeding, console/pageerror listeners, deterministic ticker-frame waits, and real pointer clicks for UI interactions. `sim.state` fast-forwarding to `'won'` / `'lost'` is used only to reach terminal screens deterministically (acceptable per independent audit checklist).
- **Actual results:** `AT-M7-E2E-01` PASS, `AT-M7-E2E-02` PASS, `AT-M7-E2E-03` FAIL, `AT-M7-E2E-04` FAIL.

### 2.3 Test defects identified and fixed in `tests/e2e.mjs` (no assertions weakened)

Two genuine test defects in the pre-existing Phase 7.1 scenario code were fixed:

1. **AT-M7-E2E-03 missing Clear re-activation before applying.**
   - The scenario clicked `Clear` → cancelled by clicking `Clear`/`X` → then immediately clicked the belt cart without activating `Clear` again, even though the acceptance flow requires `Clear` → cancel → `Clear` → bucket.
   - Because `clearTargetMode` was correctly `false` after cancel, the cart click was ignored. The zero-stock sub-flow (which did re-activate `Clear`) passed its assertions in the same run, confirming the application Clear-apply path works.
   - Fixed by clicking the Clear button once more and waiting one ticker frame before the occupied-belt apply step.
2. **AT-M7-E2E-03 slot-counter assertion read the wrong scene node.**
   - The assertion for the slot counter (`0/6`) read `...children[2].children[1].children[0]._label.text`, which is the `Clear` booster button label, so it always reported `"Clear (2)"`.
   - Fixed to read the actual `slotPillText` node: `window.app.stage.children[1].children[1].children[8].children[2].text`.

After these fixes, AT-M7-E2E-03 failed **only** on the Clear dimming assertion, and AT-M7-E2E-04 failed **only** on bucket orientation — both application defects below.

### 2.4 Campaign validation (`tests/m7_curated_validation.test.js`)

- Ran `AT-M7-CUR-02` independently via `node --test --test-name-pattern "AT-M7-CUR-02" tests/m7_curated_validation.test.js` (300 s+ timeout): **PASS**, 77 zero-suction levels, 200 ticks each, 179.56 s.
- Ran the complete file `node --test tests/m7_curated_validation.test.js` (900 s timeout): **4/4 PASS**, 0 failed, 0 skipped, 198.55 s.
- The test file itself was not modified.
- Coverage detail and honest simulation counts are recorded in `M7_PHASE_7_1_TEST_RESULTS.md`:
  - **86** playable levels are actively gameplay-simulated for **200** ticks (`9` explicit-suction + `77` zero-suction under test-only flag).
  - **1,654** partially-supported/unsupported levels initialize in `authored-preview` and receive **60** guarded `step(16)` calls each; in that state `step()` returns immediately, so these are gate/no-exception/no-drain checks, **not** gameplay simulations.
  - The `1,740` figure is the campaign partition count, **not** a claim that all 1,740 levels were gameplay-simulated.

### 2.5 Final regression

- `npm test`: **166/166 pass** (162 existing M0–M6 + 4 M7 curated-validation tests), 0 fail, 0 skipped, 214.87 s.
- `npm run build`: **exit 0**.
- `node tests/e2e.mjs`: **exit 1** with the two documented application-defect failures (AT-M7-E2E-03, AT-M7-E2E-04), 166.48 s.
- Complete `tests/m7_curated_validation.test.js`: **4/4 pass**, 198.55 s.

---

## 3. Existing Application Defects Discovered (not fixed — frozen gameplay code)

Phase 7.1 is verification-only. The following defects exist in the frozen production code and were deliberately **not** changed to make tests pass.

### 3.1 Clear activation produces no board dimming

- **Severity:** Functional/visual parity.
- **Code location:** `src/main.js:567-586` (`handleBoosterButtonPress` sets `clearTargetMode = true`, updates the booster label to `✕ Cancel Clear`, and shows a toast) and `src/main.js:616-618` (`updateBoosterBar`). No dim overlay/graphics node is created or toggled anywhere for `clearTargetMode`.
- **Measured result:** board-region luminance `173.81` before activation and `173.81` after activation (requirement: `< 0.85 × before`, i.e. `< 147.74`).
- **Exact failing assertion:**
  `Clear activation did not visibly dim board (luminance 173.81 -> 173.81)`
- **Evidence:** `test-results/m7-e2e/AT-M7-E2E-03-0.png`, `AT-M7-E2E-03-1.png`.
- **Note:** All other AT-M7-E2E-03 assertions pass after the test-defect fixes (cancel free, apply fills/exits bucket, stock/coin accounting, zero-stock 1800-coin path, AddSlot `5 → 6`, 900 coins, slot counter `0/6`, spacing `0.9 → 0.75`).

### 3.2 Authored bucket orientation incorrect for ineligible buckets

- **Severity:** Visual/mechanical parity.
- **Code location:** `src/main.js:656` in `renderAuthoredBucketBoard()`:
  `const view = new HollowFloorTrolleyView(bucket.colorId, 'upright', authoredPaletteOverride(bucket.colorId));`
  The authored renderer hardcodes `'upright'` instead of deriving orientation from `sim.isBucketEligible(i)` / the eligibility map.
- **Measured result on L2:** expected ineligible buckets at cell indices `10, 11, 12, 13` render with `visualOrientation: "upright"`, `rotation: 0` instead of inverted (`rotation ≈ Math.PI`).
- **Exact failing assertion:**
  `Bucket orientation mismatches (4): [{"cellIndex":10,"expected":"inverted","visualOrientation":"upright","rotation":0},{"cellIndex":11,"expected":"inverted","visualOrientation":"upright","rotation":0},{"cellIndex":12,"expected":"inverted","visualOrientation":"upright","rotation":0},{"cellIndex":13,"expected":"inverted","visualOrientation":"upright","rotation":0}]`
- **Evidence:** `test-results/m7-e2e/AT-M7-E2E-04-0.png`.

### 3.3 Authored bucket labels render as `tundefined`

- **Severity:** Visual text defect.
- **Code location:** `src/main.js:689-696` computes flag letters including
  `bucket.cellType !== 1 ? \`t${bucket.cellType}\` : ''`.
  `src/game/authoredBoard.js:26-33` builds bucket objects with only `{ cellIndex, boardX, boardY, value, colorId, direction }` — there is no `cellType` property, so `bucket.cellType` is always `undefined` and the label renders `tundefined` for every authored bucket.
- **Reproduced live:**
  - Campaign level 1 (`campaignIndex 1`): **6** buckets, **6** `tundefined` labels.
  - Campaign level 2 (`campaignIndex 2`): **10** buckets, **10** `tundefined` labels.
- **Evidence:** live Playwright scene-text dump and screenshot `test-results/m7-e2e/AT-M7-E2E-04-tundefined-repro.png`.
- **Note:** The current AT-M7-E2E-04 acceptance text only asserts zero `t2` labels on `type === 2` cells and zero forbidden `trolley/train/railway` terms, so this defect is documented separately rather than injected as a new assertion. It is still an observable application defect.

---

## 4. Test Infrastructure Limitations

- **Preview dependency:** `tests/e2e.mjs` tests the built bundle through `vite preview`; `npm run build` must run before E2E for results to track `src/`.
- **Fast-forward terminal states:** E2E sets `sim.state = 'won'` / `'lost'` directly to reach `VictoryScreen` / `OutOfSlotModal` deterministically. All subsequent user interactions and ticker checks are genuine clicks/frames, as permitted by the audit checklist.
- **Scene-graph coupling:** E2E and the `tundefined` reproduction rely on PixiJS child indices (`root.children[1]/[2]/[4]/[5]`, `upperArena.children[8]`, `lowerFloor.children[1]`). These are stable in current `src/main.js` but brittle if scene structure changes.
- **Campaign simulation depth:** AT-M7-CUR-01/02 execute `200` real `step(16)` ticks from `playing` state but do not explicitly seat buckets on the belt; conservation is verified under settling/initialization, not under a directed bucket-collection scenario. The audit checklist's "with bucket sends" phrasing is not exercised by the test file.
- **Preview-only levels:** AT-M7-CUR-03's `1,654` levels x `60` `step(16)` calls execute in `authored-preview`, where `AuthoredSandSimulation.step()` returns early. They validate capability gating, exception safety, and zero drain — **not** active gameplay.
- **Runtime:** Campaign validation is slow (~199 s standalone; dominated by `AT-M7-CUR-02` at ~178–183 s), and the full `npm test` run is ~215 s. E2E is ~166 s.
- **Headless rendering:** Dimming measurement depends on Playwright headless rendering timing; the test stops the ticker and renders explicitly for determinism. Both before/after readings were identical (`173.81`), consistent with the absence of any dim overlay in code.
- **No new `waitForTimeout` in M7 scenarios:** M7 scenarios use ticker-frame waits and condition waits. Pre-existing legacy-flow waits remain untouched.

---

## 5. Unverified Behavior and Out-of-Scope Items

Per instructions, no Phase 7.2–7.4 work was performed and none is claimed:

- No research into `suctionRowCount === 0` row/pixel unit, `isLock`, `Stack`, `Ice`, `Magnet`, `Shuffle`, or `AddSlot` max-count evidence (`AT-M7-RES-01..04` NOT VERIFIED).
- No implementation of Magnet, Shuffle, Stack, Ice, or `isLock`.
- No change to zero-suction default activation (`experimentalAllowZeroSuctionDefault` remains `false`).
- No M5/M6 production changes.
- Phase 7.3/7.4 acceptance IDs are not verified (except the regression check of existing M0–M6 tests, which passed).

---

## 6. Files Changed / Artifacts Produced This Session

**Changed (relative to starting tree):**

- `tests/e2e.mjs`
  - Removed 20 temporary `M7-03 step*` console logs.
  - Fixed two test defects in AT-M7-E2E-03 (Clear re-activation; slot-counter node path).

**New artifacts:**

- `test-results/m7-e2e/AT-M7-E2E-03-0.png`
- `test-results/m7-e2e/AT-M7-E2E-03-1.png`
- `test-results/m7-e2e/AT-M7-E2E-04-0.png`
- `test-results/m7-e2e/AT-M7-E2E-04-tundefined-repro.png`
- `reverse-engineering/M7_PHASE_7_1_IMPLEMENTATION_REPORT.md` (this file)
- `reverse-engineering/M7_PHASE_7_1_TEST_RESULTS.md`

No production files, existing tests, docs, or pre-existing artifacts were modified, and no commits were created.

---

## 7. Verdict

**ACCEPTED WITH LIMITATIONS.**

Phase 7.1 verification work is complete and honest: instrumentation removed, new E2E and campaign test coverage established, test defects fixed without weakening assertions, regression suite and build pass, and campaign conservation tests pass. However, Phase 7.1's browser E2E gate is **not fully green**: `AT-M7-E2E-03` and `AT-M7-E2E-04` remain **FAIL** because of three pre-existing application defects in frozen gameplay/rendering code (missing Clear board dimming, hardcoded upright authored buckets, and `tundefined` bucket labels). Fixing them requires an explicit exception to the Phase 7.1 freeze.
