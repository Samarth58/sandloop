# M3 — Conveyor Belt Mechanics

Evidence classes as in `bucket_eligibility_analysis.md`. No runtime
observation was possible. Mirror: `mechanics_database.json`.

## Confirmed

- **Three belt implementations by `conveyorType`**: doc string —
  "One belt per ConveyorArtConfig.conveyorType value: 0 = release
  (Belt V1), 1 = path (Belt V2), 2 = warped path (Belt V3)" — with
  types `LegacyConveyorBelt`, `PathConveyorBelt`,
  `WarpedPathConveyorBelt`, `ConveyorBelt`. Shipped snapshot:
  `ConveyorArtConfig = {"conveyorType": 0}` (release belt).
- **Pre-filled buckets**: `beltBucketData {slot, colorValue}` places
  buckets in belt slots at load. Only campaign position 16 uses it
  (slots 0–3, colours 2,1,1,1); its GUID `67ab0797…` is byte-identical
  to `AddSlotBoosterConfig.tutorialLevelJson`.
- **Slot indicators**: `SlotIndicatorConfig.enabled=true`,
  `showUnderBasket=true`.
- **AddSlot booster**: +1 slot mid-level, 900 coins, unlock L16
  (`unlockLevelWhenInBoosterRow=16`, `boosterRowPlacementEnabled=true`,
  `slotEntranceAnimationEnabled=true`). Refused at max with shipped
  string: **"the conveyor is already at maxCount."**
- **Spacing is per-slot-count data**: `ConveyorManager` holds
  `m_SpacingBetweenSlots` and logs
  `"[ConveyorManager] No spacing authored for {0} slots … Add a row to
  m_SpacingBetweenSlots."` Seat-to-seat distance is "compressed to fit
  the bank's span" as seats are added (doc string).

## Strongly supported

- Buckets enter via a **hop along a bowed path** into numbered seats
  (`SeatIndex`, `BySeatNumber`, `PreviewSeatIndices`, seat markers
  "spawned per seat in the drawn row; the row length is seatCount,
  grown by the seated buckets and any previewed landing").
- Belt-slot validation at load: `"[BeltBuckets] Slot {0} is outside
  the {1}-slot conveyor"`, `"Slot {0} is already taken"`,
  `"Colour {0} is not in this level … bucket skipped"` — authored belt
  buckets are validated against runtime slot count and level colours.
- Full-belt **warning pulses** exist (prior mining) — there is some
  warning state before/at full, exact grace Unknown.

## Unknown (explicitly not recovered — do not infer as fact)

| Question | Status |
|---|---|
| Default slot count | **Unknown.** Runtime property `BeltSlotCount`. L16 pre-fills 0–3, merely *consistent with* base 4. |
| Maximum slot count | **Unknown.** `maxCount` exists; value not in any extracted config/bundle typetree. Targeted UnityPy scan for spacing/slot-count keys over both shipped bundles: **0 hits** (`scripts/m3-mine-conveyor.py`) — the spacing table likely lives in scene/CCD assets not present. |
| Slot spacing values per count | **Unknown** (same table). |
| Compression duration/behaviour on AddSlot | **Unknown** (animation flag exists; timing not recovered). |
| Bucket ordering/movement between slots, exit path of filled buckets | **Unknown** — seat/hop names only. |
| Behaviour when every slot is occupied | **Unknown** trigger (see win/failure report); warning exists. |
| Can buckets move between slots (drag)? | Config says drag-to-slot disabled in snapshot, but `DragToSlotService` exists — segment-dependent Unknown. |

**Unblock:** device play at L1 (count seats) and L16 (AddSlot, count
again; repeat to maxCount refusal), screen recordings of compression;
or native code for `BeltSlotCount` default + spacing table asset.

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
