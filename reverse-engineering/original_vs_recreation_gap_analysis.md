# Original vs Recreation — Gap Analysis

Recreation inspected at `D:\sandloop\src` (see file:line refs in notes).
No recreation code was modified in this pass.

| Feature | Original game | Current recreation | Difference |
|---|---|---|---|
| Level construction | 1,874 authored levels in 13 funnels (primary 1,740); 32×32 sand picture (1,024 grains, colour indices) + bucket board 4×4–8×8 with per-cell flags/direction; 17 mechanic lists per level | 21 levels (20 procedural patterns + 1 custom); square sand grids 56×56→80×80 fully filled; colours via pattern equations (`levels.js:11-213`, `sandSim.js:49-183`) | **Total mismatch**: original sand is a fixed 32×32 picture with authored shape; recreation generates large filled squares. Original bucket board is small (≤64 cells); recreation tray is derived from grain counts |
| Bucket ordering | Authored per-cell positions in `cellData` (row-major grid), incl. special types 30/40/50…250 and direction per bucket | Auto-generated: colours ordered bottom-up, row 0 = one per colour, shuffle after row 2 (`sandSim.js:219-300`); fixed 5 tray columns | Original ordering is designed data; recreation invents a solvability-friendly ordering that does not exist in original |
| Conveyor capacity | Runtime/global slot count (value **Unknown**); slots on a path with spacing/compression; pre-filled slots possible (`beltBucketData`, only L16); +1 via AddSlot booster (900 coins, unlock L16) | Per-level `beltCapacity` 5 (6 on L16/18/19), cap 8 purchases (`levels.js`, `main.js:278,336`); belt wraps with 0.28/s speed | Original has **no per-level capacity field**; recreation's per-level values and wrap-around motion are invented. Default original count unknown — recreation's 5 is a guess |
| Sand quantities | Exactly 1,024 grains every level; per-colour counts in `colors` dict = chunk frequencies | Grains = cols×rows (3,136→6,400); per-colour via pattern | Original quantity is constant; recreation's difficulty-by-grid-size growth does not exist in original |
| Bucket capacity | No field; sand/bucket ratios vary 20–260 per colour (runtime-derived, Unknown) | Per-level `bucketCapacity` 520→660→500, L21=788 (`levels.js`) | Recreation invents a core tuning knob absent from original data |
| Difficulty | Authored `levelDifficulty` 0/1/2 (~70/20/10 from L17/L30 onward); 17 mechanics introduced L5–L401 via tutorials; colours 2→~6 by L100; boards oscillate 4×4–8×8 | No difficulty field; hand-tuned grid/palette/bucketCapacity/belt tweaks; 8 colours all used by L7; no mechanics beyond base buckets | Recreation has no difficulty labels, no mechanics, and front-loads all colours — progression shape is entirely different |
| Boosters | Clear/Magnet/Shuffle inventory (start ×2 each; unlock L6/L8/L11; 1800 coins or ×3-pack 1800 or RV), AddSlot +1 (900, L16), timed variants, revive-by-clearing (900+, escalating) | Only: +1 slot 75 coins (cap 8), revive = +2 slots 100 coins on fail screen, heart refills 50/150. No Clear/Magnet/Shuffle/AddSlot-as-designed, no ads, no packs | **Missing**: Clear, Magnet, Shuffle boosters entirely; AddSlot exists but at 75 vs 900 coins and wrong gating; revive semantics wrong (slots vs bucket-clear) |
| Rewards | Win 25/50/75 by difficulty (×2 with ads 50/100/150); start 1000 coins; BattlePass/CollectionBar/Missions/Tournaments/Races/SandyQuest/CoreStreak/Jumbo/SandBank/Daily (disabled) | Flat 50 coins every win incl. replays (`progression.js:88,110`); start 1000 coins; 3-star rating from retries/slots (`progression.js:82-86`); no other systems | Recreation reward = original "Hard+ads" value applied universally; stars have no original counterpart recovered; entire LiveOps economy missing |
| Progression | Funnel order (1,740) then looping pool ≥150; remote funnel switching by segment; feature unlocks L4–L151 (config) | Sequential unlock over 21 levels (`progression.js:13-59`); localStorage v2 save; custom levels appended | Recreation progression works mechanically but covers 21/1,740 levels with no funnels, looping, remote config, or feature unlocks |
| Hearts/lives | Max/refill **Unknown**; timed InfiniteLives exists; refill 900 coins; LiveRefill RV | Max 5, +1 per 5 min, costs 50/150 (`heartsSystem.js:1-4`); heart lost only on loss | Numbers are recreation inventions (refill cost 900 original vs 50/150 recreation); infinite-lives timer missing |
| Win/lose | Lose → fail screen with revive/clear offers, escalating lose-streak costs, SecondChance | Lose when tray+belt empty or belt full with no bottom-row match — instant (`sandSim.js:456-472`) | Original fail flow (warning → revive offers) not modelled; recreation's instant-loss check has no original evidence |
| Suction/collection | `pixelSearchRange/pixelCollectRange=6`; `suctionRowCount/checkRowCount` per level (mostly 0) | Drains bottom row only within ±2 columns (`sandSim.js:427-452`); cellular-automata gravity 2 iters/step | Different collection geometry; original `straightMoveStep/diagonallyMoveStep` (sand movement steps) absent from recreation |
| Input | Tap-to-belt, swipe-to-drag, drag-to-slot (disabled in snapshot), drag-from-bank; Sticky excluded from drag; speed toggle ×2 from L20 | Tap eligible tray bucket only; boosters via buttons | Recreation misses drag/swipe/speed-toggle input modes |

## Implementation priorities for behavioural fidelity (next phase, not done here)

1. Replace level model with original schema: 32×32 `chunks` + `colors`,
   bucket board `cellData`, `levelDifficulty`, mechanic lists. Seed with
   `level_database.json` (primary funnel, Control-20261117).
2. Remove per-level `beltCapacity`/`bucketCapacity`; implement runtime
   slot count (needs a device run to confirm the default — currently Unknown).
3. Implement suction with range 6 and `suctionRowCount/checkRowCount`
   semantics (needs runtime confirmation).
4. Implement Clear/Magnet/Shuffle/AddSlot boosters at original costs/unlocks;
   revive-by-clearing with escalating cost.
5. Economy: difficulty-based win rewards 25/50/75 (+×2 ad), life refill 900,
   starting inventory ×2/×2/×2. Decide on stars (no original evidence — likely drop).
6. Mechanics in tutorial order L5→L401 before any LiveOps systems.
