# M3 — Input & Controls Analysis

Primary source: extracted `GameplayInputConfig` / `GameSpeedConfig` /
`SpeedToggleConfig` (RemoteConfig snapshot 2026-11-27) + metadata
method names. No runtime observation possible; per-config values can
change server-side. Mirror: `mechanics_database.json`.

## Confirmed (extracted config)

`GameplayInputConfig` (enabled, **unlockLevel 4**):
```json
{"enabled":true,"unlockLevel":4,"dragBlacklist":["Sticky"],
 "enableFtueFlow":true,"inZoneSlotsOnly":false,"touchSlopPixels":10,
 "tapToBeltEnabled":true,"dragToSlotEnabled":false,
 "swipeToDragEnabled":true,"dragFromBankEnabled":true,
 "holdThresholdSeconds":0.3,"swipeThresholdPixels":18,
 "suspendSpeedToggleWhileDragging":true}
```

- **Tap** a bucket → sends it to the belt (hop animation into a seat;
  see conveyor report). Tap is the primary verb in this snapshot.
- **Swipe-to-drag** enabled (18px threshold, 10px touch slop);
  **drag-from-bank** enabled; **drag-to-slot disabled** in this
  snapshot — but `DragToSlotService`, `DragSignals`,
  `DragControlArm`, `MazeController.DragToSlot.cs` all ship, so the
  feature exists behind config/segment gating.
- **Sticky buckets cannot be dragged** (blacklist). Whether tap still
  works on sticky buckets: Unknown.
- Drag validity states exist in strings/analytics:
  `drag_drop_unavailable_slot`, `drag_drop_board_cell`,
  `drag_drop_off_board`, `drag_interrupted`, "drag hop faulted".

## Speed control — two systems, do not merge

| | `SpeedToggleConfig` | `GameSpeedConfig` |
|---|---|---|
| Shape | toggle, multiplier 2 | hold-based multipliers |
| Unlock | **L20** (tutorial: 0.5s delay, 15s timeout) | none in config |
| Values | `multiplier: 2` | `holdMultiplier:2, idleMultiplier:1, maxMultiplier:5, holdTimeSeconds:0.75, endgameMultiplier:1.6` |
| Substeps | — | `substepCollectionWithSpeed`, `substepPullCadence`, `substepSimWithSpeed` all true; `basketAnimScaleThreshold:2` |

Which system is live in this build (or how they compose, e.g. toggle
sets base ×2 and hold stacks to ×5) is **Unknown** without runtime.
`suspendSpeedToggleWhileDragging=true` proves the toggle interacts
with drags. Task-relevant level: L20 (SpeedToggle unlock) — funnel
position 20 is `SL_0018_tag`, difficulty 0; unlock is by player level
count, not that specific level's content.

## Booster activation (config-level)

- Booster bar boosters unlock Clear L6 / Magnet L8 / Shuffle L11;
  AddSlot row at L16 (see booster report). `boosterReminderEnabled`,
  `boosterReminderDelayTime=5` (unit inferred seconds).
- Popup behaviour is per-instance serialized data: booster popups in
  shipped prefabs carry `stopConveyorOnShow` /
  `continueConveyorOnHide` flags with values 0/1 varying per popup
  (`scripts/m3-mine-bundles.py` output) — conveyor pause on booster
  UI is data-driven, not global. Which popups stop the belt live:
  Unknown.

## Interaction restrictions during animation — Unknown

No shipped evidence resolves: tapping during a hop/shuffle/revive
animation, drag interruption rules ("drag hop faulted" implies a
fault path exists), booster use mid-animation, or speed-hold during
revive drain. `BoosterRunState` exists (a run-state machine gates
booster use) but its transitions are code, unavailable here.

## UI/UX note (game-ui-ux lens)

Original input is touch-first with generous thresholds (18px swipe,
0.3s hold) and a supported-hold speed control — for M4, the recreation
should keep tap targets large, never gate core sends behind drag
precision, expose speed state visibly, and trap focus in booster/
revive popups (conveyor-stop flags show the original pauses play
behind some popups). These are implementation recommendations from
config evidence, not original-behaviour claims.

## Outstanding

1. Tap vs drag priority when both enabled; drag-to-slot live rule.
2. Hold-speed vs toggle-speed composition and endgame ×1.6 trigger.
3. Animation-lock windows for all verbs.
4. Gamepad/keyboard support: no evidence found (touch/mouse only).

---

## Runtime addendum (device, v1.20.0, 1080x2408 touches via adb)

- **Tap** an upright bucket: it hops to the belt (centre seat first),
  below-bucket flips upright. Single-command experiments (no latency
  gaps) were clean and reproducible: `runtime/16–28`.
- **Tap an inverted bucket: no-op** (counter/board unchanged).
- Tap coordinates must hit the bucket itself; a tap one row above the
  eligible bucket did nothing (missed tap, no penalty).
- **Booster tap** opens a targeting state: board dims, tooltip card
  explains the booster, X cancels (Clear observed; see booster
  addendum). Completing/cancelling returns to normal play.
- Methodological warning recorded: between separate tool calls,
  minutes of real time pass — during those gaps L12/L13 completed
  (external touches and/or resumed-session play cannot be excluded),
  so only **within-single-command** sequences are treated as
  controlled experiments in this addendum.
