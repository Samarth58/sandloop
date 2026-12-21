# Sand Loop — M7 Remaining Unknowns & Research Gaps

**Project:** `D:\sandloop`  
**Rule:** Any item still classified as `Inferred` or `Unknown` MUST NOT be implemented as guessed gameplay in M7 without first passing Phase 7.2 (`AT-M7-RES-01..04`).

---

## 1. M7-Blocking Unknowns (Must Resolve in Phase 7.2 Before Phases 7.3–7.4)

| ID | Topic | Current Classification | Impact on M7 | Resolution Experiment |
|---|---|---|---|---|
| `M7-UNK-01` | **Zero-Suction Default Unit (`pixelCollectRange = 6`, `77` playable levels)** | `Configuration verified` (`6`), `Unknown` unit (`rows` vs `texture pixels`) | Gates `77/86` playable levels (including L6, L8, L14, L16) behind `experimentalAllowZeroSuctionDefault: false`. | Decompile `LoadColorCollectionDataIJob::CollectBasket` (`0x04218870`) / `SandCollector::RunCollectPullCadence` (`0x0424564c`) or measure L14 drain depth on device. |
| `M7-UNK-02` | **Hidden Bucket (`isLock = 1`, `701` levels, L5)** | `Directly Verified` (data), `Inferred` (reveal on BFS-eligible) | Blocks L5+ continuous early campaign. | Decompile `BasketElement` lock/reveal check in `libil2cpp.so` or capture L5 on device. |
| `M7-UNK-03` | **Stack (`type = 30`, `645` levels, L10)** | `Directly Verified` (data), `Unknown` (pop order & BFS blocking) | Blocks L10+ continuous early campaign. | Decompile Stack cell handler in `libil2cpp.so` or capture L10 on device. |
| `M7-UNK-04` | **Ice (`type = 40`, `480` levels, L15)** | `Directly Verified` (data), `Unknown` (exact thaw decrement trigger) | Blocks L15+ continuous early campaign. | Decompile Ice cell handler in `libil2cpp.so` or capture L15 on device. |
| `M7-UNK-05` | **Magnet (`L8`) Exact Targeting & Sand Destination** | `Directly Verified` (signatures), `Inferred`/`Unknown` (UX, radius, bucket vs vanish) | Keeps `Magnet` disabled in `runtimeConfig.js`. | Decompile `CollectBoosterIJob::Execute` (`0x04216c00`) & `CollectRow` (`0x04216d38`) or capture L8+ device run. |
| `M7-UNK-06` | **Shuffle (`L11`) Permutation Scope & Lock Exclusions** | `Directly Verified` (signatures), `Inferred`/`Unknown` (colours vs positions, tier/lock preservation) | Keeps `Shuffle` disabled in `runtimeConfig.js`. | Decompile `ShuffleBaskets` & `IsShuffleBlockedByMechanicLock` or capture L11+ device run. |
| `M7-UNK-07` | **`AddSlot` Max Capacity (`7` vs `8`) & `checkRowCount` Predicate** | `Inferred` (`7`), `Unknown` (`checkRowCount` 3 indirect delegates) | Keeps `maxConveyorSlotCount = 7`; `checkRowCount` unmodeled. | Repeatedly buy `AddSlot` on device at L16+ until refusal; resolve `0x4242450..0x42424bc` in Ghidra. |

---

## 2. Known Unknowns Explicitly Deferred Beyond M7

1. **15 Mid/Late-Campaign Mechanic Families (`L21+`):** Pin/Pin-Lock (`50/60`), Key/Lock (`70/80`), Sticky (`isSticky`), Color Switch (`isSwitch`), Basket (`110`), Cloth (`clothData`/`240`), Treadmill (`treadMillData`), Elevator (`elevatorData`), Painting Lock (`250`), Locked Chain (`120/130`), Special `220`, Pufferfish (`260`/`pufferfishData`), Sand Shell + Lock (`sandShellData`/`shellBucketLockData`), Multi-Bucket (`multiBucketData`), Brick Wall (`brickWallData`), Box Blocker (`boxBlockerData`), Laser (`laserData`), Windmill (`windmillData`), Pillar (`pillarData`), Jelly Bucket (`jellyBucketData`), plus unused remote schema keys (`coralData`, `lidBucketData`, `pictureLockData`).
2. **Orphan-Colour Resolution (`62` `unsupported` levels):** Per-level interaction with `multiBucketData`, `isSwitch`, `sandShellData`, etc.
3. **Late/Meta Features:** `CORE-05` Game Speed Toggle (`L20`), `CORE-04` Drag-to-Slot (`L4`), `LATE-02` Jumbo Bucket (`L151+`), `LATE-03` Looping Level Pool (`L150+`), `BCK-05` `direction` (`0..3`) gameplay semantics, `UNK-6.2-03` Infinite Lives, `UNK-6.2-04` `paidRevivesUsed` reset scope & remote `blackboardData.json` overrides, `UNK-6.2-05` `×2` ad-doubling & `%` win gem.
