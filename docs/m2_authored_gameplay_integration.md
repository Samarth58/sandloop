# M2 — Authored Campaign Integration Into Existing Gameplay

Status: **integrated and rendered; collection gameplay deliberately blocked
on unresolved runtime parameters** (see §4). This document distinguishes
what is proven from what is not. A successful build alone was not treated
as proof — §6 lists browser evidence.

Recovery checkpoint before M2 edits: branch `m2-authored-integration`,
commit `3bda324` ("checkpoint: pre-M2 state (M1 authored data +
in-progress gameplay changes)").

## 1. Phase A audit — how the game loaded a level (pre-M2)

- `src/main.js` booted Pixi, called `loadSave()` (defaults from
  `levelRegistry.getAllLevels()` = `src/game/levels.js` LEVELS +
  localStorage custom levels), then
  `loadLevel(currentLevelIndex)` → `new SandSimulation(getRegisteredLevel(i))`.
- `SandSimulation` (`src/game/sandSim.js`) built its grid either from
  `customGrid` or from a procedural `pattern` function, derived a bucket
  tray from per-colour grain counts ÷ `bucketCapacity`, and used
  `beltCapacity` for belt slots, win/lose checks and rendering.
- Progression/save (`progression.js`, `saveSystem.js`) are generic over a
  levels array: they address levels by 0-based index and store numeric
  level `id`s in `completedLevels` / `starsByLevel` (key `sandloop_save_v1`).
- M1 already provided data-layer modules (`src/data/*`) and a runtime
  JSON (`src/data/original/control-20261117.json`, 1,740 positions,
  1,545 unique GUIDs, 191 repeated GUIDs) that the live game did not use.
  The M1 adapter (`authoredToLegacyLevelAdapter.js`) refused to run
  without caller-supplied `conveyorSlotCount`/`bucketCapacity`.

**Smallest safe integration point:** the level-source boundary —
`levelRegistry` (active levels), `main.js` boot/`loadLevel`, and the
`SandSimulation` constructor. Save/progression functions already take a
`levels` array, so no UI redesign was needed.

## 2. Phase B — campaign integration

- New `src/game/runtimeConfig.js` (Phase C layer, §4) resolves the game
  mode. **Default = authored** Control-20261117 campaign. Legacy
  procedural levels are reachable only by explicit opt-in
  (`?mode=legacy-dev` or `localStorage sandloop_mode=legacy-dev`);
  unknown mode strings throw.
- New `src/game/authoredCampaign.js` wraps the M1 runtime JSON:
  lightweight descriptors for progression/save/map (`id` = 1-based
  campaign position, `guid` stored separately as its own field) and
  full descriptors on demand (32×32 `customGrid` from authored
  `chunks`, authored RGB palette, `bucketBoard` from `gridSize` +
  `cellData`, `beltBucketData`, full `authoredRef.mechanics`).
  Campaign ordering and repeated GUID appearances are preserved
  verbatim from M1 (position 53 and 1,485 share a GUID but are distinct
  levels — verified in tests and screenshots).
- `main.js` boot: authored mode dynamically imports the campaign JSON
  (lazy ~15 MB chunk, ~806 kB gz), initialises the campaign and sets it
  as the active level source *before* `loadSave()`. If loading fails,
  boot fails loudly — **there is no procedural fallback on the normal
  campaign path**. `loadLevel()` in authored mode requires a full
  authored descriptor and throws otherwise.
- `levelRegistry.setActiveLevels()` makes the authored list the default
  for `getAllLevels()` callers (save, progression, map, HUD) in the
  browser. In Node tests it stays unset, preserving legacy defaults.

### Save / progression compatibility

- Legacy (v1/v2) shape is unchanged when validated against legacy
  levels (existing tests unchanged and passing).
- Against authored levels, `validateSave` emits v3: same key, coins /
  hearts / sound / onboarding preserved, numeric progression carried
  over **by campaign position** (legacy `currentLevelIndex` K /
  completed ids 1..N resume at authored position K+1 / 1..N), plus
  separately stored `campaignFunnel`, `campaignIndex` (1-based) and
  `currentCampaignGuid`, and `authoredCompletedCampaignIndices` /
  `authoredStarsByCampaignIndex` / `authoredHighestUnlockedCampaignIndex`.
- `selectLevel` / `completeLevel` mirror the authored fields (position
  and GUID updated together) only on the authored path.
- Browser-verified migration + reload: `scripts/m2-reload-check.mjs`
  seeds a legacy v2 save (position 52, coins 900, sound off), boots,
  reloads, and confirms position 53, its GUID, coins and sound are
  preserved (`MATCH true`).

## 3. Phase D — authored rendering

- Sand: the existing canvas renderer now maps authored colour indices
  (`c0…cN`) to shades derived from the authored RGBA `colors[].Key`
  values. The 32×32 layout and colour indices are preserved exactly
  (unit test: sim grid deep-equals source `chunks` mapping); visual
  shading/highlighting is renderer-only.
- Bucket board: the lower tray area renders the actual authored board
  (`gridSize` × `cellData`, dimensions vary 4×4 … 8×8 across the
  campaign) with authored colours (RGB-derived palette overrides in
  `railwayView.js`), direction arrows (rotation only — direction
  semantics are Unknown), and mechanic-flag letters. Empty authored
  cells render as empty slots. The existing conveyor-belt-and-bucket
  identity is kept; no trains/trolleys/railway/mining-cart gameplay was
  introduced (pre-existing internal class names in `railwayView.js`
  were left as-is; visuals and mechanics are conveyor + buckets).
- L16 `beltBucketData` (authored pre-filled belt buckets) is rendered
  statically on the belt in authored mode.
- UI changes are minimal: level badge shows campaign position, slot
  pill shows `?/?` in authored mode, and a one-line banner states the
  Unknown-parameter limits. Bucket clicks show the blocker toast
  instead of silently doing nothing.

## 4. Phase C — runtime parameter safety (isolated limitation)

`src/game/runtimeConfig.js` is the separated runtime-configuration
layer. Unknowns remain `status:'unknown', value:null` in
`UNKNOWN_RUNTIME_PARAMETERS`; `requireAuthoredRuntimeParameter()` throws
naming the parameter. **No production code supplies 4 slots, 200
capacity, or any other invented value for authored levels** (guarded by
a source-scan test; the M1 test-only placeholders remain only in
`tests/originalLevels.test.js`, labelled test-only).

Consequence, by design: `SandSimulation` runs authored levels in an
`authored-preview` state — sand renders (and would settle; the authored
grid is full, so the picture is preserved), the authored bucket board
is rendered with all directions/flags, but **belt collection, bucket
eligibility, suction geometry and win/lose triggers are disabled**
rather than invented. `sendBucketToBelt()` always returns false for
authored levels, `beltCapacity`/`capacity` are `null`, steps never
drain and never end the level (unit-tested over 120 steps). The `+ slot`
booster is likewise disabled in authored mode.

Unresolved (unchanged from M1, see `docs/unknown_runtime_parameters.md`):
`conveyorSlotCount`, `maxConveyorSlotCount`, `bucketCapacity`,
`suctionSemantics` (incl. `suctionRowCount`/`checkRowCount` meaning),
`bucketEligibilityRule`, `winLoseTrigger`, `maxLives`,
`lifeRefillSeconds`, plus rotational-direction semantics and all
mechanic-list behaviours (elevator, cloth, treadmill, locks, … are
carried in `authoredRef.mechanics` but not executed).

## 5. Level 18 (legacy) Rainbow Arch — investigation

Pre-M2 the solvability playtest for legacy L18 was flaky (~50%):
seeded probes (8 seeds) alternated win / stall at ~1,130/6,084 grains
with 8 tray buckets left and state stuck at `playing`.

Root cause (failing seed, step-by-step probe): the bottom row settles
to all `sky`; the second sky bucket is buried at tray row 1 under other
colours; the belt fills with five non-sky buckets that can no longer
drain (their grains are buried under sky). The validator's greedy
strategy never sends the bucket that would uncover sky (its fallback
requires a near-empty belt), and the sim's loss check only fires on a
*full* belt — so the game softlocks in `playing` instead of ending.
That is a genuine deadlock in perpetuity, exposed randomly because
gravity direction and tray shuffle used `Math.random()`.

Isolated fix (legacy sim only; M1/authored data untouched): gravity
scan/diagonal directions are now a deterministic hash of (x, y, iter),
and the tray block-shuffle is seeded by level identity
(`src/game/sandSim.js`). Evidence: with hash variant A, L16 failed by
one stranded grain (5,775/5,776); variant B passes **all 21 legacy
levels repeatedly** (`tests/solvability.test.js`, run 3×). The hash
constants are arbitrary — flagged here so a future gravity redesign
re-runs the full solvability suite.

## 6. Phase E — verification evidence

- Unit: `npm test` — **63/63 pass** (48 pre-existing + 15 new in
  `tests/authoredIntegration.test.js`: campaign loading, board
  dimensions, repeated-GUID positions, sand/board fidelity, blocked
  collection, runtime-config refusal, save migration/round-trip,
  no-prod-4/200 scan, no-fallback guards).
- E2E: `npm run test:e2e` — PASS (viewport checks now exercise the
  authored default load; purchase/restart/hearts flows run under
  explicit `?mode=legacy-dev`).
- Browser + interaction: `node scripts/m2-screenshots.mjs` (after
  `npm run build`) — `docs/m2-screenshots/` contains 540×960 and
  desktop 1280×800 captures of authored L1 (5×4), L53 = repeat GUID
  first appearance (7×6), L16 with belt buckets (6×6), L1485 = same
  GUID second appearance, plus a bucket-click toast capture;
  `report.json` records mode/state/position/GUID/board/grains from
  `window.__sandloop` for each. Reload preservation:
  `scripts/m2-reload-check.mjs` (`MATCH true`).
- Build: `npm run build` succeeds (authored data is a lazy chunk).

## 7. Honest status (do not over-claim)

1. **Authored data imported** — yes (M1, unchanged; 1,740 positions).
2. **Authored levels rendered** — yes (sand picture + bucket board,
   browser screenshots above).
3. **Authored levels loaded into the existing application** — yes
   (normal campaign path, save/progression/map wired, no fallback).
4. **Actual gameplay mechanics verified** — **no**. Original
   collection/eligibility/win-lose mechanics are Unknown and are
   blocked, not simulated. Sand gravity settling in preview is the
   recreation's, not verified original physics.
5. **Remaining unknowns** — §4 list. Runtime parity must not be claimed
   until device/emulator evidence recovers them.
