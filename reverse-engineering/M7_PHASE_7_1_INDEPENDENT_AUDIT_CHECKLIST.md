# Sand Loop — M7 Phase 7.1 Independent Audit Checklist

**Project:** `D:\sandloop`  
**Role:** Independent Auditor (READ-ONLY)  
**Target:** M7 Phase 7.1 (`tests/e2e.mjs` authored E2E extensions + curated/campaign validation tests)  
**Reference Docs:** `M7_IMPLEMENTATION_SPEC.md`, `M7_IMPLEMENTATION_PLAN.md`, `M7_ACCEPTANCE_TESTS.md`, `M7_DEPENDENCY_AND_REGRESSION_MATRIX.md`, `M7_REMAINING_UNKNOWNS.md`, `M5_M6_M7_AUDIT_CRITERIA.md`, `M4_CURATED_80_LEVELS.md`

---

## Critical Risks Identified During Preparation

1. **Test-Only State Manipulation vs. Real User Interaction (`tests/e2e.mjs`)**: Because winning or filling all 5 belt slots naturally in Playwright can be slow, tests may be tempted to mutate `sim.state = 'won'` / `'lost'` or call `window.__sandloop` helpers instead of clicking real UI targets (`VictoryScreen`, `OutOfSlotModal`, `LevelProgressionMapScreen`, booster buttons, tray buckets). Any test that bypasses real canvas/button clicks for navigation, revive, retry, Clear, AddSlot, peek, or backdrop dismissal fails to runtime-verify `src/main.js`.
2. **Runtime Descriptor vs. Raw Record Trap (`assessLevelCapability`)**: Calling `assessLevelCapability()` on runtime descriptors (`getAuthoredLevelDescriptors()` / `getAuthoredLevelFull()`) returns `tier: 'unsupported', isMalformed: true` because it expects raw `cellData` and `chunks`. Campaign validation must verify raw `control-20261117.json` records *and* runtime descriptor `.capability` fields independently.
3. **Structural Validation ≠ Gameplay Simulation**: Asserting `descriptor.capability.tier` or `totalGrains === 1024` at initialization is structural only; `AT-M7-CUR-01..03` require actual `sim.step(...)` execution and per-colour + total conservation checks.
4. **Cross-Test State Leakage & Arbitrary Sleeps**: Reusing a single browser context/page or `localStorage` across scenarios can mask duplicate-reward or heart-deduction bugs; arbitrary `waitForTimeout(ms)` sleeps can hide race conditions or cause flaky passes.

---

## A. Browser E2E Verification (`AT-M7-E2E-01..04`)

Every E2E scenario MUST run against a fresh production preview (`vite build` + `vite preview`) in an isolated browser page/context with explicit `sandloop_save_v1` seeding and console/pageerror listeners.

| Acceptance ID | Scenario | Actual User Interaction | Expected Visible UI | Expected Underlying State Change | Duplicate / Reopen Detection & Failure Evidence | Pass / Fail Conditions |
|---|---|---|---|---|---|---|
| `AT-M7-E2E-01` | **Victory → Home → Progression Map → Back** | Reach victory on an eligible authored level; click `Home` on `VictoryScreen`; wait for `LevelProgressionMapScreen`; click `Back`. | `VictoryScreen` appears with authored reward (`25`/`50`/`75`, no stars); transitions to `LevelProgressionMapScreen`; `Back` closes map without reopening `VictoryScreen`. | `saveData.coins` increments **once** by expected reward; `terminalGuard.markVictoryHome(sim)` sets `sim.state === 'resolved'`; `localStorage` matches. | Advance `>= 5` ticker frames after `Back` and assert `saveData.coins`, `localStorage` coins, and `flowLayer.children.length === 0` remain unchanged. Capture full-page PNG + console/state dump on failure. | **PASS:** Single coin grant, `sim.state === 'resolved'`, no `VictoryScreen` reopen after `Back`. **FAIL:** Duplicate coins, `VictoryScreen` reopens, or `Home`/`Back` clicks bypassed via JS. |
| `AT-M7-E2E-02` | **Loss → Peek / Backdrop → Revive / Retry / Home → Back** | Trigger loss (`OutOfSlotModal`); (a) click outside modal backdrop; (b) pointer-down & release on `HOLD TO SEE THE BOARD`; (c) click `Keep Playing` (with >=900 coins); (d) on a fresh loss, click `Home` → `Back`, and on another loss click `Retry`. | `OUT OF SLOT` modal visible; outside click does **not** dismiss; hold-to-peek dims modal (`alpha < 0.35`) and restores on release; `Keep Playing` closes modal & clears 1 belt bucket; `Home → Back` does not reopen modal; `Retry` reloads level. | (a) `flowLayer` still has `OutOfSlotModal`; (b) `sim.state` stays `'lost'` during peek; (c) `Keep Playing` deducts `getReviveCost(0)` (`900`), `paidRevivesUsed === 1`, `sim.state === 'playing'`; (d) `Home` deducts `1` heart, sets `sim.state === 'resolved'`; `Retry` deducts `1` heart and creates new `sim` (`playing`). | After `Home → Back`, advance `>= 5` ticker frames and assert `saveData.hearts` did **not** drop a second time and `flowLayer` stays empty. Capture PNG + modal/heart state on failure. | **PASS:** All 4 sub-flows (backdrop, peek, revive, home→back, retry) match expected UI and economy/state transitions. **FAIL:** Outside click dismisses, peek doesn't dim/restore, double heart loss, modal reopens, or `Retry` fails to reset run. |
| `AT-M7-E2E-03` | **Clear & AddSlot Boosters (Live UI)** | Seat an eligible bucket on belt; click `Clear` button -> click `X` cancel; click `Clear` -> click occupied belt bucket; on L16+ (with >=900 coins), click `AddSlot`. | `Clear` dim overlay + `"CLEAR — Instantly fill a bucket with the correct color"` + `X` appear; `X` cancels cleanly; clicking belt bucket fills/exits bucket; `AddSlot` increments visible belt seats (`5 → 6`) and updates `N/M` counter. | Cancel leaves `boosters.clear` and `coins` unchanged; apply decrements `boosters.clear` by `1` (or `1800` coins if stock `0`) and credits/removes matching grains; `AddSlot` deducts `900` coins and updates `sim.beltCapacity === 6` with spacing `0.75`. | Verify `localStorage` persistence matches `saveData` after each action; verify `Clear` on `0` matching grains (if covered in E2E or unit) never charges. Capture PNG + belt/save dump on failure. | **PASS:** Cancel is free; Clear apply + AddSlot update both PixiJS UI and `saveData`/`localStorage`. **FAIL:** Cancel spends stock, Clear/AddSlot skips real button/bucket click, or spacing/counter UI mismatches `sim`. |
| `AT-M7-E2E-04` | **Visual Parity (`VQA-01..06`)** | Load authored level with `type === 2` blockers and both eligible & ineligible buckets (e.g., L2). | `type === 2` cells show solid grey tiles with `0` bucket sprites and `0` `t2` labels; `!eligible` buckets render inverted (`rotation ≈ Math.PI`); `eligible` buckets upright; `0` occurrences of `trolley`, `train`, `railway` in visible UI text. | `sim.getBucketEligibilityMap()` matches rendered upright/inverted orientation for every live tray bucket. | Walk `upperArena`, `flowLayer`, `modalLayer` text/sprite nodes via Playwright evaluation. Capture PNG on mismatch. | **PASS:** Zero `t2`/bucket artifacts on `type === 2`, 100% orientation match, zero forbidden legacy terms. **FAIL:** Any mismatch, missing tray view, or legacy train/trolley copy in authored mode. |

---

## B. Campaign Validation (`AT-M7-CUR-01..03`)

Independent audit MUST verify **both** raw `src/data/original/control-20261117.json` classification **and** actual simulation execution (not structure alone).

| Acceptance ID | Check | Required Evidence & Method | Pass / Fail Conditions |
|---|---|---|---|
| `AT-M7-CUR-01` | **1,740 Source Partition & 9 Explicit-Suction Playable Levels** | Independently run `assessLevelCapability(level)` on all `1,740` raw records in `control-20261117.json` and assert exact mutually exclusive counts: `86` `playable` (`9` with `suctionRowCount > 0` & `gameplayEligible: true`; `77` with `suctionRowCount === 0` & `gameplayEligible: false`), `1,592` `partially_supported`, `62` `unsupported`. Instantiate `AuthoredSandSimulation` for all `9` explicit-suction levels (`1, 2, 3, 4, 9, 13, 251, 860, 1651`), send eligible buckets, and run `>= 200` `step()` ticks. | **PASS:** Exact `9 / 77 / 1,592 / 62` partition; all `9` enter `'playing'` by default and maintain `remainingGrains + drainedTotal === 1024` + per-colour conservation. **FAIL:** Any count drift, default enabling of zero-suction levels, or conservation violation. |
| `AT-M7-CUR-02` | **Curated 80-Level Integrity & 77 Zero-Suction Simulation** | Cross-check all `80` levels listed in `M4_CURATED_80_LEVELS.md` (unique `SL_xxxx` names, exact tier breakdown: `9` playable, `66` partially_supported, `5` unsupported). Run `AuthoredSandSimulation` with explicit test-only `allowZeroSuctionDefault: true` on all `77` zero-suction `playable` levels (`>= 200` `step()` ticks with bucket sends). | **PASS:** All `80` curated levels match spec without missing/duplicate entries; all `77` zero-suction levels maintain `1,024`-grain and per-colour conservation under the test-only flag. **FAIL:** Unhandled exceptions, grain drift, or production default `experimentalAllowZeroSuctionDefault` changed from `false`. |
| `AT-M7-CUR-03` | **Preview Gate for 1,654 Non-Playable Levels** | Instantiate `AuthoredSandSimulation` (default options) across all `1,592` `partially_supported` and `62` `unsupported` levels (`1,654` total) and execute `step()` ticks. | **PASS:** Every non-playable level initializes in `'authored-preview'`, throws `0` exceptions, and keeps `drainedTotal === 0` (`sim.state` never becomes `'playing'`, `'won'`, or `'lost'`). **FAIL:** Any non-playable level enters `'playing'` or throws during `step()`. |

---

## C. Test Quality & Playwright Best-Practice Audit

Auditors MUST inspect the actual test code in `tests/e2e.mjs` and `tests/m7_curated_validation.test.js` and **REJECT** if any of the following red flags appear:

1. **Helper-Only / Bypassed UI Assertions**: Calling `sim.sendBucketToBelt()`, `terminalGuard.markVictoryHome()`, or `applyAuthoredClearBooster()` directly inside `page.evaluate()` as a substitute for clicking the real rendered PixiJS buttons/buckets. *(Note: `sim.state = 'won'`/`'lost'` setup may be acceptable only if clearly documented as a fast-forward trigger, provided all subsequent user clicks on `VictoryScreen` / `OutOfSlotModal` / `LevelProgressionMapScreen` are real pointer interactions.)*
2. **Cached-Counter-Only Assertions**: Checking only `sim.remainingGrains` or `saveData.coins` in memory without verifying actual board grain counts (`board[y][x].hasGrain`) and persisted `localStorage.getItem('sandloop_save_v1')`.
3. **Hardcoded Unjustified Expected Values**: Magic numbers without provenance in `AUTHORED_RUNTIME_CONFIG` or `control-20261117.json`.
4. **Tautological / Weak Assertions**: Tests that can pass even if the feature is broken (e.g., checking `coins >= 0` instead of exact delta, or not advancing ticker frames after `Home → Back` to catch re-triggering).
5. **Shared State / `localStorage` Leakage**: Reusing one `Page` or `BrowserContext` across scenarios without clearing `localStorage` / creating a fresh `browser.newPage()`.
6. **Arbitrary Sleep Synchronization**: Using `waitForTimeout(ms)` / `setTimeout` instead of deterministic condition waits (`waitForFunction`, ticker frame callbacks, state assertions) — any new `waitForTimeout` in Phase 7.1 scenarios must be flagged.

---

## D. Regression Protection & Freeze Check

| Check | Verification Method | Pass / Fail Conditions |
|---|---|---|
| **M0–M6 Test Suite Intact** | Run `npm test` and inspect `git diff` on all existing `tests/*.test.js` (excluding Phase 7.1 additions). | **PASS:** All `162` existing M0–M6 tests remain unmodified and pass (`0` skipped, `0` failed, `0` weakened assertions). **FAIL:** Any existing M0–M6 test edited, deleted, skipped, or failing. |
| **M5/M6 Production Freeze** | Inspect `git diff src/`. | **PASS:** Zero unauthorized edits to `src/game/*`, `src/main.js`, `src/data/original/control-20261117.json`, or `runtimeConfig.js` (especially `experimentalAllowZeroSuctionDefault: false`, `magnet/shuffle.enabled: false`, `maxConveyorSlotCount: 7`). **FAIL:** Any unapproved production change, experimental gate opened by default, or trolley/train mechanic introduced. |
| **Production Build** | Run `npm run build`. | **PASS:** `vite build` exits `0`. **FAIL:** Build error or broken bundle. |

---

## Known Limitations (Expected & Acceptable in Phase 7.1)
- Phase 7.1 is verification-only; `77` zero-suction levels remain preview-gated by default, `Magnet` (`L8`) and `Shuffle` (`L11`) remain disabled, and `1,654` non-playable levels remain in `authored-preview` pending Phase 7.2 research.
- Fast-forwarding `sim.state` to `'won'` or `'lost'` in `tests/e2e.mjs` (to reach `VictoryScreen` / `OutOfSlotModal` deterministically) is an acceptable test harness shortcut **only** if all modal/screen interactions, ticker ticks, and persistence checks afterward are genuine.
