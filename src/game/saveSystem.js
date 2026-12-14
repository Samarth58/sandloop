import { getAllLevels } from './levelRegistry.js';
import { clampLevelIndex, getHighestUnlockedIndex } from './progression.js';

const SAVE_KEY = 'sandloop_save_v1';
const SAVE_VERSION = 2;

export const DEFAULT_SAVE = {
  version: SAVE_VERSION,
  coins: 1000,
  hearts: 5,
  lastHeartAt: null,
  currentLevelIndex: 0,
  highestUnlockedLevelIndex: 0,
  completedLevels: [],
  starsByLevel: {},
  soundEnabled: true,
  onboardingSeen: false,
};

export function validateSave(raw, levels = getAllLevels()) {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SAVE, completedLevels: [], starsByLevel: {} };
  }

  const coins = Number.isFinite(raw.coins) ? Math.max(0, Math.floor(raw.coins)) : DEFAULT_SAVE.coins;
  const hearts = Number.isFinite(raw.hearts)
    ? Math.max(0, Math.min(5, Math.floor(raw.hearts)))
    : DEFAULT_SAVE.hearts;
  const lastHeartAt =
    hearts < 5 && Number.isFinite(raw.lastHeartAt) && raw.lastHeartAt > 0
      ? Math.floor(raw.lastHeartAt)
      : null;
  const currentLevelIndex = Number.isFinite(raw.currentLevelIndex)
    ? clampLevelIndex(raw.currentLevelIndex, levels)
    : DEFAULT_SAVE.currentLevelIndex;

  const validIds = new Set(levels.map((l) => l.id));
  const completedLevels = Array.isArray(raw.completedLevels)
    ? [...new Set(raw.completedLevels.filter((id) => validIds.has(id)))]
    : [];

  const starsByLevel = {};
  if (raw.starsByLevel && typeof raw.starsByLevel === 'object') {
    for (const [k, v] of Object.entries(raw.starsByLevel)) {
      const id = Number(k);
      if (validIds.has(id) && Number.isFinite(v)) {
        starsByLevel[id] = Math.max(1, Math.min(3, Math.floor(v)));
      }
    }
  }

  const highestUnlockedLevelIndex = getHighestUnlockedIndex(
    {
      currentLevelIndex,
      highestUnlockedLevelIndex: raw.highestUnlockedLevelIndex,
      completedLevels,
    },
    levels,
  );

  const soundEnabled = typeof raw.soundEnabled === 'boolean' ? raw.soundEnabled : DEFAULT_SAVE.soundEnabled;
  const onboardingSeen =
    typeof raw.onboardingSeen === 'boolean'
      ? raw.onboardingSeen
      : completedLevels.length > 0 || currentLevelIndex > 0;

  return {
    version: SAVE_VERSION,
    coins,
    hearts,
    lastHeartAt,
    currentLevelIndex,
    highestUnlockedLevelIndex,
    completedLevels,
    starsByLevel,
    soundEnabled,
    onboardingSeen,
  };
}

export function loadSave(levels = getAllLevels()) {
  try {
    const str = window.localStorage.getItem(SAVE_KEY);
    if (!str) return validateSave(null, levels);
    return validateSave(JSON.parse(str), levels);
  } catch {
    return validateSave(null, levels);
  }
}

export function saveState(state, levels = getAllLevels()) {
  try {
    const clean = validateSave(state, levels);
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(clean));
    return clean;
  } catch {
    return state;
  }
}

export function resetProgressState(currentState, levels = getAllLevels()) {
  const next = {
    ...DEFAULT_SAVE,
    completedLevels: [],
    starsByLevel: {},
    soundEnabled: typeof currentState?.soundEnabled === 'boolean' ? currentState.soundEnabled : true,
    onboardingSeen: typeof currentState?.onboardingSeen === 'boolean' ? currentState.onboardingSeen : false,
  };
  return saveState(next, levels);
}
