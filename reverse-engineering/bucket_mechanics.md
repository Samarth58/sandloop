# Bucket Mechanics

## What the data proves (Direct)

A level = 32×32 sand picture (`chunks`, colour indices 0–7, always 1,024
grains) + a bucket board (`gridSize` × `cellData`). Each bucket cell has a
colour index (`value`), a `direction`, and mechanic flags. There are 17
optional per-level mechanic lists (see level_construction_analysis.md).
Examples of recovered mechanic payloads:

- `brickWallData`: walls are cell-index sets with `colorId` and
  `clearThreshold` (first L201; 25 levels).
- `boxBlockerData`: `{cellX, cellY, threshold}` (first L221; 37 levels).
- `laserData`: `{firstCell, lastCell, horizontal, startActive}` (L241; 36).
- `windmillData`: `{cellX, cellY, up/right/down/leftEnabled}` (L301; 44).
- `pillarData`: `{tailX, tailY, direction, length}` (L351; 34).
- `jellyBucketData`: `{cellX, cellY, moves}` (L401; 28).
- `multiBucketData`: `{cell, modifierColors[]}` (L181; 36).
- `sandShellData`: `{anchor, size 10×10, colorId}` + `shellBucketLockData`
  `{cell}` (L161; 51). `pufferfishData`: `{startedGrid}` (17 levels).
- `elevatorData`: `{pivot, size, elements[]}` where elements contain nested
  cell lists (L91; 334 levels — the most common mechanic).
- `treadMillData`: `{pivot, direction}` (L81; 92). `clothData`:
  `{pivot, height, width, unlockCount}` (L71; 197).
- `beltBucketData`: `{slot, colorValue}` — pre-placed belt buckets
  (only L16 in primary: slots 0–3 = colours 2,1,1,1).

## Collection model (Inferred from metadata strings + config)

- `LevelDesignConfig` (RemoteConfig): `pixelSearchRange=6`,
  `pixelCollectRange=6` (±0 adjust). **Inferred:** a belt bucket collects
  matching-colour grains within ~6 px (grain cells) — this is the suction
  radius; `suctionRowCount`/`checkRowCount` plausibly bound the rows
  searched/checked for the fail state.
- Gameplay input: tap-to-belt enabled, swipe-to-drag enabled, drag-to-slot
  **disabled** in this snapshot, drag-from-bank enabled, Sticky buckets
  excluded from dragging (`GameplayInputConfig`, unlock L4). GameSpeed:
  hold ×2 (0.75 s hold), unlock L20.
- Flipping: metadata has no "flip" verb for buckets, but bucket `direction`
  values 0–3 and tray/bank terminology (`UseClearBoosterOnBank`,
  `dragFromBankEnabled`, "UsesCellSlot", bank deposit) indicate buckets sit
  in a bank/board and are sent to belt slots; buried buckets become usable
  as those above them leave. Exact eligibility rule **Unknown** without
  native code or runtime observation. (The recreation implements
  row-0-only eligibility — a guess, see gap analysis.)

## Conveyor (Direct names, Unknown numbers)

- Slots are numbered, spaced along a path, compress when a slot is added
  (`SlotIndicatorConfig`, "Release spacing per slot count: 3/…",
  "Seconds for the belt to compress from the old spacing to the new one").
- `beltSlots`/`BeltSlotCount` are runtime properties; the default count and
  max count were **not recovered**. The AddSlot tutorial (L16,
  `unlockLevelWhenInBoosterRow=16`, `boosterRowPlacementEnabled=true`)
  pre-fills slots 0–3, consistent with a small base (Inferred: base = 4,
  since the tutorial's point is a full belt needing +1 — but this is not
  confirmed).
- Full-belt behaviour: metadata strings mention "the conveyor is already at
  maxCount", "full-belt warning pulses", `Padlock`… The exact lose trigger
  (instant vs grace/warning vs revive offer first) is **Unknown**. Revive
  flow exists on lose (see booster doc), so full-belt → lose screen →
  revive/clear is the supported sequence.

## Win/lose (partially Direct)

- Win: all 1,024 grains collected (Inferred from data model; no explicit
  win field exists).
- Lose: fail-screen services (`UILoseManager`, `UILevelFailed`,
  `SecondChance`, `ReviveCostService`) plus `minLoseStreakToActive` (=1)
  and lose-streak economy (`coinLoseStreak`, `interOnLoseStreakThreshold=2`)
  prove a lose state with escalating recovery offers. Trigger condition
  **Unknown**.
- No per-level move/time limits exist in data (Direct absence).

## Runtime experiments

Not performed: no device/emulator attached, APK lacks native `.so` libs.
Bucket flip animation vs logic, fail timing, suction radius behaviour all
remain **Unknown** pending a device run. See evidence_inventory.md.
