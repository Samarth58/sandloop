# Sand Loop — M6 Phase 6.2 Implementation Plan

**Project:** `D:\sandloop`  
**Phase:** M6 Phase 6.2 — Authored Economy, Hearts, Revive & Save Integration  
**Status:** Preparation Complete — **Ready for Implementation** (with explicit Phase 6.1 gate noted for live `main.js` wiring)

---

## 1. Execution Strategy & Isolation Rules

1. **Zero interference with Phase 6.1:** Do not touch `src/game/authoredSandSim.js` or `tests/m6_phase6_1.test.js`.
2. **Legacy isolation:** Every change to `heartsSystem.js`, `saveSystem.js`, `modals.js`, `flowScreens.js`, and `main.js` must preserve default legacy behavior when `isAuthoredMode === false` (`?mode=legacy-dev` or legacy `LEVELS` in Node tests).
3. **Two-stage rollout:**
   - **Stage A (Independent of Phase 6.1):** `heartsSystem.js`, `saveSystem.js`, `modals.js`, `flowScreens.js` UI components, and unit tests (`tests/m6_phase6_2.test.js`).
   - **Stage B (Gated on Phase 6.1 Acceptance):** `src/main.js` live win/lose/revive/booster/heart wiring with `AuthoredSandSimulation`.

---

## 2. Ordered Implementation Steps

### Step 1 — Parameterize `heartsSystem.js` (Stage A)
- **File:** `src/game/heartsSystem.js`
- **Changes:**
  - Add optional `intervalMs = HEART_REGEN_INTERVAL_MS` to `consumeHeart(saveData, now = Date.now(), intervalMs = HEART_REGEN_INTERVAL_MS)` and pass `intervalMs` to `syncHeartsRegen(saveData, now, intervalMs)`.
  - Keep `MAX_HEARTS = 5`, `HEART_REGEN_INTERVAL_MS = 5 * 60 * 1000`, `HEART_SINGLE_COST = 50`, `HEART_FULL_COST = 150` exported as legacy defaults.
- **Verification:** Existing `tests/heartsAndQuality.test.js` passes unchanged; new test verifies `consumeHeart` with `1_800_000 ms` (`30 min`) does not regenerate a heart at `6 min`.

### Step 2 — Extend `saveSystem.js` v3 Schema with `boosters` (Stage A)
- **File:** `src/game/saveSystem.js`
- **Changes:**
  - Import `AUTHORED_RUNTIME_CONFIG` from `./runtimeConfig.js`.
  - In `validateSave(raw, levels)`:
    - Keep `if (!isAuthoredLevels(levels)) return legacy;` **unchanged** (exact v2 shape).
    - In the authored v3 return block, sanitize `boosters`:
      - `clear`: integer `>= 0`, default `AUTHORED_RUNTIME_CONFIG.boosters.clear.initialStock.value` (`2`).
      - `magnet`: integer `>= 0`, default `AUTHORED_RUNTIME_CONFIG.boosters.magnet.initialStock.value` (`2`).
      - `shuffle`: integer `>= 0`, default `AUTHORED_RUNTIME_CONFIG.boosters.shuffle.initialStock.value` (`2`).
  - In `resetProgressState(currentState, levels)`:
    - When `isAuthoredLevels(levels)`, set `next.boosters = { clear: 2, magnet: 2, shuffle: 2 }`.
- **Verification:** `tests/saveSystem.test.js` passes unchanged; new tests verify v1/v2 → v3 migration, corrupted `boosters` sanitization, reload round-trip, and reset.

### Step 3 — Parameterize `OutOfHeartsModal` in `modals.js` (Stage A)
- **File:** `src/game/modals.js`
- **Changes:**
  - Add constructor options: `singleCost = HEART_SINGLE_COST`, `fullCost = HEART_FULL_COST`, `allowSinglePurchase = true`.
  - Use `fullCost` in button label (`Full Refill (${fullCost} coins)`) and insufficient-coin feedback (`Need ${fullCost - coins} more coins...`).
  - When `!allowSinglePurchase`, hide `oneBtn` and keep `fullBtn` + `closeBtn` + `resumeBtn` (on regen).
- **Verification:** `tests/heartsAndQuality.test.js` passes unchanged; new test verifies authored `OutOfHeartsModal` displays `900` coins and hides `+1 Heart`.

### Step 4 — Authored `VictoryScreen` & `OutOfSlotModal` in `flowScreens.js` (Stage A)
- **File:** `src/game/flowScreens.js`
- **Changes:**
  - Add `showStars = true` option to `VictoryScreen`: when `false` (authored mode), do not render the 3-star row; display `x${this.rewardCoins}` (`25`/`50`/`75`).
  - Add `OutOfSlotModal` (or authored mode branch) implementing:
    - Title `OUT OF SLOT`, copy `"Clear 1 bucket from the conveyor to save space!"`
    - `Keep Playing` button with coin cost `reviveCost` (`900`/`1900`/`2900`), disabled/shake feedback when `coins < reviveCost`
    - Close / Retry button with `-1` heart badge
    - `HOLD TO SEE THE BOARD` button that sets modal card/overlay alpha to `0` (or dims) while pointer is held
    - Non-dismissible backdrop (clicking outside does **not** close or trigger callbacks)
- **Verification:** Unit tests verify `VictoryScreen({ showStars: false, rewardCoins: 25 })` and `OutOfSlotModal` peek, backdrop non-dismissal, and insufficient-coin guard.

### Step 5 — Wire Authored Economy, Hearts, Revive & Save in `src/main.js` (Stage B — Gated on Phase 6.1)
- **File:** `src/main.js`
- **Changes:**
  - Define `heartIntervalMs = isAuthoredMode ? AUTHORED_RUNTIME_CONFIG.hearts.regenIntervalMs.value : HEART_REGEN_INTERVAL_MS` and `heartFullCost = isAuthoredMode ? AUTHORED_RUNTIME_CONFIG.hearts.refillCost.value : HEART_FULL_COST`.
  - Pass `heartIntervalMs` to all `syncHeartsRegen`, `consumeHeart`, `getNextHeartRemainingMs`, and `canPlayWithHearts` calls.
  - Pass `fullCost: heartFullCost, allowSinglePurchase: !isAuthoredMode` to `OutOfHeartsModal`.
  - On `RestartConfirmationModal` confirm in authored mode: deduct `-1` heart via `consumeHeart(saveData, Date.now(), heartIntervalMs)` and persist `saveState(saveData)` before `tryStartLevel`.
  - On `sim.state === 'won'` in authored mode: compute `rewardCoins = getWinRewardCoins(currentLevel.levelDifficulty ?? 0)`, pass to `completeLevel` and `VictoryScreen({ ..., showStars: false })`, persist `saveState`.
  - On `sim.state === 'lost'` in authored mode: open `OutOfSlotModal` **without** deducting a heart upfront; deduct `-1` heart only on decline (`onRetry` / `onHome`); on `onKeepPlaying`, check `saveData.coins >= cost`, call `sim.applyClearRevive()`, and only on `true` deduct `cost` and persist `saveState`.
  - Wire booster stock persistence (`saveData.boosters.clear`, `1800` refill, `900` AddSlot) transactionally with `saveState`.
- **Verification:** Full `node --test tests/*.test.js`, `npm run build`, and Playwright E2E checks.

---

## 3. Rollback & Safety Guardrails

- All legacy-dev paths remain untouched behind `isAuthoredMode` / `isAuthoredLevels(levels)`.
- No `localStorage` keys are renamed (`sandloop_save_v1` preserved).
- All Stage A changes can be landed and tested in isolation before Stage B touches `src/main.js`.
