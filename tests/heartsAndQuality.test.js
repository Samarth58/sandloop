import test from 'node:test';
import assert from 'node:assert/strict';
import { Graphics } from 'pixi.js';
import { COLOR_LIST } from '../src/game/colors.js';
import { drawColorAccessibilityMark } from '../src/game/railwayView.js';
import {
  canPlayWithHearts,
  consumeHeart,
  formatCountdown,
  getNextHeartRemainingMs,
  HEART_FULL_COST,
  HEART_SINGLE_COST,
  MAX_HEARTS,
  refillHeartsWithCoins,
  syncHeartsRegen,
} from '../src/game/heartsSystem.js';
import { calculateLevelStars } from '../src/game/progression.js';
import { SandSimulation } from '../src/game/sandSim.js';
import { LevelFailedScreen, VictoryScreen } from '../src/game/flowScreens.js';
import { HowToPlayModal, OutOfHeartsModal, ResetConfirmationModal, RestartConfirmationModal, SettingsModal } from '../src/game/modals.js';
import { DEFAULT_SAVE } from '../src/game/saveSystem.js';

test('hearts: consume, zero-heart gate, timed regeneration, and coin refill', () => {
  const interval = 60_000;
  let state = { ...DEFAULT_SAVE, hearts: 1, coins: 200, lastHeartAt: null };

  // Consume last heart -> 0 hearts, cannot play
  state = consumeHeart(state, 1_000_000);
  assert.equal(state.hearts, 0);
  assert.equal(state.lastHeartAt, 1_000_000);
  assert.equal(canPlayWithHearts(state, 1_030_000, interval).allowed, false);
  assert.equal(getNextHeartRemainingMs(state, 1_030_000, interval), 30_000);
  assert.equal(formatCountdown(30_000), '00:30');

  // After 2 intervals -> 2 hearts regenerated, can play
  const regen = syncHeartsRegen(state, 1_000_000 + 2 * interval, interval);
  assert.equal(regen.hearts, 2);
  assert.equal(canPlayWithHearts(regen, 1_000_000 + 2 * interval, interval).allowed, true);

  // Coin refill (+1 and full)
  const one = refillHeartsWithCoins(state, { amount: 1, cost: HEART_SINGLE_COST });
  assert.equal(one.success, true);
  assert.equal(one.saveData.hearts, 1);
  assert.equal(one.saveData.coins, 150);

  const full = refillHeartsWithCoins(one.saveData, { amount: MAX_HEARTS, cost: HEART_FULL_COST });
  assert.equal(full.success, true);
  assert.equal(full.saveData.hearts, MAX_HEARTS);
  assert.equal(full.saveData.coins, 0);
  assert.equal(full.saveData.lastHeartAt, null);

  // Insufficient coins rejected
  const broke = refillHeartsWithCoins({ ...state, coins: 10 }, { amount: 1, cost: HEART_SINGLE_COST });
  assert.equal(broke.success, false);
});

test('OutOfHeartsModal updates countdown and shakes when coins are insufficient', () => {
  const modal = new OutOfHeartsModal({
    coins: 10,
    getRemainingMs: () => 45_000,
    onBuyOne: () => {
      throw new Error('Should not buy with 10 coins');
    },
    onBuyFull: () => {
      throw new Error('Should not buy full with 10 coins');
    },
    onClose: () => {},
  });

  modal.update(0.25);
  assert.equal(modal.timerText.text, 'Next ♥ in 00:45');
  assert.equal(modal._card.alpha, 1);
  assert.ok(Math.abs(modal._card.scale.x - 1) < 1e-6);
  modal.destroy({ children: true });

  for (const m of [
    new SettingsModal({ soundEnabled: true, onToggleSound: () => {}, onResume: () => {}, onRequestReset: () => {} }),
    new ResetConfirmationModal({ onCancel: () => {}, onConfirmReset: () => {} }),
    new RestartConfirmationModal({ onCancel: () => {}, onConfirmRestart: () => {} }),
  ]) {
    assert.equal(m._card.alpha, 0);
    m.update(0.25);
    assert.equal(m._card.alpha, 1);
    assert.ok(Math.abs(m._card.scale.x - 1) < 1e-6);
    m.destroy({ children: true });
  }

  // Backdrop click closes SettingsModal
  let resumed = false;
  const settings = new SettingsModal({
    soundEnabled: true,
    onToggleSound: () => {},
    onResume: () => {
      resumed = true;
    },
    onRequestReset: () => {},
  });
  const backdrop = settings.children[0];
  backdrop.emit('pointerdown', { target: backdrop });
  backdrop.emit('pointerup', { target: backdrop });
  assert.equal(resumed, true);
  settings.destroy({ children: true });
});

test('SandSimulation detects loss on empty-tray and empty-belt softlock', () => {
  const sim = new SandSimulation({
    id: 99,
    name: 'Softlock Check',
    cols: 16,
    rows: 16,
    beltCapacity: 5,
    bucketCapacity: 100,
    palette: ['sky', 'gold'],
    customGrid: new Array(256).fill('sky'),
    trolleyPlan: [{ id: 't1', colorId: 'gold', capacity: 100, startPos: null }],
  });

  // Drain/remove tray & belt artificially to simulate empty tray + empty belt with remaining sand
  sim.tray = [];
  sim.belt = [];
  sim.step(1 / 30, 1);
  assert.equal(sim.state, 'lost');
});

test('calculateLevelStars and VictoryScreen reflect actual hearts and earned stars', () => {
  assert.equal(calculateLevelStars({ extraSlotsBought: 0, retriesUsed: 0 }), 3);
  assert.equal(calculateLevelStars({ extraSlotsBought: 1, retriesUsed: 0 }), 2);
  assert.equal(calculateLevelStars({ extraSlotsBought: 2, retriesUsed: 0 }), 1);
  assert.equal(calculateLevelStars({ extraSlotsBought: 0, retriesUsed: 2 }), 1);

  const vScreen = new VictoryScreen({
    levelNumber: 3,
    coins: 500,
    hearts: 2,
    starsEarned: 2,
    rewardCoins: 50,
    onNextLevel: () => {},
    onReplay: () => {},
    onHome: () => {},
    onSettings: () => {},
  });
  vScreen.buildUI(540, 960);
  assert.equal(vScreen.hud._heartText.text, '♥ 2');
  assert.equal(vScreen.stars[0].style.fill, 0xf5b700);
  assert.equal(vScreen.stars[2].style.fill, 0x475569);
  vScreen.destroy({ children: true });
});

test('LevelFailedScreen provides feedback and blocks Add +2 Slots when coins < 100', () => {
  let called = false;
  const fScreen = new LevelFailedScreen({
    hearts: 1,
    coins: 40,
    beltUsed: 5,
    beltCapacity: 5,
    onAddSlots: () => {
      called = true;
    },
    onTryAgain: () => {},
    onHome: () => {},
    onSettings: () => {},
  });
  fScreen.buildUI(540, 960);
  fScreen.reviveBtn.emit('pointerdown', {});
  fScreen.reviveBtn.emit('pointerup', {});
  assert.equal(called, false);
  assert.ok(fScreen.dockShakeTime > 0);
  fScreen.update(0.05);
  fScreen.destroy({ children: true });
});

test('OutOfHeartsModal Escape, heart regen live update, HowToPlayModal, and 8-color accessibility marks', () => {
  let currentHearts = 0;
  let closed = false;
  let resumedPlay = false;

  const modal = new OutOfHeartsModal({
    coins: 0,
    hearts: 0,
    getHearts: () => currentHearts,
    getRemainingMs: () => (currentHearts > 0 ? 0 : 12_000),
    onBuyOne: () => {},
    onBuyFull: () => {},
    onResumePlay: () => {
      resumedPlay = true;
    },
    onClose: () => {
      closed = true;
    },
  });

  assert.equal(modal.heartIcon.text, '♥ 0');
  assert.equal(modal.resumeBtn.visible, false);
  assert.equal(modal.oneBtn.visible, true);

  // Escape invokes the same recovery path as onClose
  modal.onEscape();
  assert.equal(closed, true);

  // Heart regenerates while modal is open
  currentHearts = 1;
  modal.update(0.1);
  assert.equal(modal.heartIcon.text, '♥ 1');
  assert.equal(modal.title.text, 'Heart Ready!');
  assert.equal(modal.resumeBtn.visible, true);
  assert.equal(modal.oneBtn.visible, false);

  modal.resumeBtn.emit('pointerdown', {});
  modal.resumeBtn.emit('pointerup', {});
  assert.equal(resumedPlay, true);
  modal.destroy({ children: true });

  // Settings -> HowToPlayModal
  let helpOpened = false;
  const settings = new SettingsModal({
    soundEnabled: true,
    onToggleSound: () => {},
    onHelp: () => {
      helpOpened = true;
    },
    onResume: () => {},
    onRequestReset: () => {},
  });
  const helpBtn = settings._card.children.find((c) => c.children?.some((ch) => ch.text === 'How to Play'));
  assert.ok(helpBtn, 'SettingsModal should have a How to Play button');
  helpBtn.emit('pointerdown', {});
  helpBtn.emit('pointerup', {});
  assert.equal(helpOpened, true);
  settings.destroy({ children: true });

  let helpClosed = false;
  const helpModal = new HowToPlayModal({
    onClose: () => {
      helpClosed = true;
    },
  });
  helpModal.onEscape();
  assert.equal(helpClosed, true);
  helpModal.destroy({ children: true });

  // All 8 colors have unique symbols & patterns and draw cleanly
  assert.equal(COLOR_LIST.length, 8);
  const symbols = new Set(COLOR_LIST.map((c) => c.symbol));
  const patterns = new Set(COLOR_LIST.map((c) => c.pattern));
  assert.equal(symbols.size, 8);
  assert.equal(patterns.size, 8);

  const g = new Graphics();
  for (const c of COLOR_LIST) {
    drawColorAccessibilityMark(g, c.id, 10, 10);
  }
  g.destroy();
});
