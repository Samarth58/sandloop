/**
 * Runtime configuration layer (M2) — separated from level data.
 *
 * The original game's conveyor slot count, bucket capacity, suction /
 * collection rules, bucket eligibility, and win/fail triggers were NOT
 * recovered (see docs/unknown_runtime_parameters.md). This module keeps
 * those values explicitly unresolved: no numeric defaults are invented
 * here, and authored gameplay that would need them is blocked with a
 * named reason instead of a fabricated rule (see SandSimulation
 * authored-preview state).
 *
 * Legacy procedural levels (src/game/levels.js) carry their own
 * beltCapacity/bucketCapacity. Those are recreation parameters for the
 * explicitly separate legacy-dev mode only (see resolveGameMode) and
 * are never applied to authored levels.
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
 * Parameters that block faithful authored collection gameplay. Each entry
 * is unresolved (value: null) in UNKNOWN_RUNTIME_PARAMETERS.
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
