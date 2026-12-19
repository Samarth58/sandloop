# Sand Loop — Original Game Architecture (Reverse Engineering)

Evidence classes used throughout this folder: **Direct** = read from shipped
bytes/configs; **Runtime-observed** = seen in live play (none in this pass — see
`evidence_inventory.md`); **Inferred** = reasoned from direct evidence, labelled;
**Unknown** = not recovered, recorded explicitly.

## Identity (Direct)

- Package `com.pc.sand.loop`, versionName `1.19.0` (binary `AndroidManifest.xml`).
- APK: `D:\Sand Loop.apk`, 228,929,687 bytes, 2,468 entries,
  SHA-256 `3eb7b98b0736eea6fa56f37c81f2e261d9443d12f014003272ee44f90e9e8000`.
- Firebase project `sand-loop` (from `assets/google-services-desktop.json`).

## Engine (Direct)

- Unity **6000.3.14f1** (`UnityFS` header of `assets/bin/Data/data.unity3d`).
- IL2CPP: `assets/bin/Data/Managed/Metadata/global-metadata.dat`,
  24,772,040 bytes, metadata version **39** (header int at offset 4).
- **No native libraries in this APK**: zero `lib/**/*.so` entries. This is a
  base/split-incomplete APK. Consequence: no `libil2cpp.so` for
  Il2CppDumper/Ghidra native analysis, and the APK as supplied likely cannot
  install/run standalone. Method names/fields below come from the metadata
  string heap + serialized typetrees, not from decompiled code.
- Addressables **2.9.1** (`assets/aa/settings.json`). Local catalog
  `assets/aa/catalog.bin` (hash `877c6da640987d2a55c56cab67615c9a`).

## Bundles (Direct)

| Bundle | Size | Role |
|---|---|---|
| `assets/bin/Data/data.unity3d` | 31,750,042 | Main player content: scenes/UI prefabs, MonoScripts (7,842), TextAssets incl. baked RemoteConfig `config` |
| `assets/aa/Android/manager_assets_all_…bundle` | 39,045,085 | Gameplay manager assets: all 13 level catalogs + 1,874 level objects, UI popups, ColorManager, feature prefabs (218 container entries, 18,506 MonoBehaviours) |
| `assets/aa/Android/sharedatlases_…bundle` | 3,488,608 | Sprite atlases |
| `assets/aa/Android/skin_*_…bundle` ×5 | 1.4–4.7 MB each | Seasonal skins: BlackFriday, Christmas, CyberMonday, Thanksgiving, Winter |

## Remote/live content (Direct)

- `assets/CloudContent/Catalogue.json` (507,242 bytes) lists remote CCD
  (Unity Cloud Content Delivery) files, e.g.
  `funnels/Control-20261117.json`, `funnels/500-Funnel-20260629.json`,
  `funnels/700-Loop-20260629.json`, each a `.gzip` blob with SHA-256.
  These JSON funnels are the runtime-downloaded form of the level catalogs.
- Baked RemoteConfig snapshot: TextAsset `config` inside `data.unity3d`,
  `config_meta` says `FetchedAtUtc 2026-11-27T11:22:17Z`, server `tech`.
  Parsed copy: `extracted/remoteconfig_parsed.json` (57 keys, all
  `SandLoop.RemoteConfig.*` / `SandLoop.Services.*` / Voodoo Sauce).
  **`RemoteLevelsFunnelConfig` = `mainFunnelPath: Control-20261117`,
  `loopFunnelPath: 700-Loop-20260629`** — this identifies the shipped primary
  funnel (1,740 levels).
- Unity Services: Core 1.18.0, CCD Management 3.0.3, Purchasing 5.4.4
  (`assets/UnityServicesProjectConfiguration.json`). IAP product ids seen in
  metadata/config include `com.pc.sand.loop_coin_pack_1`,
  `com.pc.sand.loop_offer_5.99`.

## Code organisation (Direct, from metadata strings + `link.xml`)

Entry assembly `Assembly-CSharp`, namespaces `_PROJECT.Scripts.GamePlay.*`,
`SandLoop.Services.*`, `SandLoop.RemoteConfig.*`, `SandLoop.GamePlay.Conveyor.*`.
Key types:
`LevelDataSO`, `LevelDataInfoSO` (per-level), `ColorManagerSO`,
`AddSlotBoosterService/Config`, `ReviveCostService`, `ClearReviveDelivery`,
`CollectBoosterIJob`, `UIAddSlotManager`, `ConveyorArtConfig`,
`SlotIndicatorConfig`. LiveOps/feature services present in config:
BattlePass, Clans (unlock L50), CollectionBar (unlock L111), CoreStreak
(unlock L102), JumboBucket (unlock L151, lock-state L121), Races (unlock L71),
SandyQuest (start L52), StreakTournament, Missions, ProgressOffer (disabled),
SingleOffer (unlock L39), SpeedToggle (unlock L20, ×2 hold), SandBank
(disabled in snapshot), SecondChance, DailyRewards (disabled in snapshot).

## Ads/monetisation stack (Direct)

AppLovin mediation with ~15 networks (UnityAds, IronSource, Mintegral,
Pangle/ByteDance, Fyber, InMobi, Moloco, PubMatic, Yandex, BidMachine,
Adn, Facebook Audience Network…), Voodoo Sauce, Nefta. Interstitial cadence:
after 3 games, ≥30 s between, first after 30 s
(`AdFrequencyConfiguration`). Rewarded placements are segmented IAA / IAP /
Blended with per-placement level gates and daily caps (see
`reward_economy.md`).

## What is NOT in this APK (Unknown/blocked)

- Native code (`libil2cpp.so`) — missing, so method bodies, exact booster
  internals, belt-slot default, max-lives and refill duration could not be
  decompiled. Field/method *names* are recovered from metadata strings.
- Runtime gameplay — no Android device/emulator was attached
  (`adb devices` empty) and the base APK lacks native libs. No screenshots,
  no booster tests, no before/after captures were possible in this pass.
