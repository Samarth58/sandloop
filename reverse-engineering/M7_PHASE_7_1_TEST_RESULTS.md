# Sand Loop — M7 Phase 7.1 Test Results

**Date:** 2026-12-21  
**Project:** `D:\sandloop`  
**Branch / HEAD:** `m2-authored-integration` @ `f394d93`  
**Runtime:** Node `v26.14.0` (Windows / PowerShell), Playwright `^1.66.0`, Vite `6.4.6`  
**Verdict:** **ACCEPTED WITH LIMITATIONS**

---

## 1. Final Verification Commands and Results

| Command | Timeout used | Exit | Duration | Result |
|---|---|---|---|---|
| `node tests/e2e.mjs` (final) | 300 s | 1 | 166.48 s | AT-M7-E2E-01 PASS, AT-M7-E2E-02 PASS, **AT-M7-E2E-03 FAIL**, **AT-M7-E2E-04 FAIL** |
| `node --test --test-name-pattern "AT-M7-CUR-02" tests/m7_curated_validation.test.js` | 300 s | 0 | 179.56 s | **PASS** (1/1 test, 77 levels) |
| `node --test tests/m7_curated_validation.test.js` (complete) | 900 s | 0 | 198.55 s | **4/4 PASS**, 0 fail, 0 skipped |
| `npm test` | 1200 s | 0 | 214.87 s | **166/166 PASS**, 0 fail, 0 skipped |
| `npm run build` | 180 s | 0 | ~8.8 s | **PASS** (790 modules, built) |

`npm test` consists of the 162 existing M0–M6 tests plus the 4 new M7 curated-validation tests = 166 total.

---

## 2. Browser E2E Results (`tests/e2e.mjs`)

Run against a fresh production build served by `vite preview`. Each M7 scenario used isolated pages, seeded `sandloop_save_v1`, console/pageerror listeners, explicit ticker-frame waits, and real pointer clicks. `sim.state` fast-forward to `'won'`/`'lost'` is used only to reach terminal screens deterministically.

| Acceptance ID | Status | Actual result |
|---|---|---|
| `AT-M7-E2E-01` | **PASS** | Victory reward granted once (`coins` increased once), held across ≥5 ticker frames, `VictoryScreen` → `Home` opens World Map, `sim.state === 'resolved'`, Map `Back` clears flow layer and does not duplicate coins. |
| `AT-M7-E2E-02` | **PASS** | Loss opens `OutOfSlotModal` with no heart deduction; outside-backdrop clicks do not dismiss; hold-to-peek dims card (`alpha < 0.35`) and release restores (`alpha > 0.95`); `Home` deducts exactly 1 heart and sets `sim.state === 'resolved'`; `Back` does not reopen modal or deduct a second heart across ≥5 frames. |
| `AT-M7-E2E-03` | **FAIL** | Clear cancel is free and restores label; Clear apply fills/exits bucket, decrements stock (or charges 1800 coins at 0 stock), and preserves coins; AddSlot grows capacity `5 → 6`, costs 900 coins, slot counter reads `0/6`, spacing lookup `0.9 → 0.75`. **Only failure:** Clear activation does not dim the board. |
| `AT-M7-E2E-04` | **FAIL** | On L2, `type === 2` cells render 0 bucket sprites and 0 `t2` labels; no forbidden `trolley`/`train`/`railway` text found in `upperArena`/`flowLayer`/`modalLayer`. **Only failure:** 4 ineligible buckets render upright instead of inverted. |

### 2.1 Failure detail — AT-M7-E2E-03

**Exact failing assertion (from final E2E output):**

```
AT-M7-E2E-03 failures:
- Clear activation did not visibly dim board (luminance 173.81 -> 173.81)
```

**Classification:** **Application defect** (not a test defect). No dim overlay exists in the frozen Clear activation code (`src/main.js:567-586`, `616-618`). Measured luminance was identical before and after (`173.81`), well above the required `< 0.85 × 173.81 = 147.74`.

**Screenshots:**

- `test-results/m7-e2e/AT-M7-E2E-03-0.png`
- `test-results/m7-e2e/AT-M7-E2E-03-1.png`

**Test defects found earlier in this scenario and fixed (no assertions weakened):**

1. The scenario did not re-activate `Clear` after cancelling before clicking the occupied belt cart. Fixed by adding the missing Clear activation click. Evidence this was a test defect: the zero-stock Clear sub-flow, which did re-activate Clear, passed all its apply/stock/coin assertions in the same run.
2. The slot-counter assertion read the `Clear` booster button's label node instead of the slot pill text node. Fixed to read `slotPillText` (`upperArena.children[8].children[2].text`).

After those fixes, the only remaining failure is the missing board dimming (application defect).

### 2.2 Failure detail — AT-M7-E2E-04

**Exact failing assertion (from final E2E output):**

```
AT-M7-E2E-04 failures:
- Bucket orientation mismatches (4): [{"cellIndex":10,"expected":"inverted","visualOrientation":"upright","rotation":0},{"cellIndex":11,"expected":"inverted","visualOrientation":"upright","rotation":0},{"cellIndex":12,"expected":"inverted","visualOrientation":"upright","rotation":0},{"cellIndex":13,"expected":"inverted","visualOrientation":"upright","rotation":0}]
```

**Classification:** **Application defect** (not a test defect). `src/main.js:656` (`renderAuthoredBucketBoard`) hardcodes `new HollowFloorTrolleyView(bucket.colorId, 'upright', ...)`, ignoring `sim.isBucketEligible(i)` / `getBucketEligibilityMap()`. Expected behavior per the acceptance checklist: `!eligible` buckets render inverted (`rotation ≈ Math.PI`).

**Screenshot:** `test-results/m7-e2e/AT-M7-E2E-04-0.png`

### 2.3 Explicitly required observations

1. **Clear activation currently produces no measurable board dimming.** Confirmed. Luminance `173.81 → 173.81`; the code path only changes the button label/toast and does not render any dim overlay. Application defect.
2. **Authored bucket orientation appears incorrect for ineligible buckets.** Confirmed on L2 for cell indices `10, 11, 12, 13`: expected `inverted`, rendered `upright` with `rotation: 0`. Application defect.
3. **Bucket labels currently render as `tundefined`.** Reproduced in the live app. Campaign L1 (`campaignIndex 1`) rendered 6 `tundefined` labels for 6 buckets; campaign L2 (`campaignIndex 2`) rendered 10 `tundefined` labels for 10 buckets. Root cause: `src/main.js:695` reads `bucket.cellType`, but `src/game/authoredBoard.js:26-33` never sets `cellType` on bucket objects, so every authored bucket emits `tundefined`. Evidence: live scene-text dump and `test-results/m7-e2e/AT-M7-E2E-04-tundefined-repro.png`. This is an application defect documented in addition to the current AT-M7-E2E-04 assertions (the acceptance text does not assert against `tundefined`).

---

## 3. Campaign Validation Results (`tests/m7_curated_validation.test.js`)

### 3.1 Independent AT-M7-CUR-02 run

Command: `node --test --test-name-pattern "AT-M7-CUR-02" tests/m7_curated_validation.test.js` (timeout 300 s).

- **Status:** PASS
- **Test body duration:** 178,902.98 ms (~178.9 s)
- **Process duration:** 179,381.97 ms (~179.4 s); wall-clock measured **179.56 s**
- **Levels simulated:** 77 zero-suction `playable` levels under explicit test-only `allowZeroSuctionDefault: true`
- **Ticks per level:** 200
- **Conservation:** `remainingGrains + drainedTotal === 1024` and per-colour conservation asserted after every tick; all passed
- **Failures / skipped:** 0 failures, 0 skipped

### 3.2 Complete file run

Command: `node --test tests/m7_curated_validation.test.js` (timeout 900 s).

| Test | Duration | Result |
|---|---|---|
| `M7-CUR setup: runtime campaign and curated metadata parse independently to expected counts` | 2.87 ms | PASS |
| `AT-M7-CUR-01: nine explicit-suction playable levels conserve 1,024 grains and per-colour totals across 200 ticks` | 19,829.19 ms | PASS |
| `AT-M7-CUR-02: all 77 zero-suction playable levels conserve 1,024 grains and per-colour totals under explicit test-only suction flag` | 177,731.01 ms | PASS |
| `AT-M7-CUR-03: all 1,654 partially-supported and unsupported levels stay authored-preview with zero exceptions and zero drain over 60 ticks` | 349.65 ms | PASS |
| **Total** | **198,380.43 ms (~198.4 s); wall-clock 198.55 s** | **4 pass, 0 fail, 0 skipped** |

### 3.3 Honest level-simulation accounting

- **Campaign partition verified:** 1,740 raw records = 86 playable (9 explicit-suction + 77 zero-suction), 1,592 partially_supported, 62 unsupported.
- **Curated 80-level metadata cross-check:** 80 unique rows, tier breakdown 9 playable / 66 partially_supported / 5 unsupported, GUID prefixes and names resolved to runtime records.
- **Actively gameplay-simulated:** **86 levels** (9 explicit-suction + 77 zero-suction), **200 `step(16)` ticks each** from `state === 'playing'`, checking total and per-colour conservation on every tick. Tests do not explicitly seat buckets in CUR-01/02, so this is settling/initialization gameplay simulation rather than a directed collection run.
- **Preview-gated only:** **1,654 levels**, **60 `step(16)` calls each**. Each initialized in `authored-preview`, threw 0 exceptions, stayed in `authored-preview`, kept `drainedTotal === 0` and `remainingGrains === 1024`. Because `AuthoredSandSimulation.step()` returns early outside `playing`, these 60 calls perform no grain simulation; this is a gate/safety check, not gameplay.
- **Do not read "1,740 levels" as "1,740 gameplay-simulated levels":** only 86 levels were gameplay-simulated; the remaining 1,654 were preview-gated only.
- **Failures:** none. **Skipped levels:** none.
- **Note:** `tests/m7_curated_validation.test.js` was not modified during this session.

---

## 4. Final Regression Verification

- **`npm test`:** 166 tests, 166 pass, 0 fail, 0 skipped, 0 todo; exit 0; 214.87 s.
  - Includes all 162 existing M0–M6 tests and the 4 M7 curated-validation tests.
  - Existing tests are byte-identical to the starting working tree (SHA-256 verified).
- **`npm run build`:** exit 0; 790 modules transformed; built in ~8.8 s.
- **`node tests/e2e.mjs`:** exit 1; 166.48 s; AT-M7-E2E-01/02 pass; AT-M7-E2E-03/04 fail on the pre-existing application defects above.
- **Complete `tests/m7_curated_validation.test.js`:** 4/4 pass, 0 fail, 0 skipped, 198.55 s.
- **Freeze check:** SHA-256 comparison against the starting tree shows only `tests/e2e.mjs` changed; all `src/**` and all other `tests/**` files are unchanged. Frozen flags remain `experimentalAllowZeroSuctionDefault = false`, `magnet.enabled = false`, `shuffle.enabled = false`, `maxConveyorSlotCount = 7`.

---

## 5. Acceptance ID Status

### 5.1 Phase 7.1 (in scope)

| ID | Status | Notes |
|---|---|---|
| `AT-M7-E2E-01` | **PASS** | Victory → Home → Map → Back, single reward, no duplicate coins. |
| `AT-M7-E2E-02` | **PASS** | Loss modal, backdrop, peek, Home/Back, single heart deduction, no reopen. |
| `AT-M7-E2E-03` | **FAIL** | Only remaining failure: Clear activation produces no visible board dimming (application defect). All other Clear/AddSlot assertions pass after test-defect fixes. |
| `AT-M7-E2E-04` | **FAIL** | Only remaining failure: ineligible authored buckets render upright instead of inverted (application defect). Additionally, `tundefined` labels were reproduced as an app defect. |
| `AT-M7-CUR-01` | **PASS** | 9 explicit-suction playable levels, 200 ticks, 1,024 total + per-colour conservation. |
| `AT-M7-CUR-02` | **PASS** | Independent run and full-file run; 77 zero-suction playable levels, 200 ticks, conservation under test-only flag; default gate remains `false`. |
| `AT-M7-CUR-03` | **PASS** | 1,654 non-playable levels remain `authored-preview`, 0 exceptions, 0 drain over 60 guarded steps. |

### 5.2 Other M7 IDs (Phase 7.2–7.4, not implemented in Phase 7.1)

| ID | Status | Notes |
|---|---|---|
| `AT-M7-RES-01` | **NOT VERIFIED** | Phase 7.2 research gate; out of scope. |
| `AT-M7-RES-02` | **NOT VERIFIED** | Phase 7.2 research gate; out of scope. |
| `AT-M7-RES-03` | **NOT VERIFIED** | Phase 7.2 research gate; out of scope. |
| `AT-M7-RES-04` | **NOT VERIFIED** | Phase 7.2 research gate; out of scope. |
| `AT-M7-SUC-01` | **NOT VERIFIED** | Phase 7.3; no zero-suction default activation implemented. |
| `AT-M7-SUC-02` | **NOT VERIFIED** | Phase 7.3; out of scope. |
| `AT-M7-MECH-01` | **NOT VERIFIED** | Phase 7.3; no `isLock` implementation. |
| `AT-M7-MECH-02` | **NOT VERIFIED** | Phase 7.3; no `Stack` implementation. |
| `AT-M7-MECH-03` | **NOT VERIFIED** | Phase 7.3; no `Ice` implementation. |
| `AT-M7-MECH-04` | **NOT VERIFIED** | Phase 7.3; out of scope. |
| `AT-M7-REG-01` | **PASS** | All 162 existing M0–M6 tests pass with 0 modified assertions. |
| `AT-M7-BST-01` | **NOT VERIFIED** | Phase 7.4; no Magnet implementation. |
| `AT-M7-BST-02` | **NOT VERIFIED** | Phase 7.4; out of scope. |
| `AT-M7-BST-03` | **NOT VERIFIED** | Phase 7.4; out of scope. |
| `AT-M7-BST-04` | **NOT VERIFIED** | Phase 7.4; no Shuffle implementation. |
| `AT-M7-BST-05` | **NOT VERIFIED** | Phase 7.4; out of scope. |
| `AT-M7-BST-06` | **NOT VERIFIED** | Phase 7.4; out of scope. |
| `AT-M7-REG-02` | **FAIL** | Criterion requires `npm test`, `vite build`, and Playwright E2E all pass with 0 failures. Unit tests and build pass, but E2E exits 1 on AT-M7-E2E-03/04 pre-existing app defects. No Phase 7.4 code exists; this ID is not a Phase 7.1 exit gate. |

---

## 6. Separation of Findings

### 6.1 New test coverage passing

- `AT-M7-E2E-01` and `AT-M7-E2E-02`: full live PixiJS authored-mode lifecycle (Victory and Loss paths) passes.
- `AT-M7-E2E-03` non-dimming sub-flows pass: Clear cancel free, Clear apply accounting, zero-stock 1800-coin path, AddSlot `5 → 6` with 900 coins, slot counter `0/6`, spacing `0.9 → 0.75`.
- `AT-M7-E2E-04` non-orientation sub-flows pass: 0 bucket sprites and 0 `t2` labels on `type === 2` cells; zero forbidden `trolley`/`train`/`railway` UI text.
- `AT-M7-CUR-01`, `AT-M7-CUR-02`, `AT-M7-CUR-03` all pass (4/4 test file, 0 skipped).
- `AT-M7-REG-01`: all 162 existing M0–M6 tests pass unchanged.

### 6.2 Existing application defects discovered

1. **Clear activation has no board dimming** — `src/main.js:567-586`, `616-618`; measured `173.81 → 173.81`. Causes AT-M7-E2E-03 FAIL.
2. **Ineligible authored buckets render upright** — `src/main.js:656` hardcodes `'upright'`; L2 cells 10–13 mismatch. Causes AT-M7-E2E-04 FAIL.
3. **Bucket labels render `tundefined`** — `src/main.js:695` reads non-existent `bucket.cellType`; reproduced on L1 (6/6) and L2 (10/10). Documented separately.

These defects were **not fixed** because Phase 7.1 is verification-only and frozen gameplay code must not be changed.

### 6.3 Test infrastructure limitations

- E2E depends on `vite build` + `vite preview` and fixed scene-graph child indices.
- E2E fast-forwards `sim.state` to terminal states (permitted); subsequent interactions are real.
- CUR-01/02 run 200 real ticks but do not explicitly seat buckets; no directed collection/win/loss scenario.
- CUR-03's 1,654 levels receive 60 early-return preview steps (gating/safety only).
- Long runtimes (~199 s campaign file; ~215 s `npm test`; ~166 s E2E).
- `tundefined` is reproduced by a one-off Playwright inspection, not by an assertion in the committed E2E suite.

### 6.4 Unverified behavior

- All Phase 7.2 research gates (`AT-M7-RES-01..04`).
- All Phase 7.3 early-campaign mechanics and zero-suction default activation (`AT-M7-SUC-01..02`, `AT-M7-MECH-01..04`).
- All Phase 7.4 Magnet/Shuffle booster behaviors (`AT-M7-BST-01..06`).
- `Magnet` and `Shuffle` remain disabled and gated; no `Stack`, `Ice`, or `isLock` implementation exists.
- `AT-M7-REG-02` full E2E-green condition is not met.

---

## 7. Verdict

**ACCEPTED WITH LIMITATIONS.**

Phase 7.1 verification is complete and honest: cleanup done, new E2E and campaign coverage in place, regression/build/campaign tests pass, and known pre-existing application defects are precisely documented with failing assertions and screenshots. The Phase 7.1 E2E acceptance gate remains **not fully green** (`AT-M7-E2E-03` and `AT-M7-E2E-04` FAIL) because of frozen application defects that were intentionally left unchanged.
