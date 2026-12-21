# Sand Loop — M6 Implementation Specification (Live Gameplay, Boosters, Economy & Visual Parity)

**Project:** `D:\sandloop`  
**Milestone:** M6 — Actual Gameplay Integration  
**Dependencies:** M0–M4 (Accepted), M5 (`AuthoredSandSimulation` — Accepted)  
**Sources:** `M5_M6_M7_AUDIT_CRITERIA.md`, `M4_MECHANIC_INVENTORY.md`, `M8_VISUAL_QA_BASELINE.md`, `M3_REMAINING_UNKNOWNS.md`, `src/game/runtimeConfig.js`

---

## 1. Scope & Architectural Boundary

M6 wires the M5-verified `AuthoredSandSimulation` into the live PixiJS application (`src/main.js`, `src/game/flowScreens.js`, `src/game/railwayView.js`, `src/game/modals.js`, `src/game/heartsSystem.js`, `src/game/progression.js`, `src/game/saveSystem.js`) while preserving strict isolation for `?mode=legacy-dev`.

- **Default (`authored`) mode:** Uses `AuthoredSandSimulation` + `AUTHORED_RUNTIME_CONFIG` + `getAuthoredLevelByIndex0()`.
- **Legacy (`?mode=legacy-dev`) mode:** Remains strictly isolated on `levels.js` + `SandSimulation` (`5 min` / `150` coin hearts, `50` coin win, `+2 slots` fail modal).

---

## 2. Live Simulation & Campaign Wiring (`src/main.js`, `src/game/authoredSandSim.js`)

| ID | Requirement | Evidence / Classification | Files |
|---|---|---|---|
| `M6-SIM-01` | Instantiate `AuthoredSandSimulation(level, options)` in `src/main.js` when `isAuthoredMode` is true. `playable` levels with `suctionRowCount > 0` (`9` levels) enter `playing`; `suctionRowCount === 0` (`77` levels), `partially_supported` (`1,592`), and `unsupported` (`62`) remain in `authored-preview` unless gated test flag `experimentalAllowZeroSuctionDefault` is enabled. | Directly Verified (`authoredCampaign.js`, `M5_M6_M7_AUDIT_CRITERIA.md`) | `src/main.js` |
| `M6-SIM-02` | Main ticker calls `sim.step(dtMs)` when `sim.state === 'playing'` and no modal/flow screen is open; pauses cleanly when backgrounded or modal active. | Directly Verified (`M5_FINAL_INDEPENDENT_ACCEPTANCE.md`) | `src/main.js` |
| `M6-SIM-03` | Seat `beltBucketData` (`BCK-06`, e.g., L16 slots `0..3`) on the conveyor belt at initialization in `AuthoredSandSimulation` (`0 <= slot < beltCapacity`, valid level colour) and render them in the live belt view (`4/5` counter). | Directly Verified (`MazeController::CollectEligibleBeltBuckets`, `M4_MECHANIC_INVENTORY.md`) | `src/game/authoredSandSim.js`, `src/main.js` |
| `M6-SIM-04` | Tap on eligible board bucket calls `sim.sendBucketToBelt(trayIndex)`, seats bucket on belt, and triggers in-place orientation flip (`CORE-02`) for newly eligible buried buckets. Tapping an ineligible (`!eligible`) bucket triggers `lastBlockedTap` stuck animation/feedback without consuming a belt slot (`CORE-03`). | Directly Verified & Runtime Observed (`M4_MECHANIC_INVENTORY.md`) | `src/main.js`, `src/game/authoredSandSim.js` |

---

## 3. Visual QA Parity (`VQA-01..06`, `src/main.js`, `src/game/railwayView.js`, `src/game/flowScreens.js`)

| ID | Requirement | Evidence / Classification | Files |
|---|---|---|---|
| `VQA-01` | Render `type === 2` cells as solid grey blocker tiles; **0** bucket sprites and **0** `t2` debug labels on `type === 2` cells. | Directly Verified & Runtime Observed (`M8_VISUAL_QA_BASELINE.md`) | `src/main.js`, `src/game/railwayView.js` |
| `VQA-02` | Render `!eligible` buckets inverted (upside-down); render `eligible` buckets upright; flip in place on departure without shifting row coordinates. | Directly Verified & Runtime Observed (`M8_VISUAL_QA_BASELINE.md`) | `src/main.js`, `src/game/railwayView.js` |
| `VQA-04` | Render `beltCapacity` (`5` default, `6–7` on AddSlot) circular seat markers spaced via `getSpacingForSlotCount(beltCapacity)` (`0.9` at 5, `0.75` at 6, `0.64` at 7), `N/M` occupied counter badge, and `Math.min(Math.floor(fill * 100), 100) + "%"` under each seated bucket. | Directly Verified & Runtime Observed (`M8_VISUAL_QA_BASELINE.md`, `runtimeConfig.js`) | `src/main.js`, `src/game/railwayView.js` |
| `VQA-06` | Zero occurrences of `trolley`, `train`, or `railway` in user-facing UI text, CSS labels, or rendered sprites in `authored` mode. | Directly Verified (`M8_VISUAL_QA_BASELINE.md`) | `src/game/flowScreens.js`, `src/game/railwayView.js`, `src/game/modals.js` |

---

## 4. Boosters (`VQA-03`, `AT-BST-01..02`)

| ID | Booster | Unlock / Cost / Stock | Behavior & Evidence |
|---|---|---|---|
| `M6-BST-01` | **Clear** (`ClearBooster`) | Unlock **L6**, stock `2`, `1800` coins | Tap dims board, displays `"CLEAR — Instantly fill a bucket with the correct color"` + `X` cancel (no stock spent). Tap seated belt bucket vacuums/credits matching sand to `100%`, exits bucket, decrements stock on apply. (`Directly Verified` & `Runtime Observed`) |
| `M6-BST-02` | **AddSlot** (`AddSlotBooster`) | Unlock **L16**, in-level `900` coins | Adds `+1` seat to `beltCapacity`, compresses spacing via `getSpacingForSlotCount()`, refused at `maxCount` (`7` `Inferred`). Per-attempt only. (`Directly Verified` & `Inferred` maxCount) |
| `M6-BST-03` | **Magnet** (L8) & **Shuffle** (L11) | Unlock **L8** / **L11**, stock `2`, `1800` coins | Rendered in 4-button bottom bar with padlock + `Level N` badge when locked; **explicitly gated/disabled** in M6 until runtime targeting (`Magnet`) and permutation scope (`Shuffle`) are verified. (`Inferred` / `Unknown`) |
| `M6-BST-04` | **No Hammer / No Wand** | N/A | Confirmed absent from v1.20.0 (`M4_MECHANIC_INVENTORY.md §8.1`); must NOT be added. (`Directly Verified`) |

---

## 5. Economy, Hearts, Revive (`OUT OF SLOT`), Victory & Save v3

| ID | Area | Specification | Evidence / Classification | Files |
|---|---|---|---|---|
| `M6-ECON-01` | **Hearts** | Max `5`, regen `30 min` (`1,800,000 ms`), full refill `900` coins, `-1` heart on restart or declining revive. Pass `AUTHORED_RUNTIME_CONFIG.hearts` params into `heartsSystem.js` calls in authored mode. | Directly Verified & Runtime Observed (`runtimeConfig.js`) | `src/game/heartsSystem.js`, `src/main.js`, `src/game/modals.js` |
| `M6-ECON-02` | **Win Rewards** | Award `getWinRewardCoins(level.levelDifficulty)` (`25` Normal, `50` Hard, `75` SuperHard). Omit invented 1–3 star rating in authored victory screen. | Directly Verified & Runtime Observed (`runtimeConfig.js`, `M8_VISUAL_QA_BASELINE.md`) | `src/game/progression.js`, `src/game/flowScreens.js`, `src/main.js` |
| `M6-REV-01` | **`OUT OF SLOT` Revive Modal (`VQA-05`)** | On `sim.state === 'lost'`, open `OUT OF SLOT` modal: body `"Clear 1 bucket from the conveyor to save space!"`, `Keep Playing` coin button (`getReviveCost(paidRevivesUsed)`: `900/1900/2900`), `-1` heart badge on close/restart, `HOLD TO SEE THE BOARD` peek (dims modal while pointer held), **0** dismissal on outside-backdrop click. | Directly Verified & Runtime Observed (`M8_VISUAL_QA_BASELINE.md`, `runtimeConfig.js`) | `src/game/flowScreens.js`, `src/main.js` |
| `M6-REV-02` | **`ClearReviveDelivery`** | Accepting revive deducts `getReviveCost(paidRevivesUsed)`, increments `paidRevivesUsed`, clears `1` belt bucket (`reviveBucketCount = 1`), drains matching sand up to remaining capacity (or frees slot), resets jam debounce/timer, and resumes `playing`. | Directly Verified (`ClearReviveDelivery`) / Inferred (post-revive board state) | `src/game/authoredSandSim.js`, `src/main.js` |
| `M6-SAVE-01` | **Save v3 Persistence** | Persist `campaignIndex`, `currentCampaignGuid`, `coins`, `hearts`, `lastHeartAt`, and booster stocks (`clear`, `magnet`, `shuffle`) in `sandloop_save_v1` (`v3` schema). | Directly Verified (`saveSystem.js`) | `src/game/saveSystem.js` |
