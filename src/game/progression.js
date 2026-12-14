import { getAllLevels } from './levelRegistry.js';

export function getMaxLevelIndex(levels = getAllLevels()) {
  return Math.max(0, levels.length - 1);
}

export function clampLevelIndex(index, levels = getAllLevels()) {
  const maxIdx = getMaxLevelIndex(levels);
  if (!Number.isFinite(index)) return 0;
  return Math.max(0, Math.min(maxIdx, Math.floor(index)));
}

export function getHighestUnlockedIndex(saveData, levels = getAllLevels()) {
  const maxIdx = getMaxLevelIndex(levels);
  const completedSet = new Set(Array.isArray(saveData?.completedLevels) ? saveData.completedLevels : []);
  let inferredFromCompleted = 0;

  levels.forEach((lvl, idx) => {
    if (completedSet.has(lvl.id)) {
      inferredFromCompleted = Math.max(inferredFromCompleted, Math.min(maxIdx, idx + 1));
    }
  });

  const storedHighest = Number.isFinite(saveData?.highestUnlockedLevelIndex)
    ? clampLevelIndex(saveData.highestUnlockedLevelIndex, levels)
    : 0;
  const currentIdx = clampLevelIndex(saveData?.currentLevelIndex ?? 0, levels);

  return Math.max(storedHighest, currentIdx, inferredFromCompleted);
}

export function getLevelStatus(saveData, index, levels = getAllLevels()) {
  const safeIndex = clampLevelIndex(index, levels);
  const level = levels[safeIndex];
  const completedSet = new Set(Array.isArray(saveData?.completedLevels) ? saveData.completedLevels : []);
  const highestUnlocked = getHighestUnlockedIndex(saveData, levels);
  const isCompleted = Boolean(level && completedSet.has(level.id));
  const isUnlocked = safeIndex <= highestUnlocked || isCompleted;
  const isCurrent = safeIndex === clampLevelIndex(saveData?.currentLevelIndex ?? 0, levels);
  const isLocked = !isUnlocked;
  const stars = level ? saveData?.starsByLevel?.[level.id] || 0 : 0;

  return {
    level,
    index: safeIndex,
    isCompleted,
    isUnlocked,
    isCurrent,
    isLocked,
    stars,
  };
}

export function canSelectLevel(saveData, index, levels = getAllLevels()) {
  if (!Number.isFinite(index)) return false;
  const idx = Math.floor(index);
  if (idx < 0 || idx >= levels.length) return false;
  return getLevelStatus(saveData, idx, levels).isUnlocked;
}

export function selectLevel(saveData, index, levels = getAllLevels()) {
  if (!canSelectLevel(saveData, index, levels)) {
    return { allowed: false, saveData };
  }
  const idx = Math.floor(index);
  return {
    allowed: true,
    saveData: {
      ...saveData,
      currentLevelIndex: idx,
      highestUnlockedLevelIndex: Math.max(getHighestUnlockedIndex(saveData, levels), idx),
    },
  };
}

export function areAllLevelsCompleted(saveData, levels = getAllLevels()) {
  if (!levels.length) return false;
  const completedSet = new Set(Array.isArray(saveData?.completedLevels) ? saveData.completedLevels : []);
  return levels.every((lvl) => completedSet.has(lvl.id));
}

export function calculateLevelStars({ extraSlotsBought = 0, retriesUsed = 0 } = {}) {
  if (extraSlotsBought === 0 && retriesUsed === 0) return 3;
  if (extraSlotsBought <= 1 && retriesUsed <= 1) return 2;
  return 1;
}

export function completeLevel(saveData, levelIndex, { stars = 3, rewardCoins = 50 } = {}, levels = getAllLevels()) {
  const idx = clampLevelIndex(levelIndex, levels);
  const level = levels[idx];
  const maxIdx = getMaxLevelIndex(levels);

  const completedSet = new Set(Array.isArray(saveData?.completedLevels) ? saveData.completedLevels : []);
  if (level) {
    completedSet.add(level.id);
  }

  const starsByLevel = { ...(saveData?.starsByLevel || {}) };
  if (level) {
    const clampedStars = Math.max(1, Math.min(3, Math.floor(stars)));
    starsByLevel[level.id] = Math.max(starsByLevel[level.id] || 0, clampedStars);
  }

  const hasNextLevel = idx < maxIdx;
  const nextLevelIndex = hasNextLevel ? idx + 1 : idx;
  const highestUnlockedLevelIndex = Math.max(getHighestUnlockedIndex(saveData, levels), nextLevelIndex);

  const nextSave = {
    ...saveData,
    coins: Math.max(0, (saveData?.coins ?? 0) + rewardCoins),
    currentLevelIndex: nextLevelIndex,
    highestUnlockedLevelIndex,
    completedLevels: [...completedSet],
    starsByLevel,
  };

  return {
    saveData: nextSave,
    completedLevelId: level?.id ?? null,
    nextLevelIndex,
    hasNextLevel,
    allLevelsCompleted: areAllLevelsCompleted(nextSave, levels),
  };
}
