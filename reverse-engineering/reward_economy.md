# Reward & Economy System

Primary source: baked RemoteConfig snapshot fetched **2026-11-27**
(`extracted/remoteconfig_parsed.json`). Values can change server-side;
treat as the shipped defaults for this build, not eternal constants.

## Core economy (Direct — `GameEconomyConfig`)

| Item | Value |
|---|---|
| Starting coins (`coinStart`) | 1000 |
| Win reward Normal / Hard / SuperHard | 25 / 50 / 75 |
| Win reward with ads (×2 RV) | 50 / 100 / 150 (`coinWinRewardWithAds*`) |
| Revive base cost | 900 (`coinReviveCost`) |
| Lose-streak cost steps | 1000 → max 2900 (`coinLoseStreak`, `coinLoseStreakMax`; formula Unknown) |
| Life refill cost | 900 (`coinRefillLifeCost`) |
| Booster costs: Clear / Magnet / Shuffle | 1800 each |
| Booster cost: AddSlot | 900 |
| Starting boosters | Clear×2, Magnet×2, Shuffle×2 |
| Revive bucket count | 1 |

Alternate ladder in `GameDailyRewardConfig`: `reviveCoinCost=[300,600,900,
1200]` (precedence Unknown; daily rewards disabled in snapshot).

Win reward depends **only** on level difficulty (0/1/2 → 25/50/75) and the
×2 ad-doubling — no recovered dependence on score, remaining moves/capacity,
stars, or streaks (Direct absence in config; a code-side modifier cannot be
excluded without native code — Unknown). The X2 ad-doubling itself is
gated: `levelShowX2Coin=99999` in GameCoreConfig (effectively off), while
`RvPayoutConfiguration` enables ×2 for Blended segment from L17 (daily cap
2). Both ship; runtime behaviour **Unknown**.

Stars: no star field exists in level data or economy config. Missions
reference `win_first_attempt` and `win_streak`, but a star-rating system
was **not recovered** (Direct absence). Any star display would be
code-side — Unknown.

## Lives/hearts (Direct names, Unknown numbers)

- `MaxLives`/`DefaultMaxLives`, `InfiniteLivesEndUtc` (timed infinite lives,
  granted by BattlePass tiers 10–90 min), `coinRefillLifeCost=900`,
  `LiveRefill` RV placement, "Lives are full again" notification.
- Max lives count and refill duration were **not recovered** (no native
  code, no scalar in RemoteConfig/manager bundle). Recorded Unknown —
  do not substitute recreation values (5 hearts / 5 min) as original facts.

## Daily rewards (Direct, disabled in snapshot)

`GameDailyRewardConfig`: `isDailyRewardsEnabled=false`,
`isEnabled=false`, `levelStart=18`, milestones at levels [8,15,23,30].
Day rewards (7-day table, shipped but off): e.g. Day1 = 600 of type1;
Day2 = 75 type2; Day3 = 1 type4; Day4 = 1200 type1 + 150 type2; Day5 =
1 type5; Day6 = 1 type3; Day7 = 300 type2 + 2700 type1 + 1 type5 + 1 type4.
Milestone rewards at 8/15/23/30 levels add e.g. 1800 type1 at 8.
Reward **type→resource mapping was not recovered** (enum names exist —
`DailyFreebiesRewardTypes`, `RewardType` — but no mapping table in
shipped data). Amounts above are Direct; type meanings Unknown.

## LiveOps reward tables (Direct)

- **BattlePassConfig**: 30+ tiers (RequiredPoint 0→175+), Free vs Advanced
  tracks granting Coin (30→1000+), InfiniteLive minutes (10→90),
  Clear/Magnet/Shuffle ×1–2. (`battlePassData` JSON in config.)
- **CollectionBarConfig** (unlock L111, 4-day events): tokens per win
  Regular 2–4 / Hard 3–5 / SuperHard 4–7 (×2 Token Rush); 25 milestones
  paying typed rewards (5 type1 … 1000 type2).
- **MissionsConfig** (5-day cycles): 4 stages; missions = win levels,
  win Hard/VeryHard, win first attempt, win streak, earn coins, fill
  buckets in won levels (700/1000/1500), watch RV; stage chests pay up to
  800 type2 + boosters + 60 type1.
- **StreakTournamentConfig**: 24h weekday events, 20 players, token
  multipliers [1,2,5,10,25], 12 milestones, placement prizes (1st = 500
  type2 + boosters + 120 type1).
- **RacesVTConfig** (unlock L71): 3 stages, 5/8/12 target wins vs bots,
  prizes 200/400/900 type2 (600/1200/2700 in unlock variant).
- **SandyQuestConfig** (start L52): 7 stages to win, grand prize 5,000
  coins, 100 players/stage.
- **CoreStreakConfig** (unlock L102): shovel-dig mechanic, 5 steps paying
  [1,1,2,2,3] units/level, max 3/level. **JumboBucketConfig** (unlock
  L151): mergeCount 3, winsToActivate 10.
- **SandBankConfig**: capacity 10, depositCount 2 — `sandBankEnabled=false`
  in snapshot.

## Shop / IAP / ads (Direct)

- Unity IAP + Voodoo shop (`shopId` in VT.ShopManagementClass), offers:
  SingleOffer (unlock L39), BuyAll (disabled), ProgressOffer (disabled,
  steps pay 150→2,500 coins for wins — but `enabled=false`), EndlessOffer,
  Two/Three-PO popups, OutOfCoin offers (`OutOfCoinsOfferConfig` disabled).
- Coin pack product `com.pc.sand.loop_coin_pack_1` (Direct, metadata).
- Rewarded ads: placements in booster_mechanics.md; interstitials every
  3 games / ≥30 s (`AdFrequencyConfiguration`); lose-streak interstitial
  threshold 2 (`interOnLoseStreakThreshold`), `isInterOnLoseEnabled=false`,
  `showVideoLeveLose=false`.
- No-ads purchase exists (`UIRemoveAds`, `NoAdsEligibility.isEligible=false`
  in snapshot).

## Progression/unlock (Direct config)

Sequential level unlock is implied by funnel ordering + map UI, but the
exact rule (complete-to-unlock, stars needed, etc.) is code-side and
**Unknown** without runtime/native analysis. Config-level unlocks:
Home UI L17 (`levelUnlockHome`), SpeedToggle L20, Clans L50, SandyQuest
L52, Races L71, CoreStreak L102, CollectionBar L111, JumboBucket L151.
Level looping after funnel end: LoopingLevelConfig (levels ≥150 pool).
