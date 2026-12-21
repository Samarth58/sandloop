# Sand Loop — M7 Acceptance Tests

**Project:** `D:\sandloop`  
**Total Acceptance Criteria:** `25` (`21` automated tests + `4` Phase 7.2 research/evidence gates)  
**Rule:** Every criterion has a unique ID, an objectively measurable expected result, an explicit verification method, and a distinction between automated verification and manual/device evidence.

---

## 1. Phase 7.1 — Runtime E2E & Curated Campaign Validation (`7` Automated Tests)

| ID | Category | Verification Method | Measurable Expected Result |
|---|---|---|---|
| `AT-M7-E2E-01` | Integration / Runtime UI | Automated Playwright (`tests/e2e.mjs` vs `vite preview`) | Triggering `sim.state === 'won'` in live `src/main.js` grants win reward coins once, transitions `sim.state === 'resolved'` on `VictoryScreen.onHome`, and clicking `Back` on `LevelProgressionMapScreen` keeps `saveData.coins` unchanged (`0` duplicate coin grants across `>= 5` ticker frames). |
| `AT-M7-E2E-02` | Integration / Runtime UI | Automated Playwright (`tests/e2e.mjs` vs `vite preview`) | Triggering `sim.state === 'lost'` in authored mode opens `OutOfSlotModal`; outside-backdrop click produces `0` dismissal; holding `HOLD TO SEE THE BOARD` dims modal (`alpha < 0.35`) and restores on release; clicking `Home` deducts exactly `1` heart, sets `sim.state === 'resolved'`, and clicking `Back` on `LevelProgressionMapScreen` does not reopen `OutOfSlotModal` or deduct a second heart. |
| `AT-M7-E2E-03` | Integration / Runtime UI | Automated Playwright (`tests/e2e.mjs` vs `vite preview`) | Activating `Clear` booster dims board and shows cancel `X`; clicking `X` cancels with `0` stock/coin deduction; applying `Clear` on an occupied belt bucket fills/exits that bucket and decrements `saveData.boosters.clear` by `1` (or `1800` coins if stock is `0`). `AddSlot` increments `beltCapacity` (`5 → 6`) and updates slot spacing (`0.9 → 0.75`). |
| `AT-M7-E2E-04` | Visual Parity (`VQA-01..06`) | Automated Playwright (`tests/e2e.mjs` scene inspection) | In authored mode, `type === 2` cells render `0` bucket sprites and `0` `t2` labels; `!eligible` buckets render inverted (`rotation ≈ Math.PI`) and `eligible` upright; user-facing text in `flowLayer`, `modalLayer`, and `upperArena` contains `0` occurrences of `trolley`, `train`, or `railway`. |
| `AT-M7-CUR-01` | Simulation / Conservation | Automated Node (`tests/m7_curated_validation.test.js`) | All `9` explicit-suction `playable` levels in `control-20261117.json` (`1, 2, 3, 4, 9, 13, 251, 860, 1651`) initialize in `playing` state with `1,024` grains and maintain `remainingGrains + drainedTotal === 1024` across `200` simulation ticks. |
| `AT-M7-CUR-02` | Simulation / Conservation | Automated Node (`tests/m7_curated_validation.test.js`) | Under explicit test-only `allowZeroSuctionDefault: true`, all `77` zero-suction `playable` levels (including all curated `playable` levels in `M4_CURATED_80_LEVELS.md`) maintain `remainingGrains + drainedTotal === 1024` and per-colour conservation across `200` simulation ticks. |
| `AT-M7-CUR-03` | Capability Gate | Automated Node (`tests/m7_curated_validation.test.js`) | Every `partially_supported` (`1,592` levels, including `66` in the curated 80-set) and `unsupported` (`62` levels, including `5` in the curated 80-set) initializes in `authored-preview` by default, throws `0` runtime exceptions over `60` `step()` ticks, and preserves `drainedTotal === 0`. |

---

## 2. Phase 7.2 — Native & Device Research Gates (`4` Evidence Gates)

| ID | Category | Verification Method | Measurable Exit Criterion |
|---|---|---|---|
| `AT-M7-RES-01` | Research Gate | Native disassembly (`0x04218870` / `0x0424564c`) +/or device L14 capture | Exact `maxCollectY` row count and unit (`rows` vs `pixels`) when `suctionRowCount === 0` is documented as `Directly Verified` or `Runtime Observed` in `M7_RESEARCH_AUDIT.md`. |
| `AT-M7-RES-02` | Research Gate | Native disassembly +/or device L5, L10, L15 captures | Exact reveal/pop/thaw triggers and BFS walkability rules for `isLock` (`L5`), `Stack` (`type=30`, `L10`), and `Ice` (`type=40`, `L15`) are documented as `Directly Verified` or `Runtime Observed`. |
| `AT-M7-RES-03` | Research Gate | Native disassembly (`CollectBoosterIJob`, `ShuffleBaskets`, `IsShuffleBlockedByMechanicLock`) +/or device L8, L11 captures | Magnet aiming UX, pull radius, and sand destination (`belt` vs `vanish`), plus Shuffle permutation scope and lock exclusions, are documented as `Directly Verified` or `Runtime Observed`. |
| `AT-M7-RES-04` | Research Gate | Device L16+ `AddSlot` cap test + Ghidra delegate resolution (`0x4242450..0x42424bc`) | Exact `AddSlot` refusal threshold (`7` vs `8`) and `checkRowCount` fail predicate are documented; until verified, `maxConveyorSlotCount = 7` remains unchanged. |

---

## 3. Phase 7.3 — Early-Campaign Mechanics & Zero-Suction Gate (`7` Automated Tests, Gated on Phase 7.2)

| ID | Category | Verification Method | Measurable Expected Result |
|---|---|---|---|
| `AT-M7-SUC-01` | Simulation / Fidelity | Automated Node (`tests/m7_early_mechanics.test.js`) | L14 (`suctionRowCount === 0`) collects only within the verified `AT-M7-RES-01` bottom-row depth (`0` grains collected above `maxCollectY`) and maintains `remainingGrains + drainedTotal === 1024`. |
| `AT-M7-SUC-02` | Capability Gate | Automated Node (`tests/m7_early_mechanics.test.js`) | If `AT-M7-RES-01` verifies the zero-suction default, `77` zero-suction `playable` levels become `gameplayEligible === true`, while all unverified `partially_supported` and `unsupported` (`62`) levels remain `gameplayEligible === false`. |
| `AT-M7-MECH-01` | Unit / Simulation | Automated Node (`tests/m7_early_mechanics.test.js`) | On L5 (`isLock = 1`), buried locked buckets report `locked` visual state while `!eligible`, reveal/unlock strictly per `AT-M7-RES-02`, and never allow ineligible tap-to-belt. |
| `AT-M7-MECH-02` | Unit / Simulation | Automated Node (`tests/m7_early_mechanics.test.js`) | On L10 (`type = 30`, `Stack`), stack pop sequence matches `AT-M7-RES-02`, total spawned bucket capacities equal `1,024` across all colours, and BFS walkability updates strictly per verified rule. |
| `AT-M7-MECH-03` | Unit / Simulation | Automated Node (`tests/m7_early_mechanics.test.js`) | On L15 (`type = 40`, `Ice`), thaw counter decrements strictly per `AT-M7-RES-02` trigger, blocks tap while counter `> 0`, and becomes sendable once thawed (`0`) with `CORE-01` BFS satisfied. |
| `AT-M7-MECH-04` | Edge Case / Safety | Automated Node (`tests/m7_early_mechanics.test.js`) | Malformed `note` values or unsupported mechanic combinations (`type >= 50`, `isSticky`, `isSwitch`, etc.) remain `partially_supported` (`authored-preview`) and never enter `playing`. |
| `AT-M7-REG-01` | Regression | Automated Node (`npm test`) | All `162` existing M0–M6 tests (`M5-L1`, `M5-L14`, `AT-6.2-*`, `Stage B fix 1..5`, `legacy-dev` isolation) pass with `0` modified assertions. |

---

## 4. Phase 7.4 — Magnet (`L8`) & Shuffle (`L11`) Boosters (`7` Automated Tests, Gated on Phase 7.2)

| ID | Category | Verification Method | Measurable Expected Result |
|---|---|---|---|
| `AT-M7-BST-01` | Economy / Gate | Automated Node (`tests/m7_boosters.test.js`) | `applyAuthoredMagnetBooster` returns `{ success: false, reason: 'locked' }` for `campaignLevelNumber < 8` with `0` stock/coin/board mutation. |
| `AT-M7-BST-02` | Simulation / Conservation | Automated Node (`tests/m7_boosters.test.js`) | At `campaignLevelNumber >= 8`, `applyAuthoredMagnetBooster` executes verified `AT-M7-RES-03` pull/destination rule, preserves `remainingGrains + drainedTotal === 1024` and per-colour conservation, and decrements `boosters.magnet` by `1` (or `1800` coins when stock is `0`). |
| `AT-M7-BST-03` | Failure / Edge Case | Automated Node (`tests/m7_boosters.test.js`) | `applyAuthoredMagnetBooster` with `0` effect (`ineffective`), `authored-preview` state (`not_playing`), or `< 1800` coins with `0` stock (`insufficient_coins`) leaves `saveData.boosters.magnet`, `saveData.coins`, `sim.state`, and `localStorage` unchanged. |
| `AT-M7-BST-04` | Economy / Gate | Automated Node (`tests/m7_boosters.test.js`) | `applyAuthoredShuffleBooster` returns `{ success: false, reason: 'locked' }` for `campaignLevelNumber < 11` and `{ success: false, reason: 'blocked_by_mechanic_lock' }` when `IsShuffleBlockedByMechanicLock` condition holds, with `0` stock/coin mutation. |
| `AT-M7-BST-05` | Simulation / Conservation | Automated Node (`tests/m7_boosters.test.js`) | At `campaignLevelNumber >= 11`, `applyAuthoredShuffleBooster` executes verified `AT-M7-RES-03` permutation rule, preserves total bucket count, per-colour capacity sums (`1,024`), and decrements `boosters.shuffle` by `1` (or `1800` coins when stock is `0`). |
| `AT-M7-BST-06` | Failure / Edge Case | Automated Node (`tests/m7_boosters.test.js`) | `applyAuthoredShuffleBooster` in `authored-preview`, with `< 1800` coins and `0` stock, or when ineffective leaves `saveData.boosters.shuffle`, `saveData.coins`, board state, and `localStorage` unchanged. |
| `AT-M7-REG-02` | Regression & Build | Automated (`npm test`, `npm run build`, `node tests/e2e.mjs`) | Full unit/integration suite, `vite build`, and Playwright E2E pass with `0` failures and `?mode=legacy-dev` unaffected. |
