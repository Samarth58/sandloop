# Sand Loop — Original vs. Recreation Visual QA Baseline (M8)

**Original Reference:** Sand Loop v1.20.0 device captures (`reverse-engineering/m3/runtime/*.png`)  
**Recreation Reference:** Current `D:\sandloop` screenshots (`docs/m2-screenshots/*.png`) and UI modules (`src/game/flowScreens.js`, `src/game/railwayView.js`, `src/game/modals.js`, `src/game/progressionScreens.js`)  
**Note:** Only directly observed screens and files are reported. Where recreation screenshots do not exist for a screen (e.g., Coin Shop, Victory), the gap is noted from `src/game/` inspection or marked uncaptured.

---

## Summary of Visual Mismatches

| Area | Original Evidence | Recreation Evidence | Severity | Summary of Mismatch |
|---|---|---|---|---|
| **1. `type=2` Solid Blocker Rendering** | `16_L14_base.png`, `58_finalverify_state.png` (L16) | `authored-L16-beltbuckets-540x960.png` | **CRITICAL** | Recreation renders `type=2` blockers as **dark-red buckets with a `t2` label** instead of grey solid blocker blocks. |
| **2. Upright vs. Inverted Bucket Orientation** | `16_L14_base.png`, `58_finalverify_state.png` | `authored-L1-540x960.png`, `authored-L16-beltbuckets-540x960.png` | **CRITICAL** | Original flips ineligible/buried buckets **upside-down** (base up); recreation renders **all** buckets upright. |
| **3. Bottom Booster Bar & Tooltips** | `16_L14_base.png`, `29_booster_clear_tap.png`, `58_finalverify_state.png` | `authored-L1-540x960.png` | **HIGH** | Original has 4 circular booster buttons (Clear, Magnet, Shuffle, AddSlot/`+1` with lock badge at `<L16`) + dim overlay & cancelable tooltip; recreation has **no bottom booster bar**. |
| **4. Conveyor Belt Seats, Counter & Tunnels** | `16_L14_base.png`, `29_booster_clear_tap.png`, `58_finalverify_state.png` | `authored-L1-540x960.png`, `authored-L16-beltbuckets-540x960.png` | **HIGH** | Original shows `5` circular seat markers, `0/5`–`4/5` counter badge, and bold white `%` labels under buckets; recreation shows ribbed track with no seat circles and `?/?` preview counter. |
| **5. Failure / `OUT OF SLOT` Revive Modal** | `50_FR_fail_hold_peek.png`, `51_FR_fail_after_hold.png` | `src/game/modals.js` (legacy) | **HIGH** | Original shows `OUT OF SLOT` modal, `Clear 1 bucket...`, `Keep Playing (1900)`, `-1` heart badge, `HOLD TO SEE THE BOARD`; recreation legacy modal offers `+2 slots (100)` and authored mode has none. |
| **6. Top HUD Bar & Level Tab** | `16_L14_base.png`, `58_finalverify_state.png` | `authored-L1-540x960.png` | **MEDIUM** | Original has 2 left buttons (Settings, Retry — no Home), `Level N` white tab attached to picture frame, heart countdown (`22:50`) or `FULL`, and bucket-coin icon; recreation adds a 3rd Home button and floats `Level N`. |
| **7. Loading Screen** | `00_loading_v1.20.0.png` | No equivalent in `docs/m2-screenshots/` | **LOW** | Original has seasonal/branded splash with smiling red bucket, `SAND LOOP` logo, `LOADING...` bar, `v1.20.0`; recreation boots directly into web UI. |
| **8. Train / Trolley / Railway Leftovers** | Conveyor-only (`16_L14_base.png`) | `src/game/railwayView.js`, `src/game/flowScreens.js` | **HIGH** | Original is strictly a conveyor-belt + bucket game; recreation still carries legacy `railwayView.js` / trolley/train naming in code. |
| **9. Main Menu / Level Progression / Victory / Settings** | `59_finalverify_coinshop.png` (WhatsApp/IG captures in `56`/`60`/`62` were non-game screens) | `src/game/progressionScreens.js`, `src/game/modals.js` | **MEDIUM** | Original victory awards `25/50/75` by difficulty with no 1–3 star rating; recreation uses invented 1–3 star system and flat `50` coin reward. Settings/Victory screenshots for recreation not yet captured in `docs/m2-screenshots/`. |

---

## Detailed Area-by-Area Findings & Recommended Corrections

### 1. Gameplay Board (`16_L14_base.png`, `58_finalverify_state.png` vs. `authored-L16-beltbuckets-540x960.png`)
- **Mismatches:**
  1. `type=2` solid blockers in L16 (`authored-L16-beltbuckets-540x960.png`) render as dark-red buckets with a `t2` badge instead of grey solid blocker blocks.
  2. Ineligible buckets render upright instead of inverted (upside-down base visible, rim hidden).
  3. Empty/void border cells (`type=0`) in recreation show uniform empty grid squares, whereas original carves/frames the active board contour with a white/blue border lip.
- **Recommended Corrections:**
  - Render `type=2` as a solid grey blocker tile (never as a bucket).
  - Render ineligible (`!eligible`) buckets flipped upside-down; flip upright in place when 4-dir BFS reaches `y == 0`.
  - Remove debug `t2` text overlays from production rendering.

### 2. Bucket & Conveyor Belt (`16_L14_base.png`, `29_booster_clear_tap.png` vs. `authored-L1-540x960.png`)
- **Mismatches:**
  1. Recreation belt track lacks the `5` circular seat markers (`SpacingFor` positions) and `0/5`–`5/5` counter badge.
  2. Recreation `authored-L16` shows `0%` in small dark pills, whereas original uses large white outlined `%` text directly under each bucket.
  3. Original buckets enter at the centre seat and wrap smoothly through left/right tunnels.
- **Recommended Corrections:**
  - Render `beltSlotCount` (`5` default, `6–7` on AddSlot) circular seat markers using `m_SpacingBetweenSlots`.
  - Display `N/M` occupied seat counter below the belt and `Math.min(Math.floor(fill * 100), 100) + "%"` under each seated bucket.
  - Eliminate all train/trolley/railway visuals and terminology in `railwayView.js` and `flowScreens.js`.

### 3. Booster UI (`16_L14_base.png`, `29_booster_clear_tap.png`)
- **Mismatches:**
  1. Recreation authored mode omits the bottom 4-button booster bar (Clear, Magnet, Shuffle, AddSlot/`+1`).
  2. Original Clear activation dims the board, shows `"CLEAR — Instantly fill a bucket with the correct color"`, and provides a red `X` cancel button.
- **Recommended Corrections:**
  - Add the 4-slot bottom booster bar with lock badges (`L6`, `L8`, `L11`, `L16`), stock counts / `+` buy badges, and Clear's dim + tooltip + `X` cancel overlay.
  - Keep Magnet and Shuffle visibly gated/disabled until their runtime behaviour is verified.

### 4. HUD, Failure/Revive, Victory & Settings
- **Mismatches:**
  1. Top HUD: remove extra Home button during active play (or keep cleanly separated), attach `Level N` tab to the sand picture frame, and use `30 min` heart countdown + `900` coin refill.
  2. Failure modal (`50_FR_fail_hold_peek.png`): implement `OUT OF SLOT` modal with `Clear 1 bucket from the conveyor to save space!`, `Keep Playing` coin button (`900/1900/2900` ladder), `-1` heart indicator on close/retry, non-dismissal on outside tap, and `HOLD TO SEE THE BOARD` peek interaction.
  3. Progression/Victory: remove invented 1–3 star ratings from authored claims or clearly mark as recreation-only; award `25/50/75` coins by `levelDifficulty`.
  4. Capture fresh recreation screenshots for Main Menu, Victory, Failure (`OUT OF SLOT`), Settings, and Desktop (`1280x800`) once M6 UI integration lands.

---

## Measurable M6 / M8 Acceptance Criteria (Pass / Fail Gates)

| ID | Area | Measurable Pass Criterion | Verification Method |
|---|---|---|---|
| `VQA-01` | **Type-2 Solid Blockers** | Every `cellData` entry with `type === 2` renders as a non-bucket grey solid blocker tile; **0** bucket sprites and **0** `t2` debug text labels appear on `type === 2` cells (tested on L2, L14, L16). | DOM/Canvas/Playwright screenshot inspection (`540x960` & `1280x800`). |
| `VQA-02` | **Bucket Orientation** | Every ineligible (`!eligible`) board bucket renders visually inverted (base up / rim hidden); every eligible (`eligible`) bucket renders upright (open rim visible); sending a bucket flips newly eligible buckets upright in place without shifting row coordinates. | L14 & L16 before/after send screenshots + unit state assertion. |
| `VQA-03` | **Four-Button Booster Bar** | Bottom HUD renders **4** circular booster buttons in order: `Clear` (L6), `Magnet` (L8), `Shuffle` (L11), `AddSlot/+1` (L16); levels `< unlockLevel` show padlock + `Level N` badge; `Clear` tap dims board, shows `"CLEAR — Instantly fill a bucket with the correct color"` + `X` cancel button; `Magnet`/`Shuffle` remain gated/disabled with no unverified parity claims. | Playwright UI check at L1, L14, L16. |
| `VQA-04` | **Five Belt-Seat Markers & `0/5` Counter** | Conveyor belt renders `beltSlotCount` (`5` default, `6–7` after AddSlot) circular seat markers spaced via `m_SpacingBetweenSlots` (`0.9` at 5, `0.75` at 6, `0.64` at 7), an `N/M` counter badge (`0/5` at start of L1/L14, `4/5` at start of L16), and truncated `Math.floor(fill * 100) + "%"` labels beneath each seated bucket. | Playwright screenshot + HUD text assertions. |
| `VQA-05` | **Out-of-Slot Revive Modal** | Debounced jam/fail opens modal titled `OUT OF SLOT` with `Clear 1 bucket from the conveyor to save space!`, `Keep Playing` coin button (`900`/`1900`/`2900` ladder), `-1` heart badge on close/restart, `HOLD TO SEE THE BOARD` peek interaction, and **0** dismissal on outside-backdrop clicks. | Playwright E2E fail/revive flow test. |
| `VQA-06` | **Zero Trolley / Train / Railway Concepts** | `0` occurrences of `trolley`, `train`, or `railway` in user-facing UI text, CSS labels, or rendered sprites in `authored` mode (verified in `flowScreens.js`, `railwayView.js`, `modals.js`, and E2E DOM text). | `Select-String` / grep + Playwright DOM text scan. |

