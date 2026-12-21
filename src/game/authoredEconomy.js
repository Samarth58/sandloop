import { getAuthoredCampaign } from './authoredCampaign.js';
import {
  consumeHeart,
  HEART_FULL_COST,
  HEART_REGEN_INTERVAL_MS,
  MAX_HEARTS,
  refillHeartsWithCoins,
} from './heartsSystem.js';
import { getAllLevels } from './levelRegistry.js';
import { calculateLevelStars, completeLevel } from './progression.js';
import {
  AUTHORED_RUNTIME_CONFIG,
  getReviveCost,
  getWinRewardCoins,
} from './runtimeConfig.js';
import { saveState } from './saveSystem.js';

export function getAuthoredHeartIntervalMs(isAuthoredMode) {
  return isAuthoredMode
    ? AUTHORED_RUNTIME_CONFIG.hearts.regenIntervalMs.value
    : HEART_REGEN_INTERVAL_MS;
}

export function getAuthoredHeartFullCost(isAuthoredMode) {
  return isAuthoredMode
    ? AUTHORED_RUNTIME_CONFIG.hearts.refillCost.value
    : HEART_FULL_COST;
}

export function getAuthoredLevelDifficulty(levelIndex) {
  try {
    const campaign = getAuthoredCampaign();
    const level = campaign?.levels?.[levelIndex];
    return Number.isFinite(level?.levelDifficulty) ? level.levelDifficulty : 0;
  } catch {
    return 0;
  }
}

export function computeVictoryRewardCoins(isAuthoredMode, levelIndex) {
  if (!isAuthoredMode) return 50;
  return getWinRewardCoins(getAuthoredLevelDifficulty(levelIndex));
}

export function applyAuthoredVictory({
  saveData,
  levelIndex,
  extraSlotsBought = 0,
  retriesUsed = 0,
  isAuthoredMode = true,
  levels = getAllLevels(),
}) {
  const starsEarned = calculateLevelStars({ extraSlotsBought, retriesUsed });
  const rewardCoins = computeVictoryRewardCoins(isAuthoredMode, levelIndex);
  const result = completeLevel(
    saveData,
    levelIndex,
    { stars: starsEarned, rewardCoins },
    levels,
  );
  const persisted = saveState(result.saveData, levels);
  return {
    saveData: persisted,
    result: { ...result, saveData: persisted },
    rewardCoins,
    starsEarned,
  };
}

export function applyAuthoredHeartRefill({
  saveData,
  isAuthoredMode = true,
  levels = getAllLevels(),
}) {
  const cost = getAuthoredHeartFullCost(isAuthoredMode);
  const res = refillHeartsWithCoins(saveData, { amount: MAX_HEARTS, cost });
  if (!res.success) {
    return { success: false, saveData, cost };
  }
  const persisted = saveState(res.saveData, levels);
  return { success: true, saveData: persisted, cost };
}

export function checkAuthoredBoosterGate({ boosterKey, campaignLevelNumber = 1 }) {
  const cfg = AUTHORED_RUNTIME_CONFIG.boosters[boosterKey];
  if (!cfg) {
    return { allowed: false, reason: 'unknown', unlockLevel: 0, coinCost: 0 };
  }
  const unlockLevel = cfg.unlockLevel.value;
  const coinCost = cfg.coinCost.value;
  if (campaignLevelNumber < unlockLevel) {
    return { allowed: false, reason: 'locked', unlockLevel, coinCost };
  }
  if (!cfg.enabled.value) {
    return { allowed: false, reason: 'gated', unlockLevel, coinCost };
  }
  return { allowed: true, reason: null, unlockLevel, coinCost };
}

export function applyAuthoredClearBooster({
  sim,
  saveData,
  seatIndex,
  campaignLevelNumber = 1,
  levels = getAllLevels(),
  coinCostOverride = null,
}) {
  if (!sim || sim.state !== 'playing') {
    return { success: false, reason: 'not_playing', saveData };
  }
  const gate = checkAuthoredBoosterGate({ boosterKey: 'clear', campaignLevelNumber });
  if (!gate.allowed) {
    return { success: false, reason: gate.reason, unlockLevel: gate.unlockLevel, saveData };
  }

  const currentStock = Math.max(0, Math.floor(saveData?.boosters?.clear ?? 0));
  const hadStock = currentStock > 0;
  const unitCost = Number.isFinite(coinCostOverride) && coinCostOverride >= 0 ? coinCostOverride : gate.coinCost;
  const cost = hadStock ? 0 : unitCost;

  if (!hadStock && (saveData?.coins ?? 0) < cost) {
    return { success: false, reason: 'insufficient_coins', needed: cost - (saveData?.coins ?? 0), saveData };
  }

  if (!Number.isInteger(seatIndex) || seatIndex < 0 || seatIndex >= sim.belt.length) {
    return { success: false, reason: 'invalid_seat', saveData };
  }
  const seat = sim.belt[seatIndex];
  if (!seat || !seat.bucket) {
    return { success: false, reason: 'empty_seat', saveData };
  }

  const beforeRemaining = sim.remainingGrains;
  const beforeFilled = seat.filled;
  const prevSimStock = sim.clearStock;
  sim.clearStock = hadStock ? currentStock : 1;

  const applied = sim.applyClearBooster(seatIndex);
  const hadEffect =
    applied === true &&
    (sim.belt[seatIndex] === null ||
      sim.remainingGrains < beforeRemaining ||
      seat.filled > beforeFilled);

  if (!hadEffect) {
    sim.clearStock = prevSimStock;
    return { success: false, reason: 'ineffective', saveData };
  }

  const nextBoosters = {
    ...(saveData.boosters || {}),
    clear: hadStock ? Math.max(0, currentStock - 1) : 0,
  };
  const nextSave = {
    ...saveData,
    coins: hadStock ? saveData.coins : saveData.coins - cost,
    boosters: nextBoosters,
  };
  sim.clearStock = nextBoosters.clear;
  const persisted = saveState(nextSave, levels);
  return {
    success: true,
    usedStock: hadStock,
    cost,
    saveData: persisted,
  };
}

export function applyAuthoredAddSlotBooster({
  sim,
  saveData,
  campaignLevelNumber = 1,
  levels = getAllLevels(),
}) {
  if (!sim || sim.state !== 'playing') {
    return { success: false, reason: 'not_playing', saveData };
  }
  const gate = checkAuthoredBoosterGate({ boosterKey: 'addSlot', campaignLevelNumber });
  if (!gate.allowed) {
    return { success: false, reason: gate.reason, unlockLevel: gate.unlockLevel, saveData };
  }

  // Seven-slot maximum is Inferred (AUTHORED_RUNTIME_CONFIG.maxConveyorSlotCount).
  const maxSlots = AUTHORED_RUNTIME_CONFIG.maxConveyorSlotCount.value;
  if (sim.beltCapacity >= maxSlots) {
    return { success: false, reason: 'max_slots', maxSlots, saveData };
  }

  const cost = gate.coinCost;
  if ((saveData?.coins ?? 0) < cost) {
    return { success: false, reason: 'insufficient_coins', needed: cost - (saveData?.coins ?? 0), saveData };
  }

  const prevCapacity = sim.beltCapacity;
  const applied = sim.applyAddSlotBooster();
  if (applied !== true || sim.beltCapacity <= prevCapacity) {
    return { success: false, reason: 'sim_rejected', saveData };
  }

  const persisted = saveState(
    {
      ...saveData,
      coins: saveData.coins - cost,
    },
    levels,
  );
  return {
    success: true,
    cost,
    beltCapacity: sim.beltCapacity,
    saveData: persisted,
  };
}

export function applyAuthoredRevive({
  sim,
  saveData,
  levels = getAllLevels(),
}) {
  const prevPaid = Math.max(0, Math.floor(sim?.paidRevivesUsed ?? 0));
  const cost = getReviveCost(prevPaid);

  if (!sim || sim.state !== 'lost') {
    return { success: false, reason: 'not_lost', cost, paidRevivesUsed: prevPaid, saveData };
  }
  if ((saveData?.coins ?? 0) < cost) {
    return {
      success: false,
      reason: 'insufficient_coins',
      needed: cost - (saveData?.coins ?? 0),
      cost,
      paidRevivesUsed: prevPaid,
      saveData,
    };
  }

  const applied = sim.applyClearRevive();
  if (applied !== true) {
    return {
      success: false,
      reason: 'sim_rejected',
      cost,
      paidRevivesUsed: sim.paidRevivesUsed ?? prevPaid,
      saveData,
    };
  }

  const persisted = saveState(
    {
      ...saveData,
      coins: saveData.coins - cost,
    },
    levels,
  );
  return {
    success: true,
    cost,
    paidRevivesUsed: sim.paidRevivesUsed ?? prevPaid + 1,
    saveData: persisted,
  };
}

export function applyAuthoredLossDecline({
  saveData,
  now = Date.now(),
  intervalMs = AUTHORED_RUNTIME_CONFIG.hearts.regenIntervalMs.value,
  levels = getAllLevels(),
}) {
  const nextSave = consumeHeart(saveData, now, intervalMs);
  return saveState(nextSave, levels);
}

export function applyAuthoredRestartConfirm({
  saveData,
  isAuthoredMode = true,
  now = Date.now(),
  intervalMs = getAuthoredHeartIntervalMs(isAuthoredMode),
  levels = getAllLevels(),
}) {
  if (!isAuthoredMode) return saveData;
  const nextSave = consumeHeart(saveData, now, intervalMs);
  return saveState(nextSave, levels);
}
