export const MAX_HEARTS = 5;
export const HEART_REGEN_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes per heart
export const HEART_SINGLE_COST = 50;
export const HEART_FULL_COST = 150;

export function syncHeartsRegen(saveData, now = Date.now(), intervalMs = HEART_REGEN_INTERVAL_MS) {
  const hearts = Math.max(0, Math.min(MAX_HEARTS, Math.floor(saveData?.hearts ?? MAX_HEARTS)));
  if (hearts >= MAX_HEARTS) {
    if (saveData?.lastHeartAt === null && saveData?.hearts === MAX_HEARTS) {
      return saveData;
    }
    return { ...saveData, hearts: MAX_HEARTS, lastHeartAt: null };
  }

  const lastHeartAt = Number.isFinite(saveData?.lastHeartAt) ? saveData.lastHeartAt : now;
  const elapsed = Math.max(0, now - lastHeartAt);
  const gained = intervalMs > 0 ? Math.floor(elapsed / intervalMs) : 0;

  if (gained <= 0) {
    if (saveData?.lastHeartAt === lastHeartAt) return saveData;
    return { ...saveData, hearts, lastHeartAt };
  }

  const nextHearts = Math.min(MAX_HEARTS, hearts + gained);
  const nextLastHeartAt = nextHearts >= MAX_HEARTS ? null : lastHeartAt + gained * intervalMs;
  return {
    ...saveData,
    hearts: nextHearts,
    lastHeartAt: nextLastHeartAt,
  };
}

export function consumeHeart(saveData, now = Date.now(), intervalMs = HEART_REGEN_INTERVAL_MS) {
  const synced = syncHeartsRegen(saveData, now, intervalMs);
  const nextHearts = Math.max(0, synced.hearts - 1);
  const nextLastHeartAt =
    nextHearts >= MAX_HEARTS ? null : synced.lastHeartAt ?? now;
  return {
    ...synced,
    hearts: nextHearts,
    lastHeartAt: nextLastHeartAt,
  };
}

export function getNextHeartRemainingMs(saveData, now = Date.now(), intervalMs = HEART_REGEN_INTERVAL_MS) {
  const synced = syncHeartsRegen(saveData, now, intervalMs);
  if (synced.hearts >= MAX_HEARTS || !Number.isFinite(synced.lastHeartAt)) return 0;
  const elapsed = Math.max(0, now - synced.lastHeartAt);
  return Math.max(0, intervalMs - elapsed);
}

export function formatCountdown(ms) {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function canPlayWithHearts(saveData, now = Date.now(), intervalMs = HEART_REGEN_INTERVAL_MS) {
  const synced = syncHeartsRegen(saveData, now, intervalMs);
  return {
    allowed: synced.hearts > 0,
    saveData: synced,
  };
}

export function refillHeartsWithCoins(saveData, { amount = MAX_HEARTS, cost = HEART_FULL_COST } = {}) {
  if (!saveData || saveData.hearts >= MAX_HEARTS || saveData.coins < cost) {
    return { success: false, saveData };
  }
  const nextHearts = Math.min(MAX_HEARTS, saveData.hearts + amount);
  return {
    success: true,
    saveData: {
      ...saveData,
      coins: saveData.coins - cost,
      hearts: nextHearts,
      lastHeartAt: nextHearts >= MAX_HEARTS ? null : saveData.lastHeartAt,
    },
  };
}
