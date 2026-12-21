# Sand Loop — M7.1.1 Independent Acceptance Audit

**Project:** `D:\sandloop`  
**Role:** Independent Auditor (READ-ONLY)  
**Target:** M7.1.1 UI, Animation, Booster Icon & E2E Corrections (`src/main.js`, `src/game/authoredSandSim.js`, `tests/e2e.mjs`)  
**Verdict:** **ACCEPTED WITH LIMITATIONS**

---

## 1. Independent Verification Results

| Check | Result | Details |
|---|---|---|
| `npm test` | **PASS** | `166/166` passed, `0` failed, `0` skipped, `274,476.48 ms` (includes all `162` M0–M6 tests + `4` `tests/m7_curated_validation.test.js` tests). |
| `npm run build` | **PASS** | `vite build` transformed `790` modules in `7.60 s`, exit `0`. |
| `node tests/e2e.mjs` | **PASS** | `AT-M7-E2E-01`, `AT-M7-E2E-02`, `AT-M7-E2E-03`, `AT-M7-E2E-04`, and all legacy viewport/UX checks passed, exit `0`. |

---

## 2. Criterion-by-Criterion Audit (1–11)

1. **Clear activation dimming & cancel:** **PASS** — `src/main.js` adds `clearBoardDim`, `clearStagingDim`, and `clearPromptBanner` (`CLEAR — Instantly fill a bucket with the correct color` + `✕` cancel), toggled by `clearTargetMode && isPlaying` in `updateBoosterBar()`. `AT-M7-E2E-03` independently passes luminance drop (`afterLum < beforeLum * 0.85`) and free cancel restoration.
2. **Ineligible inverted vs. eligible upright buckets (including transitions):** **PASS (Initial) / STATICALLY VERIFIED (Live Transition)** — `renderAuthoredBucketBoard(animateFlips)` in `src/main.js` uses `sim.getBucketEligibilityMap()` and `prevEligibleIds`, setting `'inverted'` for ineligible, `'upright'` for eligible, and calling `view.setOrientation('upright', true)` + `trayBucketViews.push(view)` for `HollowFloorTrolleyView.update(dt)` flip animation. `AT-M7-E2E-04` passes with `0` orientation mismatches on L2; live post-departure flip in Playwright is statically verified.
3. **No `tundefined` labels on buckets:** **PASS (Statically Verified)** — `src/main.js` guards `bucket.cellType != null && bucket.cellType !== 1 ? \`t${bucket.cellType}\` : ''`, eliminating `tundefined` on all `type === 1` authored buckets. *(Limitation: `tests/e2e.mjs` does not explicitly assert `!texts.includes('tundefined')`.)*
4. **Sand drain particles reach moving belt bucket with authored colour:** **PASS (Statically Verified)** — `spawnDrainParticle(ev)` resolves `COLORS[ev.colorId] || authoredPaletteOverride(ev.colorId) || COLORS.gold`, computes live belt slot center `targetX = -56 + pos * (LOGICAL_W + 32) + 59`, and launches gravity-arcing particles (`gravity = 720`, `life = 0.22s`), capped at `12` per frame and `MAX_PARTICLES = 90`. *(Limitation: during the `0.22s` `beltEntryAnims` fly-in arc, drain particles aim at the belt destination `beltX + 59` rather than the mid-air cart; particle trajectories are not pixel-asserted in Playwright.)*
5. **`lastDrainEvents` replay / stale-event safety:** **PASS** — `AuthoredSandSimulation` initializes `this.lastDrainEvents = []` in constructor, resets it at the top of `step(dt, iterations = 1)`, and `src/main.js` reads `sim.lastDrainEvents` only inside `sim.state === 'playing' && !activeModal && !activeFlowScreen` immediately after `sim.step(...)`. `step()` still returns `this.state`, preserving M5/M6 compatibility.
6. **Bucket entry animations vs. hit testing, selection, and state:** **PASS** — `sim.sendBucketToBelt(liveIdx)` and `renderStagingFloor(true)` execute synchronously on tap before `beltEntryAnims` starts the `0.22s` visual fly-in arc; `TrackTrolleyCartView` sets `eventMode = 'static'` at container level, so PixiJS hit bounds track the moving cart.
7. **Booster icon buttons (stock, locks, costs, real pointer interaction):** **PASS** — `createBoosterIconButton` renders circular icon buttons (`clear`, `magnet`, `shuffle`) with `eventMode = 'static'`, `pointerdown` -> `handleBoosterButtonPress`, corner `_badgeText` (`stock`, `'+'`, `'✕'`), `_lockPill`/`_lockText` (`Lv 8`, `Lv 11`, `Gated`), and hidden `_label.text` compatibility. Exercised by real pointer clicks in `AT-M7-E2E-03`.
8. **AddSlot rendered spacing vs. helper calculation:** **PASS WITH LIMITATION** — In `src/main.js`, `beltX` uses `pos = ((seatIdx / slotCount) + elapsedTime * 0.14) % 1` with `slotCount = sim.beltCapacity`, so `5 → 6` changes rendered seat spacing from `1/5` (`114.4 px`) to `1/6` (`95.33 px`). However, `beltX` does not consume `getSpacingForSlotCount(slotCount)` directly, and `AT-M7-E2E-03` asserts `getSpacingForSlotCount(5/6)` (`0.9 → 0.75`) rather than measuring rendered `view.x` spacing between two occupied carts.
9. **Revive and Retry browser interactions:** **UNVERIFIED IN PLAYWRIGHT** — `AT-M7-E2E-02` verifies `OutOfSlotModal` open, outside-backdrop non-dismissal, `HOLD TO SEE THE BOARD` peek, and `Home → Map → Back`, but does **not** click `Keep Playing` (revive) or `Retry` in Playwright (those remain covered by Node tests in `tests/m6_phase6_2_stage_b.test.js` and `tests/m6_phase6_2_stage_b_fixes.test.js`).
10. **M0–M6 preservation:** **PASS** — `166/166` tests pass with `0` modified existing tests; `authoredCampaign.js`, `runtimeConfig.js`, `heartsSystem.js`, `saveSystem.js`, `authoredEconomy.js`, `terminalState.js`, and `control-20261117.json` remain untouched by M7.1.1.

---

## 3. Verdict & Remaining Limitations

**ACCEPTED WITH LIMITATIONS**

All `166` unit/integration tests, `vite build`, and all `4` Playwright E2E checks (`AT-M7-E2E-01..04`) pass without weakening assertions. Remaining limitations:
1. `OutOfSlotModal` `Keep Playing` (revive) and `Retry` clicks are not yet exercised in Playwright (`AT-M7-E2E-02`).
2. `tundefined` absence, live post-departure bucket flip, and sand drain particle trajectories are statically/visually verified rather than asserted in Playwright.
3. `AddSlot` E2E spacing checks `getSpacingForSlotCount(5/6)` rather than rendered multi-cart `x` deltas, and `src/main.js` spaces seats uniformly by `1 / beltCapacity` rather than `getSpacingForSlotCount`.
4. Phase 7.2–7.4 (`AT-M7-RES-01..04`, zero-suction default, `isLock`/`Stack`/`Ice`, `Magnet`/`Shuffle`) remain out of scope and untouched.
