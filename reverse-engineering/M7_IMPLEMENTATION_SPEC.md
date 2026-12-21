# Sand Loop — M7 Implementation Specification

**Project:** `D:\sandloop`  
**Baseline:** M5 Accepted (Frozen); M6 Accepted with Limitations (Frozen)  
**Rule:** Keep `?mode=legacy-dev` strictly isolated. Do not modify M5/M6 core behavior, economy constants, save v3 schema, or terminal-state guarantees unless a verified regression is found.

---

## 1. M7 Scope Summary

M7 is structured into **non-speculative verification (Phase 7.1)**, **mandatory research resolution (Phase 7.2)**, and **evidence-gated feature implementation (Phases 7.3–7.4)**:

1. **Phase 7.1 (Ready Now):**
   - Extend `tests/e2e.mjs` to runtime-verify `src/main.js` authored gameplay, terminal transitions (`Victory → Home → Map → Back`, `Loss → Home → Map → Back`), `OUT OF SLOT` modal behavior, `Clear` / `AddSlot`, and `VQA-01..06`.
   - Add automated curated 80-level & `1,740`-level conservation/gate verification (`M5_M6_M7_AUDIT_CRITERIA.md §3`).
2. **Phase 7.2 (Research-Only Gate):**
   - Resolve `suctionRowCount === 0` (`pixelCollectRange = 6` unit), `isLock` (`L5`), `Stack` (`type=30`, `L10`), `Ice` (`type=40`, `L15`), `Magnet` (`CollectBoosterIJob`), `Shuffle` (`ShuffleBaskets`), and `AddSlot` maxCount (`7` vs `8`).
3. **Phase 7.3 (Conditional on Phase 7.2 Evidence):**
   - Wire verified `suctionRowCount === 0` default (unlocking `77` playable levels) and verified early-campaign mechanics (`isLock`, `Stack`, `Ice`) via modular board/sim handlers without rewriting M5 core conservation.
4. **Phase 7.4 (Conditional on Phase 7.2 Evidence):**
   - Implement `Magnet` (`L8`) and `Shuffle` (`L11`) boosters via modular booster handlers, `authoredEconomy.js` transactions, and `main.js` booster bar activation.

---

## 2. Modular Architecture

### 2.1 Verification Modules (Phase 7.1 — No Production Code Changes)
- **`tests/e2e.mjs` (extended):**
  - *Responsibility:* Launch `vite preview`, drive live PixiJS `src/main.js` canvas interactions, verify `terminalGuard` UI flows, `OUT OF SLOT` peek/non-dismissal, `Clear` dim/cancel/apply, `AddSlot` spacing, and zero `trolley`/`train`/`railway` UI text.
  - *Dependencies:* `playwright`, `vite preview`, `window.__sandloop` read-only inspection handle.
- **`tests/m7_curated_validation.test.js` (new):**
  - *Responsibility:* Validate all 80 levels in `M4_CURATED_80_LEVELS.md` (and `86` playable levels under test-only suction gate) for `1,024`-grain conservation and `authored-preview` gating of `partially_supported`/`unsupported` levels.

### 2.2 Early-Campaign Mechanic Handlers (Phase 7.3 — Gated on Phase 7.2)
- **`src/game/authoredMechanics.js` (proposed new module):**
  - *Responsibility:* Encapsulate verified `isLock` (`L5`), `Stack` (`type=30`, `L10`), and `Ice` (`type=40`, `L15`) state transitions so `AuthoredSandSimulation` remains clean and M5 core code is not tangled with obstacle special cases.
  - *Public API (draft, finalized after Phase 7.2):*
    - `initMechanicState(descriptor, boardState)` -> mechanic state map
    - `isCellWalkable(cell, mechanicState)` / `isBucketTapBlocked(cell, mechanicState)`
    - `onBucketDeparted(cell, mechanicState)` / `onTurnStep(event, mechanicState)`
  - *Dependencies:* `authoredBoard.js` cell/BFS helpers.
  - *State Ownership:* Owned per-run inside `AuthoredSandSimulation` instance (reset on `loadLevel`).
  - *Persistence:* None (in-attempt board state only).
  - *Error Handling:* Unknown mechanic types/flags remain rejected by `assessLevelCapability()` (`partially_supported` -> `authored-preview`).
  - *Integration in `main.js`:* Renderer reads bucket lock/stack/ice visual state from `sim.getMechanicVisualState()` (read-only).

### 2.3 Magnet & Shuffle Booster Modules (Phase 7.4 — Gated on Phase 7.2)
- **`src/game/authoredBoosters.js` (proposed new module) + `src/game/authoredEconomy.js`:**
  - *Responsibility:* Pure simulation-side `applyMagnetBooster(sim, targetParams)` and `applyShuffleBooster(sim)` separated from economy/persistence transactions (`applyAuthoredMagnetBooster`, `applyAuthoredShuffleBooster` in `authoredEconomy.js`).
  - *Public API:*
    - `applyAuthoredMagnetBooster({ sim, saveData, targetX, campaignLevelNumber, levels })`
    - `applyAuthoredShuffleBooster({ sim, saveData, campaignLevelNumber, levels })`
  - *Dependencies:* `AUTHORED_RUNTIME_CONFIG.boosters.{magnet,shuffle}`, `saveSystem.js` (`v3` `boosters.magnet` / `boosters.shuffle`), `AuthoredSandSimulation`.
  - *State Ownership:* Stock (`magnet: 2`, `shuffle: 2`) in `saveData.boosters` (`v3`); per-run board/grain mutations in `sim`.
  - *Persistence:* Atomic transaction pattern matching `applyAuthoredClearBooster` — mutate `sim` first, verify `hadEffect === true`, only then deduct stock or `1800` coins and call `saveState()`.
  - *Error Handling:* Reject with `{ success: false, reason }` (`gated`, `locked`, `not_playing`, `insufficient_coins`, `blocked_by_mechanic_lock`, `ineffective`) with zero stock/coin/save mutation.
  - *Integration in `main.js`:* Enable Magnet (`L8`) and Shuffle (`L11`) buttons in the 4-button booster bar only when `AUTHORED_RUNTIME_CONFIG.boosters.{magnet,shuffle}.enabled.value === true` (remains `false` until Phase 7.2 completes).

---

## 3. Explicitly Deferred Beyond M7

- Mid/late-campaign obstacles (`type=50/60` Pin, `type=70/80` Key/Lock, `isSticky` L41, `isSwitch` L51, `type=110` Basket, `clothData`, `treadMillData`, `elevatorData`, `type=250` Painting Lock, `type=120/130` Chain, `type=220`, `pufferfishData`, `sandShellData`/`shellBucketLockData`, `multiBucketData`, `brickWallData`, `boxBlockerData`, `laserData`, `windmillData`, `pillarData`, `jellyBucketData`).
- Orphan-colour level resolution (`62` `unsupported` levels).
- `CORE-05` Game Speed Toggle (`L20`), `CORE-04` Drag-to-Slot (`L4`), `LATE-02` Jumbo Bucket (`L151+`), `LATE-03` Looping Level Pool (`L150+`), `UNK-6.2-03` Infinite Lives, `UNK-6.2-05` `×2` Ad-Doubling & `%` Win Gem, and `BCK-05` `direction` mechanic semantics.
