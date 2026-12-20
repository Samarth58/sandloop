# M3 — Mechanics State Machine (Evidence-Bounded)

This machine is assembled **only** from shipped type/method names,
config flags, and level-data invariants. Transitions marked `?` have
no recovered condition. It is a specification for M4 to test against
device evidence — **not** a claim of verified runtime behaviour.

```mermaid
stateDiagram-v2
    [*] --> LevelLoad
    LevelLoad --> BoardBuilt: LoadColorCollectionDataIJob<br/>LoadColorTypeCanCollectIJob
    BoardBuilt --> Playing: buckets placed in tiers<br/>(PlacementTiers)
    Playing --> BucketHop: tap / swipe / drag eligible bucket<br/>[EligibleFromRow? CanPromote?]
    BucketHop --> Seated: HopIntoSeatAsync lands in seat<br/>(IsSeatedCollectable)
    Seated --> Collecting: SandCollector pull<br/>substepped at speed
    Collecting --> FilledUp: HasLeftOrFilledUp
    FilledUp --> Playing: bucket exits belt/merge?
    Collecting --> Playing: grains remain, next pull
    Playing --> StuckCheck: no progress?
    StuckCheck --> Playing: player sends another bucket
    StuckCheck --> ReviveOffer: ? stuck timeout / full belt / check rows
    Playing --> ReviveOffer: ? belt full (warning pulse first?)
    ReviveOffer --> Playing: revive accepted<br/>(Clear 1 / DoubleClear 2+ / Bank 2)
    ReviveOffer --> LevelFailed: revive declined / exhausted<br/>(each press advances; past last = final)
    Playing --> Won: all grains collected?
    FilledUp --> Won: AnyBucketLeftOrFilledUp false?
    Won --> [*]
    LevelFailed --> [*]
```

## State inventory (evidence per state)

| State | Evidence | Confidence |
|---|---|---|
| LevelLoad / BoardBuilt | `LoadColorCollectionDataIJob`, `LoadColorTypeCanCollectIJob`, `LoadColorCollectionAccumulateIJob`, `SandCollector.LevelReset` | Strongly supported |
| Playing (board + belt live) | `BoosterRunState`, conveyor stop flags on popups | Confirmed (systems exist) |
| BucketHop | `HopIntoSeatAsync`, bowed-path doc string, seat markers | Strongly supported |
| Seated / Collecting | `IsSeatedCollectable`, `CollectColorInSlot`, `PixelCollectCheck`, `SandCollector.SandQuery`, substep config | Strongly supported |
| FilledUp | `HasLeftOrFilledUp`, `AnyBucketLeftOrFilledUp`, `CleanBucket` | Strongly supported |
| StuckCheck | "[JellyBucket] stuck board, belt has room" log strings | Inferred (feature-scoped logs) |
| ReviveOffer | `FailScreenService`, `ReviveArms`, `RevivePacing`, `LoseFlow*`, second-chance config | Confirmed (machinery) |
| Won / LevelFailed | `UIWinManagerV2`, `UILoseManager`, `UILevelFailed`; predicates above | Confirmed (screens), trigger Unknown |

## Transition unknowns (the M4 test list)

1. `Playing → BucketHop`: exact eligibility predicate
   (`EligibleFromRow` value source, `CanPromote` inputs, lock/sticky/
   switch modifiers, direction role).
2. `BucketHop → Seated`: seat assignment order, behaviour when
   preferred seat taken, drag-to-slot variant.
3. `Collecting` cadence: grains per substep, radius geometry,
   multi-bucket competition, detached-bucket collection.
4. `FilledUp → exit`: motion, merge (Jumbo), sand accounting.
5. `Playing/StuckCheck → ReviveOffer`: trigger(s) and timing —
   full belt, check-row strand, stuck timeout, or combination.
6. `ReviveOffer → Playing`: arm selection (Control/EGP/SandBank),
   exact board/belt deltas, cost ladder step.
7. `Playing → Won`: last-grain vs last-bucket-exit timing.

## Booster overlays on the machine

- Clear/Magnet/Shuffle/AddSlot fire from `Playing` (and possibly
  `BucketHop`/`Collecting` — Unknown); popups may pause the conveyor
  (`stopConveyorOnShow` is per-popup serialized data).
- Shuffle transitions board buckets within `BoardBuilt`-like state;
  blocked under mechanic locks (`IsShuffleBlockedByMechanicLock`).
- Revive is a `ReviveOffer → Playing` edge, not an inventory booster.