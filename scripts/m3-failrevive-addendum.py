"""Append fail/revive runtime findings to M3 reports + mechanics_database.json."""
import json

LOG_ADD = """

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
"""

WIN_ADD = """

---

## Runtime addendum II — Fail & Revive (device, 2026-12-20, v1.20.0)

See `runtime_experiment_log.md` addendum for the full timed sequence
(screenshots `runtime/34–53`).

- **Fail screen (Runtime-observed)**: modal titled **"OUT OF SLOT"**,
  text *"Clear 1 bucket from the conveyor to save space!"*, green
  revive button **"Keep Playing — 1900 coins"**, a "−1 heart" bubble,
  a ₹550.00 Special Offer card (2400 coins + Magnet×1 + Shuffle×1,
  "Continue Level For Free" bubble), and "HOLD TO SEE THE BOARD"
  footer (hold peeks the board). Outside taps do not dismiss it.
- **Trigger**: NOT isolated in a controlled reproduction (state
  matured during inter-command gaps with external touches:
  AddSlot purchased 900, belt filled to 6/6, sand largely drained).
  Combined with the earlier L14 observation (5/5 with collecting
  buckets continued ≥10s), full belt alone is **not** sufficient;
  the trigger plausibly requires full belt + no bucket able to
  collect/progress (stuck), exact boolean/timing **Unknown**.
- **Revive offer**: displayed arm = Clear 1 bucket, **1900 coins**
  (balance was 450). Double-Clear and SandBank arms were **not**
  displayed in this capture — availability/conditions Unknown.
- **Insufficient-funds tap**: tapping Keep Playing at 450 coins
  closed the popup into a **fresh restart** of the level:
  sand/board reset, purchased slot lost (6→5), **−1 heart**
  (5→4, refill countdown 27:36), coins unchanged. (Moderate
  confidence; see log caveat.)
- **Successful revive**: NOT observed (never affordable in-session).
  Post-revive preservation of board/sand/belt therefore **Unknown**
  from runtime; the one observed continuation path (restart) does
  **not** preserve sand/board progress.
"""

UNKNOWN_ADD = """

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
"""

GAP_ADD = """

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
"""

for fname, text in [
    ("runtime_experiment_log.md", LOG_ADD),
    ("win_failure_revive_analysis.md", WIN_ADD),
    ("m3_unknowns_and_blockers.md", UNKNOWN_ADD),
    ("original_vs_recreation_mechanics_gap.md", GAP_ADD),
]:
    p = f"reverse-engineering/m3/{fname}"
    cur = open(p, encoding="utf-8").read()
    if "fail/revive" in cur[-3000:].lower() and "OUT OF SLOT" in cur:
        print("skip", fname)
        continue
    open(p, "a", encoding="utf-8").write(text)
    print("appended", fname)

db_path = "reverse-engineering/m3/mechanics_database.json"
db = json.load(open(db_path, encoding="utf-8"))

def F(name, behaviour, evidence, evidenceClass, level, confidence, outstanding):
    return {"name": name, "behaviour": behaviour, "evidence": evidence,
            "evidenceClass": evidenceClass, "level": level,
            "confidence": confidence, "outstanding": outstanding}

new = [
 F('fail_screen_out_of_slot',
   'Failure modal titled "OUT OF SLOT" with text "Clear 1 bucket from the conveyor to save space!", a "-1 heart" bubble, and footer "HOLD TO SEE THE BOARD" (press-and-hold peeks the board behind the popup). Outside taps do not dismiss it.',
   'runtime/49_FR_probe_clearbooster.png, 50 hold-peek, 52 outside-tap (device v1.20.0, Level 16, 2026-12-20 10:44 IST)',
   'runtime-observed', 16, 'Confirmed',
   'Exact trigger boolean/timing not isolated (state matured during inter-command gaps with external touches).'),
 F('revive_offer_clear1_1900',
   'Revive button reads "Keep Playing" with cost 1900 coins; popup text states the effect is clearing 1 belt bucket. A Special Offer card (2400 coins + Magnet x1 + Shuffle x1, Rs550.00, "Continue Level For Free" bubble) is shown alongside. Double-Clear/Bank arms were not displayed in this capture.',
   'runtime/49-52 fail screenshots (coins 450, hearts 5 FULL at capture)',
   'runtime-observed', 16, 'Confirmed',
   'Successful revive never executed (insufficient coins); arm progression and post-revive preservation unknown.'),
 F('revive_insufficient_funds_restart',
   'Tapping "Keep Playing" with 450 coins (< 1900 cost) closed the popup into a fresh Level 16 restart: sand/board reset, belt back to pre-filled 4/5, purchased AddSlot slot lost (6->5), hearts 5->4 with 27:36 refill countdown, coins unchanged.',
   'runtime/53_FR_keepplaying_tap.png (within-call sequence, 2026-12-20 10:49 IST)',
   'runtime-observed', 16, 'Strongly supported',
   'Single sequence; an external tap in the same second cannot be fully excluded.'),
 F('addslot_per_attempt',
   'Purchased AddSlot slot does not persist across restart: counter went 4/6 (after 900-coin purchase during gaps) back to 4/5 after the restart; coin balance dropped 1350->450 at purchase.',
   'runtime/38-48 (4/6, 1350->450) vs runtime/53 (4/5 after restart)',
   'runtime-observed', 16, 'Strongly supported',
   'Purchase timing attribution relies on balance changes observed across screenshots.'),
 F('full_belt_alone_not_fail',
   'In Level 14, reaching 5/5 with buckets still collecting did not fail within ~10s (a filled bucket exited, counter back to 4/5). Combined with the OUT OF SLOT capture at 6/6 with stranded sand/board, full belt alone is not the trigger.',
   'runtime/27-28 (L14 5/5 continuation) vs runtime/49 (L16 OUT OF SLOT)',
   'runtime-observed', '14,16', 'Strongly supported',
   'Exact stuck/no-progress condition and any grace timer unknown.'),
 F('ftue_board_input_gate_L16',
   'In the L16 AddSlot tutorial state, taps (incl. long-press and re-centred taps) on the protruding upright board bucket were no-ops across five probes while belt buckets circulated at 0%; tutorial hand targeted the +1 button in the baseline frame.',
   'runtime/37 baseline, 41-48 probes (device v1.20.0)',
   'runtime-observed', 16, 'Strongly supported',
   'Exact FTUE unlocking step not isolated; external +1 purchase during gaps confounds sequence.'),
]
existing = {f["name"] for f in db["findings"]}
for f in new:
    if f["name"] not in existing:
        db["findings"].append(f)
db["runtimeObservedFindings"] = sorted({*db.get("runtimeObservedFindings", []),
                                        *[f["name"] for f in new if f["evidenceClass"] == "runtime-observed"]})
db.setdefault("notes", []).append(
  "Fail/revive session 2026-12-20: OUT OF SLOT modal captured (Clear-1 revive, 1900 coins displayed; insufficient funds -> restart -1 heart, moderate confidence). Trigger boolean and successful-revive effects remain inconclusive; state matured during inter-command gaps with external touches.")
json.dump(db, open(db_path, "w", encoding="utf-8"), indent=2)
print("db findings", len(db["findings"]), "runtime", len(db["runtimeObservedFindings"]))
