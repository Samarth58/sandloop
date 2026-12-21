# Sand Loop — M6 Phase 6.2 Acceptance Tests

**Project:** `D:\sandloop`  
**Scope:** Hearts, Regeneration, Coin Economy, Revive (`OUT OF SLOT`), Progression & Save v3 Persistence  
**Principle:** Every test must assert **actual state mutations and persisted `localStorage` JSON**, never cached counters or mocked return values.

---

## 1. Automated Unit & Persistence Tests (`tests/m6_phase6_2.test.js`)

| Test ID | Area | Setup & Actions | Required Assertions (Actual State & Persisted Data) |
|---|---|---|---|
| `AT-6.2-HRT-01` | **Authored 30-min Heart Regen & `consumeHeart`** | Create save `{ hearts: 4, lastHeartAt: T0 }`. Call `syncHeartsRegen(save, T0 + 15*60_000, 1_800_000)`, `consumeHeart(save, T0 + 15*60_000, 1_800_000)`, and `syncHeartsRegen(save, T0 + 30*60_000, 1_800_000)`. | At `15 min`: `hearts === 4` (no premature 5-min regen); `consumeHeart` yields `hearts === 3`, `lastHeartAt === T0`. At `30 min`: `hearts === 4`, `lastHeartAt === T0 + 1_800_000`. At cap (`5`), `lastHeartAt === null`. |
| `AT-6.2-HRT-02` | **Authored Heart Refill (`900` coins)** | Create save `{ hearts: 2, coins: 950 }` and `{ hearts: 2, coins: 899 }`. Call `refillHeartsWithCoins(save, { amount: 5, cost: 900 })` and `saveState(...)`. Reload via `loadSave(authoredLevels)`. | `950` coins: `success === true`, reloaded `save.hearts === 5`, `save.coins === 50`, `save.lastHeartAt === null`. `899` coins: `success === false`, `coins === 899`, `hearts === 2`. |
| `AT-6.2-HRT-03` | **Authored `OutOfHeartsModal` Config** | Instantiate `OutOfHeartsModal({ coins: 500, hearts: 0, fullCost: 900, allowSinglePurchase: false, ... })`. | `oneBtn.visible === false`; `fullBtn` label contains `900`; clicking `fullBtn` with `500` coins triggers shake and does not invoke `onBuyFull`. |
| `AT-6.2-ECON-01` | **Difficulty-Scaled Win Rewards (`25/50/75`)** | Load authored levels with `levelDifficulty` `0` (Normal), `1` (Hard), `2` (SuperHard) and `coins = 1000`. Call `completeLevel(save, idx, { rewardCoins: getWinRewardCoins(lvl.levelDifficulty) }, levels)` and `saveState`. Reload via `loadSave(levels)`. | Reloaded `coins === 1025` (Normal), `1050` (Hard), `1075` (SuperHard). `completedLevels` includes `lvl.id`; `campaignIndex === idx + 2` (or clamped at end); `currentCampaignGuid` matches next level's `guid`. |
| `AT-6.2-ECON-02` | **Authored `VictoryScreen` Starless Display** | Instantiate `VictoryScreen({ levelNumber: 1, coins: 1025, hearts: 5, rewardCoins: 25, showStars: false, ... })`, call `buildUI(540, 960)`. | `stars.length === 0` (no invented 1–3 star row rendered); reward text equals `'x25'`. |
| `AT-6.2-REV-01` | **Revive Cost Ladder (`900/1900/2900`)** | Call `getReviveCost(0)`, `getReviveCost(1)`, `getReviveCost(2)`, `getReviveCost(3)`. | Returns `900`, `1900`, `2900`, `2900`. |
| `AT-6.2-REV-02` | **`OutOfSlotModal` Peek, Non-Dismissal & Cost Guard** | Instantiate `OutOfSlotModal({ coins: 500, hearts: 3, reviveCost: 900, ... })`. Emit backdrop click, hold peek button, click `Keep Playing`. | Backdrop click does **not** close modal or call `onRetry`/`onHome`. Holding peek hides card (`alpha === 0`) and releasing restores it (`alpha === 1`). `Keep Playing` with `500` coins does **not** invoke `onKeepPlaying`. |
| `AT-6.2-SAVE-01` | **Save v3 `boosters` Round-Trip & Reload** | Save `{ ...DEFAULT_SAVE, coins: 1200, hearts: 3, lastHeartAt: 1700000000000, boosters: { clear: 1, magnet: 2, shuffle: 0 } }` against authored levels. Inspect raw `localStorage.getItem('sandloop_save_v1')` and `loadSave(authoredLevels)`. | Raw JSON has `version: 3` and `boosters: { clear: 1, magnet: 2, shuffle: 0 }`. Reloaded save matches all fields (`campaignIndex`, `currentCampaignGuid`, `coins`, `hearts`, `lastHeartAt`, `boosters`). |
| `AT-6.2-SAVE-02` | **v1/v2 → v3 Migration & Corrupted Save Recovery** | Seed `localStorage` with: (a) v1 save without `boosters`, (b) v3 save with `boosters: { clear: -5, magnet: 'bad', shuffle: 1.9 }`, (c) invalid JSON `"{corrupt"`. Call `loadSave(authoredLevels)` for each. | (a) Preserves `coins`, `hearts`, `completedLevels`, initializes `boosters: { clear: 2, magnet: 2, shuffle: 2 }`. (b) Clamps/sanitizes to `{ clear: 0, magnet: 2, shuffle: 1 }`. (c) Falls back cleanly to `DEFAULT_SAVE` v3 with `coins: 1000`, `hearts: 5`, `boosters: { clear: 2, magnet: 2, shuffle: 2 }`. |
| `AT-6.2-SAVE-03` | **Legacy v2 Shape Isolation** | Run `validateSave(v2Obj, legacyLevels)` (no authored levels). | Output has `version: 2` and does **not** inject `boosters` or `campaignIndex` (exact `deepEqual` compatibility with `tests/saveSystem.test.js`). |

---

## 2. Integration & Reload Tests (Gated on Phase 6.1 Acceptance)

| Test ID | Flow | Setup & Actions | Required Assertions (Actual State & Persisted Data) |
|---|---|---|---|
| `AT-6.2-INT-01` | **Deferred Heart Deduction on Lose vs Revive** | Start playable authored level with `hearts = 5, coins = 1000`. Trigger `sim.state === 'lost'`. (a) Accept `Keep Playing` (`900` coins). (b) Trigger `sim.state === 'lost'` again and decline (`Retry Level`). | (a) `sim.applyClearRevive()` returns `true`, `sim.state === 'playing'`, persisted `saveData.coins === 100`, persisted `saveData.hearts === 5` (`0` hearts lost). (b) Persisted `saveData.hearts === 4` (`-1` heart), `saveData.lastHeartAt !== null`. |
| `AT-6.2-INT-02` | **Transactional Revive Failure Safety** | Trigger `sim.state === 'lost'` with `coins = 899`. Attempt `Keep Playing`. Also test mock/forced `applyClearRevive() === false` with `coins = 1000`. | In both cases, persisted `saveData.coins` is **unchanged** (`899` / `1000`) and `paidRevivesUsed` is **unchanged**. |
| `AT-6.2-INT-03` | **Booster Stock & Coin Persistence Across Reload** | On authored level with `boosters.clear = 2, coins = 2000`: apply `Clear` booster once, cancel `Clear` once (`X`), then reload save. | Persisted `saveData.boosters.clear === 1`, `saveData.coins === 2000`. After using `Clear` a second time (`0` stock), buying `Clear` deducts `1800` coins (`saveData.coins === 200`, `boosters.clear === 0`). |
| `AT-6.2-INT-04` | **Authored-Preview Safety** | Load an `authored-preview` level (`partially_supported` or `unsupported`). | `sim.state === 'authored-preview'`; cannot win, lose, spend coins, spend boosters, or lose hearts. |

---

## 3. Regression Gate

- `node --test tests/*.test.js` — 100% pass (`0` failed, `0` skipped).
- `npm run build` — exit code `0`.
