# Level Progression & Difficulty (primary funnel Control-20261117, 1,740 levels)

All **Direct** counts from `extracted/primary_level_summaries.json` /
`analyze_levels_out.txt`, funnel index = position in catalog (1-based).

## Difficulty field (Direct)

`levelDifficulty` ∈ {0: 1,220 levels, 1: 347, 2: 173}. First 1 at **L17**
(`SL_0017_v1`), first 2 at **L30** (`SL_0025_tag`). Per-100-level mix is
stable thereafter (~70% 0, ~20% 1, ~10% 2 in every hundred). Mapping to
Normal/Hard/SuperHard pricing is supported by RemoteConfig
(`coinWinReward` 25 / `coinWinRewardHard` 50 / `coinWinRewardSuperHard` 75)
and MissionsConfig mission types (`win_hard`, `win_very_hard`) — **Inferred**
that 0/1/2 = Normal/Hard/SuperHard. `readLevelDifficultyFromLevelData=true`
(LevelDifficultyConfig) confirms the field is authoritative at runtime.
Difficulty is therefore an authored label per level, not computed from
bucket count. `isActiveLogicDifficulty` /
`active_Difficult_Logic_Ver_2_Only_Stack` are 0 everywhere (unused);
`isCreativeLevel` 0 everywhere; `minLoseStreakToActive` = 1 (2 levels = 4).

## Curriculum: mechanic introductions (Direct)

Tutorial levels (`tutorialType` 10 at L1, 20 = mechanic tutorial,
0 = none; 26 levels have type 20) introduce one mechanic at a time:

| Level | tutorialText | Mechanic data first seen (same level unless noted) |
|---|---|---|
| 1 | tut_firstplay | — |
| 5 | tut_hidden | isLock cells |
| 10 | tut_stack | cell type 30 |
| 15 | tut_ice | cell type 40 |
| 16 | (no tut text) | `beltBucketData` — "+1 slot" tutorial level (`SL_0016_plus_one_tutorial`) |
| 21 | tut_pin | cell types 50/60 |
| 31 | tut_key | cell types 70/80 |
| 41 | tut_sticky | isSticky cells |
| 51 | tut_color_switch | isSwitch cells |
| 61 | tut_basket | cell type 110 |
| 71 | tut_cloth | `clothData` + `obstacleDatas` |
| 81 | tut_treadmill | `treadMillData` |
| 91 | tut_elevator | `elevatorData` |
| 101 | tut_painting_lock | cell type 250 (pictureLockData itself empty in all levels) |
| 121 | tut_locked_chain | cell types 120/130 |
| 141 | tut_pufferfish | `pufferfishData` (first data L168; entries exist from ~L141) |
| 161 | tut_seashell | `sandShellData` + `shellBucketLockData` |
| 181 | tut_dualbucket | `multiBucketData` (tutorialType 0 here) |
| 201 | tut_brick_wall | `brickWallData.walls` |
| 221 | tut_boxblocker | `boxBlockerData` |
| 241 | tut_laser | `laserData` |
| 301 | tut_windmill | `windmillData` |
| 351 | tut_pillar | `pillarData` |
| 401 | tut_jellybucket | `jellyBucketData` |

No new tutorials after L401 (Direct: tutorialText distinct list ends there).
`coralData`, `lidBucketData`, `pictureLockData` are empty in every primary
level — mechanics shipped as code/prefabs (PF_Coral, PF_LidBucket exist in
the bundle) but unused in this funnel.

## Size/colour/bucket progression (Direct, per-100 averages)

| Levels | Avg buckets (type1 cells) | Avg distinct colours | Dominant grids |
|---|---|---|---|
| 1–100 | 22.6 (range 6–39) | 5.0 | (5,5),(6,6),(6,5) |
| 101–200 | 26.3 (12–48) | 5.8 | (7,7)×40 |
| 201–300 | 29.1 (16–49) | 5.9 | (7,7) |
| 301–400 | 28.9 (8–50) | 5.7 | (7,7) |
| 401–500 | 30.4 (2–49) | 5.9 | (7,7),(6,6) |
| 501–600 | 28.5 (16–48) | 5.8 | mixed |
| 601–900 | 25.6–27.3 | 5.8–5.9 | (6,6) dominant |
| 901–1300 | 26.0–28.4 | 5.9–6.0 | (6,6) repeated pattern |
| 1401–1500 | 30.8 | 6.1 | (6,7),(7,7) |
| 1501–1740 | 26.8–29.6 | 5.6–5.8 | (7,7) dominant |

Key observations:
- Colour count rises fast then plateaus: L1=2 colours, L2=3, L4=4, **L9=5**,
  6 first at L35, 7 first at L63, 8 first at L197 (also present rarely;
  bucket value 7 appears in only 24 cells corpus-wide). After ~L100 the
  funnel sits at ~6 colours with frequent 4–8 swings level-to-level.
- Grid size does **not** grow monotonically. After early levels it oscillates
  level-by-level (e.g. a repeating 10-level size cycle is visible from
  ~L501: (5,5),(6,5),(6,6),(7,6),(6,7)…). Levels ≥L501 are largely
  sequential `SL_0501…` objects with templated sizes.
- Bucket count peaks early-mid (avg ~30 around L401–500) and does not keep
  rising; difficulty after L500 is carried by mechanic variety + authored
  `levelDifficulty`, not by size.
- `suctionRowCount` is a tutorial-era feature: L1–7 = 10/10/10/10/10/8/7,
  then mostly 0 (1,548/1,740). `checkRowCount` mirrors it when non-zero
  (e.g. L9: 7/7, L10: 6/6) except L1–7 (=1).

## Difficulty drivers (assessment)

Direct-supported drivers, in likely impact order (**Inferred** ranking):
1. Mechanic introductions & stacking (17 mechanics by L401; elevator data
   alone appears in 334 levels, cloth in 197).
2. Authored `levelDifficulty` label (drives rewards/missions, §reward doc).
3. Distinct colours (~6 after L100) and total bucket count (~26–30 avg,
   peaks 50).
4. Board size (4×4…8×8, oscillating — weak driver after L100).
Sand total is constant (1,024 grains), so sand quantity is **not** a
difficulty variable in the original.

Valid-move/likelihood-of-failure estimation was not possible: it requires
the runtime suction/collect rules (native code absent) and live play
(no device). Recorded as Unknown.
