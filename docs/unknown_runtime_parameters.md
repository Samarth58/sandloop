# Unknown Runtime Parameters

These parameters are **required by gameplay but were not recovered** from
the original APK (no native `libil2cpp.so` in the supplied APK; no device
playtest possible). In code they live in
`UNKNOWN_RUNTIME_PARAMETERS` (`src/data/originalLevelSchema.js`) with
`status: 'unknown'`, `value: null` and an evidence note. Nothing in M1
invents values for them; the legacy adapter *throws* unless a caller
explicitly acknowledges supplying a local placeholder.

| Parameter | Status | Evidence / hints | Impact |
|---|---|---|---|
| `conveyorSlotCount` | **Unknown** | No slot-count field in any level; `BeltSlotCount` is runtime-side. Hint only: L16 tutorial pre-fills belt slots 0–3 (`beltBucketData`) and teaches "+1 slot". | Belt capacity for authored levels cannot be set faithfully yet. |
| `maxConveyorSlotCount` | **Unknown** | AddSlot booster refused "at maxCount" (metadata strings); number not recovered. | AddSlot booster cap unknown (M-later). |
| `bucketCapacity` | **Unknown** | No field in original schema. Sand-per-bucket ratios vary ~20–260 per colour (computed), so capacity is runtime-derived, formula unknown. | Legacy sim needs a value; authored fill rates unknown. |
| `suctionSemantics` | **Unknown** | `suctionRowCount`/`checkRowCount` preserved per level (mostly 0, tutorial-era non-zero). RemoteConfig: `pixelSearchRange=6`, `pixelCollectRange=6`. Collect/fail-check meaning unconfirmed. | Sand collection geometry unconfirmed. |
| `maxLives` | **Unknown** | `MaxLives`/`DefaultMaxLives` exist in code; no numeric default recovered. (Recreation currently uses 5 — invented, not original.) | Hearts economy unverified. |
| `lifeRefillSeconds` | **Unknown** | No duration recovered. Coin refill cost **is** recovered: 900 (`coinRefillLifeCost`). (Recreation currently uses 300 s — invented.) | Life regen unverified. |
| `bucketEligibilityRule` | **Unknown** | Board/bank terminology and per-bucket `direction` exist; which buckets are sendable and flip order are runtime logic. (Recreation's row-0-only rule is a guess.) | Core interaction unverified. |
| `winLoseTrigger` | **Unknown** | Fail/revive services exist (`UILoseManager`, `ReviveCostService`); exact full-belt fail trigger (instant vs warning/grace) not recovered. | Lose flow unverified. |

Also unresolved (documented in `reverse-engineering/evidence_inventory.md`):
Fill/Collect booster identity vs Magnet; timed-booster durations; revive
cost escalation formula (`coinReviveCost=900`, lose-streak to 2,900, plus an
alternate `[300,600,900,1200]` ladder — precedence unknown); daily-reward
type→resource mapping; per-segment funnel assignment; star-rating existence
(no evidence found).

## M2 status (authored integration)

The live game now loads the authored campaign by default
(`src/game/runtimeConfig.js`, `src/game/authoredCampaign.js`), but
**none of the parameters below has been resolved**. Authored levels run
in a sand-simulation `authored-preview` state: belt collection,
eligibility, suction and win/lose are blocked with a named reason
(banner + toast) instead of invented rules, and authored descriptors
carry no belt/bucket capacity fields. Legacy procedural parameters in
`src/game/levels.js` apply only in the explicit `?mode=legacy-dev`
mode. See `docs/m2_authored_gameplay_integration.md` §4.

## Policy

- Never add these as level fields; they are global/runtime concerns.
- Never default them silently. `authoredLevelToLegacyInput()` requires
  explicit caller values and names the parameter + evidence on refusal.
- Test-only placeholders (e.g. slot count 4, bucket capacity 200 in
  `tests/originalLevels.test.js`) are labelled as such and assert nothing
  about the original game.
- Resolve by device/emulator playtest with a complete (split) APK, then
  update this table and `UNKNOWN_RUNTIME_PARAMETERS` with evidence.
  Runtime parity must not be claimed before then.
