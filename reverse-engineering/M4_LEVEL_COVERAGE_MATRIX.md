# Sand Loop — M4 Curated 80-Level Coverage Matrix

**Total Curated Levels:** `80` (from `1,740` in `Control-20261117`; **0** uncovered features — 80 levels suffice without expansion).
**Capability Tier Breakdown:** `playable`: `9` | `partially_supported`: `66` | `unsupported` (orphan colour): `5`.

## Feature-to-Level Coverage Matrix

| Feature / Category | Count in 80-Set | First Level in 80-Set | Covered Curated Levels |
|---|---:|---:|---|
| `diag:1` | 18 | L168 | L168, L181, L184, L201, L221, L241, L301, L351, L368, L401, L403, L414, ... (+6) |
| `diag:3` | 62 | L1 | L1, L2, L3, L4, L5, L6, L8, L9, L10, L11, L13, L14, ... (+50) |
| `diff:0` | 64 | L1 | L1, L2, L3, L4, L5, L6, L8, L9, L10, L11, L13, L14, ... (+52) |
| `diff:1` | 8 | L17 | L17, L34, L67, L184, L414, L1564, L1587, L1737 |
| `diff:2` | 8 | L30 | L30, L40, L860, L920, L1150, L1380, L1610, L1740 |
| `flag:isLock` | 20 | L5 | L5, L6, L8, L11, L20, L29, L34, L40, L53, L67, L92, L148, ... (+8) |
| `flag:isSticky` | 6 | L41 | L41, L168, L184, L1173, L1564, L1732 |
| `flag:isSwitch` | 13 | L51 | L51, L53, L322, L345, L828, L920, L966, L1058, L1288, L1380, L1426, L1610, ... (+1) |
| `grid:4x4` | 1 | L351 | L351 |
| `grid:4x5` | 1 | L401 | L401 |
| `grid:5x4` | 11 | L1 | L1, L2, L3, L4, L5, L6, L8, L10, L13, L14, L301 |
| `grid:5x5` | 13 | L9 | L9, L11, L15, L21, L31, L51, L61, L71, L81, L91, L101, L121, ... (+1) |
| `grid:5x6` | 2 | L30 | L30, L201 |
| `grid:5x7` | 1 | L403 | L403 |
| `grid:6x5` | 3 | L29 | L29, L34, L41 |
| `grid:6x6` | 13 | L16 | L16, L17, L20, L92, L142, L828, L943, L966, L989, L1058, L1173, L1288, ... (+1) |
| `grid:6x7` | 4 | L38 | L38, L345, L1426, L1732 |
| `grid:7x6` | 5 | L53 | L53, L368, L621, L1731, L1737 |
| `grid:7x7` | 21 | L161 | L161, L168, L181, L184, L221, L241, L251, L322, L860, L920, L1150, L1380, ... (+9) |
| `grid:7x8` | 2 | L67 | L67, L1649 |
| `grid:8x7` | 1 | L148 | L148 |
| `grid:8x8` | 2 | L40 | L40, L414 |
| `mech:beltBucketData` | 1 | L16 | L16 |
| `mech:boxBlockerData` | 3 | L221 | L221, L1725, L1736 |
| `mech:brickWallData` | 3 | L201 | L201, L1610, L1735 |
| `mech:clothData` | 7 | L71 | L71, L322, L345, L621, L828, L989, L1649 |
| `mech:elevatorData` | 12 | L91 | L91, L92, L920, L943, L989, L1058, L1150, L1288, L1380, L1426, L1738, L1739 |
| `mech:jellyBucketData` | 3 | L401 | L401, L403, L1740 |
| `mech:laserData` | 3 | L241 | L241, L1679, L1737 |
| `mech:multiBucketData` | 4 | L181 | L181, L184, L1587, L1740 |
| `mech:obstacleDatas` | 9 | L71 | L71, L141, L142, L184, L414, L1564, L1679, L1731, L1740 |
| `mech:pillarData` | 3 | L351 | L351, L414, L1732 |
| `mech:pufferfishData` | 3 | L168 | L168, L1610, L1736 |
| `mech:sandShellData` | 4 | L161 | L161, L368, L1564, L1732 |
| `mech:shellBucketLockData` | 4 | L161 | L161, L368, L1564, L1732 |
| `mech:treadMillData` | 4 | L81 | L81, L966, L1173, L1731 |
| `mech:windmillData` | 3 | L301 | L301, L414, L1737 |
| `obstacle_type:240` | 7 | L71 | L71, L184, L414, L1564, L1679, L1731, L1740 |
| `obstacle_type:260` | 2 | L141 | L141, L142 |
| `orphan:no` | 75 | L1 | L1, L2, L3, L4, L5, L6, L8, L9, L10, L11, L13, L14, ... (+63) |
| `orphan:yes` | 5 | L29 | L29, L34, L92, L1587, L1738 |
| `straight:1` | 11 | L241 | L241, L301, L351, L368, L401, L403, L414, L1725, L1731, L1735, L1738 |
| `straight:4` | 62 | L1 | L1, L2, L3, L4, L5, L6, L8, L9, L10, L11, L13, L14, ... (+50) |
| `straight:5` | 7 | L168 | L168, L181, L184, L201, L221, L1587, L1610 |
| `suction:0` | 53 | L8 | L8, L14, L15, L16, L17, L21, L31, L34, L38, L40, L41, L51, ... (+41) |
| `suction:>0` | 27 | L1 | L1, L2, L3, L4, L5, L6, L9, L10, L11, L13, L20, L29, ... (+15) |
| `type:0` | 43 | L1 | L1, L2, L3, L4, L5, L10, L14, L16, L29, L38, L40, L61, ... (+31) |
| `type:1` | 80 | L1 | L1, L2, L3, L4, L5, L6, L8, L9, L10, L11, L13, L14, ... (+68) |
| `type:110` | 8 | L61 | L61, L322, L828, L943, L1380, L1587, L1735, L1740 |
| `type:120` | 4 | L121 | L121, L920, L1380, L1739 |
| `type:130` | 4 | L121 | L121, L920, L1380, L1739 |
| `type:2` | 73 | L2 | L2, L3, L4, L5, L6, L8, L9, L10, L11, L13, L14, L15, ... (+61) |
| `type:220` | 1 | L142 | L142 |
| `type:250` | 2 | L101 | L101, L1738 |
| `type:30` | 25 | L10 | L10, L14, L17, L20, L29, L30, L34, L40, L51, L53, L81, L148, ... (+13) |
| `type:40` | 12 | L15 | L15, L17, L30, L40, L92, L322, L345, L943, L1288, L1649, L1736, L1738 |
| `type:50` | 9 | L21 | L21, L38, L40, L67, L920, L1150, L1725, L1736, L1738 |
| `type:60` | 9 | L21 | L21, L38, L40, L67, L920, L1150, L1725, L1736, L1738 |
| `type:70` | 10 | L31 | L31, L40, L41, L67, L148, L414, L1150, L1380, L1610, L1735 |
| `type:80` | 10 | L31 | L31, L40, L41, L67, L148, L414, L1150, L1380, L1610, L1735 |
