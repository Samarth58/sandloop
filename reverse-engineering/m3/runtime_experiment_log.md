# M3 — Runtime Experiment Log

## Access verification (performed)

| Check | Result |
|---|---|
| `adb devices` | **Empty** — no Android device attached |
| `adb shell` | `no devices/emulators found` |
| Emulator binary | Not found on PATH (`where emulator` empty) |
| APK on disk | `D:\Sand Loop.apk` only (229 MB base APK). No `.apks` bundle, no `split_*.apk` found under `D:\` or user profile |
| APK contents (own inventory) | 2,468 entries; **0 `.so`**; `global-metadata.dat` present; 18 dex files |
| Package/version | `com.pc.sand.loop` v1.19.0 (M1, binary manifest); Unity 6000.3.14f1; IL2CPP metadata v39 |
| REA MCP | Not registered in this session (no REA tools offered); no `rea` CLI on PATH. Local UnityPy/Python/Node mining used instead |

**Conclusion: runtime experiments were NOT possible.** The base APK
cannot run standalone (no native code) and no complete split set or
device exists in this environment. Every experiment below is therefore
recorded as **not performed**, with the static-analysis substitutes
actually executed. Nothing in this log is runtime-observed.

## Experiments that would be run (protocol preserved for M4/unblock)

For each: seed level → screenshot → exactly one interaction →
screenshot/state diff → repeat. Confidence recorded per finding.

| # | Level(s) | Single interaction | Question answered |
|---|---|---|---|
| E1 | L1 | Tap one bucket; observe | Eligibility (which rows respond), hop path, seat taken |
| E2 | L1 | Tap second bucket after first seats | Promotion of bucket below/above; flip animation? |
| E3 | L1 | Fill belt completely | Warning pulse timing; fail trigger & grace |
| E4 | L1 | Leave belt idle with wrong colours | Stuck detection vs check-row fail |
| E5 | L5 | Tap locked (`isLock`) bucket | Lock presentation & unlock condition |
| E6 | L6/L8/L11 | Activate Clear / Magnet / Shuffle | Exact booster effects + consumption |
| E7 | L16 | Use AddSlot; repeat to refusal | Default→max slot counts, compression, spacing |
| E8 | L17/L30 | Observe reward & board | Difficulty behavioural differences beyond coins |
| E9 | L20 | Toggle/hold speed | Which speed system is live; ×2/×5 composition |
| E10 | L91 | Elevator bucket interaction | Elevator movement & eligibility inside it |
| E11 | L151 | Win 10 levels post-unlock | JumboBucket activation & capacity effect |
| E12 | L401 | Jelly bucket interaction | Jelly movement rules |
| E13 | any lose | Revive (coin & ad) | Arm selection, post-revive state, cost ladder |
| E14 | any | Lose repeatedly | Lives count, refill timer, streak cost formula |

## Static analyses actually executed (substitutes, not runtime)

1. **Metadata string mining** (`metadata_strings_all.txt`, 234k
   strings): targeted groups for belt/collect/bank/revive/booster/
   speed/eligibility → `metadata_mechanics_strings.txt`,
   `metadata_groups.json`, `metadata_bucket_strings.txt`.
   Yielded: `EligibleFromRow`, `CanPromote`, `PlacementTiers`,
   `HopIntoSeatAsync`, `IsSeatedCollectable`, `SandCollector`
   partials, `LoadColorTypeCanCollectIJob`, revive-arm doc strings,
   `[BeltBuckets]`/`[ConveyorManager]` log strings, full-belt and
   maxCount strings.
2. **RemoteConfig dump** (60 keys): gameplay-relevant configs parsed
   verbatim (input, speed, AddSlot, economy, lose-flow, second
   chance, sand bank, level design, conveyor art, slot indicator,
   jumbo, tutorials).
3. **Bundle typetree mining** (UnityPy): conveyor spacing/slot-count
   keys over both shipped bundles → **0 hits** (bounded negative;
   `scripts/m3-mine-conveyor.py`, `conveyor_hits.json`). Booster
   popup conveyor-stop flags found in first pass
   (`bundle_hits.json`, noisy).
4. **Level-data computations** (`scripts/m3-analysis.mjs` →
   `analysis_output.json`): global-capacity hypothesis rejected
   (best 29.2%); direction×row/above cross-tabs; suction/check joint
   distribution; type/flag first-appearances; representative-level
   table (39 levels).
5. **APK inventory re-verified** (zipfile): entries, .so count,
   metadata presence.

## Confidence statement

All M3 findings are **static-asset, extracted-config, or
decompiled-method-name** evidence. Runtime-observed findings: **none**.
Anything requiring behaviour over time (animations, triggers,
timings, capacities in motion) remains Unknown until the access
blockers in `m3_unknowns_and_blockers.md` are removed.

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


---

## Fail/Revive experiment addendum (2026-12-20, device, v1.20.0)

Timestamps IST (device clock): session 10:20:16–10:49:44.
Screenshots: `runtime/34–53_failrevive*.png` / `FR_*`.

### Sequence (controlled = within single adb sessions only)
1. **Start state**: session resumed at Level 15 nearly complete
   (hearts 5 FULL, 1325 coins, belt 2/5) — L14 had been completed
   during inter-command gaps (`36`). External touches between tool
   calls are documented throughout this session (coins 1350→450 via a
   900-coin AddSlot purchase during a gap; L14/L15 completions).
2. **Level 16 baseline** (`37`): AddSlot FTUE state — belt pre-filled
   4/5 (green 0% + 3 orange 0%: slot colours 2,1,1,1 = beltBucketData),
   hand cursor on the **+1** button, screen dimmed. Board taps in
   this state (incl. the protruding upright dark-red bucket at
   (540,1330), long-press and re-centred taps) were **no-ops**
   (`38–48`): FTUE/tutorial input gating is the likely cause —
   Inferred, not isolated.
3. **Slot count change**: counter later read **4/6** with coins still
   1350 at first (free tutorial slot), then **450** after a further
   900-coin purchase in a gap. AddSlot is therefore a **per-attempt**
   purchase (lost on restart — see step 6).
4. **FAILURE CAPTURED** (`49`, within one command after a Clear-icon
   probe tap): modal **"OUT OF SLOT"** —
   - illustration: belt with buckets + spiral seat;
   - text: **"Clear 1 bucket from the conveyor to save space!"**;
   - green button **"Keep Playing — 1900 coins"**;
   - "-1 heart" bubble on the popup (pending heart loss);
   - Special Offer card: 2400 coins + Magnet×1 + Shuffle×1 for
     **₹550.00** (−30%), bubble "Continue Level For Free";
   - footer: **"HOLD TO SEE THE BOARD"** (press-and-hold peeks board
     behind popup, `50`).
   Conditions in frame: coins 450, hearts 5 FULL (heart not yet
   deducted), sand picture behind popup largely drained (small dark-red
   remainder visible), board bottom row still occupied, belt at
   6/6 implied (4 pre-filled + 1 tutorial slot + 1 purchased slot,
   filled during gaps). Exact trigger boolean **not isolated** —
   the blocked state matured during inter-command gaps with external
   touches, so this capture is **observational, not a controlled
   reproduction**. What it rules out: in L14 (§previous session),
   5/5 with still-collecting buckets did **not** fail within ~10s;
   here failure occurred with belt full and remaining sand/board
   unable to progress — consistent with full-belt + no-collecting-
   bucket (stuck) rather than full belt alone.
5. **Outside tap** (100,400): popup persists (`52`) — not dismissible
   by tapping outside.
6. **"Keep Playing" tap with insufficient coins (450 < 1900)**
   (`53`, within-call): popup closed into a **fresh Level 16**
   (sand/board reset to baseline, belt back to pre-filled 4/5 —
   purchased slot lost), **hearts 5→4** with refill countdown
   27:36, coins unchanged 450. Interpretation: insufficient-funds
   revive tap falls through to **restart attempt at −1 heart**
   (Moderate confidence — single within-call sequence; external
   tap on the popup's restart icon in the same second cannot be
   fully excluded).
7. **Not observed**: a successful revive (no coins were sufficient),
   Double-Clear or SandBank arms on screen (only Clear-1 text/button
   shown), cost escalation across repeated fails, post-revive
   board/sand preservation.

### Conclusions
- Confirmed (runtime): fail modal "OUT OF SLOT" exists; its text,
  revive button label and displayed cost (1900), special-offer card,
  hold-to-peek, non-dismissal by outside tap; restart deducts 1 heart;
  AddSlot slot is per-attempt; heart refill ≈30 min (27:36 at 4 hearts).
- Inconclusive: exact fail trigger boolean/timing; successful revive
  effect and arm progression (Double-Clear/Bank not displayed);
  whether 1900 is base or already-escalated cost.

### Continuation verification (2026-12-20, screenshot-only, no taps)

- ADB re-verified: `V8H6R49LRC7DEA85 device`, `com.pc.sand.loop`
  v1.20.0 (versionCode 814).
- Re-read `34–53` individually. **Correction to step 3/4 above:**
  `38–48` show counter **4/6 at 1350 coins** (FTUE slot, apparently
  free); 450 coins first appears in `49`, under the popup which
  covers the counter. Slot denominator at failure (6 vs a further
  purchased 7th) and what the −900 bought are **not evidenced** —
  “6/6” in step 4 / win-failure addendum should read “belt full
  implied, denominator Unknown”.
- Live recheck `54_FR_live_recheck.png`: fresh L16, 450 coins,
  4 hearts, countdown **23:09**, belt 4/5 pre-filled — consistent
  with `53` (27:36) minutes earlier ⇒ ~30 min/heart refill.
- A further capture was discarded (device in external use).
- **No continuation experiment performed:** successful revive
  needs ≥1900 coins (balance 450); spending/restarting further
  would risk coins/hearts for no new controlled evidence.
  Next safest: earn ≥1900 by normal play, then one scripted
  fail → Keep Playing session with before/after captures.

---

## Final runtime verification — AddSlot max & revive cost (2026-12-20)

Inputs: `configuration/configuration_recovery_report.md`,
`recovered_configuration.json`, `evidence_gap_report.md` (native
decompilation by Antigravity). Runtime/config evidence kept separate.

### Configuration/native deductions (not runtime)
- Spacing table **Confirmed**: `3→1.0, 4→1.0, 5→0.9, 6→0.75,
  7→0.64, 8→0.64`; initial slots 5; AddSlot unlock L16, cost 900.
- Max slots **Inferred 7** (ConveyorManager raw `+0x84`=7;
  `CanAddSlot: total < maxCount` native-confirmed). Table defines
  8 → statically unresolved.
- Revive ladder **Native formula**: `min(900 + 1000*paidRevivesUsed,
  2900)` → 900 / 1900 / 2900.

### Experiment A — max slots: NOT runtime-conclusive
Blockers: balance **450 < 900** (even first purchase unaffordable
from fresh 4/5; FTUE free slot already consumed in earlier attempt);
device in active external use (see below).
Partial prior evidence: the earlier −900 gap uniquely matches
AddSlot (900) vs Clear/Magnet/Shuffle (1800, config) → a 6→7
purchase probably succeeded, but neither the tap nor the counter
at failure was captured. Max 7 vs 8 **Unknown at runtime**.

### Experiment B — revive cost: NOT runtime-conclusive
- Displayed 1900 = `paidRevivesUsed=1` under base ladder **or**
  remote override `coinReviveCost=1900`. One observation cannot
  distinguish: both predict 2900 after one paid revive. Blackboard
  overrides are opaque-encoded (gap report item 3).
- No successful revive performed (450 < 1900); deduction, hearts,
  bucket/sand post-revive state **Unknown** — none claimed.

### Device state this session (screenshots 56–62)
ADB present, v1.20.0. `58`: fresh L16, 4/5, 450 coins, 5 FULL.
`56/57/59–62`: contaminated — owner actively using Reels/WhatsApp/
Instagram within seconds of each launch; discarded as evidence.
No coins spent, no restart tap, no save edits.

### Exact next scripted protocol (single ADB session, owner hands over)
A: balance ≥1800 → L16 → screenshot (expect /5) → tap +1 →
screenshot (/6, −900) → tap +1 → screenshot (/7, −900) → tap +1 →
screenshot: refusal message + no deduction ⇒ max 7; /8 + deduction
⇒ max ≥8 (then tap once more for 8→9 refusal). Record spacing/
bucket motion at each count.
B: induce OUT OF SLOT → screenshot displayed cost (900 ⇒
paidRevivesUsed reset; 1900 ⇒ persisted ladder or override) →
if balance ≥ cost, tap Keep Playing once → screenshots: coin
deduction, hearts, belt bucket cleared, sand/board preservation,
resumed play. Fail again → note next displayed cost.
