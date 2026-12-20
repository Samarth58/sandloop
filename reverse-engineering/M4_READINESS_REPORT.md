# Sand Loop — M4 Readiness Report

## 1. Resolved Contradictions Across M3/M4 Documents
1. **Evidence Classification Standardization**: Unified all four planning documents to the exact 5-tier scale (`Runtime verified`, `Native verified`, `Configuration verified`, `Inferred`, `Unknown`). No `Inferred` or `Unknown` item is promoted to verified.
2. **Exhaustive, Mutually Exclusive Campaign Counts (`1,740` Levels)**:
   - **`playable` (`86` levels)**: `type ∈ {0, 1, 2}`, no mechanic flags, no unimplemented `mechanics` data across all 17 non-belt keys, no orphan colours (`9` with explicit `suctionRowCount > 0`: `[1,2,3,4,9,13,251,860,1651]`; `77` with `suctionRowCount === 0` gated by `experimentalAllowZeroSuctionDefault: false`).
   - **`partially_supported` (`1,592` levels)**: Special cells/flags or any of the 17 unimplemented `mechanics` keys, **no** orphan colours.
   - **`unsupported` (`62` levels)**: Orphan sand colours (`chunk_colors - bucket_colors !== ∅`); all `62` overlap with special cells/flags/mechanics (`1,592 + 62 = 1,654` total special-mechanic levels; `86 + 1,592 + 62 = 1,740` exact sum).
3. **`suctionRowCount = 0` Default Gating**: `experimentalSuctionRowsWhenZero = 6` is explicitly tagged **Inferred / Experimental** behind `experimentalAllowZeroSuctionDefault: false` (disabled by default) rather than treated as verified original behaviour.
4. **All 5 Native Failure Stall Resolvers & Guards**: `SandCollector::CheckLoseGame` (`0x042422e8`) guards (`_delayCheckLoseTimer <= 0`, `!IsBoardSequenceRunning`, `!HasUnlockingShellBucket`, `!HasPendingShellUnlock`, `_loseCheckFrames >= 4`, `!Picture.isComplete`, `!_isLose`, `!isEndGame`, `GetLoseDelaySeconds` `0.6s`/`1.5s`) and all 5 stall resolvers (`TryResolveCircularShellLock`, `TryResolveMultiBucketSoftLock`, `TryResolveJellyBucketStall`, `TryResolveCoralStall`, `TryResolveLidBucketStall`) are included in the architecture; unresolved `checkRowCount` predicates remain **Provisional / Unknown**.
5. **Acceptance Test Counts & Isolation**: Reconciled to **`25` Mandatory** tests and **`7` Provisional** tests; `AT-CAMP-01` covers all 3 tiers (`playable`, `partially_supported`, `unsupported`); `AT-SAND-02` uses explicit `suctionRowCount = 1`; `AT-BST-02` uses deterministic `coins = 5000` and explicit `maxConveyorSlotCount = 7` fixture.
6. **Conveyor-Only Identity**: Phase 4 explicitly removes train, trolley, and railway gameplay/UI references in `railwayView.js` and `flowScreens.js` while keeping conveyor-belt and bucket visuals.

---

## 2. Remaining Implementation Blockers (Do Not Block `playable` Core)
- **Campaign Coverage**: `1,592` `partially_supported` and `62` `unsupported` levels are safely gated until per-mechanic (`type >= 30` / 17 `mechanics` keys) and orphan-colour rules are verified.
- **Unresolved Scalars**: `defaultSpacing` fallback (**Unknown**), authoritative `maxSlotCount` (`7` vs `8`, **Inferred**), `suctionRowCount == 0` / `pixelCollectRange` unit (**Inferred / Unknown**), Magnet/Shuffle exact UX (**Inferred**), and opaque `ConfigPlayerPrefsConfigPlayerPrefs` A/B overrides (**Unknown**).

---

## 3. Phase-by-Phase Implementation Order & Exact Files
| Phase | Goal | Exact Files Expected to Change |
|---|---|---|
| **Phase 1** | Configuration seam (`AUTHORED_RUNTIME_CONFIG`) & `assessLevelCapability` gate | `src/game/runtimeConfig.js`, `src/game/authoredCampaign.js` |
| **Phase 2** | Core authored simulation (4-dir BFS eligibility, in-place tier settle, 5-slot conveyor + spacing, per-colour capacity + remainder, bottom-edge collection, diagonal slump, debounced jam/fail + 5 stall-resolver hooks, win) | `src/game/sandSim.js` |
| **Phase 3** | Hearts (`30 min` / `900` coins), difficulty rewards (`25/50/75`), `ClearReviveDelivery` (`900/1000/2900`), `Clear` & `AddSlot` boosters, gated `Magnet`/`Shuffle` | `src/game/heartsSystem.js`, `src/game/progression.js`, `src/game/saveSystem.js`, `src/game/modals.js`, `src/main.js` |
| **Phase 4** | Conveyor-only renderer & UI cleanup (upright/inverted flip, 5+ slot spacing, fill `%`, remove train/trolley/railway references) | `src/game/railwayView.js`, `src/game/flowScreens.js`, `src/main.js` |
| **Tests** | `25` Mandatory verified-core unit + E2E tests & regression checks | `tests/bucketEligibility.test.js`, `tests/authoredIntegration.test.js`, `tests/heartsAndQuality.test.js`, `tests/saveSystem.test.js`, `tests/e2e.mjs` |

---

## 4. Mandatory vs. Provisional Tests (`25` Mandatory / `7` Provisional)
- **Mandatory (`25` tests)**: `AT-CAMP-01` (1), `AT-ELIG-01..04` (4), `AT-BELT-01..04` (4), `AT-CAP-01..03` (3), `AT-SAND-01..04` (4), `AT-FAIL-01..02` (2), `AT-REV-01..02` (2), `AT-BST-01..02` (2), `AT-HRT-01` (1), `AT-WIN-01` (1), `AT-REG-01` (1).
- **Provisional (`7` tests)**: `AT-PROV-BELT-01` (1), `AT-PROV-SAND-01` (1), `AT-PROV-FAIL-01` (1), `AT-PROV-REV-01` (1), `AT-PROV-BST-01..02` (2), `AT-PROV-MECH-01` (1).

---

## 5. Risks to Existing Saves & Campaign Progression
1. **Save v3 Migration (`sandloop_save_v1`)**: Updating `heartsSystem.js` (`5 min → 30 min`) or `progression.js` rewards (`50 → 25/50/75`) must preserve `validateSave` v3 schema keys (`campaignFunnel`, `campaignIndex`, `currentCampaignGuid`, `authoredCompletedCampaignIndices`, `authoredStarsByCampaignIndex`).
2. **Legacy-Dev Mode Isolation**: `?mode=legacy-dev` (`src/game/levels.js`) must continue using its own `beltCapacity` / `bucketCapacity` without reading `AUTHORED_RUNTIME_CONFIG`.
3. **Experimental Zero-Suction Default**: `77` of the `86` `playable` levels have `suctionRowCount === 0`; keeping `experimentalAllowZeroSuctionDefault: false` ensures those levels do not silently claim verified parity.
4. **Unsupported Levels in Campaign**: Players reaching a `partially_supported` (`1,592`) or `unsupported` (`62`) level must hit the safe `authored-preview` gate rather than a soft-lock.

---

## 6. Final Decision
**READY FOR PHASE 1** (Configuration Seam & Capability Gate), scoped strictly to `playable` levels (`86` total: `9` un-gated `suctionRowCount > 0` + `77` behind `experimentalAllowZeroSuctionDefault: false`) and safe gating for `partially_supported` (`1,592`) / `unsupported` (`62`) levels.
