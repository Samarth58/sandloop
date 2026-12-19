# Evidence Inventory

## Tools & method

- Python 3.13 `zipfile` inventory/hash of `D:\Sand Loop.apk`.
- UnityPy 1.25.4 typetree extraction of `data.unity3d` and
  `manager_assets_all_…bundle` (scripts in `scripts/`).
- IL2CPP `global-metadata.dat` string-heap mining (no native `.so` in APK,
  so no Il2CppDumper/Ghidra pass was possible).
- Recreation code read directly (all files under `D:\sandloop\src`,
  `D:\sandloop\tests`).
- **Runtime experiments: NOT performed.** `adb devices` returned no devices;
  the supplied APK contains zero native libraries, so a standalone install/
  run was not expected to succeed. All gameplay-behaviour claims that need
  live play are marked Unknown/Inferred in the docs. Skills loaded:
  `reverse-engineer-anything` (REA MCP not registered in this session —
  CLI/shell fallback used per skill guidance), `game-ui-ux`.
  `craft-anything` is not installed in this environment.

## Extracted artifacts (in this folder)

| Path | Contents | Evidence class |
|---|---|---|
| `apk_file_list.txt` | All 2,468 APK entries with sizes | Direct |
| `extracted/AndroidManifest.xml` | Binary manifest (package/version strings) | Direct |
| `extracted/assets_aa_settings.json`, `assets_aa_catalog.hash` | Addressables 2.9.1 settings | Direct |
| `extracted/manager_assets_all_….bundle` | Copied Addressables bundle (39 MB) | Direct |
| `extracted/data.unity3d` | Copied main bundle (31.7 MB) | Direct |
| `extracted/container_keys.txt` | 218 container paths of manager bundle | Direct |
| `extracted/catalogs_summary.json` | 13 catalogs: funnelName + level PathID order | Direct |
| `extracted/all_unique_levels_raw.json` | Full typetrees of 1,874 unique levels (20 MB) | Direct |
| `extracted/primary_level_summaries.json` | Per-level aggregates for Control-20261117 | Direct (computed) |
| `extracted/SO_…ColorManager-Load.asset.json` | Colour→material dictionaries (20 colours) | Direct |
| `extracted/remoteconfig_config.json` + `_parsed.json` | Baked RemoteConfig snapshot (2026-11-27) | Direct |
| `extracted/metadata_strings_all.txt` | 234,149 strings from global-metadata.dat | Direct |
| `extracted/catalog_strings.txt` | Strings from Addressables catalog.bin | Direct |
| `level_database.json` | All 1,874 levels, structured; unknown fields = null | Direct + explicit Unknown |

## Key quantitative evidence

- 13 catalogs, counts 1152–1740; 1,874 unique level objects; 0 extraction failures.
- Every level: `chunks` length 1024, values 0–7; `colors` values sum to 1024;
  per-colour `colors` value == frequency in `chunks` (verified exactly).
- `chunkGrid` 32×32 and `chunkSize` 4 in all 1,740 primary levels.
- `suctionRowCount`: 0×1548, 4×127, 6×45, 10×7, 8×7, 7×3, 5×2, 3×1.
- `levelDifficulty`: 0×1220, 1×347, 2×173; first 1 at L17, first 2 at L30.
- No `beltCapacity`/`bucketCapacity`/move/time-limit fields in any level
  typetree (full key list recovered — see level_construction_analysis.md).

## Inferred (not confirmed)

- levelDifficulty 0/1/2 = Normal/Hard/SuperHard (config pricing + mission names).
- suctionRowCount/checkRowCount = suction rows / fail-check rows.
- Clear booster drains one bucket; Magnet pulls sand within range 6;
  Shuffle reshuffles board buckets (names + helper method names support,
  no live test).
- Base belt slots = 4 (from L16 tutorial pre-fill of slots 0–3 only).
- Cell types ≥30 = special bucket variants (tutorial alignment).
- LoopingLevelConfig = post-funnel replay pool.

## Unknown (explicitly not recovered)

- Default/max belt slot count; bucket fill capacity derivation.
- Max lives, life refill duration; reward-type→resource enum mapping.
- Exact win/lose triggers, suction fail timing, bucket eligibility/flip logic.
- Fill/Collect booster identity vs Magnet; timed-booster durations.
- Revive cost escalation formula; precedence of the two revive-cost configs.
- Which funnel a given player segment receives (server-side segmentation).
- Star rating existence in original (no evidence found).
- Remote CCD level JSON contents (not in APK; only catalogue entries).

## Recreation comparison evidence

Subagent inspection of `D:\sandloop\src` + `tests` with file:line
references, reproduced in `original_vs_recreation_gap_analysis.md`.
Notable recreation constants (Direct from recreation code): start 1000
coins/5 hearts, win 50 flat, slot +75 (cap 8), revive +2 slots 100,
heart +50/full 150, 1 heart/5 min, 21 levels, belt 5 (6 on L16/18/19),
bucketCapacity 500–660 (788 on L21).
