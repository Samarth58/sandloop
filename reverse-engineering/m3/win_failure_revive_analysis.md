# M3 — Win, Failure & Revive Analysis

No runtime observation possible. Mirror: `mechanics_database.json`.

## Win condition

- **Inferred (strong)**: collect all 1,024 grains. No win field,
  star thresholds, move caps or timers exist in level data
  (Confirmed absence). Predicates `AnyBucketLeftOrFilledUp` /
  `HasLeftOrFilledUp` / `IsSeatedCollectable` suggest the end check
  combines board emptiness with filled state, but the exact boolean
  composition is **Unknown**.
- Win reward by difficulty (extracted config, Confirmed):
  Normal 25 / Hard 50 / SuperHard 75 coins; ×2 with rewarded ad
  (50/100/150), gating conflicting between configs (see M1 reward doc).

## Failure condition — Unknown trigger, Confirmed machinery

The lose stack is fully present: `FailScreenService`,
`UILoseManager`, `UILevelFailed`, `LoseFlowConfig` (LiveOps priority:
collection_bar, streak_tournament, sandy_quest, team_challenge…),
`SecondChanceService`, `ReviveCostService`, per-arm revive deliveries.

What precisely triggers failure is **not recovered**:

- Full belt is *a* candidate (warning pulses exist; AddSlot refusal
  string proves a max), but instant-fail vs grace/warning duration is
  Unknown.
- `checkRowCount` (== suctionRowCount in 98% of levels; =1 while
  suction=10 in L1–L5) plausibly bounds rows inspected for stranded
  sand — a second candidate trigger family.
- **Stuck-board detection exists**: shipped log strings
  `"[JellyBucket] stuck board, belt has room"` and
  `"[LidBucket] stuck board, belt has room"` — internal detection of
  "belt has room but nothing can progress". Whether stuck detection
  itself fires the lose flow, and its timeout, is **Unknown**.

Sand remaining with no valid bucket: 58 colour slots have grains but
no bucket cell at any type (see collection report) — in a correct
level these are covered by mechanics, so a *stranded-grain* end state
is a designed fail path, not an edge case. Its exact detection is
Unknown.

## Revive — Strongly supported effect, Confirmed costs (partial)

Doc strings name three arms by animator behaviour:

- **Control arm**: revive **clears 1 bucket** ("State/clip name played
  when the revive clears one bucket (Control arm)").
- **EGP Double Clear arm**: clears **2 or more** buckets.
- **Sand Bank arm**: **banks** buckets instead of clearing
  (`depositCount=2`, `SandBankConfig.capacity=10`); banks 1 or 2+
  depending on count. SandBank feature itself was **disabled** in the
  shipped snapshot (`sandBankEnabled=false`).

`reviveBucketCount=1` (economy config). Types:
`ClearReviveDelivery`, `SandBankReviveDelivery`, `IReviveDelivery`,
`ReviveArms`, `RevivePacing`, `IBucketCompletionOverride`-adjacent
`RevivePreviewModule`, `ReviveHighlightOverlay` with
`ReviveSandGlowConfig` (sand highlight on second chance;
`SecondChanceConfig.sandHighlightEnabled=true`).

**Costs** (extracted config): base `coinReviveCost=900`;
lose-streak escalation `coinLoseStreak=1000 → coinLoseStreakMax=2900`
(formula Unknown); alternate ladder `[300,600,900,1200]` in
`GameDailyRewardConfig` (daily rewards disabled) — precedence Unknown.
Rewarded-ad revive placement exists, segment-gated.

Post-revive state details (which buckets vanish/bank, whether banked
buckets return, sand credited for cleared buckets) are **Unknown**
beyond the arm sentences. Lose screen also has a "you will lose a
life" pre-rework card shown only when no revive action has content
(doc string), and pressing past the last action makes "the loss
final and Level Failed shows".

## Lives

`MaxLives`/`DefaultMaxLives` fields exist; numeric max and refill
duration **not recovered** (no scalar in config/bundles).
`coinRefillLifeCost=900`; timed infinite-lives grants (BattlePass
10–90 min). Recreation's 5 hearts / 5-min refill are invented values,
not original facts.

## Unknown / outstanding

1. Exact fail trigger(s) and timing (full belt? check rows? stuck?).
2. Revive arm selection rule per player/segment and per-loss count.
3. Post-revive board/belt/sand state; can a revived level be won from
   every reachable state?
4. Max lives + refill duration.
5. `minLoseStreakToActive` consumers (difficulty activation? offers?).

**Unblock:** device play — drive L1 to a full belt (record warning →
fail timing), strand sand (watch check-row behaviour), revive via each
arm, count lives/refill.

---

## Runtime addendum (device, v1.20.0)

- **Win screen**: completing L12 and L13 showed "Well Done! Level
  completed!" with a % gem (60% on L12, 80% on L13) and +25 coins
  (Normal reward, matches config), then NEXT. The % appears to be a
  meta-progress gem, not sand % (L13 win followed near-total
  collection).
- **Full belt (5/5) did not trigger failure** in ~10s of observation
  while buckets were still collecting (E3): play continued normally.
  Instant full-belt fail is thereby **ruled out** for this build;
  grace/warning or no-progress triggers remain possible.
- **Restart costs 1 heart**: retry popup — "ARE YOU SURE? You will
  LOSE: -1 heart" with Retry / close. (In the event, tapping Retry on
  the resumed L12 produced the win screen — the resumed session had
  effectively completed; interpret with care.)
- **Hearts**: display showed `4` with countdown `27:40 → 14:46`
  ticking down in real time across the session ⇒ refill ≈ **30
  minutes per heart**, max ≥5 (earlier `5 FULL`). Runtime-observed
  (approx. 30:00 total; exact cap behavior at 5 not waited out).
- Revive flow itself was not triggered in these experiments —
  still Unknown from runtime.


---

## Runtime addendum II — Fail & Revive (device, 2026-12-20, v1.20.0)

See `runtime_experiment_log.md` addendum for the full timed sequence
(screenshots `runtime/34–53`).

- **Fail screen (Runtime-observed)**: modal titled **"OUT OF SLOT"**,
  text *"Clear 1 bucket from the conveyor to save space!"*, green
  revive button **"Keep Playing — 1900 coins"**, a "−1 heart" bubble,
  a ₹550.00 Special Offer card (2400 coins + Magnet×1 + Shuffle×1,
  "Continue Level For Free" bubble), and "HOLD TO SEE THE BOARD"
  footer (hold peeks the board). Outside taps do not dismiss it.
- **Trigger**: NOT isolated in a controlled reproduction (state
  matured during inter-command gaps with external touches:
  AddSlot purchased 900 in a gap, belt filled (denominator 6 or 7
  unresolved — popup covers the counter; continuation verification),
  sand largely drained).
  Combined with the earlier L14 observation (5/5 with collecting
  buckets continued ≥10s), full belt alone is **not** sufficient;
  the trigger plausibly requires full belt + no bucket able to
  collect/progress (stuck), exact boolean/timing **Unknown**.
- **Revive offer**: displayed arm = Clear 1 bucket, **1900 coins**
  (balance was 450). Double-Clear and SandBank arms were **not**
  displayed in this capture — availability/conditions Unknown.
- **Insufficient-funds tap**: tapping Keep Playing at 450 coins
  closed the popup into a **fresh restart** of the level:
  sand/board reset, purchased slot lost (6→5), **−1 heart**
  (5→4, refill countdown 27:36), coins unchanged. (Moderate
  confidence; see log caveat.)
- **Successful revive**: NOT observed (never affordable in-session).
  Continuation recheck (`runtime/54_FR_live_recheck.png`,
  screenshot-only): still fresh L16, 450 coins, 4 hearts at 23:09
  countdown (≈30 min/heart vs 27:36 in `53`).
  Post-revive preservation of board/sand/belt therefore **Unknown**
  from runtime; the one observed continuation path (restart) does
  **not** preserve sand/board progress.
