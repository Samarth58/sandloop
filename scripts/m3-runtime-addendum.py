"""Append runtime-observation addenda to M3 reports + update mechanics_database.json."""
import json

ADDENDA = {
"bucket_eligibility_analysis.md": """

---

## Runtime addendum (2026-12-20, device RMX3571, game v1.20.0, Level 14)

Evidence: `runtime/15_after_wake.png` (fresh L14 baseline),
`runtime/16–22` (single-command tap experiments), M1 data position 14
(`SL_0013`, 5x4) aligned cell-by-cell.

- **Upright = eligible, inverted = not.** Tapping an inverted bucket
  (col3 row2) produced no state change (counter stayed 1/5) —
  Runtime-observed/Confirmed for this level.
- **Initial eligible set** = type-1 buckets that are topmost bucket in
  their column with only type-0 (empty) cells above: L14 uprights at
  (col1,row0), (col5,row0), (col2,row1), (col4,row1); cols 2/4 have
  type-0 empties in row0. The type-2 cell at (col3,row0) renders as a
  solid blocker and the type-1 bucket below it starts inverted.
- **Promotion**: when a bucket is sent, the bucket below it in the
  column flips upright **in place** (observed col1 red, col2 sky).
  Buckets do not slide up a row; empty cells accumulate at column tops.
- **Cascade/tier settle**: after later sends, the col3 orange bucket
  under the blocker also flipped upright — eligibility is recomputed
  beyond the sent column ("tier settle"), exact condition still
  partially Unknown (blocker-clearing vs global tier recomputation
  not isolated).
- Direction: all L14 cells have direction=1 in data, yet both upright
  and inverted buckets exist — direction alone does not encode
  eligibility (consistent with the static cross-tabs).

Outstanding: exact settle rule, blocker-cell (type-2) semantics over
time, per-type eligibility overrides.
""",
"conveyor_mechanics.md": """

---

## Runtime addendum (device, v1.20.0, Levels 12–14)

- **Default slot count = 5 (Runtime-observed/Confirmed for v1.20.0)**:
  counter reads `0/5` at fresh Level 13 and Level 14 with five seat
  circles on the belt; AddSlot is locked until L16 on this account, so
  no purchase can explain the 5. (Snapshot APK was 1.19.0 — recheck
  against that build if M4 targets it exactly.)
- First tapped bucket seats at the **centre seat** (seat 3 of 5,
  `0%`), then travels along the belt; buckets wrap through the side
  tunnels (loop path): a bucket seen exiting right re-enters left.
- Fill % labels render under each belt bucket.
- Reaching **5/5 does not instantly fail**: play continued, a bucket
  filled and exited within ~8s (counter back to 4/5). Fail trigger
  remains Unknown (no failure observed in these experiments).
- **Installed splits pulled**: `device_apks/split_config.arm64_v8a.apk`
  (56,695,355 bytes, sha256 e3c0aa0e…) containing `libil2cpp.so`
  (162,592,056 bytes) — native decompilation is now possible in
  principle (tooling still to be set up).
""",
"sand_collection_mechanics.md": """

---

## Runtime addendum (device, v1.20.0, Level 14)

- **Collection only happens at the sand's bottom edge**: a red bucket
  sat at 0% for seconds while red grains were visible higher in the
  picture; sky buckets stayed 0% while the bottom rows were
  orange/yellow sand. Buckets collect matching grains as they pass
  underneath the picture.
- **Sand cascades after drainage**: removing bottom grains makes the
  sand above slump diagonally (straight + diagonal steps), shearing
  the picture — visible in `runtime/22–28`. A full, untouched picture
  does not settle (L14 baseline unchanged over seconds with no sends).
- **Fill-and-exit**: an orange bucket visibly vacuumed orange grains
  (particle stream from sand into bucket), reached full, and exited
  the belt within ~5s of sending (counter 3/5→2/5). Partial fills
  show percentages (2%, 4%, 17%, 25%, 32%, 98% all observed).
- Suction rows for L14 are 0/0 in data: collection still works from
  the bottom rows only in these observations — consistent with
  "0 = runtime default bottom-row suction", not yet isolated.
""",
"bucket_capacity_analysis.md": """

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
""",
"win_failure_revive_analysis.md": """

---

## Runtime addendum (device, v1.20.0)

- **Win screen**: completing L12 and L13 showed "Well Done! Level
  completed!" with a % gem (60% on L12, 80% on L13) and +25 coins
  (Normal reward, matches config), then NEXT. The % appears to be a
  meta-progress gem, not sand % (L13 win followed near-total
  collection).
- **Full belt (5/5) did not trigger failure** in ~10s of observation
  while buckets were still collecting (E3): play continued normally.
  Instant full-belt fail is thereby **ruled out** for this build;
  grace/warning or no-progress triggers remain possible.
- **Restart costs 1 heart**: retry popup — "ARE YOU SURE? You will
  LOSE: -1 heart" with Retry / close. (In the event, tapping Retry on
  the resumed L12 produced the win screen — the resumed session had
  effectively completed; interpret with care.)
- **Hearts**: display showed `4` with countdown `27:40 → 14:46`
  ticking down in real time across the session ⇒ refill ≈ **30
  minutes per heart**, max ≥5 (earlier `5 FULL`). Runtime-observed
  (approx. 30:00 total; exact cap behavior at 5 not waited out).
- Revive flow itself was not triggered in these experiments —
  still Unknown from runtime.
""",
"input_controls_analysis.md": """

---

## Runtime addendum (device, v1.20.0, 1080x2408 touches via adb)

- **Tap** an upright bucket: it hops to the belt (centre seat first),
  below-bucket flips upright. Single-command experiments (no latency
  gaps) were clean and reproducible: `runtime/16–28`.
- **Tap an inverted bucket: no-op** (counter/board unchanged).
- Tap coordinates must hit the bucket itself; a tap one row above the
  eligible bucket did nothing (missed tap, no penalty).
- **Booster tap** opens a targeting state: board dims, tooltip card
  explains the booster, X cancels (Clear observed; see booster
  addendum). Completing/cancelling returns to normal play.
- Methodological warning recorded: between separate tool calls,
  minutes of real time pass — during those gaps L12/L13 completed
  (external touches and/or resumed-session play cannot be excluded),
  so only **within-single-command** sequences are treated as
  controlled experiments in this addendum.
""",
"booster_mechanics_verified.md": """

---

## Runtime addendum (device, v1.20.0, Level 14)

### Clear — Runtime-observed
- Tap Clear icon → board dims, tooltip: **"CLEAR — Instantly fill a
  bucket with the correct color"**, X to cancel
  (`runtime/29–30_booster_clear_tap.png`).
- Tap a belt bucket (sky, 0%) → vortex animation vacuums matching
  sky sand out of the picture into the bucket; fill jumps to ~98%,
  then completes and the bucket exits (`runtime/31–32`).
- Sand is **credited/removed** from the picture (sky region visibly
  drained). Stock badge went 1 → "+" (consumed on successful apply).
- Scope observed: belt bucket. Board-bucket Clear (`UseClearBoosterOnBank`)
  not tested.

### Magnet / Shuffle
Stock badges read "+" (0 on this account at L14 after earlier play) —
buy/ad flow not exercised. Effects remain Inferred from static
evidence. Booster reminder down-arrows pulse over booster icons
periodically during play (`runtime/24`, `28`).

### AddSlot
Locked at L14 ("Level 16" badge) — not testable without reaching L16
on this account. Default slots confirmed = 5 (see conveyor addendum).
""",
"runtime_experiment_log.md": """

---

## Runtime session addendum (2026-12-20) — device now available

Access changed mid-milestone: `adb devices` then showed
`V8H6R49LRC7DEA85 device` (RMX3571, 1080x2408). Installed game:
`com.pc.sand.loop` **v1.20.0** (versionCode 814), splits
[base, config.arm64_v8a] pulled to `device_apks/`
(split sha256 e3c0aa0edac47658950b7720c95f2fce12b85c043c7e28302aeb383f66fa0bd8;
contains libil2cpp.so 162,592,056 bytes).

Experiments executed (all screenshots in `runtime/`, numbered):
- **E0 launch/home**: loading screen v1.20.0; resumed mid-Level-12
  (hearts 5 FULL, 1250 coins). `00–01`.
- **E1 (uncontrolled, cross-command gaps)**: single tap + restart
  dialog; L12 then completed (60% gem, +25). Restart popup shows
  retry costs 1 heart. `02–06`.
- **E2 interstitial**: NEXT from L12 → L13 passed through a full-screen
  ad; ad close via X. `07–09`.
- **E-attempt (L13, uncontrolled)**: one inverted-bucket tap recorded,
  but belt reached 5/5 and L13 completed during inter-command gaps —
  **external touches / resumed play not excludable**; discarded as
  controlled evidence. `10–12`.
- **E-A..E-D (controlled, single adb sessions, L14)**:
  - inverted tap = no-op (`19`);
  - upright taps send buckets to belt, counter 1/5→2/5→3/5 (`17,20,21`);
  - promotion: bucket below flips upright in place;
  - orange bucket collects, fills, exits within ~5s (`21→22`);
  - sand cascades diagonally after drainage.
- **E3 belt-full**: reached 5/5 (`27`); no instant fail; bucket exited
  within 8s (`28`). Booster reminder arrows pulse during play.
- **Clear booster**: targeting UI + instant-fill of a 0% sky belt
  bucket to ~98%→exit, sand credited, stock consumed (`29–32`).
- **Hearts clock**: 27:40→14:46 countdown observed across the session
  ⇒ ~30 min/heart refill (Runtime-observed, approx.).

Not yet run: fail/revive trigger, Magnet/Shuffle/AddSlot (0 stock /
locked), speed toggle, swipe/drag verbs, L16 AddSlot tutorial,
L5 lock, L91 elevator, L401 jelly, capacity grain counts.
""",
"m3_unknowns_and_blockers.md": """

---

## Runtime addendum — blocker status update (2026-12-20)

Resolved/partially resolved by device access:
- Device: **connected** (RMX3571). Installed game v1.20.0 runs.
- Splits: **pulled** — `libil2cpp.so` (162 MB, arm64) now on disk in
  `device_apks/split_config.arm64_v8a.apk` for future decompilation.
- Default belt slots: **5** (runtime-observed, v1.20.0).
- Heart refill: **~30 min** (runtime-observed countdown).
- Restart cost: **1 heart** (popup).
- Eligibility baseline: upright/topmost-with-empty-above (runtime +
  data alignment, L14); cascade condition still partial.
- Clear booster effect: **runtime-observed** (instant-fill a belt
  bucket, sand credited, consumed on apply).

Still blocked/unknown:
- Native decompilation tooling (Il2CppDumper/Ghidra not set up here)
  — `libil2cpp.so` + metadata v39 (1.19.0 snapshot) vs installed
  v1.20.0 metadata mismatch must be handled (pull matching metadata
  from installed base.apk).
- Fail trigger + revive arms (not yet triggered on device).
- Max slot count + spacing table (needs reaching L16 AddSlot).
- Capacity formula (percentages only observable via UI).
- Speed-toggle composition; drag verbs; Magnet/Shuffle (0 stock —
  buy/ad path or another account(save) needed).
- CCD remote bundles (spacing table / LiveOps calendars) if present
  in newer version.
""",
"original_vs_recreation_mechanics_gap.md": """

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
""",
}

for fname, text in ADDENDA.items():
    p = f"reverse-engineering/m3/{fname}"
    with open(p, "r", encoding="utf-8") as f:
        cur = f.read()
    if "Runtime addendum" in cur:
        print("skip (already)", fname)
        continue
    with open(p, "a", encoding="utf-8") as f:
        f.write(text)
    print("appended", fname)

# mechanics_database.json: add runtime findings + update access
db_path = "reverse-engineering/m3/mechanics_database.json"
db = json.load(open(db_path, encoding="utf-8"))
db["access"] = {
    "deviceConnected": True,
    "device": "V8H6R49LRC7DEA85 (RMX3571, 1080x2408), game com.pc.sand.loop v1.20.0 (versionCode 814)",
    "emulatorAvailable": False,
    "apk": "D:\\Sand Loop.apk (base APK only, 228,929,687 bytes, 0 native .so) + device-pulled split_config.arm64_v8a.apk (56,695,355 bytes, sha256 e3c0aa0edac47658950b7720c95f2fce12b85c043c7e23302aeb383f66fa0bd8) containing libil2cpp.so (162,592,056 bytes)",
    "splitsFound": True,
    "runtimeExperimentsPossible": True,
    "reaMcpAvailable": False,
    "nativeDecompilation": "libil2cpp.so obtained; Il2CppDumper/Ghidra not yet run (installed 1.20.0 metadata differs from 1.19.0 snapshot)",
}
def F(name, behaviour, evidence, evidenceClass, level, confidence, outstanding):
    return {"name": name, "behaviour": behaviour, "evidence": evidence,
            "evidenceClass": evidenceClass, "level": level, "confidence": confidence,
            "outstanding": outstanding}

runtime_findings = [
 F('default_belt_slots_5', 'Fresh levels show counter 0/5 with five seat circles; AddSlot locked until L16 on the test account, so base slots = 5.', 'runtime/09_L13_after_ad_close.png, runtime/15_after_wake.png (device v1.20.0)', 'runtime-observed', '12,13,14', 'Confirmed', 'Confirm same default in 1.19.0 snapshot build; max slots still unknown.'),
 F('inverted_tap_noop', 'Tapping an inverted (closed) bucket does nothing; tapping an upright bucket sends it to the belt.', 'runtime/19_EB_tap_inverted_col3.png vs runtime/17,20,21 (single-session taps)', 'runtime-observed', 14, 'Confirmed', 'Eligibility cascade condition (tier settle) only partially isolated.'),
 F('promotion_flip_in_place', 'When a bucket is sent, the bucket below it in the column flips upright in place (does not slide up).', 'runtime/17 (red col1), runtime/21 (sky col2)', 'runtime-observed', 14, 'Confirmed', 'Exact settle trigger when blocker cells present.'),
 F('eligibility_topmost_empty_above', 'Initial upright buckets = topmost type-1 bucket in column when only type-0 cells above; type-2 cell renders as solid blocker. Aligned cell-by-cell with M1 position-14 data (all direction=1).', 'runtime/15_after_wake.png + control-20261117.json pos14 cellData', 'runtime-observed', 14, 'Strongly supported', 'Validate on more levels/types; direction!=1 cases untested.'),
 F('belt_spawn_and_loop', 'First sent bucket seats at centre seat at 0%, then travels the belt; buckets wrap through side tunnels (exit right, re-enter left).', 'runtime/17 (centre), runtime/18 (moved left), runtime/21-22 (right edge -> left)', 'runtime-observed', 14, 'Strongly supported', 'Exact path/spacing/compression values.'),
 F('collection_bottom_edge', 'Buckets collect only matching grains at the sand bottom edge as they pass: red and sky buckets stayed 0% while bottom rows were other colours; orange bucket vacuumed orange grains with particle stream.', 'runtime/17-28 sequences', 'runtime-observed', 14, 'Confirmed', 'Suction radius/rows geometry still unmeasured.'),
 F('filled_bucket_exits', 'A bucket that reaches full exits the belt (counter 3/5->2/5 within ~5s; 5/5->4/5 within 8s). Fill percentages displayed under buckets (2%-98% observed).', 'runtime/21->22, 27->28', 'runtime-observed', 14, 'Confirmed', 'Grain-count capacity per bucket (denominator) hidden by UI %.'),
 F('full_belt_no_instant_fail', 'Reaching 5/5 did not fail the level: play continued and a filled bucket exited ~8s later. Instant full-belt failure ruled out for v1.20.0.', 'runtime/27_E3_fifth_tap2.png, runtime/28_E3_fifth_plus8s.png', 'runtime-observed', 14, 'Confirmed', 'Actual fail trigger (stuck/check-rows/grace) still unknown.'),
 F('sand_cascade', 'After bottom grains are drained, sand above cascades diagonally (picture shears); untouched full picture does not settle.', 'runtime/22,24,26,28 comparisons', 'runtime-observed', 14, 'Confirmed', 'Step sizes vs straightMoveStep/diagonallyMoveStep unmeasured.'),
 F('restart_costs_one_heart', 'Restart/retry confirmation popup: "ARE YOU SURE? You will LOSE: -1 heart".', 'runtime/03_restart_t0.png', 'runtime-observed', 12, 'Confirmed', '-'),
 F('heart_refill_30min', 'Hearts display 4 with countdown ticking 27:40 -> 14:46 in real time across the session: ~30 minutes per heart. Max at least 5 (5 FULL seen).', 'HUD in runtime/09..32', 'runtime-observed', '12-14', 'Strongly supported', 'Exact cap/refill at full not waited out.'),
 F('win_reward_and_next', 'Completing L12/L13: "Well Done! Level completed!" +25 coins (Normal), % gem (60%/80%), NEXT button; interstitial ad may follow NEXT.', 'runtime/05,11; remoteconfig coinWinReward=25', 'runtime-observed', '12,13', 'Confirmed', '% gem semantics (meta progress?) inferred.'),
 F('clear_booster_runtime', 'Clear: tap icon -> dimmed targeting + tooltip "Instantly fill a bucket with the correct color"; tap belt bucket -> matching sand vacuums from picture, bucket fills ~98%->100% and exits; stock consumed on apply (badge 1 -> +).', 'runtime/29-32', 'runtime-observed', 14, 'Confirmed', 'Board-bucket (bank) variant and lock interactions untested.'),
 F('booster_reminder_arrows', 'Yellow down-arrows pulse over booster icons periodically during play (booster reminder).', 'runtime/24,28 vs 27', 'runtime-observed', 14, 'Strongly supported', 'Reminder interval/trigger config (boosterReminderDelayTime=5 units?) unverified.'),
 F('installed_splits_pulled', 'Device splits [base, config.arm64_v8a] pulled via adb; arm64 split contains libil2cpp.so (162,592,056 bytes) and libunity.so. Stored at reverse-engineering/m3/device_apks/.', 'adb pm path; sha256 of split e3c0aa0e...', 'static-asset', None, 'Confirmed', 'Native decompilation not yet performed; version mismatch 1.19.0 snapshot vs 1.20.0 installed.'),
]
existing = {f["name"] for f in db["findings"]}
for f in runtime_findings:
    if f["name"] not in existing:
        db["findings"].append(f)
db["runtimeObservedFindings"] = [f["name"] for f in runtime_findings if f["evidenceClass"] == "runtime-observed"]
db["notes"].append("Runtime addendum 2026-12-20: device connected mid-milestone (RMX3571, v1.20.0); runtime-observed findings appended. Cross-command latencies make uncontrolled sequences unreliable; only single-session experiments are treated as controlled.")
json.dump(db, open(db_path, "w", encoding="utf-8"), indent=2)
print("db findings now", len(db["findings"]), "runtime:", len(db["runtimeObservedFindings"]))
