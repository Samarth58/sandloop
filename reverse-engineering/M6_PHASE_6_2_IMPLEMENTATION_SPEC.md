# Sand Loop — M6 Phase 6.2 Implementation Specification (Economy, Hearts, Revive & Save Integration)

**Project:** `D:\sandloop`  
**Phase:** M6 Phase 6.2 (Parallel Preparation — Documentation Only)  
**Prerequisite / Dependency:** M6 Phase 6.1 (`src/game/authoredSandSim.js`, currently under repair by OpenCode; **NOT assumed complete or accepted**)  
**Rule:** Preserve strict isolation for `?mode=legacy-dev` and preserve 100% of M0–M5 passing tests (`tests/saveSystem.test.js`, `tests/heartsAndQuality.test.js`, `tests/progression.test.js`).

---

## 1. Evidence Classification Legend

Every requirement and value in this specification is tagged with its exact evidence level:
- **Runtime-observed:** Directly observed in v1.20.0 APK runtime captures (`reverse-engineering/m3/runtime/*`).
- **Configuration-verified:** Extracted from v1.20.0 `base.apk` `data.unity3d` (`GameEconomyConfig`, `GameCoreConfig`, `AddSlotBoosterConfig`, `LevelDifficultyConfig`, snapshot fetched 2026-11-27).
- **Statically-verified:** Verified in native IL2CPP disassembly (`libil2cpp.so`) or inspected directly in `D:\sandloop\src\`.
- **Inferred:** Derived from multiple verified pieces without direct runtime confirmation of the exact edge case.
- **Unknown:** Not recovered from static config, native code, or runtime captures; must remain gated or explicitly documented.

---

## 2. Exact Files, Functions & Data Structures Involved

| File | Current Symbols / Structures | Phase 6.2 Role |
|---|---|---|
| `src/game/runtimeConfig.js` | `AUTHORED_RUNTIME_CONFIG` (`hearts`, `rewards`, `revive`, `boosters`), `getReviveCost(paidRevivesUsed)`, `getWinRewardCoins(levelDifficulty, { withAd })` | Single source of truth for authored economy constants (already implemented & statically verified). |
| `src/game/heartsSystem.js` | `MAX_HEARTS` (`5`), `HEART_REGEN_INTERVAL_MS` (`300000`), `HEART_SINGLE_COST` (`50`), `HEART_FULL_COST` (`150`), `syncHeartsRegen`, `consumeHeart`, `getNextHeartRemainingMs`, `canPlayWithHearts`, `refillHeartsWithCoins`, `formatCountdown` | Parameterize `intervalMs` (including `consumeHeart`) and `maxHearts` / `cost` so authored mode passes `AUTHORED_RUNTIME_CONFIG.hearts` while legacy defaults remain unchanged. |
| `src/game/saveSystem.js` | `SAVE_KEY = 'sandloop_save_v1'`, `SAVE_VERSION = 2` (legacy) / `3` (authored), `DEFAULT_SAVE`, `validateSave(raw, levels)`, `loadSave(levels)`, `saveState(state, levels)`, `resetProgressState(currentState, levels)` | Extend v3 authored schema with `boosters: { clear, magnet, shuffle }` while keeping legacy v2 `validateSave` output shape **100% unchanged**. |
| `src/game/progression.js` | `completeLevel(saveData, levelIndex, { stars, rewardCoins }, levels)`, `selectLevel`, `getHighestUnlockedIndex`, `getLevelStatus`, `canSelectLevel` | Wire authored win reward coins via `getWinRewardCoins(level.levelDifficulty)` from caller (`src/main.js`); preserve `campaignIndex` + `currentCampaignGuid` separation. |
| `src/game/modals.js` | `OutOfHeartsModal` | Parameterize coin refill costs (`900` in authored mode; hide or gate legacy `+1 Heart (50 coins)` in authored mode since no single-heart cost exists in `GameEconomyConfig`). |
| `src/game/flowScreens.js` | `VictoryScreen`, `LevelFailedScreen` | Authored mode: omit invented 1–3 star display on `VictoryScreen` and show `25`/`50`/`75` coin reward; replace `LevelFailedScreen` (`+2 Slots` for `100` coins) with authored `OUT OF SLOT` revive modal (`900/1900/2900`, `-1` heart on decline/retry, hold-to-peek, non-dismissible backdrop). |
| `src/main.js` | `saveData` boot/ticker sync, `openOutOfHeartsModal`, `tryStartLevel`, `openRestartConfirmation`, win/lose handlers | Wire authored vs legacy-dev economy parameters, transactional coin/booster/revive deductions, and deferred `-1` heart deduction on lose/restart. |

---

## 3. Subsystem Specifications

### 3.1 Hearts System & Regeneration (`heartsSystem.js`, `modals.js`, `main.js`)

| Parameter / Behavior | Legacy (`?mode=legacy-dev`) | Authored (Default) | Evidence Classification |
|---|---|---|---|
| Max Hearts (`MAX_HEARTS`) | `5` | `5` (`AUTHORED_RUNTIME_CONFIG.hearts.maxHearts.value`) | **Runtime-observed** (`5 FULL` display); static `DefaultMaxLives` scalar **Unknown**. |
| Regen Interval (`intervalMs`) | `300,000 ms` (`5 min`) | `1,800,000 ms` (`30 min`, `AUTHORED_RUNTIME_CONFIG.hearts.regenIntervalMs.value`) | **Runtime-observed** (`27:40 -> 14:46` countdown in v1.20.0). |
| Full Refill Cost | `150` coins (`HEART_FULL_COST`) | `900` coins (`AUTHORED_RUNTIME_CONFIG.hearts.refillCost.value`) | **Configuration-verified** (`GameEconomyConfig.coinRefillLifeCost = 900`). |
| Single Heart Cost | `50` coins (`HEART_SINGLE_COST`) | **None / Not in config** | **Unknown** (absent from `GameEconomyConfig`; must not invent an authored single-heart coin price). |
| Timed Infinite Lives | N/A | Deferred (`InfiniteLivesEndUtc` from BattlePass) | **Configuration-verified** name, **Unknown** runtime integration (out of M6 scope). |

**Required Fixes & Behavior:**
1. **`consumeHeart(saveData, now = Date.now(), intervalMs = HEART_REGEN_INTERVAL_MS)`**:
   - **Static Gap Found:** Currently `consumeHeart` in `src/game/heartsSystem.js:33` does **not** accept `intervalMs` and calls `syncHeartsRegen(saveData, now)` with the `5 min` default. In authored mode, if a player has `< 5` hearts and `lastHeartAt` is `6` minutes old, `consumeHeart` would falsely grant `+1` heart before deducting `1`.
   - **Spec:** Add optional `intervalMs = HEART_REGEN_INTERVAL_MS` parameter to `consumeHeart` and forward it to `syncHeartsRegen(saveData, now, intervalMs)`.
2. **Authored Calls in `src/main.js`:**
   - Pass `authoredHeartIntervalMs = isAuthoredMode ? AUTHORED_RUNTIME_CONFIG.hearts.regenIntervalMs.value : HEART_REGEN_INTERVAL_MS` to **every** call of `syncHeartsRegen`, `consumeHeart`, `getNextHeartRemainingMs`, and `canPlayWithHearts` (boot line 130, `openOutOfHeartsModal` lines 667/672, `tryStartLevel` line 705, ticker line 1108, and lose/restart handlers).
   - Pass `cost = isAuthoredMode ? AUTHORED_RUNTIME_CONFIG.hearts.refillCost.value : HEART_FULL_COST` to `refillHeartsWithCoins` and `OutOfHeartsModal`.
3. **`OutOfHeartsModal` (`src/game/modals.js`):**
   - Accept `fullCost = HEART_FULL_COST`, `singleCost = HEART_SINGLE_COST`, and `allowSinglePurchase = true` (pass `allowSinglePurchase: !isAuthoredMode` in `src/main.js` so authored mode does not invent a `50`-coin single-heart purchase).
   - When `allowSinglePurchase` is `false`, hide `oneBtn` and center/show `fullBtn` (`Full Refill (900 coins)`) + `closeBtn` (`Back to Map`), and `resumeBtn` when a heart regenerates while open.
4. **Heart Deduction Timing:**
   - **Current Bug (`src/main.js:1293`):** Deducts `consumeHeart(saveData)` immediately when `sim.state === 'lost'` before the player chooses whether to revive.
   - **Spec (Authored Mode):**
     - Do **not** deduct a heart when `sim.state === 'lost'` opens the `OUT OF SLOT` modal.
     - Deduct `-1` heart (`consumeHeart(saveData, Date.now(), heartIntervalMs)`) **only** when:
       1. Player declines revive (`Retry Level` or `Home`/`Close` on `OUT OF SLOT`), **or**
       2. Player confirms mid-level restart in `RestartConfirmationModal` (`src/main.js:734`, **Runtime-observed** `-1 heart` on retry popup).
     - Accepting `Keep Playing` (revive) deducts coins and **0** hearts.
     - If `saveData.hearts <= 0` after declining revive and pressing `Retry Level`, `tryStartLevel` opens `OutOfHeartsModal`.

---

### 3.2 Rewards & Coin Economy (`runtimeConfig.js`, `progression.js`, `flowScreens.js`, `main.js`)

| Item | Legacy (`?mode=legacy-dev`) | Authored (Default) | Evidence Classification |
|---|---|---|---|
| Starting Coins | `1000` | `1000` (`coinStart`) | **Configuration-verified** (`GameEconomyConfig.coinStart`). |
| Win Reward (Normal, `levelDifficulty = 0`) | `50` | `25` | **Configuration-verified & Runtime-observed** (L12/L13 `+25`). |
| Win Reward (Hard, `levelDifficulty = 1`) | `50` | `50` | **Configuration-verified** (`coinWinRewardHard`). |
| Win Reward (SuperHard, `levelDifficulty >= 2`) | `50` | `75` | **Configuration-verified** (`coinWinRewardSuperHard`). |
| Win Reward ×2 Ad Doubling | N/A | Deferred (`levelShowX2Coin=99999` off in `GameCoreConfig`) | **Configuration-verified** values (`50/100/150`), **Unknown** live ad trigger. |
| Stars on Victory | `1–3` (`calculateLevelStars`) | **Omitted from authored `VictoryScreen` UI** | **Statically-verified** absence of star field in level data & `GameEconomyConfig`. |
| Clear Booster Coin Refill (when stock `0`) | N/A | `1800` | **Configuration-verified** (`coinBoosterClearCost`). |
| AddSlot Booster Cost (mid-level, L16+) | `75` (`SLOT_BOOST_COST`) / `100` (`+2`) | `900` | **Configuration-verified** (`coinBoosterAddSlotCost`). |
| Revive Cost Ladder | `100` (`+2 slots`) | `min(900 + 1000 * paidRevivesUsed, 2900)` (`900 → 1900 → 2900`) | **Configuration-verified & Native-verified** (`GameEconomyConfig` + `PersistCurrentCost`); why L16 first fail showed `1900` is **Inferred/Unknown**. |

**Required Behavior:**
1. **Win Handler (`src/main.js:1247-1291`):**
   - Compute `rewardCoins = isAuthoredMode ? getWinRewardCoins(currentLevel.levelDifficulty ?? 0) : 50`.
   - Pass `rewardCoins` to both `completeLevel(saveData, wonLevelIndex, { stars: starsEarned, rewardCoins })` and `new VictoryScreen({ ..., rewardCoins, showStars: !isAuthoredMode })`.
   - Persist immediately via `saveData = saveState(result.saveData)`.
2. **Coin Atomicity:**
   - Never mutate `saveData.coins` before verifying the target action succeeds (e.g., `applyAddSlotBooster()`, `applyClearRevive()`, `refillHeartsWithCoins()`).
   - Never allow `saveData.coins < 0` (`validateSave` clamps `Math.max(0, Math.floor(raw.coins))`).

---

### 3.3 Save & Persistence Integration (`saveSystem.js`)

**Storage Key:** `sandloop_save_v1`  
**Schema Versions:**
- `version: 2` — Legacy (`!isAuthoredLevels(levels)`): **MUST remain untouched** so existing legacy tests (`tests/saveSystem.test.js`) pass with exact `deepEqual`.
- `version: 3` — Authored (`isAuthoredLevels(levels)`):
  - Existing v3 fields: `version: 3`, `coins`, `hearts`, `lastHeartAt`, `currentLevelIndex`, `highestUnlockedLevelIndex`, `completedLevels`, `starsByLevel`, `soundEnabled`, `onboardingSeen`, `campaignFunnel`, `campaignIndex`, `currentCampaignGuid`, `authoredCompletedCampaignIndices`, `authoredStarsByCampaignIndex`, `authoredHighestUnlockedCampaignIndex`.
  - **New v3 field (`M6-SAVE-01`):**
    ```js
    boosters: {
      clear: 2,   // AUTHORED_RUNTIME_CONFIG.boosters.clear.initialStock.value
      magnet: 2,  // AUTHORED_RUNTIME_CONFIG.boosters.magnet.initialStock.value
      shuffle: 2, // AUTHORED_RUNTIME_CONFIG.boosters.shuffle.initialStock.value
    }
    ```
  - **Sanitization Rules in `validateSave(raw, levels)` (authored path only):**
    - If `raw?.boosters` is missing or not a plain object, default to `{ clear: 2, magnet: 2, shuffle: 2 }`.
    - For each key (`clear`, `magnet`, `shuffle`), if `Number.isFinite(raw.boosters[k])`, clamp `Math.max(0, Math.floor(raw.boosters[k]))`; otherwise use `AUTHORED_RUNTIME_CONFIG.boosters[k].initialStock.value` (`2`).
  - **`resetProgressState(currentState, levels)`:**
    - On authored reset, reset `boosters` to `{ clear: 2, magnet: 2, shuffle: 2 }`, `coins: 1000`, `hearts: 5`, `lastHeartAt: null`, `campaignIndex: 1`, `currentCampaignGuid: levels[0]?.guid ?? null`, while preserving `soundEnabled` and `onboardingSeen`.
  - **Booster Stock Persistence Flow:**
    - When `Clear` booster is used and stock `> 0`: decrement `saveData.boosters.clear -= 1`, persist via `saveState(saveData)`.
    - When `Clear` booster stock is `0` and player buys with coins (`1800`): check `saveData.coins >= 1800`, apply `sim.applyClearBooster(seatIndex)`, and only on `true` return deduct `saveData.coins -= 1800` and persist via `saveState(saveData)`.
    - Cancelling `Clear` (`X` button) before tapping a belt bucket spends **0** stock and **0** coins.

---

### 3.4 Game-Over, Revive & Progression Behavior (`flowScreens.js`, `progression.js`, `main.js`)

1. **Authored `OUT OF SLOT` Revive Flow (replaces `LevelFailedScreen` when `isAuthoredMode` is true):**
   - Triggered when `sim.state === 'lost'` (after Phase 6.1 4-frame debounce + `600ms`/`1500ms` delay).
   - **UI & Interaction (`VQA-05`, Runtime-observed):**
     - Title: `OUT OF SLOT`
     - Copy: `"Clear 1 bucket from the conveyor to save space!"`
     - Primary CTA: `Keep Playing` showing `getReviveCost(paidRevivesUsed)` (`900` / `1900` / `2900` coins).
     - Decline / Close / Retry CTA: shows `-1` heart badge.
     - `HOLD TO SEE THE BOARD` button: dims/hides modal overlay while pointer is held down (`pointerdown` → `pointerup`/`pointerupoutside`) so player can inspect the board/belt.
     - Outside-backdrop click: **0** dismissal (must not close modal or trigger revive/retry).
   - **Accepting `Keep Playing`:**
     - Check `saveData.coins >= cost` (where `cost = getReviveCost(paidRevivesUsed)`). If insufficient, shake/feedback (`Need ${cost - saveData.coins} more coins!`) and do **not** call `sim.applyClearRevive()`.
     - Call `sim.applyClearRevive()`. Only if it returns `true`:
       - Deduct `saveData.coins -= cost`
       - Persist `saveData = saveState(saveData)`
       - Increment `paidRevivesUsed` (or sync with `sim.paidRevivesUsed`)
       - Sync HUD, close modal, resume `sim.state === 'playing'`.
2. **Progression Behavior (`progression.js`):**
   - `completeLevel(saveData, levelIndex, { stars, rewardCoins }, levels)` marks `level.id` completed, advances `currentLevelIndex` (clamped at `maxIdx`), updates `highestUnlockedLevelIndex`, and writes `campaignIndex` + `currentCampaignGuid` + `authoredCompletedCampaignIndices` + `authoredHighestUnlockedCampaignIndex`.
   - Note: `authored-preview` levels (`partially_supported`, `unsupported`, or gated `suctionRowCount === 0`) cannot reach `sim.state === 'won'` or `'lost'`, so they never award coins, never deduct hearts, and never unlock the next level.

---

## 4. Phase 6.1 Dependencies & Interface Contract

Phase 6.2 **cannot** be wired end-to-end into live gameplay until Phase 6.1 (`src/game/authoredSandSim.js`) is repaired and accepted. Specifically, Phase 6.2 depends on Phase 6.1 providing:

| Phase 6.1 Interface | Required Contract for Phase 6.2 | Current Gap Observed (Do Not Assume Fixed) |
|---|---|---|
| `sim.state` | Transitions cleanly to `'won'` (`remainingGrains === 0`), `'lost'` (4-frame jam + delay), `'playing'`, or `'authored-preview'`. | Under repair by OpenCode. |
| `sim.applyClearBooster(seatIndex)` | Validates `state === 'playing'` and occupied `seatIndex`; returns `boolean`. Must **not** gate or mutate `saveData.boosters.clear` directly (or must accept external stock/coin check) so persistence stays in `saveSystem.js`. | WIP `authoredSandSim.js` decrements local `this.clearStock -= 1` without `> 0` guard or `saveData` sync. |
| `sim.applyAddSlotBooster()` | Validates `beltCapacity < 7`, increments `beltCapacity`, appends `null` to `this.belt`, returns `boolean`. | WIP `authoredSandSim.js:780` increments `beltCapacity` without `this.belt.push(null)`. |
| `sim.applyClearRevive()` | Validates `state === 'lost'`, clears `1` belt bucket (`reviveBucketCount`), resets `isJamming = false`, `isLose = false`, `loseCheckFrames = 0`, `loseDelayRemainingMs = 0`, sets `state = 'playing'`, returns `boolean`. Must **not** pretend to deduct coins internally. | WIP `authoredSandSim.js:792` computes `cost` locally without deducting `saveData.coins`, does not reset `loseDelayRemainingMs` or `isLose`, and does not drain matching sand for the cleared bucket. |

**Independent Phase 6.2 Work Possible Now (Before Phase 6.1 Acceptance):**
- Pure unit-level updates and tests for `heartsSystem.js`, `saveSystem.js` (v3 `boosters` schema + migration), `modals.js` (`OutOfHeartsModal` cost parameterization), and `flowScreens.js` (`VictoryScreen` starless authored mode & `OutOfSlotModal` UI component) can be designed and unit-tested against `AUTHORED_RUNTIME_CONFIG` independently of `AuthoredSandSimulation`.
