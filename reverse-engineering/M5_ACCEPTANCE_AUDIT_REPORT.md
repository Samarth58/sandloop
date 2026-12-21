# Sand Loop — M5 Independent Acceptance Audit & M6 / Device QA Readiness

**Reviewer:** Independent Verification Workstream  
**Date:** 2026-12-20  
**M5 Decision:** **REJECT**

---

## 1. TASK 1 — M5 Independent Acceptance Audit (`REJECT`)

### 1.1 Exact Test Results
- **`node --test tests/*.test.js`:** **89 total | 87 pass | 2 fail | 0 skipped**.
  - Failing tests in `tests/m5_dedicated.test.js`:
    1. `M5-REGRESSION-02: board has grains after init` — `TypeError: Cannot read properties of undefined (reading '0')` at `tests/m5_dedicated.test.js:38:23`.
    2. `M5-REGRESSION-04: void tracking only departed buckets` — `TypeError: Cannot read properties of undefined (reading 'length')` at `tests/m5_dedicated.test.js:60:22`.
- **Independent Verification (`verify_m5.mjs` on `getAuthoredLevelFull(1)`):**
  - `sim.board.length === 0` (`_initBoard()` called with `undefined, undefined` in constructor; `_initFromDescriptor()` early-returned).
  - `sim.colourGrainTotals === {}`, `sim.capacities === {}`, `sim.belt === undefined`.
  - `sendBucketToBelt(0)` returns `false`.

### 1.2 Critical & High-Severity Defects in `src/game/authoredSandSim.js`

| Severity | Defect | Exact Location | Reproducible Impact |
|---|---|---|---|
| **CRITICAL** | **Descriptor Schema Mismatch (`cellData` vs `bucketBoard`)** | `authoredSandSim.js:45-50` | `getAuthoredLevelFull(id)` returns `{ cols: 32, rows: 32, customGrid, bucketBoard: { cols, rows, cells } }` with **no** top-level `cellData`. `_initFromDescriptor()` checks `if (!cellData ...)` and early-returns, leaving `sim.board = []` and `sim.belt = undefined`. |
| **CRITICAL** | **Grain Board Sized to Bucket Board & Not Read from `customGrid`/`chunks`** | `authoredSandSim.js:73, 110-128` | Even when `cellData` is supplied, `_initBoard(cols, rows)` uses bucket-board dimensions (`4×4..8×8`) instead of `32×32` (`1,024` grains) and assigns `(y * cols + x) % 16` instead of `chunks` / `customGrid` colours. |
| **CRITICAL** | **`colourGrainTotals` Sums Bucket Colour Index (`b.value`) Instead of Grain Counts** | `authoredSandSim.js:86-90` | Loops over `this.buckets` adding `b.value` (the colour ID `0, 1, 2...`!) instead of counting grains in `chunks`/`customGrid`. Colour `0` always gets `0` total grains and `0` capacity. |
| **CRITICAL** | **Broken Bottom-Edge Collection (`_collectAtBeltStep`)** | `authoredSandSim.js:169-199` | Computes `effectiveSuctionRows` and **never uses it**. Does not inspect `this.board` bottom rows, does not clear `cell.hasGrain`, and drains `Math.min(colourGrains - filled, capacity - filled)` in a single step. |
| **CRITICAL** | **Broken Settling & Blocker Collision (`_settleGrains`)** | `authoredSandSim.js:201-363` | Calls `this._getCellTypesMap()` (which returns a flat map, while `_checkBucketEligibility` destructures `{ width, height, cellTypes }`), checks `if (!hasVoid) continue` (only moving grains *at* void coordinates, never grains *above* voids), and skips `x - 1` on the first diagonal down-left iteration (`line 287` + `291`). |
| **HIGH** | **Broken Eligibility Recompute (`_checkBucketEligibility`)** | `authoredSandSim.js:424-459` | Checks `idx !== 0` (always ignores bucket `0`, not the start bucket) and iterates `this.buckets` (never mutated on departure) instead of `this.tray`, so departed buckets continue blocking BFS. Also destructures `{ width, height, cellTypes }` from `_getCellTypesMap()`, which returns `{}` without `width`/`height`/`cellTypes`. |
| **HIGH** | **Broken Jam/Fail Debounce (`_checkWinLose`)** | `authoredSandSim.js:371-377` | Requires `this.drainedTotal === 0` (impossible to lose after any earlier drain), never increments `loseCheckFrames`, and never decrements `loseDelayRemainingMs` in `step(dt)`. |

### 1.3 Required M5 Fixes Before Re-Audit
1. Bind `_initFromDescriptor()` to `getAuthoredLevelFull()`'s actual structure (`customGrid` `32×32` for sand grains, `bucketBoard` for board cells) **and** support raw `cellData`/`chunks` if passed in unit fixtures.
2. Initialize `this.board` as `32×32` (`1,024` grains) from `customGrid`/`chunks`, and compute `colourGrainTotals` from those `1,024` grains.
3. Implement real bottom-edge suction (`effectiveSuctionRows`) that removes matching-colour grains from `this.board` bottom rows, preserves grain identity/colour, and enforces `remainingGrains + drainedTotal === 1024`.
4. Fix `_settleGrains()` so untouched boards never shift, grains above drained/void cells settle straight (`straightMoveStep`) and diagonally (`diagonallyMoveStep`), and `type=2` blockers are never entered.
5. Fix `_checkBucketEligibility()` to check live `this.tray` (excluding only the target bucket) and fix `_checkWinLose()` debounce/timer progression.

---

## 2. TASK 2 — M6 Acceptance Readiness Checklist

Mandatory visual gates from [M8_VISUAL_QA_BASELINE.md](file:///d:/sandloop/reverse-engineering/M8_VISUAL_QA_BASELINE.md) + booster verification from [M4_MECHANIC_INVENTORY.md](file:///d:/sandloop/reverse-engineering/M4_MECHANIC_INVENTORY.md):

- [ ] **`VQA-01` (Critical — Type-2 Blockers):** `type === 2` cells render as grey solid blocker tiles (`0` bucket sprites, `0` `t2` debug labels) on L2, L14, L16.
- [ ] **`VQA-02` (Critical — Bucket Orientation):** `!eligible` buckets render upside-down; `eligible` buckets render upright; departure flips newly reachable buckets in place without row shifting.
- [ ] **`VQA-03` (High — 4-Button Booster Bar):** Bottom HUD renders `Clear` (L6), `Magnet` (L8), `Shuffle` (L11), `AddSlot/+1` (L16) with padlock/`Level N` badges when locked:
  - **Clear:** Verified active — dims board, tooltip `"CLEAR — Instantly fill a bucket with the correct color"`, `X` cancel, vacuum/credit on belt bucket tap, stock decrement on apply.
  - **AddSlot:** Verified active at L16+ — `900` coins, `+1` seat, `SpacingFor` compression, refused at `maxCount`.
  - **Magnet & Shuffle:** Explicitly gated/disabled until runtime targeting (`Magnet`) and permutation scope (`Shuffle`) are verified.
  - **No Hammer / No Wand:** Confirmed absent from v1.20.0; must NOT be added.
- [ ] **`VQA-04` (High — Belt Seats, Counter & %):** `5` circular seat markers (`m_SpacingBetweenSlots`), `N/M` counter (`0/5` L1/L14, `4/5` L16), and `Math.floor(fill * 100) + "%"` under seated buckets.
- [ ] **`VQA-05` (High — `OUT OF SLOT` Revive Modal):** Title `OUT OF SLOT`, `Clear 1 bucket from the conveyor to save space!`, `Keep Playing` (`900`/`1900`/`2900` ladder), `-1` heart on close/restart, `HOLD TO SEE THE BOARD` peek, `0` outside-tap dismissal.
- [ ] **`VQA-06` (High — Conveyor-Only Identity):** `0` occurrences of `trolley`, `train`, or `railway` in `authored`-mode UI text, CSS, or sprites (`flowScreens.js`, `railwayView.js`, `modals.js`).

---

## 3. TASK 3 — Campaign Validation (80-Level Set vs. `1,740` Database)

| Coverage Dimension | Status | Exact Counts & Evidence |
|---|---|---|
| **Static Schema Coverage** | **Verified (`80/80` unique)** | `80` unique levels, `80` unique `SL_xxxx` names, `80` unique GUIDs, `0` mismatches against `control-20261117.json`. Covers `100%` of cell types (`0,1,2,30..250`), flags (`isLock,isSticky,isSwitch`), `15` non-empty `mechanics` keys, difficulties (`0,1,2`), grid sizes, sand steps, and orphan-colour cases (`>= 2` levels per feature where `>= 2` exist in `1,740`). |
| **Implemented Mechanic Coverage** | **0% End-to-End (Blocked by M5)** | `AuthoredSandSimulation` currently early-returns on `getAuthoredLevelFull()` (`M5 REJECT`), and M6 has not wired `authoredSandSim.js` into `main.js`/`sandSim.js`. |
| **Actual Playable Level Coverage** | **Target: `86` / `1,740` (`9` un-gated)** | `9` `playable` (`suctionRowCount > 0`), `77` `playable` (`suctionRowCount === 0`, gated behind `experimentalAllowZeroSuctionDefault: false`), `1,592` `partially_supported` (unimplemented `type >= 30` / `17` `mechanics` keys -> `authored-preview`), `62` `unsupported` (orphan colours -> `authored-preview`). |

---

## 4. TASK 4 — Real-Device / Mobile QA Test Plan (Post-M6)

| Test ID | Scenario | Steps | Expected Pass Criterion |
|---|---|---|---|
| `DQA-01` | **Touch & Bucket Selection** | Tap eligible upright bucket, then tap ineligible inverted bucket and `type=2` blocker on L14/L16. | Eligible bucket hops to belt; ineligible bucket plays stuck feedback without consuming belt slot; `type=2` blocker is non-interactive. |
| `DQA-02` | **Conveyor Movement & Fill %** | Send 2–3 matching/non-matching buckets on L14. | Buckets seat at `0/5 -> 3/5`, wrap smoothly, non-matching stay `0%`, matching increment `%` from bottom-edge suction and exit at `100%`. |
| `DQA-03` | **Booster Activation (Clear & AddSlot)** | Activate `Clear` at L6+ and cancel (`X`), then activate and tap belt bucket; test `AddSlot` at L16. | Cancel refunds stock; apply vacuums matching sand, credits picture, decrements stock; `AddSlot` adds 6th seat and compresses spacing (`0.9 -> 0.75`). |
| `DQA-04` | **Win & Failure / Revive** | Complete L1/L14 (`0` grains left); intentionally jam L16 (`5/5` no match). | Win awards `25/50/75` by `levelDifficulty`; jam debounces (`0.6s`/`1.5s`), opens `OUT OF SLOT` (`1900`/ladder), outside tap ignored, decline deducts `1` heart. |
| `DQA-05` | **Pause / Resume & Lifecycle** | Background browser/app mid-level for 30s, return, and open/close Settings modal. | Conveyor/simulation pauses cleanly on modal/background, resumes without grain loss or duplicate ticks, heart timer advances accurately. |
| `DQA-06` | **Level Transitions & Save Persistence** | Win a level, advance to next, refresh browser / relaunch app. | `campaignIndex`, `currentCampaignGuid`, coins, hearts, `lastHeartAt`, and booster stocks persist in `sandloop_save_v1` (`v3` schema). |
