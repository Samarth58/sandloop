# M3 — Unknowns & Blockers (Exact Unblock List)

## Access blockers (why §5 runtime experiments were impossible)

1. **No Android device/emulator attached** — `adb devices` empty; no
   `emulator` binary on PATH. *Unblock:* any physical device or
   emulator image with the game installed (or sideload permission).
2. **Base APK is incomplete** — `D:\Sand Loop.apk` (229 MB) contains
   **zero native libraries** and no split APKs were found on disk.
   *Unblock:* complete split set for `com.pc.sand.loop` v1.19.0,
   specifically the arm64 config split containing `libil2cpp.so`
   matching `global-metadata.dat` (metadata v39), plus any dynamic
   feature splits Unity Addressables expects at runtime.
3. **No REA MCP / Il2CppDumper pipeline in this environment** —
   REA tools not registered; no `rea` CLI. *Unblock:* register REA
   MCP, or supply Il2CppDumper/Ghidra output (dump.cs + native
   pseudocode for `SandCollector`, belt/slot defaults).
4. **Remote CCD bundles absent** — `assets/CloudContent/Catalogue.json`
   lists remote funnel/bundle blobs (incl. possibly the
   `m_SpacingBetweenSlots` table assets and LiveOps calendars) that
   are not in the APK. *Unblock:* capture CCD downloads from a device
   run, or the `funnels/*.json.gz` + bundle payloads.

## Mechanic unknowns ranked by M4 impact

| # | Unknown | Why it blocks M4 | Evidence needed |
|---|---|---|---|
| 1 | Default & max belt slot count; spacing per count | Conveyor is the core loop | Device count at L1/L16 + AddSlot spam; or native default |
| 2 | Bucket eligibility rule (`EligibleFromRow`, tiers, locks, direction) | Determines every send action | Device taps per row/tier; or decompiled getter |
| 3 | Bucket capacity derivation | Determines fill/exit/win | Runtime fill counts per colour/type |
| 4 | Fail trigger(s): full belt vs check rows vs stuck; grace/warning | Determines lose/revive flow | Drive to each candidate state on device |
| 5 | Collection geometry (range 6 unit/shape, suction rows) | Determines sand sim | Device observation at known positions |
| 6 | Revive arm selection + post-revive state; cost ladder formula | Determines recovery loop | Revive on device per segment |
| 7 | Booster exact effects (Clear scope, Magnet targeting, Shuffle permutation, Fill identity) | Booster implementation | Activate each at L6/L8/L11 with captures |
| 8 | Speed system composition (toggle ×2 vs hold ×5, endgame ×1.6) | Pacing/animation rates | Device at L20+ |
| 9 | Max lives & refill duration | Economy/meta | Device account observation |
| 10 | Per-mechanic behaviours (elevator, treadmill, cloth, lid, jelly, shell, pufferfish, coral, laser, windmill, pillar, brick, box, multi, ice, pin, chain, basket…) | 18 mechanic families have data shapes only | Targeted device play per tutorial level (positions in evidence docs) |
| 11 | Orphan-colour collection (58 colour slots with grains, no bucket cell) | Win condition correctness | Inspect those levels on device |
| 12 | Input during animations; drag-to-slot live rule | Interaction correctness | Device interaction tests |

## Explicitly not assumed

- Base belt slots = 4 (hint only, L16 pre-fill 0–3).
- Any bucket capacity number (global K **rejected** by computation).
- Recreation values (5 hearts/5 min, slot +75 cap 8, revive +2 slots
  100 coins, belt 5–6, capacities 500–788) — recreation inventions.
- Pixel range "6" as grain cells (unit ambiguous).

## Minimum unblock package for M4

1. One device/emulator able to run the complete game, with screen
   recording + `adb` shell/input.
2. Complete split APK set (so the game runs and `libil2cpp.so` exists
   for static decompilation in parallel).
3. A save near L16–L20 (AddSlot + speed unlock) or patience to reach it.
4. (Optional, high value) CCD bundle capture after first launches.

With (1)–(3), experiments E1–E14 in `runtime_experiment_log.md` are
directly executable; expected yield: items 1–9 above become
Confirmed/Strongly supported from runtime observation.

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


---

## Runtime addendum III — fail/revive blocker update (2026-12-20)

Resolved this session: fail modal identity/text/cost display,
hold-to-peek, outside-tap non-dismissal, restart −1 heart,
per-attempt AddSlot slot, insufficient-funds ⇒ restart (moderate
confidence), refill ≈30 min (countdown observed at 4 hearts).

Still blocked/unknown:
- Exact fail trigger boolean and timing (needs a *controlled*
  reproduction without external touches — e.g. device left untouched
  by owner during a scripted sequence, ideally in a level/account
  where the block can be arranged deterministically).
- Successful revive: effect on belt/board/sand, arm progression
  (Clear-1 → Double-Clear → Bank?), cost ladder across repeated
  fails (1900 observed once; base/streak formula still Unknown).
- Whether "Continue Level For Free" bubble has any free action
  (not tapped — adjacent to a real-money offer).
- FTUE input gating in L16 (board taps no-op under tutorial;
  exact unlocking step not isolated).
