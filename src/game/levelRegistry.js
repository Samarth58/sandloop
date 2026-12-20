import { LEVELS } from './levels.js';

const CUSTOM_LEVELS_KEY = 'sandloop_custom_levels_v1';
const STUDIO_DRAFTS_KEY = 'sandloop_studio_drafts_v1';

function getStorage() {
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

export function loadCustomLevels() {
  const storage = getStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(CUSTOM_LEVELS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((l) => l && typeof l === 'object' && Number.isFinite(l.id)) : [];
  } catch {
    return [];
  }
}

export function saveCustomLevels(levels) {
  const storage = getStorage();
  if (!storage) return levels;
  try {
    storage.setItem(CUSTOM_LEVELS_KEY, JSON.stringify(levels));
  } catch {
    // Ignore storage quota errors cleanly
  }
  return levels;
}

/**
 * Active level source for the running game. Main sets this at boot:
 * authored campaign descriptors (normal path) or null (legacy-dev:
 * built-in procedural levels + custom levels). In Node tests it stays
 * null, i.e. legacy behaviour, unless a test sets it explicitly.
 */
let activeLevels = null;

export function setActiveLevels(levels) {
  activeLevels = levels ? [...levels] : null;
  return activeLevels;
}

export function getAllLevels() {
  if (activeLevels) return [...activeLevels];
  return [...LEVELS, ...loadCustomLevels()];
}

export function getRegisteredLevel(index) {
  const all = getAllLevels();
  const safeIndex = Math.max(0, Math.min(all.length - 1, Math.floor(index || 0)));
  return all[safeIndex];
}

export function getNextCustomLevelId() {
  const all = getAllLevels();
  const maxId = all.reduce((max, l) => Math.max(max, Number(l.id) || 0), LEVELS.length);
  return maxId + 1;
}

export function publishCustomLevel(levelDef) {
  const existing = loadCustomLevels();
  const alreadyPublished = Number.isFinite(levelDef.id) && existing.some((l) => l.id === levelDef.id);
  const assignedId = alreadyPublished ? Math.floor(levelDef.id) : getNextCustomLevelId();

  const published = {
    ...structuredClone(levelDef),
    id: assignedId,
    isCustom: true,
    publishedAt: new Date().toISOString(),
  };

  const idx = existing.findIndex((l) => l.id === assignedId);
  if (idx >= 0) {
    existing[idx] = published;
  } else {
    existing.push(published);
  }
  saveCustomLevels(existing);
  return published;
}

export function unpublishCustomLevel(levelId) {
  const existing = loadCustomLevels().filter((l) => l.id !== levelId);
  saveCustomLevels(existing);
  return existing;
}

export function loadStudioDrafts() {
  const storage = getStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(STUDIO_DRAFTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveStudioDraft(draft) {
  const storage = getStorage();
  const drafts = loadStudioDrafts();
  const draftId = draft.draftId || `draft_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const entry = {
    ...structuredClone(draft),
    draftId,
    updatedAt: new Date().toISOString(),
  };
  const idx = drafts.findIndex((d) => d.draftId === draftId);
  if (idx >= 0) {
    drafts[idx] = entry;
  } else {
    drafts.unshift(entry);
  }
  if (storage) {
    try {
      storage.setItem(STUDIO_DRAFTS_KEY, JSON.stringify(drafts));
    } catch {
      // ignore
    }
  }
  return entry;
}

export function deleteStudioDraft(draftId) {
  const storage = getStorage();
  const next = loadStudioDrafts().filter((d) => d.draftId !== draftId);
  if (storage) {
    try {
      storage.setItem(STUDIO_DRAFTS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}

export function exportLevelJSON(levelDef) {
  return JSON.stringify(
    {
      schema: 'sandloop-level-v1',
      level: levelDef,
    },
    null,
    2,
  );
}

export function importLevelJSON(jsonStr) {
  const parsed = JSON.parse(jsonStr);
  const level = parsed && parsed.schema === 'sandloop-level-v1' ? parsed.level : parsed;
  if (!level || typeof level !== 'object') {
    throw new Error('Invalid level JSON payload');
  }
  if (!Number.isFinite(level.cols) || !Number.isFinite(level.rows)) {
    throw new Error('Level JSON missing grid dimensions');
  }
  if (!Array.isArray(level.palette) || level.palette.length === 0) {
    throw new Error('Level JSON missing color palette');
  }
  return level;
}
