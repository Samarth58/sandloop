# Sand Loop — M7 Research Audit (Post-M6 Baseline)

**Project:** `D:\sandloop`  
**Baseline:** M0–M5 Accepted; M6 Accepted with Limitations (`162/162` unit/integration tests pass; `vite build` passes in `7.99s`)  
**Original Target:** Sand Loop v1.20.0 (`Control-20261117`, `1,740` levels)  
**Scope:** Strictly evidence-based assessment. No mechanics are invented to fill gaps.

---

## 1. Verified Baseline State

1. **Simulation & Core (`M5`, Frozen):**
   - `src/game/authoredSandSim.js` (`AuthoredSandSimulation`) and `src/game/authoredBoard.js` (`computeBoardEligibility`, `planBucketCapacities`) implement 32×32 (`1,024`-grain) conservation, 4-directional BFS eligibility to `y == 0`, in-place orientation flip, per-colour capacity + remainder, 5-slot belt, `SpacingFor` (`3..8`), 4-frame jam debounce + `600ms`/`1500ms` delay, and 5 stall-resolver hooks.
2. **Gameplay, Economy & Terminal Guard (`M6`, Frozen):**
   - Phase 6.1: L16 `beltBucketData` prefill (`slots 0..3`), `getBucketEligibilityMap()`, `applyClearBooster()`, `applyAddSlotBooster()` (capped at `7` `Inferred`), `applyClearRevive()` (`1` bucket `Inferred`).
   - Phase 6.2 Stage A & B: `30 min` authored / `5 min` legacy heart regen (`src/game/heartsSystem.js`, `src/game/authoredEconomy.js`), `900`-coin full refill, v3 booster save sanitization (`src/game/saveSystem.js`), `25/50/75` difficulty win rewards, `900/1900/2900` revive ladder, `createTerminalStateController()` (`src/game/terminalState.js`) wired in `src/main.js`, and zero-matching-grain `Clear` rejection.
3. **Campaign Capability Partition (`1,740` Levels in `src/data/original/control-20261117.json`):**
   - **`86` `playable`**: `9` explicit-suction (`suctionRowCount > 0`: L1, L2, L3, L4, L9, L13, L251, L860, L1651) active by default; `77` zero-suction (`suctionRowCount === 0`, including L6, L8, L14, L16) gated behind `experimentalAllowZeroSuctionDefault: false`.
   - **`1,592` `partially_supported`**: Special cell types (`type >= 30`), cell flags (`isLock` 701 levels, `isSticky` 454, `isSwitch` 463), or `mechanics` keys.
   - **`62` `unsupported`**: Orphan sand colours (`chunk_colors - bucket_colors`), all overlapping with special mechanics.

---

## 2. Candidate Feature Evaluation & Ranking

Each candidate is ranked by **(1) Original-game evidence strength, (2) Gameplay importance, (3) Dependencies, (4) Implementation risk, (5) Testability, (6) Impact on M5/M6**.

| Rank | Candidate | Evidence Strength | Gameplay Importance | Dependencies | Risk | Testability | Recommendation |
|---:|---|---|---|---|---|---|---|
| **1** | **Playwright E2E & Visual Parity Suite (`src/main.js` Runtime)** | High (`M8_VISUAL_QA_BASELINE.md`, `tests/e2e.mjs`) | High — closes M6's `statically verified` UI limitation | M6 (`main.js`, `terminalState.js`, `flowScreens.js`) | Very Low (test-only) | High (Playwright) | **Include in M7 (Phase 7.1)** |
| **2** | **Curated 80-Level & 1,740-Level Conservation/Gate Harness** | High (`M4_CURATED_80_LEVELS.md`, `M5_M6_M7_AUDIT_CRITERIA.md §3`) | High — validates all playable/gated levels | M4/M5 (`authoredCampaign.js`, `authoredSandSim.js`) | Very Low (test-only) | High (Node test) | **Include in M7 (Phase 7.1)** |
| **3** | **Zero-Suction Default Resolution (`suctionRowCount === 0`, 77 levels)** | Partial (`pixelCollectRange=6` Config verified; unit Unknown) | Critical — unlocks L6, L8, L14, L16 & 77 playable levels | `LoadColorCollectionDataIJob::CollectBasket` (`0x04218870`) | Medium (wrong unit breaks conservation/difficulty) | High once verified | **Research Gate (Phase 7.2) → Conditional Impl (Phase 7.3)** |
| **4** | **Early-Campaign Mechanics (`isLock` L5, `Stack` `type=30` L10, `Ice` `type=40` L15)** | High in data (`701`/`645`/`480` levels); rules `Inferred`/`Unknown` | Critical — unblocks continuous L1–L20+ campaign | Zero-suction default + BFS eligibility | Medium-High (cannot invent rules) | High once verified | **Research Gate (Phase 7.2) → Conditional Impl (Phase 7.3)** |
| **5** | **Magnet (`L8`) & Shuffle (`L11`) Boosters** | Signatures verified (`CollectBoosterIJob`, `ShuffleBaskets`); behavior `Inferred`/`Unknown` | Medium-High — completes 4-button booster bar | Zero-suction + board/sand APIs | High if guessed | High once verified | **Research Gate (Phase 7.2) → Conditional Impl (Phase 7.4)** |
| **6** | **AddSlot Max Capacity (`7` vs `8`) & `checkRowCount` Fail Predicate** | Conflicting/Partial (`pid=895` `7` vs `SpacingFor` `3..8`; 3 indirect delegates) | Low-Medium — current `7` cap is safe | L16+ device play / native delegate resolution | Low-Medium | Medium | **Research Gate (Phase 7.2); keep `7` unless proven** |
| **7** | **Mid/Late-Campaign Mechanics (15 remaining families, `L21+`) & Orphan Colours (`62` levels)** | Data schemas verified; runtime rules `Unknown` | Medium (late game) | Core + early mechanics | High | Low without device/native | **Defer beyond M7** |
| **8** | **Speed Toggle (`L20`), Drag-to-Slot (`L4`), `×2` Ad-Doubling, Jumbo Bucket (`L151+`)** | Config verified; runtime composition `Unknown` | Low for M7 | Core loop + ads/LateOps | Medium | Low | **Defer beyond M7** |

---

## 3. Evidence Audit per Proposed M7 Mechanic

### 3.1 `main.js` Runtime UI & Visual Parity (`M6` Limitation Closure)
- **Original-Game Evidence:** `reverse-engineering/m3/runtime/00..62`, `M8_VISUAL_QA_BASELINE.md` (`VQA-01..06`).
- **Status:** Static-only verified in M6 Stage B (`tests/m6_phase6_2_stage_b_fixes.test.js` tests `createTerminalStateController()` in Node).
- **Confirmed Behavior:** `VictoryScreen`, `OutOfSlotModal` (`HOLD TO SEE THE BOARD`, non-dismissible backdrop), `Clear` dim/cancel/apply, `AddSlot` spacing, `type=2` grey blocker rendering, inverted vs upright buckets, and `terminalGuard` wiring exist in `src/main.js`.
- **Unresolved / Verification Need:** Automated Playwright execution against `vite preview` to prove live PixiJS canvas/UI callbacks match M6 static guarantees.

### 3.2 Zero-Suction Default (`suctionRowCount === 0`, `77/86` Playable Levels)
- **Original-Game Evidence:** `GameCoreConfig` (`pixelCollectRange = 6`, `pixelSearchRange = 6`), `control-20261117.json` (`1,548/1,740` total levels and `77/86` playable levels have `suctionRowCount === 0`), `SandCollector::RunCollectPullCadence` (`0x0424564c`), `LoadColorCollectionDataIJob::CollectBasket` (`0x04218870`).
- **Status:** Configuration verified (`6`); unit (`6` sand-grid rows vs `6` texture pixels) **Unknown**.
- **Confirmed Behavior:** `suctionRowCount > 0` explicitly sets collection depth (`9` playable levels: `10`, `7`, or `4` rows). `suctionRowCount === 0` falls back to a runtime default.
- **Inferred Behavior:** `defaultSuctionRowsWhenZero = 6` in `src/game/runtimeConfig.js:167` (`Inferred`, `experimentalAllowZeroSuctionDefault: false`).
- **Experiment to Resolve:** Disassemble/decompile `LoadColorCollectionDataIJob::CollectBasket` (`0x04218870`) and `SandCollector::RunCollectPullCadence` (`0x0424564c`) in `libil2cpp.so` / `lib_burst_generated.so` to inspect the exact `maxCollectY` calculation when `suctionRowCount == 0`, or measure drain height on device at L14 (`suctionRowCount === 0`).

### 3.3 Early-Campaign Mechanics (`isLock` L5, `type=30` Stack L10, `type=40` Ice L15)
- **Hidden / Mystery Bucket (`isLock = 1`, `701` levels, first at L5 `tut_hidden`):**
  - *Confirmed:* `2,856` cells across `701` levels carry `isLock = 1`.
  - *Inferred:* Colour/UI is hidden (`?`) while `!eligible` and reveals once 4-dir BFS reaches `y == 0`.
  - *Unresolved:* Whether `isLock` blocks tap before reveal (already `!eligible` if buried) or if an exposed row-0 `isLock=1` bucket requires an adjacent send first.
  - *Experiment:* Decompile `BasketElement` lock/reveal check in `dump_Assembly-CSharp.cs` / `libil2cpp.so` or capture L5 on device.
- **Stack (`type = 30`, `645` levels, first at L10 `tut_stack`):**
  - *Confirmed:* `1,286` cells across `645` levels; `note` contains comma-separated colour indices (e.g. `'0,1,0,0'`).
  - *Unknown:* Exact pop order (head vs tail of `note`), whether a popped bucket spawns in place or moves to belt directly, and whether `type=30` blocks BFS until empty.
  - *Experiment:* Decompile Stack cell handler in `libil2cpp.so` or observe L10 on device.
- **Ice (`type = 40`, `480` levels, first at L15 `tut_ice`):**
  - *Confirmed:* `1,129` cells across `480` levels; `note` contains an integer thaw counter (e.g. `'4'`).
  - *Unknown:* Exact decrement trigger (any bucket sent to belt vs adjacent bucket departure vs sand drain).
  - *Experiment:* Decompile Ice cell handler in `libil2cpp.so` or observe L15 on device.

### 3.4 Magnet (`L8`) & Shuffle (`L11`) Boosters
- **Magnet (`MagnetBooster`, unlock `L8`, stock `2`, `1800` coins):**
  - *Confirmed:* `MagnetElement` (`0x046788f8`), `CollectBoosterIJob` (`0x04216c00`), `ClampMagnetX`, `BankPillarHitsForMagnetPick` exist in `dump_Assembly-CSharp.cs`; `pixelCollectRange = 6` in `GameCoreConfig`.
  - *Inferred / Unknown:* Aiming UX (tap/drag X on sand board), pull radius unit, and sand destination (fills matching belt bucket vs vanishes from board).
  - *Experiment:* Decompile `CollectBoosterIJob::Execute` (`0x04216c00`) and `CollectBoosterIJob::CollectRow` (`0x04216d38`) in `libil2cpp.so` / `lib_burst_generated.so` and/or trigger Magnet on device at L8+.
- **Shuffle (`ShuffleBooster`, unlock `L11`, stock `2`, `1800` coins):**
  - *Confirmed:* `ShuffleBaskets`, `ShuffleColor`, `IsShuffleBlockedByMechanicLock`, `CheckHasAnyBasketCanShuffle`, `EstimateShuffleSeconds(bucketCount)` exist in `dump_Assembly-CSharp.cs`.
  - *Inferred / Unknown:* Whether Shuffle permutes only `colorId` across unlocked buckets or also board positions, and whether `isLock`/`isSticky`/special tiles are excluded.
  - *Experiment:* Decompile `ShuffleBaskets` and `IsShuffleBlockedByMechanicLock` in `libil2cpp.so` and/or trigger Shuffle on device at L11+.

### 3.5 AddSlot Cap (`7` vs `8`) & `checkRowCount` Fail Predicate
- **Confirmed:** `AddSlot` unlocks at L16 (`900` coins), increments `beltCapacity` by `+1`, compresses spacing via `SpacingFor(slotCount)` (`5→0.9, 6→0.75, 7→0.64, 8→0.64`), and refuses when `total >= maxCount`.
- **Inferred / Unknown:** `ConveyorManager` `pid=895` has `7` at `+0x84` while `m_SpacingBetweenSlots` defines `3..8`; `SandCollector::CheckLoseGame` has 3 unresolved indirect delegates (`0x4242450..0x42424bc`) touching `checkRowCount`.
- **Experiment:** Repeatedly purchase `AddSlot` on device at L16+ until refusal; resolve the 3 indirect delegates in Ghidra.
