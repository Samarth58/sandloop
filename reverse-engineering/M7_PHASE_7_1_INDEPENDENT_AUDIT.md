# Sand Loop — M7 Phase 7.1 Independent Audit Report

**Project:** `D:\sandloop`  
**Role:** Independent Auditor (READ-ONLY)  
**Audited Reports:** `M7_PHASE_7_1_IMPLEMENTATION_REPORT.md`, `M7_PHASE_7_1_TEST_RESULTS.md`  
**Baseline Checklist:** `M7_PHASE_7_1_INDEPENDENT_AUDIT_CHECKLIST.md`  
**Verdict:** **ACCEPTED WITH LIMITATIONS**

---

## 1. Independent Verification Summary

| Check | Independent Result | Evidence / Reference |
|---|---|---|
| `npm test` (166 tests) | **PASS** (`166/166`, `0` fail, `0` skipped, `265,932.95 ms`) | Executed independently; includes all `162` M0–M6 tests + `4` tests in `tests/m7_curated_validation.test.js`. |
| `npm run build` | **PASS** (`vite build`, `790` modules, `7.35 s`, exit `0`) | Executed independently. |
| `node tests/e2e.mjs` | **EXIT 1** (`AT-M7-E2E-01` PASS, `AT-M7-E2E-02` PASS, `AT-M7-E2E-03` FAIL, `AT-M7-E2E-04` FAIL) | Executed independently against `vite preview`. |
| Freeze / Tree Preservation | **PASS** | `git status --short -- src/ tests/` shows only `tests/e2e.mjs` modified relative to the Phase 7.1 starting tree; `src/**` and all `tests/*.test.js` remain untouched. |

---

## 2. Acceptance Criteria Assessment

### 2.1 Browser E2E (`tests/e2e.mjs`)

| ID | Status | Independent Findings |
|---|---|---|
| `AT-M7-E2E-01` | **PASS** | Fast-forwards `sim.state = 'won'` (permitted by checklist), then uses real Playwright pointer clicks (`VictoryScreen.onHome` at `(304, 728)` and `LevelProgressionMapScreen` `Back` at `(42, 40)`) with deterministic `waitTickerFrames` checks. Verifies single coin grant, `sim.state === 'resolved'`, and `0` duplicate coins after `Back`. |
| `AT-M7-E2E-02` | **PASS (with coverage gap)** | Fast-forwards `sim.state = 'lost'`, then uses real pointer interactions for outside-backdrop clicks (`(500, 900)`, `(20, 200)`), `HOLD TO SEE THE BOARD` peek (`mouse.down`/`mouse.up` at `(270, 669)`), `Home` (`(144, 588)`), and `Map Back` (`(42, 40)`). **Discrepancy vs. checklist:** `tests/e2e.mjs` does **not** exercise `OutOfSlotModal` `Keep Playing` (revive) or `Retry` button clicks in Playwright (those remain covered in Node tests `tests/m6_phase6_2_stage_b.test.js` and `tests/m6_phase6_2_stage_b_fixes.test.js`). |
| `AT-M7-E2E-03` | **FAIL** (App Defect) | Real pointer clicks verify `Clear` cancel is free, `Clear` apply fills/exits belt bucket (both stock and `1800`-coin zero-stock paths), and `AddSlot` increments `beltCapacity` `5 → 6` (`900` coins, slot counter `0/6`). Spacing `0.9 → 0.75` is checked via `getSpacingForSlotCount(5/6)` rather than rendered cart coordinates. **Failure:** `Clear activation did not visibly dim board (luminance 173.81 -> 173.81)`. Confirmed in `src/main.js:567-586, 616-618` (no dim overlay exists) and `test-results/m7-e2e/AT-M7-E2E-03-0.png` / `AT-M7-E2E-03-1.png`. |
| `AT-M7-E2E-04` | **FAIL** (App Defect) | Verifies on L2 that `type === 2` cells render `0` bucket sprites and `0` `t2` labels, and `0` forbidden `trolley`/`train`/`railway` terms appear in visible UI layers. **Failure:** `Bucket orientation mismatches (4)` at `cellIndex` `10, 11, 12, 13` (expected `inverted`, rendered `upright` with `rotation: 0`). Confirmed in `src/main.js:656` (`new HollowFloorTrolleyView(bucket.colorId, 'upright', ...)` hardcodes `'upright'`) and `test-results/m7-e2e/AT-M7-E2E-04-0.png`. |
| `tundefined` Defect (Observed) | **FAIL** (App Defect, outside `AT-M7-E2E-04` assertions) | Visually confirmed across all buckets in `AT-M7-E2E-04-0.png` (L2), `AT-M7-E2E-03-1.png` (L9), and `AT-M7-E2E-03-0.png` (L251). Root cause confirmed: `src/main.js:695` reads `bucket.cellType`, which is omitted by `src/game/authoredBoard.js:26-33`. |

### 2.2 Campaign Validation (`tests/m7_curated_validation.test.js`)

| ID | Status | Independent Findings |
|---|---|---|
| `AT-M7-CUR-01` | **PASS** | Independently verified `9` explicit-suction `playable` levels (`1, 2, 3, 4, 9, 13, 251, 860, 1651`) run `200` `step(16)` ticks in `playing` state. `countBoardGrainsByColor(sim)` inspects actual `sim.board[y][x].hasGrain` cells on every tick (not cached counters alone) and confirms `1,024` total and per-colour conservation. |
| `AT-M7-CUR-02` | **PASS** | Independently verified `77` zero-suction `playable` levels remain `gameplayEligible: false` with `experimentalAllowZeroSuctionDefault === false`, and conserve `1,024` total + per-colour grains over `200` `step(16)` ticks under explicit test-only `allowZeroSuctionDefault: true`. Note: `CUR-01` and `CUR-02` test settling/initialization conservation without seating buckets on the belt. |
| `AT-M7-CUR-03` | **PASS** | Independently verified all `1,654` non-playable levels (`1,592` `partially_supported` + `62` `unsupported`, including `66 + 5` from `M4_CURATED_80_LEVELS.md`) initialize in `authored-preview`, execute `60` early-return `step(16)` calls with `0` exceptions and `drainedTotal === 0` (gating/safety check, not active gameplay). |

### 2.3 Regression & Out-of-Scope IDs

- `AT-M7-REG-01`: **PASS** — all `162` existing M0–M6 tests pass unmodified.
- `AT-M7-REG-02`: **FAIL** — `npm test` and `npm run build` pass, but `node tests/e2e.mjs` exits `1` on `AT-M7-E2E-03` / `AT-M7-E2E-04`.
- `AT-M7-RES-01..04`, `AT-M7-SUC-01..02`, `AT-M7-MECH-01..04`, `AT-M7-BST-01..06`: **NOT VERIFIED** (Phase 7.2–7.4 out of scope).

---

## 3. Report Accuracy & Discrepancies

`M7_PHASE_7_1_IMPLEMENTATION_REPORT.md` and `M7_PHASE_7_1_TEST_RESULTS.md` accurately report all test counts, commands, frozen-file preservation, and the three pre-existing application defects (`Clear` dimming, hardcoded `'upright'` buckets, `tundefined` labels). Two minor coverage discrepancies relative to `M7_PHASE_7_1_INDEPENDENT_AUDIT_CHECKLIST.md` are noted:
1. `AT-M7-E2E-02` in `tests/e2e.mjs` does not click `OutOfSlotModal` `Keep Playing` (revive) or `Retry` in Playwright.
2. `AT-M7-E2E-03` verifies `AddSlot` spacing (`0.9 → 0.75`) via `getSpacingForSlotCount(5/6)` rather than rendered cart coordinates.

---

## 4. Verdict Rationale

**ACCEPTED WITH LIMITATIONS:** Phase 7.1's verification deliverable is complete, honest, and preserves the M5/M6 production freeze (`166/166` tests and `vite build` pass). However, the browser E2E gate remains red (`AT-M7-E2E-03`, `AT-M7-E2E-04`, and `AT-M7-REG-02` **FAIL**) due to the three confirmed pre-existing application defects in `src/main.js` and `src/game/authoredBoard.js`, which must be resolved under an authorized fix before E2E can pass green.
