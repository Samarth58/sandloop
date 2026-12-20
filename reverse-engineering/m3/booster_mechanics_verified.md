# M3 — Booster Mechanics (Verified Evidence Only)

"Verified" here means: values are read from shipped RemoteConfig /
metadata, **not** observed in live play (none was possible). Effects
beyond shipped names/doc strings are labelled Inferred/Unknown — a
method name is not proof of player-visible behaviour. Mirror:
`mechanics_database.json`.

## Inventory boosters (Confirmed config)

| Booster | Unlock | Coin cost | Starting stock | Pack / ad |
|---|---|---|---|---|
| Clear | L6 | 1800 | ×2 | 3× for 1800, or 1× via rewarded ad |
| Magnet | L8 | 1800 | ×2 | 3× for 1800, or 1× via ad (`GetCollectBooster`) |
| Shuffle | L11 | 1800 | ×2 | 3× for 1800, or 1× via ad |
| AddSlot (+1 belt slot) | L16 (booster row) | 900 | none (in-level purchase) | ad placement exists, segment-gated |

Sources: `GameEconomyConfig` (costs, starting counts),
`GameCoreConfig` (`levelUnlockClear/Magnet/Shuffle`),
`AddBoosterConfig` (clear/magnet/shuffle packs),
`AddSlotBoosterConfig` (L16 row, entrance animation).

## Per-booster effects

### Clear — Inferred effect, Confirmed existence
`UseClearBooster`, `UseClearBoosterOnBank`, `ClearBucketBooster`,
`ApplyClearBoosterHighlights`, string "wall-reach reveal (revive /
clear booster)". Strongly suggests instantly clearing **one chosen
bucket** (belt and/or bank variants exist as separate methods).
Unknown: scope choice UI, whether its sand is credited as collected
or discarded, interaction with mechanic locks, wall reach rule.

### Magnet — Inferred effect, Confirmed existence
`MagnetElement`, `EnableUIUseBoosterMagnetCamera`,
`BankPillarHitsForMagnetPick`, `BeginCollectBooster`,
`CollectBoosterIJob`, `pixelCollectRange=6`. Suggests aimed
collection around a chosen point. Unknown: targeting method, radius
vs config 6 (unit ambiguous), destination of pulled sand (matching
belt bucket vs vanish), duration, timed-variant window.

### Shuffle — Strongly supported, Confirmed existence
`ShuffleBaskets`, `CheckHasAnyBasketCanShuffle`,
`IsShuffleBlockedByMechanicLock`, prior-mined string "reshuffles all
assignments". Reshuffles board bucket assignments; **blocked while a
mechanic lock is active**. Unknown: colours vs positions permuted,
animation, whether eligibility tiers are preserved.

### AddSlot — Confirmed effect (best-evidenced booster)
+1 belt slot, refused at maxCount ("the conveyor is already at
maxCount"), entrance animation, spacing compression on add. L16
tutorial level teaches it (free slot in tutorial JSON; funnel keeps
the same pre-filled level at position 16). Unknown: max slots,
spacing values, mid-flight bucket handling.

### Fill / Collect — Unknown identity
`FillBoosterType`, `fill_booster`, `CollectBoosterIJob` exist; no
separate cost/stock/pack config. The ad placement for Magnet is
literally named `GetCollectBooster`. Cannot distinguish "distinct
Fill booster" from "Magnet's internal collect job" — recorded
Unknown, not merged by assumption.

### Timed boosters — Confirmed existence, Unknown windows
`cleartimebooster`, `magnettimebooster`, `shuffletimebooster`,
`addslottimebooster` (`TimedBoosterEntry/Phase/Reward`,
`TimeLimitedBoostersData`, "timed Extra Slot" reward label,
`SetupTimedBooster`). Durations live in LiveOps calendar data not in
this snapshot (`LiveOpsCalendarConfig.enabled=true` only).

## Consumption & restrictions

- `BoosterSpend.cs`, `BoosterUseRecorder`, `BoosterRunState` and log
  `"[Booster] {0} is not spent from stock."` imply spend-on-use
  accounting with a not-spent (cancelled?) path — **Inferred**.
  Consume-on-activation vs on-success: Unknown.
- Shuffle blocked by mechanic locks (Confirmed method name).
  AddSlot refused at maxCount (Confirmed string). No other
  restrictions recovered for Clear/Magnet.
- Use during animations, repeat-use cooldowns, targeting UX:
  Unknown (no runtime).

## Acquisition gates (Confirmed config, runtime precedence Unknown)

`CampaignSegmentationConfig` rewarded placements:
IAA — GetExtraSlot L100/cap1, others L1/cap3; Blended — all L20/cap2;
IAP — all L40/cap1. Legacy `GameCoreConfig` toggles conflict
(`showVideoBoosterClear=false`, `showVideoExtraSlot=false`,
`showVideoLifeRefill=true`); `fsLogicV2Enable` appears in both true/false
shapes across the snapshot. Authoritative live gating: Unknown.

## Revive (not an inventory booster)

See `win_failure_revive_analysis.md`: clears/banks 1–2+ belt buckets
by arm; 900 base, streak escalation to 2900 (formula Unknown), ad
path segment-gated.

## Outstanding

Per-booster activation flow, targeting, exact sand accounting,
durations, consumption timing, and live gating all require device
play at L6/L8/L11/L16 with before/after captures.

---

## Runtime addendum (device, v1.20.0, Level 14)

### Clear — Runtime-observed
- Tap Clear icon → board dims, tooltip: **"CLEAR — Instantly fill a
  bucket with the correct color"**, X to cancel
  (`runtime/29–30_booster_clear_tap.png`).
- Tap a belt bucket (sky, 0%) → vortex animation vacuums matching
  sky sand out of the picture into the bucket; fill jumps to ~98%,
  then completes and the bucket exits (`runtime/31–32`).
- Sand is **credited/removed** from the picture (sky region visibly
  drained). Stock badge went 1 → "+" (consumed on successful apply).
- Scope observed: belt bucket. Board-bucket Clear (`UseClearBoosterOnBank`)
  not tested.

### Magnet / Shuffle
Stock badges read "+" (0 on this account at L14 after earlier play) —
buy/ad flow not exercised. Effects remain Inferred from static
evidence. Booster reminder down-arrows pulse over booster icons
periodically during play (`runtime/24`, `28`).

### AddSlot
Locked at L14 ("Level 16" badge) — not testable without reaching L16
on this account. Default slots confirmed = 5 (see conveyor addendum).
