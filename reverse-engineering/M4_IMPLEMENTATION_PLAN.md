# Sand Loop — M4 Implementation Plan

**Scope**: Transition verified authored levels (`src/game/authoredCampaign.js`, `src/data/original/control-20261117.json`) from `authored-preview` to playable conveyor-belt & bucket gameplay, while preserving:
- Campaign progression (`src/game/progression.js`), v3 save compatibility (`src/game/saveSystem.js`), and M1/M2 integration.
- Explicit `?mode=legacy-dev` separation (`src/game/runtimeConfig.js`).
- **Conveyor belts and buckets only**: remove/avoid all train, trolley, and railway gameplay and UI references.
- Separation of configuration-driven constants (`runtimeConfig.js`) from simulation logic (`sandSim.js`).

---

## Level Capability Assessment (1,740 Campaign Levels — Exhaustive & Mutually Exclusive)

Every authored level in `control-20261117.json` (`1,740` total) is classified at load time by `assessLevelCapability(level)` into **one** mutually exclusive tier (precedence: `unsupported` → `partially_supported` → `playable`):
1. **`unsupported` (`62` levels — e.g. `L29`, `L34`, `L92`, `L137`, `L153`)**:
   - Contains orphan sand colours (`chunk_colors - bucket_colors !== ∅`) or malformed/missing `cellData`/`chunks` (all `62` orphan-colour levels also carry special cells/flags/mechanics).
   - *Action*: Runs in safe `authored-preview` state with an explicit unsupported-mechanic notice so the player is never soft-locked.
2. **`partially_supported` (`1,592` levels — e.g. `L5`, `L10`, `L14`, `L181`, `L241`, `L401`)**:
   - Contains `type` not in `{0, 1, 2}`, cell mechanic flags (`isLock`, `isSticky`, `isDouble`, `isSwitch`, `isMix`, `bagState != 0`), or any of the 17 unimplemented `mechanics` keys (`boxBlockerData`, `brickWallData.walls`, `clothData`, `coralData`, `elevatorData`, `jellyBucketData`, `laserData`, `lidBucketData`, `multiBucketData`, `obstacleDatas`, `pictureLockData`, `pillarData`, `pufferfishData`, `sandShellData`, `shellBucketLockData`, `treadMillData`, `windmillData`), **and** has zero orphan colours.
   - *Action*: Gated behind `runtimeConfig.js` (`authored-preview`) so no invented mechanic rule is silently presented as original parity.
3. **`playable` (`86` levels)**:
   - No special/unimplemented mechanics, no orphan colours, valid `cellData` and `chunks`.
   - *Sub-split by `suctionRowCount`*: `9` levels (`[1, 2, 3, 4, 9, 13, 251, 860, 1651]`) have explicit `suctionRowCount > 0` (**Configuration verified**, eligible by default); `77` levels (e.g. `L16`, `L147`, `L154`) have `suctionRowCount === 0` and remain gated behind `experimentalAllowZeroSuctionDefault: false` (`Inferred`).
   - *Exhaustive sum*: `86 + 1,592 + 62 = 1,740`.

---

## Phase 1 — Configuration Seam & Capability Gate
**Files expected to change**:
- `src/game/runtimeConfig.js`
- `src/game/authoredCampaign.js`

**Changes**:
1. Add `AUTHORED_RUNTIME_CONFIG` in `runtimeConfig.js` with explicit `status` (`Runtime verified`, `Native verified`, `Configuration verified`, `Inferred`, `Unknown`) and `evidence` per key:
   - `conveyorSlotCount: 5` (`Native verified & Runtime verified`)
   - `spacingBySlotCount: { 3: 1.0, 4: 1.0, 5: 0.9, 6: 0.75, 7: 0.64, 8: 0.64 }` (`Configuration verified`)
   - `maxConveyorSlotCount: 7` (`Inferred` — kept behind explicit config flag; `spacingBySlotCount` supports up to `8`)
   - `sandCollection: { pixelCollectRange: 6, pixelSearchRange: 6, adjustPixelCollectRange: 0, adjustPixelSearchRange: 0, experimentalSuctionRowsWhenZero: 6, experimentalAllowZeroSuctionDefault: false }` (`Configuration verified` for `6`/`0`; `experimentalSuctionRowsWhenZero` & `experimentalAllowZeroSuctionDefault: false` explicitly tagged **Inferred / Experimental**, disabled by default)
   - `failDetection: { debounceTicks: 4, secondChanceDelayMs: 600, standardDelayMs: 1500 }` (`Native verified`)
   - `revive: { baseCost: 900, stepCost: 1000, maxCost: 2900, bucketCount: 1, minBucketCount: 1, maxBucketCount: 4 }` (`Configuration verified & Native verified`)
   - `boosters: { clear: { unlockLevel: 6, initialStock: 2, coinCost: 1800 }, magnet: { unlockLevel: 8, initialStock: 2, coinCost: 1800, enabled: false }, shuffle: { unlockLevel: 11, initialStock: 2, coinCost: 1800, enabled: false }, addSlot: { unlockLevel: 16, coinCost: 900 } }` (`Configuration verified` for costs/unlocks/stocks; `magnet`/`shuffle` gated `enabled: false` until device-verified)
   - `hearts: { maxHearts: 5, regenIntervalMs: 30 * 60 * 1000, refillCost: 900 }` (`Runtime verified` for `5` display & `30 min`; `Configuration verified` for `900`)
   - `rewards: { coinStart: 1000, normal: 25, hard: 50, superHard: 75, adMultiplier: 2 }` (`Configuration verified`)
2. Add `assessLevelCapability(level)` in `authoredCampaign.js` returning `'playable' | 'partially_supported' | 'unsupported'` plus reasons.

---

## Phase 2 — Core Authored Simulation (`playable` Levels)
**Files expected to change**:
- `src/game/sandSim.js`

**Changes**:
1. **Original Bucket Eligibility (4-Dir BFS) & Tier Settling**:
   - Store fixed `(x, y)` coordinates per board cell (`type=0` empty/walkable, `type=1` bucket, `type=2` solid blocker).
   - Implement `computeBoardEligibility()` using 4-directional BFS to `y === 0` over walkable (`type === 0`) cells.
   - Recompute after every bucket departure; update `eligible` (`!IsBlock`) in place without sliding rows up.
   - Reject taps on `!eligible` or `status !== 0` buckets with stuck feedback.
2. **Five-Slot Conveyor & Spacing**:
   - Initialize `beltCapacity = config.conveyorSlotCount` (`5`) and seat spacing from `config.spacingBySlotCount[slotCount]`.
   - Seed `level.beltBucketData` at init with validation (`0 <= slot < beltCapacity`, unclaimed, valid colour).
   - Advance seated buckets along the continuous conveyor loop (wrap right -> left).
3. **Bucket-Specific Capacity & Fill Percentages**:
   - Compute `baseCapacity = Math.floor(totalColorGrains / bucketCount)` and `remainder = totalColorGrains % bucketCount` per `colorCollection` group; assign `baseCapacity + remainder` to the last spawned bucket of that group.
   - Track `collected / capacity` per bucket, compute `Math.min(Math.floor((collected / capacity) * 100), 100)`, and trigger conveyor exit when `collected >= capacity`.
4. **Bottom-Edge Sand Collection & Diagonal Cascading**:
   - Constrain collection to bottom-edge / suction rows (`level.suctionRowCount > 0 ? level.suctionRowCount : config.sandCollection.experimentalSuctionRowsWhenZero`, gated by `experimentalAllowZeroSuctionDefault`) for seated, matching-colour buckets with remaining capacity.
   - Run straight + diagonal gravity settling (`straightMoveStep`, `diagonallyMoveStep`) only when grains are drained.
5. **Conveyor Exit, Win Conditions & Jam/Failure Detection**:
   - Trigger win when `remainingGrains === 0` (`1,024` grains collected).
   - Never fail immediately when `occupiedSlots === beltCapacity`.
   - Implement the **Native verified** failure guards from `SandCollector::CheckLoseGame` (`0x042422e8`): `_delayCheckLoseTimer <= 0`, `!IsBoardSequenceRunning`, `!HasUnlockingShellBucket`, `!HasPendingShellUnlock`, `_loseCheckFrames >= 4`, `!Picture.isComplete`, `!_isLose`, `!isEndGame`, and all **5 stall-resolver hooks** (`TryResolveCircularShellLock`, `TryResolveMultiBucketSoftLock`, `TryResolveJellyBucketStall`, `TryResolveCoralStall`, `TryResolveLidBucketStall`, returning `false` on `playable` levels without those mechanics) before starting `loseDelayMs` (`600ms` SecondChance / `1500ms` standard). Keep `checkRowCount` stranded-sand predicates gated as **Provisional / Unknown**.

---

## Phase 3 — Revive, Boosters, Hearts & Rewards Integration
**Files expected to change**:
- `src/game/heartsSystem.js`
- `src/game/progression.js`
- `src/game/saveSystem.js`
- `src/game/modals.js`
- `src/main.js`

**Changes**:
1. **Hearts & Rewards**: Wire `heartsSystem.js` to `runtimeConfig.js` (`30 min` regen, `900` coin refill, `MAX_HEARTS = 5`) and `progression.js` / `main.js` to difficulty-scaled coin rewards (`25 / 50 / 75`), preserving v3 save fields.
2. **Revive Architecture**: Implement `ClearReviveDelivery` (`reviveBucketCount = 1`, clamped `[1, 4]`) and cost ladder `min(900 + 1000 * paidRevivesUsed, 2900)`, with hold-to-peek, outside-tap non-dismissal, and `-1` heart on Restart.
3. **Boosters (`Clear`, `AddSlot`, gated `Magnet`/`Shuffle`)**:
   - Implement **Clear** (dim board, tap belt bucket -> drain matching sand to fill & exit bucket, consume `1` stock on apply, cancel via X).
   - Implement **AddSlot** (L16+, `900` coins, `+1` slot while `beltCapacity < maxConveyorSlotCount`, update spacing).
   - Keep **Magnet** and **Shuffle** gated behind `runtimeConfig.js` flags until device-verified.

---

## Phase 4 — Conveyor-Only Renderer & UI Cleanup
**Files expected to change**:
- `src/game/railwayView.js` (refactor/rename internal conveyor-belt & bucket rendering; remove train/trolley/railway gameplay/visuals)
- `src/game/flowScreens.js`
- `src/main.js`

**Changes**:
- Render upright vs inverted bucket orientation from `eligible` (`!IsBlock`), flipping in place on tier settle.
- Render `5`-slot conveyor loop (and `6`/`7` on `AddSlot`) with `spacingBySlotCount` layout and per-bucket `fill%` labels.
- Remove any remaining train, trolley, or railway gameplay/visuals (`failed_trolley_bg.jpg` / `loading_trolley_bg.jpg` / trolley references on gameplay paths).
- Display `authored-preview` notice only for `partially_supported` / `unsupported` levels, and enable full play for `playable` levels.
