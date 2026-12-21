# Sand Loop — M6 Phase 6.2 Remaining Unknowns & Risks

**Project:** `D:\sandloop`  
**Phase:** M6 Phase 6.2 (Economy, Hearts, Revive & Save Integration)

---

## 1. Original-Game Unknowns Affecting Phase 6.2 (Do Not Invent)

| ID | Topic | What Is Known | What Remains Unknown | M6 Phase 6.2 Policy |
|---|---|---|---|---|
| `UNK-6.2-01` | **`DefaultMaxLives` Static Scalar** | Runtime-observed `5 FULL` display and `~30 min` countdown (`1,800,000 ms`). | Exact static scalar `DefaultMaxLives` / `MaxLives` in native config was not recovered. | Use `5` (`AUTHORED_RUNTIME_CONFIG.hearts.maxHearts.value`, labeled `Runtime verified`). |
| `UNK-6.2-02` | **Single-Heart Coin Refill** | `GameEconomyConfig.coinRefillLifeCost = 900` (full refill). | No single-heart coin price exists in `GameEconomyConfig` (unlike legacy `HEART_SINGLE_COST = 50`). | Hide `+1 Heart` coin purchase in authored `OutOfHeartsModal`; expose only `Full Refill (900 coins)`. |
| `UNK-6.2-03` | **Timed Infinite Lives (`InfiniteLivesEndUtc`)** | Field/feature name exists in BattlePass rewards (`10–90 min`). | Persistence format and interaction with heart deduction/regen. | Out of M6 scope; do not invent. |
| `UNK-6.2-04` | **Revive Cost Precedence & L16 `1900` First-Fail** | `GameEconomyConfig`: `coinReviveCost = 900`, `coinLoseStreak = 1000`, `coinLoseStreakMax = 2900`. Runtime L16 first fail showed `1900`. `GameDailyRewardConfig.reviveCoinCost = [300, 600, 900, 1200]` also ships (daily rewards disabled). | Whether L16 `1900` was `paidRevivesUsed = 1` or a remote `ConfigPlayerPrefsConfigPlayerPrefs` (`blackboardData.json`) override; whether `paidRevivesUsed` resets per level, per win, or per session. | Use `getReviveCost(paidRevivesUsed)` (`900 → 1900 → 2900`) per attempt/level; document `paidRevivesUsed` reset scope as **Inferred / Unknown**. |
| `UNK-6.2-05` | **`×2` Ad-Doubling & Win `%` Gem** | `coinWinRewardWithAds* = 50/100/150`; `levelShowX2Coin = 99999` (off in `GameCoreConfig`); `RvPayoutConfiguration` enables `×2` for Blended from L17. | Live ad trigger and exact meaning of win-screen `%` gem (`60%` L12, `80%` L13). | Award flat `25/50/75` via `getWinRewardCoins(levelDifficulty)`; omit unverified `%` gem and `×2` ad button. |
| `UNK-6.2-06` | **Exact Sequential Unlock Rule** | Sequential unlock implied by funnel ordering + map UI. | Exact code-side unlock predicate (complete-to-unlock vs gating). | Keep `progression.js` sequential unlock (`completeLevel` unlocks `idx + 1`). |
| `UNK-6.2-07` | **Post-Revive `ClearReviveDelivery` Target & Board State** | `ClearReviveDelivery` clears `clamp(reviveBucketCount, 1, 4)` (`1` in config) targets (`SandCollector::ResolveReviveTargets`). | Exact target slot selection when multiple belt slots are occupied and post-revive board drain state on device. | Handled by Phase 6.1 `AuthoredSandSimulation.applyClearRevive()` (`Inferred` deterministic first occupied slot). |

---

## 2. Migration, Backward-Compatibility, Reload & Corrupted-Save Risks

1. **Legacy v2 Test Regression Risk (`tests/saveSystem.test.js`):**
   - `tests/saveSystem.test.js:39` asserts `assert.deepEqual(reloaded, updated)` against a v2 object without `boosters`.
   - **Mitigation:** `validateSave(raw, levels)` must **only** attach `boosters` and v3 campaign fields when `isAuthoredLevels(levels)` is `true`, leaving the legacy v2 return shape byte-for-byte identical.
2. **Existing v1/v2/pre-6.2 v3 Save Migration:**
   - Players with existing `sandloop_save_v1` saves (v1, v2, or M2 v3) will have `raw.boosters === undefined`.
   - **Mitigation:** Default missing `boosters` to `{ clear: 2, magnet: 2, shuffle: 2 }` without resetting `coins`, `hearts`, `lastHeartAt`, `campaignIndex`, `currentCampaignGuid`, or `completedLevels`.
3. **Corrupted Save / Partial Field Corruption:**
   - Invalid JSON in `localStorage` resets to `DEFAULT_SAVE` (existing behavior; no backup slot exists).
   - Partial corruption (e.g., `coins: -50`, `hearts: 99`, `boosters: { clear: -1, magnet: NaN }`) must be clamped/sanitized in `validateSave` rather than crashing `main.js` or allowing negative coins/boosters.
4. **Heart Regen Clock-Skew / Reload Risk:**
   - If `lastHeartAt` is in the future relative to `Date.now()` (system clock moved back), `Math.max(0, now - lastHeartAt)` yields `0` elapsed, so `getNextHeartRemainingMs` returns `intervalMs` (`30:00`) cleanly without NaN or negative countdowns.
   - **Gap in `heartsSystem.js`:** `consumeHeart(saveData, now)` currently hardcodes `HEART_REGEN_INTERVAL_MS` (`5 min`) instead of accepting `intervalMs`. Must be fixed in Phase 6.2 Step 1, otherwise reloading or losing a heart >5 min after `lastHeartAt` will falsely grant a heart in authored mode.
5. **Non-Atomic Coin/Booster Deduction Risk:**
   - If `saveData.coins` is deducted before `sim.applyClearRevive()`, `sim.applyAddSlotBooster()`, or `sim.applyClearBooster()` returns `true`, a rejected/failed simulation call would silently burn player coins.
   - **Mitigation:** Always execute and verify the simulation mutation returns `true` **before** deducting coins/stock and calling `saveState(saveData)`.
6. **Phase 6.1 Dependency Risk:**
   - Phase 6.1 (`src/game/authoredSandSim.js`) is currently under repair and **not accepted**. Stage B (`src/main.js` live wiring) is blocked until Phase 6.1 passes independent acceptance audit.
