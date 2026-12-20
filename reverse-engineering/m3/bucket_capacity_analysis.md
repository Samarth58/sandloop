# M3 — Bucket Capacity Analysis

Computation: `scripts/m3-analysis.mjs` over all 1,740 Control-20261117
levels (10,213 level×colour slots). Mirror: `mechanics_database.json`.

## Confirmed negatives

- **No capacity field exists in any level typetree** (full key list
  recovered in M1). Capacity is runtime-derived.
- **No global fixed capacity explains the data.** Exhaustive search:
  for bucket definition "type-1 cells", best global K = 40 matches
  only **29.2%** of colour slots (`buckets == ceil(grains/K)`);
  for "any cell with value ≥ 0", best K = 35 matches 26.6%.
  A single global bucket capacity is therefore **ruled out** as the
  generator of board bucket counts (Confirmed computation).

## Measured distribution (type-1 buckets)

Grains per bucket, per colour slot: min 1, p10 20.8, p25 27,
**median 34.25**, p75 43.75, p90 58.5, max 326.5.
Examples: L1 — 608 grains/3 buckets ≈ 203, 416/3 ≈ 139;
L16 colour 1 — 480/11 ≈ 44. The spread is the finding: capacity
cannot be read off counts as one number.

## Hypotheses

| Hypothesis | Verdict |
|---|---|
| Global capacity K | **Rejected** (29% best match). |
| Per-colour exact fit: capacity_c = ceil(grains_c / buckets_c) | **Inferred, unfalsifiable from counts alone** — by construction buckets suffice; variance 1…326 then reflects level design, not a rule. |
| Per-bucket capacity varies by bucket type (types ≥30, jumbo, multi) | **Plausible/Inferred** — type introductions align with mechanics that plausibly scale capacity (Jumbo mergeCount=3). No numeric factor recovered. |
| Capacity modified by mechanics at runtime (lid/jelly/ice locks, shells) | **Unknown** — lock types exist (`IBucketCollectLock`), factors don't. |

## Related evidence

- `HasLeftOrFilledUp` / `AnyBucketLeftOrFilledUp` predicates:
  filled-up state is tracked per bucket and feeds end checks.
- `LoadColorCollectionAccumulateIJob` + `ColorCollectionMap` +
  `SlotCollectionInfo`: per-slot/per-colour accumulation is tracked
  internally (fill amounts exist), but the capacity denominator is
  not in shipped data.
- **JumboBucket** (`JumboBucketConfig`: mergeCount=3,
  winsToActivate=10, unlock L151, lock-state L121): merged buckets
  presumably hold more; multiplier Unknown.
- **Partial filling** is neither evidenced nor excluded.

## Unknown / outstanding

1. The derivation formula (per colour? per bucket? per type?).
2. Whether all buckets of a colour share one capacity.
3. Fill behaviour at capacity (exit motion, leftover grains, overflow
   to next bucket of same colour).
4. Jumbo/multi-bucket capacity arithmetic.

**Unblock:** runtime fill observations — send one bucket of a known
colour in L1 and record grains collected before it leaves/fills;
repeat across colours/levels/types. Or native `SandCollector` bodies.


---

## Runtime addendum (device, v1.20.0, Level 14)

Data for L14 (M1 position 14): colours = [549, 146, 92, 237] grains
for values 0..3. Type-1 bucket counts per colour from cellData:
value0 (orange): 7 buckets; value1 (red): 2; value2 (dark red): 1 in
row2 + blocker cells; value3 (sky): 4.

Observed: the first orange belt bucket filled and exited after
collecting the bottom orange sand it passed — fill % rose through
visible increments and it left at 100% (no % label at exit frame).
Exact grain count per fill was not measurable from screenshots
(percentage only). This is consistent with per-colour exact-fit
capacity (ceil(549/7)=79 grains for orange) but does **not** confirm
it — percentage denominators are hidden. Capacity derivation remains
Unknown; the global-K rejection from static analysis stands.
