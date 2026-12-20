# M3 — Original vs Recreation Mechanics Gap

Recreation = current `D:\sandloop` after M2 (authored campaign loads
and renders in `authored-preview`; legacy-dev mode has the playable
legacy sim). Original column cites M3 evidence classes only.
Mirror: `mechanics_database.json`.

| Mechanic | Original (evidence) | Recreation (current) | Gap / risk |
|---|---|---|---|
| Level source | Authored funnels (CCD JSON at runtime), 1,740 in Control-20261117 | M1 data, authored default (M2) | Aligned. Legacy procedural set is dev-only. |
| Sand picture | 32×32, 1,024 grains, colour indices | Rendered verbatim in authored mode | Aligned (rendering). |
| Bucket board | Board cells with type/value/direction/flags; tiers | Rendered verbatim; no eligibility logic in authored mode | Mechanics **absent by design** (blocked, Unknowns). |
| Eligibility | `EligibleFromRow`/tiers (rule Unknown) | Legacy sim: top-row-only per column (invented guess) | Legacy rule is a guess; authored: none. |
| Direction | Present in data; row-independent; semantics Unknown | Arrow rotation visual only | Acceptable placeholder; do not build rules on it. |
| Conveyor | Release belt (type 0 in snapshot); seats, hop-in, compression on AddSlot; default/max slots Unknown | Legacy: moving belt + trolley analogues, capacity 5–6 (invented), +slot to 8 | Slot numbers, motion model (path seats), compression all differ/Unknown. |
| Collection | Job-based `SandCollector`, ranges 6/6 (unit?), suction/check rows, substeps at speed | Legacy: radius-2 bottom-row drain per bucket pass (invented); authored: none | Geometry, cadence, suction rows all unimplemented in authored path. |
| Bucket capacity | No global K (rejected computationally); derivation Unknown | Legacy: fixed per-level 500–788 (invented); authored: null/blocked | Legacy numbers have no original basis. |
| Win | All grains collected (Inferred); predicates exist | Legacy: drainedTotal>=totalGrains; authored: never | Trigger timing Unknown. |
| Lose | FailScreen/LoseFlow/SecondChance stack; trigger Unknown (full? check rows? stuck?) | Legacy: full belt + no bottom match, or empty tray+belt (invented); authored: never | Original stuck/check-row paths unmodelled. |
| Revive | Clear 1 / DoubleClear 2+ / Bank 2 by arm; 900→2900 streak | Legacy: +2 slots for 100 coins (invented); authored: none | Entirely different mechanic today. |
| Boosters | Clear/Magnet/Shuffle 1800, x2 stock, unlocks L6/L8/L11; AddSlot 900 @L16 | Legacy: +slot 75 coins (invented); no Clear/Magnet/Shuffle | Prices, unlocks, effects all differ. |
| Speed | Toggle ×2 @L20 and/or hold ×2 (max ×5, endgame ×1.6) | Legacy: fixed belt speed; authored: none | No speed control in authored mode. |
| Input | Tap-to-belt; swipe-drag (18px); drag-from-bank; drag-to-slot config-off; sticky blacklisted | Legacy: tap eligible bucket only; authored: click = toast | Drag verbs unimplemented (documented recreation input is intentionally simple). |
| Lives | Max/refill Unknown; refill 900 coins | 5 hearts, 1 per 5 min, refill 50/150 (invented) | Numbers invented (M1/M2 docs flag this). |
| Economy | Win 25/50/75 by difficulty; boosters 1800/900; revive 900→2900 | Win flat 50; slot 75; heart refill 50/150 | Recreation economy unrelated to original except coin start 1000 (coincidence retained from original config). |
| Mechanics (18 families) | Data shapes extracted (elevator, treadmill, cloth, lid, jelly, shell, pufferfish, coral, laser, windmill, pillar, brick, box, multi, ice…); behaviours Unknown | None implemented (carried in `authoredRef.mechanics`) | Largest gap; M4 must not invent behaviours without runtime evidence. |
| Progression | Funnel order; looping pool from L150; difficulty rewards only; no stars found | Sequential unlock; stars 1–3 (invented); 21 legacy levels in dev mode | Star system has **no original evidence** — recreation-only. |

## What M4 must do differently

1. Implement only mechanics that become Confirmed/Strongly supported
   by device evidence (see `m3_unknowns_and_blockers.md` unblock list).
2. Replace legacy invented constants (belt 5–6, capacities, costs,
   hearts) in the authored path once originals are recovered — the
   M2 `runtimeConfig.js` seams (`requireAuthoredRuntimeParameter`,
   blocker list) are the intended integration points.
3. Keep the legacy-dev mode visibly separate; do not let its guesses
   leak into authored mechanics claims.
4. Re-run the solvability strategy per recovered mechanic; note the
   recreation's deterministic-gravity fix (M2, legacy only) is a
   recreation testing aid, not an original rule.

---

## Runtime addendum (device observations vs recreation)

Now runtime-confirmed original behaviours that the recreation does
**not** yet match (M4 work list):

1. **Belt = 5 seats, loop path**: buckets spawn at centre seat, travel
   the belt loop (wrap through tunnels), fill % labelled, exit on
   full. Recreation legacy sim: linear belt, capacity 5–6 invented.
2. **Collection only from bottom edge** as buckets pass under the
   picture; mismatch-colour buckets idle at 0%. Recreation legacy sim
   approximates this (radius-2 bottom drain) by design guess.
3. **Sand cascades** diagonally into drained space (straight/diag
   steps). Recreation has CA gravity (legacy mode) — qualitatively
   similar, parameters invented.
4. **Promotion**: bucket below flips upright in place on send
   (tier settle). Recreation legacy: row-0 eligibility with column
   advance (similar outcome, different model), authored: none.
5. **Full belt ≠ instant fail** (5/5 continued; filled bucket exited).
   Recreation legacy fails instantly on full+no-match — **incorrect**
   vs observed original.
6. **Clear booster** = instant-fill targeted bucket (sand credited).
   Recreation: no such booster.
7. **Hearts**: ~30-min refill, restart −1 heart. Recreation:
   5 hearts/5-min (invented) — refill duration now known to differ.
8. **Win reward** 25 (Normal) confirmed on device; recreation flat 50.

Items 5 and 7 are direct corrections available to M4 without further
evidence gathering.


---

## Runtime addendum II — fail/revive (device, 2026-12-20)

- Original: **OUT OF SLOT** modal; revive = "Keep Playing" **1900
  coins** to clear 1 belt bucket; hold-to-peek board; outside tap
  does not dismiss. Recreation (legacy): instant lose on full belt +
  no bottom match, revive = +2 slots for 100 coins — both the
  trigger and the remedy differ from the original as now observed.
- Original: insufficient revive funds ⇒ **restart attempt, −1 heart**
  (observed once, moderate confidence). Recreation: no such path.
- Original: AddSlot purchase is **per-attempt** (slot lost on
  restart). Recreation legacy: permanent beltCapacity increase
  within the attempt — coincidentally similar scope, invented price.
- Successful-revive state preservation remains Unknown (never
  affordable: 450 < 1900 coins at capture time).
