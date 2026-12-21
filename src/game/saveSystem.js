import { getAllLevels } from './levelRegistry.js';
import { clampLevelIndex, getHighestUnlockedIndex } from './progression.js';
import { AUTHORED_RUNTIME_CONFIG } from './runtimeConfig.js';

const SAVE_KEY = 'sandloop_save_v1';
const SAVE_VERSION = 2;

const AUTHORED_BOOSTER_KEYS = ['clear', 'magnet', 'shuffle'];

function sanitizeAuthoredBoosters(rawBoosters) {
  const out = {};
  for (const key of AUTHORED_BOOSTER_KEYS) {
    const fallback = AUTHORED_RUNTIME_CONFIG.boosters[key].initialStock.value;
    const val = rawBoosters && typeof rawBoosters === 'object' ? rawBoosters[key] : undefined;
    out[key] = Number.isFinite(val) ? Math.max(0, Math.floor(val)) : fallback;
  }
  return out;
}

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

export function isAuthoredLevels(levels) {
  return Array.isArray(levels) && levels.length > 0 && Boolean(levels[0]?.isAuthored);
}

export function validateSave(raw, levels = getAllLevels()) {
  if (!raw || typeof raw !== 'object') {
    if (isAuthoredLevels(levels)) {
      return validateSave({ ...DEFAULT_SAVE }, levels);
    }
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

  const legacy = {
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

  // Authored campaign (M2): same key, version 3 shape. Legacy numeric
  // progression carries over by campaign position (a save that had
  // completed ids 1..N / currentLevelIndex K resumes at authored
  // positions 1..N / K+1); coins, hearts and settings are untouched.
  // Campaign position and GUID are stored separately, and repeated
  // GUIDs stay distinct positions. Legacy saves validated against
  // legacy levels keep the exact v2 shape above (back-compat).
  if (!isAuthoredLevels(levels)) return legacy;

  const maxPos = levels.length;
  const sanitizePositions = (arr) =>
    Array.isArray(arr)
      ? [...new Set(arr.filter((n) => Number.isInteger(n) && n >= 1 && n <= maxPos))]
      : [];
  const authoredCompletedCampaignIndices =
    raw && Array.isArray(raw.authoredCompletedCampaignIndices)
      ? sanitizePositions(raw.authoredCompletedCampaignIndices)
      : [...completedLevels];

  const sanitizeStars = (obj, fallback) => {
    const src = obj && typeof obj === 'object' ? obj : fallback;
    const out = {};
    for (const [k, v] of Object.entries(src || {})) {
      const pos = Number(k);
      if (Number.isInteger(pos) && pos >= 1 && pos <= maxPos && Number.isFinite(v)) {
        out[pos] = Math.max(1, Math.min(3, Math.floor(v)));
      }
    }
    return out;
  };
  const authoredStarsByCampaignIndex = sanitizeStars(
    raw ? raw.authoredStarsByCampaignIndex : null,
    starsByLevel,
  );

  const campaignIndex = Number.isFinite(raw?.campaignIndex)
    ? Math.max(1, Math.min(maxPos, Math.floor(raw.campaignIndex)))
    : currentLevelIndex + 1;
  const currentLevel = levels[currentLevelIndex];
  const currentCampaignGuid =
    currentLevel?.guid ?? (typeof raw?.currentCampaignGuid === 'string' ? raw.currentCampaignGuid : null);

  return {
    ...legacy,
    version: 3,
    campaignFunnel: levels[0].funnelName || 'Control-20261117',
    campaignIndex,
    currentCampaignGuid,
    authoredCompletedCampaignIndices,
    authoredStarsByCampaignIndex,
    authoredHighestUnlockedCampaignIndex: highestUnlockedLevelIndex + 1,
    boosters: sanitizeAuthoredBoosters(raw?.boosters),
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
  if (isAuthoredLevels(levels)) {
    next.campaignIndex = 1;
    next.currentCampaignGuid = levels[0]?.guid ?? null;
    next.authoredCompletedCampaignIndices = [];
    next.authoredStarsByCampaignIndex = {};
    next.authoredHighestUnlockedCampaignIndex = 1;
    next.boosters = sanitizeAuthoredBoosters(null);
  }
  return saveState(next, levels);
}
