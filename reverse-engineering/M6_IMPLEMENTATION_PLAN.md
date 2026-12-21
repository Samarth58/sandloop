# Sand Loop — M6 Implementation Plan

**Project:** `D:\sandloop`  
**Prerequisite:** M5 Accepted (`AuthoredSandSimulation`)  
**Rule:** Keep `?mode=legacy-dev` strictly isolated and preserve all M0–M5 passing tests.

---

## Ordered Implementation Phases

### Phase 6.1 — Simulation Extensions in `src/game/authoredSandSim.js`
1. **Pre-filled Belt Buckets (`beltBucketData`):** During `_initFromDescriptor()`, validate and seat `descriptor.beltBucketData` entries (`0 <= slot < beltCapacity`, slot empty, valid colour) and compute capacities accounting for pre-seated buckets.
2. **Eligibility Map Helper:** Expose `getBucketEligibilityMap()` (wrapping `_checkBucketEligibility` for all live `tray` buckets) so the renderer can orient each bucket upright vs. inverted in `O(buckets)`.
3. **Booster Hooks:**
   - `applyClearBooster(seatIndex)`: validates `seatIndex` has a live belt bucket, vacuums/credits matching-colour grains from `this.board` (preserving `board + drainedTotal === 1024` and `remainingGrains`), completes & exits the bucket, frees the belt slot, and resets jam state.
   - `applyAddSlotBooster()`: validates `beltCapacity < AUTHORED_RUNTIME_CONFIG.maxConveyorSlotCount.value` (`7`), increments `beltCapacity` by `1`, appends `null` to `this.belt`, and returns new capacity (or `false` if at max).
4. **Revive Hook (`applyClearRevive()`):** Clears `1` belt bucket (`AUTHORED_RUNTIME_CONFIG.revive.bucketCount`), drains its remaining capacity from `this.board` (or frees slot), resets `isJamming = false`, `loseCheckFrames = 0`, `loseDelayRemainingMs = 0`, and restores `this.state = 'playing'`.

### Phase 6.2 — Authored Economy & Save Wiring (`heartsSystem.js`, `progression.js`, `saveSystem.js`)
1. Parameterize `heartsSystem.js` calls in `src/main.js` and `src/game/modals.js` using `AUTHORED_RUNTIME_CONFIG.hearts` (`1,800,000 ms` regen, `900` coin refill) when `isAuthoredMode` is true, leaving `HEART_REGEN_INTERVAL_MS` / `HEART_FULL_COST` defaults intact for legacy mode.
2. Wire `getWinRewardCoins(level.levelDifficulty)` (`25/50/75`) in `src/main.js` victory handler for authored mode.
3. Extend `saveSystem.js` v3 schema defaults/sanitization with `boosters: { clear: 2, magnet: 2, shuffle: 2 }` (backward-compatible with existing v1/v2/v3 saves).

### Phase 6.3 — Conveyor & Board Visual Parity (`src/game/railwayView.js`, `src/main.js`)
1. Update `src/main.js` authored level initialization to instantiate `AuthoredSandSimulation` (instead of `SandSimulation`), drive `sim.step(dtMs)` in the ticker when `sim.state === 'playing'`, and keep `authored-preview` banner/toast only for `partially_supported`, `unsupported`, and gated zero-suction levels.
2. Fix `type === 2` rendering in `renderAuthoredBucketBoard()` to draw solid grey blocker tiles (0 buckets, 0 `t2` labels).
3. Render `!eligible` buckets inverted (upside-down) and `eligible` buckets upright using `sim.getBucketEligibilityMap()`, updating orientation in place on departure.
4. Render `beltCapacity` circular seat markers spaced via `getSpacingForSlotCount(beltCapacity)`, `N/M` counter badge, and `Math.min(Math.floor(fill * 100), 100) + "%"` under seated buckets.
5. Remove/replace any user-facing `trolley`, `train`, or `railway` text/labels in authored mode UI (`railwayView.js`, `flowScreens.js`, `modals.js`).

### Phase 6.4 — 4-Button Booster Bar & `OUT OF SLOT` Revive Modal (`src/main.js`, `src/game/flowScreens.js`)
1. Add the 4-button bottom booster bar (`Clear` L6, `Magnet` L8 gated, `Shuffle` L11 gated, `AddSlot/+1` L16) with padlock + `Level N` badges, stock/`+` badges, and `Clear` dim overlay + `"CLEAR — Instantly fill a bucket with the correct color"` tooltip + `X` cancel button.
2. Implement authored `OUT OF SLOT` fail/revive modal in `flowScreens.js`:
   - Title `OUT OF SLOT`, copy `"Clear 1 bucket from the conveyor to save space!"`, `Keep Playing` (`900/1900/2900` ladder), `-1` heart badge on close/restart, `HOLD TO SEE THE BOARD` peek, and backdrop non-dismissal.
3. Update authored `VictoryScreen` to display `25/50/75` coin reward without invented 1–3 star ratings.

### Phase 6.5 — Verification & M6 Acceptance Gate
1. Add M6 unit & integration tests (`tests/m6_gameplay.test.js`).
2. Run `node --test tests/*.test.js` and `npm run build`.
3. Run Playwright E2E + visual parity audit against `M8_VISUAL_QA_BASELINE.md` (`VQA-01..06`).
