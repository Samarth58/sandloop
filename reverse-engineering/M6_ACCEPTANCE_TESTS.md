# Sand Loop — M6 Acceptance Tests

**Project:** `D:\sandloop`  
**Audit Criteria Source:** `M5_M6_M7_AUDIT_CRITERIA.md` §2, `M8_VISUAL_QA_BASELINE.md` (`VQA-01..06`)

---

## 1. Simulation & Mechanics Tests (Automated `node --test`)

| Test ID | Requirement | Reproducible Test & Pass/Fail Condition |
|---|---|---|
| `AT-M6-SIM-01` | Live campaign gating (`M6-SIM-01`) | Boot authored mode on L1 (`suctionRowCount > 0` → `playing`), L16 (`suctionRowCount === 0` → `authored-preview` by default), L5 (`partially_supported` → `authored-preview`), L29 (`unsupported` → `authored-preview`), and `?mode=legacy-dev` → `SandSimulation`. **PASS:** Exact state match; 0 procedural fallbacks. |
| `AT-M6-SIM-02` | Pre-filled belt buckets (`M6-SIM-03`, `BCK-06`) | Initialize L16 with `allowZeroSuctionDefault: true`. **PASS:** `belt[0..3]` seated with colours `c2, c1, c1, c1`, `belt.filter(Boolean).length === 4` (`4/5`). |
| `AT-M6-BST-01` | `Clear` booster (`M6-BST-01`) | Seat a matching bucket on L1, invoke `applyClearBooster(0)`. **PASS:** Bucket fills to `100%` and exits (`belt[0] === null`), `boardGrains + drainedTotal === 1024`, `remainingGrains === boardGrains`, stock decrements by `1`. Cancel before tap spends `0` stock. |
| `AT-M6-BST-02` | `AddSlot` booster (`M6-BST-02`) | Invoke `applyAddSlotBooster()` on L16 from `5 → 6 → 7 → 8`. **PASS:** `5→6` (`spacing === 0.75`), `6→7` (`spacing === 0.64`), `7→8` returns `false` (refused at `maxCount = 7`). |
| `AT-M6-BST-03` | `Magnet` & `Shuffle` gated (`M6-BST-03`) | Inspect booster state in authored mode. **PASS:** `Magnet` and `Shuffle` cannot execute unverified mutations. |
| `AT-M6-ECON-01` | Hearts & Win Rewards (`M6-ECON-01..02`) | Test `syncHeartsRegen` with `1,800,000 ms` (`30 min`), `refillHeartsWithCoins` with `900` coins, and `getWinRewardCoins(0/1/2)`. **PASS:** Rewards equal `25 / 50 / 75`; hearts cap at `5` and refill costs `900`. |
| `AT-M6-REV-01` | `ClearReviveDelivery` (`M6-REV-02`) | Trigger `STATE_LOST` via 4-frame jam + `1500ms` delay, then call `applyClearRevive()`. **PASS:** `1` belt bucket cleared, `isJamming === false`, `loseCheckFrames === 0`, `state === 'playing'`, `getReviveCost(0/1/2) === 900/1900/2900`. |
| `AT-M6-SAVE-01` | Save v3 round-trip (`M6-SAVE-01`) | Save and reload `campaignIndex`, `currentCampaignGuid`, `coins`, `hearts`, `lastHeartAt`, `boosters`. **PASS:** All fields round-trip; legacy v1/v2 saves migrate cleanly. |

---

## 2. Visual & E2E Tests (`M8_VISUAL_QA_BASELINE.md` + Playwright)

| Test ID | Requirement | Reproducible Test & Pass/Fail Condition |
|---|---|---|
| `VQA-01` | Type-2 solid blockers | Render L2, L14, L16 in Playwright. **PASS:** `0` bucket sprites and `0` `t2` labels on `type === 2` cells; grey solid blocker tiles rendered. |
| `VQA-02` | Bucket orientation & in-place flip | Render L14, tap eligible `(0,0)` bucket. **PASS:** Buried/blocked buckets render inverted; newly reachable bucket flips upright in place without row shifting. |
| `VQA-03` | 4-button booster bar | Inspect bottom HUD on L1, L14, L16. **PASS:** Order `Clear` (L6), `Magnet` (L8), `Shuffle` (L11), `AddSlot/+1` (L16); padlock + `Level N` on locked buttons; Clear tap shows dim + `"CLEAR — Instantly fill a bucket with the correct color"` + `X` cancel; `0` Hammer/Wand buttons. |
| `VQA-04` | Belt seats, counter & `%` | Inspect belt on L1 (`0/5`), L14 (`0/5` → `1/5`), L16 (`4/5`). **PASS:** `5` circular seat markers (`SpacingFor`), `N/M` counter, `Math.floor(fill * 100) + "%"` labels. |
| `VQA-05` | `OUT OF SLOT` revive modal | Trigger jam on L16/test level. **PASS:** Title `OUT OF SLOT`, `"Clear 1 bucket from the conveyor to save space!"`, `Keep Playing` (`900`/`1900`/`2900`), `-1` heart on close/retry, `HOLD TO SEE THE BOARD` peek works, outside backdrop click does **0** dismissal. |
| `VQA-06` | Zero trolley/train/railway in authored UI | Scan rendered DOM text and authored UI CSS/labels. **PASS:** `0` occurrences of `trolley`, `train`, or `railway` in authored-mode UI. |

---

## 3. Regression Gate (M0–M5)
- `node --test tests/*.test.js`: **100% pass** (`>= 126` existing tests + new M6 tests, `0` skipped, `0` weakened).
- `npm run build`: **Exit code 0**.
