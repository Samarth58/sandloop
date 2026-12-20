# Sand Loop v1.20.0 — Native IL2CPP Reverse Engineering Deliverables

## 1. Tool & Environment Information
- **Target Package**: `com.pc.sand.loop` (`versionName=1.20.0`, `versionCode=814`, `minSdk=26`, `targetSdk=36`)
- **Device Source**: Physical Android device (`V8H6R49LRC7DEA85`) via `adb`
- **Architecture**: `AArch64` (ELF64 `arm64-v8a`)
- **Metadata Format**: Unity IL2CPP `global-metadata.dat` **v39** (Unity 6)
- **Analysis Pipeline**:
  - `Python 3.13`
  - `pyelftools 0.33` (ELF64 section, `.dynsym`, `.rela.dyn` R_AARCH64_RELATIVE resolution)
  - `capstone 5.0.9` (`CS_ARCH_ARM64`, `CS_MODE_ARM` disassembly)
  - Custom IL2CPP v39 metadata + `CodeGenModule` / `MetadataRegistration` parser (`dump_Assembly-CSharp.cs` + `lib_burst_generated.so` `.dynsym` Burst symbols)
  - Note: Standard `Il2CppDumper v6.7.46` only supports up to metadata v31 and `ghidra`/`rizin` downloads timed out on GitHub CDN, so direct Python ELF64 + metadata v39 + Capstone ARM64 analysis was used.

## 2. Input File Hashes & Provenance
| Artifact | Source | Size (bytes) | SHA-256 |
|---|---|---|---|
| `split_config.arm64_v8a.apk` | Installed device split (`/data/app/.../split_config.arm64_v8a.apk`, verified identical on device via `sha256sum`) | `56,695,355` | `e3c0aa0edac47658950b7720c95f2fce12b85c043c7e23302aeb383f66fa0bd8` |
| `base.apk` | Pulled read-only from installed v1.20.0 device (`/data/app/.../base.apk`) | `230,065,512` | *(pulled directly from same `com.pc.sand.loop` v1.20.0 install)* |
| `inputs/libil2cpp.so` | Extracted from `split_config.arm64_v8a.apk` (`lib/arm64-v8a/libil2cpp.so`) | `162,592,056` | `472d6d7625b1f81f5c3d3f3429487e37bfc8a9426ff0812fafe277db886c9058` |
| `inputs/global-metadata.dat` | Extracted from `base.apk` (`assets/bin/Data/Managed/Metadata/global-metadata.dat`) | `24,811,272` | `7f3b7430b04c315776d00ea5c15ec2d91f4c969a631a6116d0ea4a7668f820cd` |

## 3. Metadata Compatibility Assessment
- **Status**: **PASS (Compatible, v1.20.0 matched pair)**
- `global-metadata.dat` magic: `0xFAB11BAF`, version: `39` (unencrypted).
- Header table bounds sum to exact file size (`0x017A67EC + 0x2F1C = 0x017A9708 = 24,811,272` bytes):
  - `332` images (`Assembly-CSharp.dll` at index `0`, `typeStart=0`, `typeCount=9342`)
  - `28,946` `Il2CppTypeDefinition` entries (stride `82` bytes)
  - `198,404` `Il2CppMethodDefinition` entries (stride `32` bytes)
  - `119,508` `Il2CppFieldDefinition` entries (stride `12` bytes)
- `libil2cpp.so` registration structs located in `.data.rel.ro` + `.rela.dyn`:
  - `g_CodeRegistration.codeGenModulesCount = 332` at `0x08e65ee0`, `codeGenModules` at `0x09577060`
  - `Assembly-CSharp.dll` `CodeGenModule` at `0x08eda0b8`: `methodPointerCount = 19,494` (`0x4c26`), `methodPointers` at `0x0958e4a0`
  - `g_MetadataRegistration` at `0x0920e448`: `typesCount = 110,257` (`0x092da6c8`), `fieldOffsetsCount = 28,946` (`0x095dd690`), `typeDefinitionsSizesCount = 28,946` (`0x09615f20`)
- All `Assembly-CSharp.dll` method tokens (`0x06000001..0x06004c26`) resolve cleanly to valid ARM64 entry points in the `il2cpp` section (`0x0419d48c..0x08e5f0ac`).

## 4. Deliverables Index
- [`dump_Assembly-CSharp.cs`](file:///D:/sandloop/reverse-engineering/m3/native/dump_Assembly-CSharp.cs) — Complete `Assembly-CSharp.dll` type/method dump (`175,600` lines, `9,342` types, with RVAs, tokens, and resolved parameter/return types).
- [`native_analysis_report.md`](file:///D:/sandloop/reverse-engineering/m3/native/native_analysis_report.md) — Detailed method analysis, recovered formulas/pseudocode, state transitions, runtime cross-checks, and remaining unknowns for all 7 priority areas.
- `inputs/libil2cpp.so` and `inputs/global-metadata.dat` — Verified v1.20.0 native binary and metadata.
