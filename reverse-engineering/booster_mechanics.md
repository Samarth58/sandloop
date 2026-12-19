# Booster Mechanics

Sources: RemoteConfig snapshot (`extracted/remoteconfig_parsed.json`),
metadata string heap (`extracted/metadata_strings_all.txt`), bundle
prefabs. **No runtime testing was possible** (no device; APK has no native
libs) — effects below are as far as shipped names/descriptions support;
anything beyond is labelled Inferred/Unknown. Do not treat Inferred rows
as confirmed.

## Inventory boosters (Direct)

Starting counts (`GameEconomyConfig`): Clear ×2, Magnet ×2, Shuffle ×2.
AddSlot has no starting count in that config (it is an in-level purchase,
below). Unlock levels (`GameCoreConfig`): **Clear L6, Magnet L8, Shuffle
L11**, AddSlot booster row **L16** (`unlockLevelWhenInBoosterRow`).

| Booster | Coin cost (Direct) | Shop pack (Direct, `AddBoosterConfig`) | Ad path (Direct) | Effect (evidence) |
|---|---|---|---|---|
| Clear | 1800 (`coinBoosterClearCost`) | 3× for 1800 coins, or 1× via ad | `GetClearBooster` RV placement | `UseClearBooster`, `UseClearBoosterOnBank`, `ApplyClearBoosterHighlights`, "wall-reach reveal (revive / clear booster)". **Inferred:** instantly drains/clears one chosen belt/bank bucket (all its remaining sand of that colour collected). Exact scope Unknown. |
| Magnet | 1800 | 3× for 1800, or 1× via ad | `GetCollectBooster` RV placement | `MagnetElement`, `EnableUIUseBoosterMagnetCamera`, `BankPillarHitsForMagnetPick`, `pixelCollectRange=6`. **Inferred:** player aims a magnet at the sand; matching grains within radius are pulled/collected (possibly to the matching belt bucket). Targeting rules Unknown. |
| Shuffle | 1800 | 3× for 1800, or 1× via ad | `GetShuffleBooster` RV placement | `ShuffleBaskets`, `CheckHasAnyBasketCanShuffle`, `IsShuffleBlockedByMechanicLock`, "reshuffles all assignments". **Inferred (strong):** reshuffles bucket positions/colours on the board; blocked while mechanic locks active. |
| Add Slot (+1 belt slot) | 900 (`coinBoosterAddSlotCost`) | n/a (no pack row) | `GetExtraSlot` RV placement (see gates below) | `AddSlotBoosterService`, `CanAddSlot`, "conveyor is already at maxCount", belt compression strings. **Direct:** adds one belt slot mid-level; refused at max count. Max count value Unknown. Tutorial at L16 (free slot in tutorial level JSON). |
| Fill / Collect | — | — | `GetCollectBooster` placement | `FillBoosterType`, `fill_booster`, `CollectBoosterIJob`, `BeginCollectBooster` exist as types, but no separate cost/count config was found. **Unknown** whether Fill/Collect is a distinct booster or the internal job name for Magnet collection. Recorded as unresolved. |

Timed variants also exist (`cleartimebooster`, `magnettimebooster`,
`shuffletimebooster`, `addslottimebooster`; `TimedBoosterEntry/Phase/
Reward`, `SetupTimedBooster`): time-limited windows during which a booster
is available (LiveOps). Durations **Unknown** (in LiveOps calendar data,
not in this snapshot; only `LiveOpsCalendarConfig.enabled=true`).

## Revive (not an inventory booster; Direct)

On lose, the player can revive by clearing/banking belt buckets:
`reviveBucketCount=1` (economy config), `ClearReviveDelivery`,
`SandBankReviveDelivery` (bank `depositCount=2` when SandBank arm active),
"EGP Double Clear arm" clears 2+. Costs: `coinReviveCost=900` base;
`coinLoseStreak=1000`, `coinLoseStreakMax=2900` suggest escalation with
consecutive losses (exact formula Unknown without code). An alternate
config (`GameDailyRewardConfig.reviveCoinCost=[300,600,900,1200]`) lists a
4-step ladder — precedence vs the 900 base is **Unknown** (both ship in the
same snapshot; daily-rewards feature itself is disabled:
`isDailyRewardsEnabled=false`). Revive via rewarded ad: `Revive` placement.

## Acquisition gates (Direct, `CampaignSegmentationConfig`)

Rewarded-video placements by segment (levelEnabled / dailyRvCap):
- IAA: GetExtraSlot L100/cap1; GetClearBooster, GetCollectBooster,
  GetShuffleBooster, LiveRefill, Revive all L1/cap3.
- Blended: all L20/cap2 (X2CoinWin 99999/cap2).
- IAP: all L40/cap1.
`GameCoreConfig` legacy toggles conflict slightly (`showVideoBoosterClear=
false`, `showVideoExtraSlot=false`, `showVideoLifeRefill=true`,
`levelShowX2Coin=99999`); the segmentation config appears to be the newer
system (`fsLogicV2Enable=true`). Both recorded; authoritative gating at
runtime **Unknown**.
Also: `boosterReminderEnabled=true`, `boosterReminderDelayTime=5`
(seconds; unit Inferred).

## Repeat use / restrictions (Direct/Inferred)

- Coin purchases repeatable while balance suffices (×3 packs and single
  1800-cost uses both exist; whether packs are strictly better value is
  arithmetic: 3 for 1800 vs 1800 each — Direct numbers, interpretation
  Inferred).
- Shuffle blocked by mechanic locks (`IsShuffleBlockedByMechanicLock`).
- AddSlot refused at max slots. Clear/Magnet/Shuffle have no recovered
  level-state restrictions. Duration limits: none recovered for the four
  core boosters.
- BattlePass grants these boosters as rewards (ResourceKey `Clear`/
  `Magnet`/`Shuffle`, 1–2 per tier — Direct in BattlePassConfig).

## Not tested

Activation conditions in live play, before/after board states, and repeat
use were not observable in this environment (see evidence_inventory.md).
