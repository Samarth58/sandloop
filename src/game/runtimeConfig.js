/**
 * Runtime configuration layer (M2/M4 Phase 1) — separated from level data.
 *
 * M4 Phase 1 introduces `AUTHORED_RUNTIME_CONFIG` as the single source of
 * truth for v1.20.0 parameters recovered from native IL2CPP analysis and
 * `base.apk` (`data.unity3d`). Each entry carries its explicit evidence
 * classification (`Runtime verified`, `Native verified`,
 * `Configuration verified`, `Inferred`, or `Unknown`). Inferred and
 * unknown parameters remain gated (disabled by default).
 *
 * Note on M2 preview compatibility: `AUTHORED_GAMEPLAY_BLOCKERS` and
 * `requireAuthoredRuntimeParameter` are retained solely as the M2
 * `SandSimulation` `authored-preview` guard until Phase 2 wires
 * `sandSim.js` to `AUTHORED_RUNTIME_CONFIG`.
 *
 * Legacy procedural levels (`src/game/levels.js`) carry their own
 * `beltCapacity`/`bucketCapacity` for `?mode=legacy-dev` only and never
 * consume `AUTHORED_RUNTIME_CONFIG`.
 */
import { UNKNOWN_RUNTIME_PARAMETERS, unknownParameter } from '../data/originalLevelSchema.js';

export const GAME_MODES = Object.freeze({
  AUTHORED: 'authored',
  LEGACY_DEV: 'legacy-dev',
});

export const LEGACY_DEV_STORAGE_KEY = 'sandloop_mode';

export { UNKNOWN_RUNTIME_PARAMETERS };

/**
 * Resolve the active game mode. Default (normal campaign path) is the
 * authored Control-20261117 campaign. Legacy procedural levels are
 * reachable ONLY by explicit opt-in: ?mode=legacy-dev, or
 * localStorage sandloop_mode=legacy-dev. There is no silent fallback:
 * an unknown mode string throws.
 */
export function resolveGameMode({ search, storage } = {}) {
  const searchStr =
    search !== undefined ? search : typeof window !== 'undefined' ? window.location.search : '';
  const params = new URLSearchParams(searchStr || '');
  const fromUrl = params.get('mode');
  if (fromUrl !== null && fromUrl !== '') {
    if (fromUrl === GAME_MODES.LEGACY_DEV || fromUrl === 'legacy') return GAME_MODES.LEGACY_DEV;
    if (fromUrl === GAME_MODES.AUTHORED) return GAME_MODES.AUTHORED;
    throw new Error(
      `Unknown game mode "${fromUrl}". Use "authored" (default campaign) or explicit "legacy-dev".`,
    );
  }
  let stored = null;
  try {
    const ls = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    stored = ls ? ls.getItem(LEGACY_DEV_STORAGE_KEY) : null;
  } catch {
    stored = null;
  }
  if (stored === GAME_MODES.LEGACY_DEV) return GAME_MODES.LEGACY_DEV;
  return GAME_MODES.AUTHORED;
}

export function isLegacyDevMode(mode) {
  return mode === GAME_MODES.LEGACY_DEV;
}

/**
 * Legacy M2 preview-mode blocker list (retained until Phase 2 wires
 * `sandSim.js` to `AUTHORED_RUNTIME_CONFIG`). Do not treat this list as
 * an override of `AUTHORED_RUNTIME_CONFIG`, which is the single M4
 * source of truth for recovered v1.20.0 values and remaining unknowns.
 */
export const AUTHORED_GAMEPLAY_BLOCKERS = Object.freeze([
  'conveyorSlotCount',
  'maxConveyorSlotCount',
  'bucketCapacity',
  'suctionSemantics',
  'bucketEligibilityRule',
  'winLoseTrigger',
]);

export function authoredBlockerSummary() {
  return AUTHORED_GAMEPLAY_BLOCKERS.map((name) => {
    const p = unknownParameter(name);
    return { name, status: p.status, value: p.value, evidence: p.evidence };
  });
}

/**
 * Return an explicit caller-supplied runtime parameter for authored
 * levels, or throw naming the Unknown parameter. Production code must
 * NOT pass invented values claiming original parity; this exists so a
 * future recovered value (or an explicitly acknowledged experiment in
 * tests) can be supplied in one auditable place.
 */
export function requireAuthoredRuntimeParameter(name, explicitParameters) {
  const value = explicitParameters ? explicitParameters[name] : undefined;
  if (value === undefined || value === null) {
    const known = unknownParameter(name);
    throw new Error(
      `Authored runtime parameter "${name}" is ${known.status} (${known.evidence}). ` +
        'No production default exists; supply an explicit value only as a labelled local/test choice.',
    );
  }
  return value;
}

export const AUTHORED_BLOCKER_TOAST = 'Preview only: collection disabled.';

export const EVIDENCE_STATUS = Object.freeze({
  RUNTIME_VERIFIED: 'Runtime verified',
  NATIVE_VERIFIED: 'Native verified',
  CONFIGURATION_VERIFIED: 'Configuration verified',
  INFERRED: 'Inferred',
  UNKNOWN: 'Unknown',
});

/**
 * M4 Phase 1 Configuration Seam.
 * Separates recovered v1.20.0 values from simulation logic and preserves
 * explicit evidence classifications. Inferred/experimental parameters stay
 * gated (disabled by default) and are never treated as verified.
 */
export const AUTHORED_RUNTIME_CONFIG = Object.freeze({
  conveyorSlotCount: Object.freeze({
    value: 5,
    status: `${EVIDENCE_STATUS.NATIVE_VERIFIED} & ${EVIDENCE_STATUS.RUNTIME_VERIFIED}`,
    evidence: 'ConveyorManager::.ctor (0x0467397c) [x19+0x98]=5; runtime L12/L14/L16 = 5 slots',
  }),
  spacingBySlotCount: Object.freeze({
    value: Object.freeze({ 3: 1.0, 4: 1.0, 5: 0.9, 6: 0.75, 7: 0.64, 8: 0.64 }),
    status: EVIDENCE_STATUS.CONFIGURATION_VERIFIED,
    evidence: 'v1.20.0 base.apk data.unity3d Belt V1 (pid=923) & Belt V3 (pid=922) m_SpacingBetweenSlots',
  }),
  defaultSpacingFallback: Object.freeze({
    value: null,
    status: EVIDENCE_STATUS.UNKNOWN,
    evidence: 'WarpedPathConveyorBelt::SpacingFor (0x04564cf0) [_beltConfig+0x40]; stripped typetree',
  }),
  maxConveyorSlotCount: Object.freeze({
    value: 7,
    status: EVIDENCE_STATUS.INFERRED,
    evidence: 'Raw ConveyorManager pid=895 +0x84 = 7; m_SpacingBetweenSlots defines entries 3..8',
  }),
  sandCollection: Object.freeze({
    pixelCollectRange: Object.freeze({
      value: 6,
      status: EVIDENCE_STATUS.CONFIGURATION_VERIFIED,
      evidence: 'v1.20.0 data.unity3d config TextAsset (GameCoreConfig & LevelDesignConfig)',
    }),
    pixelSearchRange: Object.freeze({
      value: 6,
      status: EVIDENCE_STATUS.CONFIGURATION_VERIFIED,
      evidence: 'v1.20.0 data.unity3d config TextAsset (GameCoreConfig & LevelDesignConfig)',
    }),
    adjustPixelCollectRange: Object.freeze({
      value: 0,
      status: EVIDENCE_STATUS.CONFIGURATION_VERIFIED,
      evidence: 'v1.20.0 data.unity3d config TextAsset (LevelDesignConfig)',
    }),
    adjustPixelSearchRange: Object.freeze({
      value: 0,
      status: EVIDENCE_STATUS.CONFIGURATION_VERIFIED,
      evidence: 'v1.20.0 data.unity3d config TextAsset (LevelDesignConfig)',
    }),
    experimentalSuctionRowsWhenZero: Object.freeze({
      value: 6,
      status: EVIDENCE_STATUS.INFERRED,
      evidence: 'Unit ambiguity between 6 sand-grid rows and 6 texture pixels when suctionRowCount === 0',
    }),
    experimentalAllowZeroSuctionDefault: Object.freeze({
      value: false,
      status: EVIDENCE_STATUS.INFERRED,
      evidence: 'Disabled by default; gates playable levels with suctionRowCount === 0 (see assessLevelCapability for counts)',
    }),
  }),
  failDetection: Object.freeze({
    debounceTicks: Object.freeze({
      value: 4,
      status: EVIDENCE_STATUS.NATIVE_VERIFIED,
      evidence: 'SandCollector::CheckLoseGame (0x042422e8) requires _loseCheckFrames >= 4',
    }),
    secondChanceDelayMs: Object.freeze({
      value: 600,
      status: EVIDENCE_STATUS.NATIVE_VERIFIED,
      evidence: 'SandCollector::GetLoseDelaySeconds (0x04242550) returns 0.6f when SecondChance enabled',
    }),
    standardDelayMs: Object.freeze({
      value: 1500,
      status: EVIDENCE_STATUS.NATIVE_VERIFIED,
      evidence: 'SandCollector::GetLoseDelaySeconds (0x04242550) returns 1.5f otherwise',
    }),
  }),
  revive: Object.freeze({
    baseCost: Object.freeze({
      value: 900,
      status: EVIDENCE_STATUS.CONFIGURATION_VERIFIED,
      evidence: 'v1.20.0 data.unity3d config TextAsset GameEconomyConfig.coinReviveCost',
    }),
    stepCost: Object.freeze({
      value: 1000,
      status: EVIDENCE_STATUS.CONFIGURATION_VERIFIED,
      evidence: 'v1.20.0 data.unity3d config TextAsset GameEconomyConfig.coinLoseStreak',
    }),
    maxCost: Object.freeze({
      value: 2900,
      status: EVIDENCE_STATUS.CONFIGURATION_VERIFIED,
      evidence: 'v1.20.0 data.unity3d config TextAsset GameEconomyConfig.coinLoseStreakMax',
    }),
    bucketCount: Object.freeze({
      value: 1,
      status: EVIDENCE_STATUS.CONFIGURATION_VERIFIED,
      evidence: 'v1.20.0 data.unity3d config TextAsset GameEconomyConfig.reviveBucketCount',
    }),
    minBucketCount: Object.freeze({
      value: 1,
      status: EVIDENCE_STATUS.NATIVE_VERIFIED,
      evidence: 'ReviveCostService::get_ReviveBucketCount (0x043d34f8) lower clamp',
    }),
    maxBucketCount: Object.freeze({
      value: 4,
      status: EVIDENCE_STATUS.NATIVE_VERIFIED,
      evidence: 'ReviveCostService::get_ReviveBucketCount (0x043d34f8) upper clamp',
    }),
  }),
  boosters: Object.freeze({
    clear: Object.freeze({
      unlockLevel: Object.freeze({
        value: 6,
        status: EVIDENCE_STATUS.CONFIGURATION_VERIFIED,
        evidence: 'GameCoreConfig.levelUnlockClear',
      }),
      initialStock: Object.freeze({
        value: 2,
        status: EVIDENCE_STATUS.CONFIGURATION_VERIFIED,
        evidence: 'GameEconomyConfig.initialBoosterClearCount',
      }),
      coinCost: Object.freeze({
        value: 1800,
        status: EVIDENCE_STATUS.CONFIGURATION_VERIFIED,
        evidence: 'GameEconomyConfig.coinBoosterClearCost',
      }),
      enabled: Object.freeze({
        value: true,
        status: EVIDENCE_STATUS.RUNTIME_VERIFIED,
        evidence: 'L14 runtime Clear booster observed',
      }),
    }),
    magnet: Object.freeze({
      unlockLevel: Object.freeze({
        value: 8,
        status: EVIDENCE_STATUS.CONFIGURATION_VERIFIED,
        evidence: 'GameCoreConfig.levelUnlockMagnet',
      }),
      initialStock: Object.freeze({
        value: 2,
        status: EVIDENCE_STATUS.CONFIGURATION_VERIFIED,
        evidence: 'GameEconomyConfig.initialBoosterMagnetCount',
      }),
      coinCost: Object.freeze({
        value: 1800,
        status: EVIDENCE_STATUS.CONFIGURATION_VERIFIED,
        evidence: 'GameEconomyConfig.coinBoosterMagnetCost',
      }),
      enabled: Object.freeze({
        value: false,
        status: EVIDENCE_STATUS.INFERRED,
        evidence: 'Targeting/sand destination Inferred; gated disabled until verified',
      }),
    }),
    shuffle: Object.freeze({
      unlockLevel: Object.freeze({
        value: 11,
        status: EVIDENCE_STATUS.CONFIGURATION_VERIFIED,
        evidence: 'GameCoreConfig.levelUnlockShuffle',
      }),
      initialStock: Object.freeze({
        value: 2,
        status: EVIDENCE_STATUS.CONFIGURATION_VERIFIED,
        evidence: 'GameEconomyConfig.initialBoosterShuffleCount',
      }),
      coinCost: Object.freeze({
        value: 1800,
        status: EVIDENCE_STATUS.CONFIGURATION_VERIFIED,
        evidence: 'GameEconomyConfig.coinBoosterShuffleCost',
      }),
      enabled: Object.freeze({
        value: false,
        status: EVIDENCE_STATUS.INFERRED,
        evidence: 'Permutation scope (colours vs positions) Inferred; gated disabled until verified',
      }),
    }),
    addSlot: Object.freeze({
      unlockLevel: Object.freeze({
        value: 16,
        status: EVIDENCE_STATUS.CONFIGURATION_VERIFIED,
        evidence: 'AddSlotBoosterConfig.unlockLevelWhenInBoosterRow',
      }),
      coinCost: Object.freeze({
        value: 900,
        status: EVIDENCE_STATUS.CONFIGURATION_VERIFIED,
        evidence: 'GameEconomyConfig.coinBoosterAddSlotCost',
      }),
      enabled: Object.freeze({
        value: true,
        status: `${EVIDENCE_STATUS.CONFIGURATION_VERIFIED} & ${EVIDENCE_STATUS.NATIVE_VERIFIED}`,
        evidence: 'AddSlotBoosterConfig + AddSlotBoosterService::get_CanAddSlot',
      }),
    }),
  }),
  hearts: Object.freeze({
    maxHearts: Object.freeze({
      value: 5,
      status: EVIDENCE_STATUS.RUNTIME_VERIFIED,
      evidence: 'Runtime v1.20.0 "5 FULL" display (static DefaultMaxLives scalar Unknown)',
    }),
    regenIntervalMs: Object.freeze({
      value: 30 * 60 * 1000,
      status: EVIDENCE_STATUS.RUNTIME_VERIFIED,
      evidence: 'Runtime v1.20.0 countdown 27:40 -> 14:46 (~30 min per heart)',
    }),
    refillCost: Object.freeze({
      value: 900,
      status: EVIDENCE_STATUS.CONFIGURATION_VERIFIED,
      evidence: 'v1.20.0 data.unity3d config TextAsset GameEconomyConfig.coinRefillLifeCost',
    }),
  }),
  rewards: Object.freeze({
    coinStart: Object.freeze({
      value: 1000,
      status: EVIDENCE_STATUS.CONFIGURATION_VERIFIED,
      evidence: 'GameEconomyConfig.coinStart',
    }),
    normal: Object.freeze({
      value: 25,
      status: `${EVIDENCE_STATUS.CONFIGURATION_VERIFIED} & ${EVIDENCE_STATUS.RUNTIME_VERIFIED}`,
      evidence: 'GameEconomyConfig.coinWinReward + runtime L12/L13 +25',
    }),
    hard: Object.freeze({
      value: 50,
      status: EVIDENCE_STATUS.CONFIGURATION_VERIFIED,
      evidence: 'GameEconomyConfig.coinWinRewardHard',
    }),
    superHard: Object.freeze({
      value: 75,
      status: EVIDENCE_STATUS.CONFIGURATION_VERIFIED,
      evidence: 'GameEconomyConfig.coinWinRewardSuperHard',
    }),
    adMultiplier: Object.freeze({
      value: 2,
      status: EVIDENCE_STATUS.CONFIGURATION_VERIFIED,
      evidence: 'GameEconomyConfig.coinWinRewardWithAds* (50/100/150)',
    }),
  }),
});

export function getSpacingForSlotCount(slotCount) {
  const table = AUTHORED_RUNTIME_CONFIG.spacingBySlotCount.value;
  if (Object.prototype.hasOwnProperty.call(table, slotCount)) {
    return table[slotCount];
  }
  throw new Error(
    `Belt spacing for slotCount=${slotCount} is ${EVIDENCE_STATUS.UNKNOWN} ` +
      '(defaultSpacingFallback is unresolved; only 3..8 are Configuration verified).',
  );
}

export function getReviveCost(paidRevivesUsed = 0) {
  const used = Math.max(0, Math.floor(paidRevivesUsed));
  const { baseCost, stepCost, maxCost } = AUTHORED_RUNTIME_CONFIG.revive;
  return Math.min(baseCost.value + stepCost.value * used, maxCost.value);
}

export function getWinRewardCoins(levelDifficulty = 0, { withAd = false } = {}) {
  const { normal, hard, superHard, adMultiplier } = AUTHORED_RUNTIME_CONFIG.rewards;
  let base = normal.value;
  if (levelDifficulty === 1) base = hard.value;
  else if (levelDifficulty >= 2) base = superHard.value;
  return withAd ? base * adMultiplier.value : base;
}
