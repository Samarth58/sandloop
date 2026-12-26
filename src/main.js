import { Assets, Application, Container, FillGradient, Graphics, Rectangle, Sprite, Text, TextStyle, Texture } from 'pixi.js';
import { DS_COLORS, DS_FONTS } from './game/designSystem.js';
import { COLORS } from './game/colors.js';
import { createBevelButton, LevelFailedScreen, LoadingScreen, OutOfSlotModal, VictoryScreen } from './game/flowScreens.js';
import {
  canPlayWithHearts,
  getNextHeartRemainingMs,
  HEART_SINGLE_COST,
  syncHeartsRegen,
} from './game/heartsSystem.js';
import {
  AUTHORED_BLOCKER_TOAST,
  AUTHORED_RUNTIME_CONFIG,
  GAME_MODES,
  getReviveCost,
  resolveGameMode,
} from './game/runtimeConfig.js';
import {
  getAuthoredLevelByIndex0,
  getAuthoredLevelDescriptors,
  initAuthoredCampaign,
} from './game/authoredCampaign.js';
import { AuthoredSandSimulation } from './game/authoredSandSim.js';
import { createArrangedAuthoredSimulation } from './game/trayArranger.js';
import {
  applyAuthoredAddSlotBooster,
  applyAuthoredClearBooster,
  applyAuthoredHeartRefill,
  applyAuthoredLossDecline,
  applyAuthoredRestartConfirm,
  applyAuthoredRevive,
  applyAuthoredVictory,
  checkAuthoredBoosterGate,
  getAuthoredHeartFullCost,
  getAuthoredHeartIntervalMs,
} from './game/authoredEconomy.js';
import { createTerminalStateController } from './game/terminalState.js';
import { getAllLevels, getRegisteredLevel, loadCustomLevels, setActiveLevels } from './game/levelRegistry.js';
import { HowToPlayModal, OutOfHeartsModal, ResetConfirmationModal, RestartConfirmationModal, SettingsModal } from './game/modals.js';
import { selectLevel } from './game/progression.js';
import { LevelProgressionMapScreen } from './game/progressionScreens.js';
import { SandSimulation } from './game/sandSim.js';
import { loadSave, resetProgressState, saveState } from './game/saveSystem.js';
import { sfx } from './game/sfx.js';
import { createSoundFx } from './game/soundFx.js';
import {
  HollowFloorTrolleyView,
  RailwayTrackView,
  TrackTrolleyCartView,
} from './game/railwayView.js';

const LOGICAL_W = 540;
const LOGICAL_H = 960;

async function boot() {
  // M2 mode selection: normal path = authored Control-20261117 campaign.
  // Legacy procedural levels only via explicit ?mode=legacy-dev (or the
  // sandloop_mode storage flag). No silent fallback: if authored data
  // cannot load, boot fails loudly instead of generating levels.
  const gameMode = resolveGameMode();
  const isAuthoredMode = gameMode === GAME_MODES.AUTHORED;
  const isStudioPreview =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('studioPreview') === '1';
  const isDebugMode =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('debug') === '1';
  if (isAuthoredMode) {
    try {
      const campaignModule = await import('./data/original/control-20261117.json');
      initAuthoredCampaign(campaignModule.default || campaignModule);
      setActiveLevels([...getAuthoredLevelDescriptors(), ...loadCustomLevels()]);
    } catch (err) {
      console.error('[SandLoop] Failed to load authored campaign; refusing procedural fallback.', err);
      document.body.innerHTML = '<pre style="font-family:monospace;padding:24px;color:#7f1d1d">Authored campaign (Control-20261117) failed to load. See console. No procedural fallback was used.</pre>';
      throw err;
    }
  }
  if (typeof document !== 'undefined' && document.fonts) {
    try {
      const fontLoads = [
        document.fonts.load('400 24px Boogaloo'),
        document.fonts.load('400 16px Capriola'),
        document.fonts.load('800 16px "Source Code Pro"'),
      ];
      await Promise.race([
        Promise.allSettled(fontLoads).then(() => document.fonts.ready),
        new Promise((resolve) => setTimeout(resolve, 800)),
      ]);
    } catch {
      // Fallback to system fonts if external font loading is unavailable
    }
  }
  const app = new Application();
  await app.init({
    background: '#8ec5fc',
    resizeTo: window,
    antialias: true,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
    autoDensity: true,
  });
  document.body.appendChild(app.canvas);
  Object.assign(window, { app });

  const screenBgGrad = new FillGradient({
    type: 'linear',
    start: { x: 0, y: 0 },
    end: { x: 0, y: 1 },
    colorStops: [
      { offset: 0, color: DS_COLORS.skyTop },
      { offset: 0.56, color: DS_COLORS.skyBottom },
      { offset: 0.57, color: DS_COLORS.lowerTable },
      { offset: 1, color: DS_COLORS.lowerTable },
    ],
  });
  const screenBg = new Graphics();
  const root = new Container();
  app.stage.addChild(screenBg, root);

  function fitStage() {
    const sw = app.screen.width;
    const sh = app.screen.height;
    screenBg.clear().rect(0, 0, sw, sh).fill(screenBgGrad);
    const scale = Math.min(sw / LOGICAL_W, sh / LOGICAL_H);
    root.scale.set(scale);
    root.position.set((sw - LOGICAL_W * scale) / 2, (sh - LOGICAL_H * scale) / 2);
  }
  app.renderer.on('resize', fitStage);
  window.addEventListener('resize', () => requestAnimationFrame(fitStage));
  fitStage();

  // Split gameplay backdrop: sky-blue upper zone + slate-periwinkle lower bucket table
  const bg = new Graphics();
  bg.rect(0, 0, LOGICAL_W, 544).fill(
    new FillGradient({
      type: 'linear',
      start: { x: 0, y: 0 },
      end: { x: 0, y: 1 },
      colorStops: [
        { offset: 0, color: DS_COLORS.skyTop },
        { offset: 1, color: DS_COLORS.skyBottom },
      ],
    }),
  );
  bg.rect(0, 620, LOGICAL_W, LOGICAL_H - 620).fill(DS_COLORS.lowerTable);
  root.addChild(bg);

  const upperArena = new Container();
  const effects = new Container();
  const lowerFloor = new Container();
  const flowLayer = new Container();
  const modalLayer = new Container();
  root.addChild(upperArena, lowerFloor, effects, flowLayer, modalLayer);

  const heartIntervalMs = getAuthoredHeartIntervalMs(isAuthoredMode);
  const heartFullCost = getAuthoredHeartFullCost(isAuthoredMode);
  const BOOSTER_FREE_LIMIT = 1;
  const BOOSTER_COIN_COST = 200;
  let saveData = syncHeartsRegen(loadSave(), Date.now(), heartIntervalMs);
  if (saveData.boosters) {
    saveData = {
      ...saveData,
      boosters: {
        clear: Math.min(BOOSTER_FREE_LIMIT, saveData.boosters.clear ?? BOOSTER_FREE_LIMIT),
        magnet: Math.min(BOOSTER_FREE_LIMIT, saveData.boosters.magnet ?? BOOSTER_FREE_LIMIT),
        shuffle: Math.min(BOOSTER_FREE_LIMIT, saveData.boosters.shuffle ?? BOOSTER_FREE_LIMIT),
      },
    };
  }
  const maxUnlockedIdx = getAllLevels().length - 1;
  if ((saveData.highestUnlockedLevelIndex ?? 0) < maxUnlockedIdx) {
    saveData = { ...saveData, highestUnlockedLevelIndex: maxUnlockedIdx };
  }
  saveData = saveState(saveData);
  sfx.setEnabled(saveData.soundEnabled);
  const soundFx = createSoundFx();
  soundFx.setMuted(!saveData.soundEnabled);
  if (typeof window !== 'undefined') {
    window.addEventListener('pointerdown', () => soundFx.unlock(), { once: true });
  }
  let currentLevelIndex = saveData.currentLevelIndex;
  if (isAuthoredMode && typeof window !== 'undefined') {
    const customParam = new URLSearchParams(window.location.search).get('customLevel');
    if (customParam) {
      const targetId = Number(customParam);
      const customLevels = loadCustomLevels();
      const customIdx = customLevels.findIndex((l) => Number(l.id) === targetId);
      if (customIdx !== -1) {
        currentLevelIndex = getAuthoredLevelDescriptors().length + customIdx;
      }
    }
  }
  let activeFlowScreen = null;
  let activeModal = null;
  const terminalGuard = createTerminalStateController();

  function getAuthoredOrCustomLevelByIndex0(index) {
    const authoredCount = getAuthoredLevelDescriptors().length;
    if (index >= authoredCount) {
      const customLevels = loadCustomLevels();
      const custom = customLevels[index - authoredCount];
      if (custom) return custom;
    }
    return getAuthoredLevelByIndex0(index);
  }

  function createSimulation(level) {
    if (isAuthoredMode) {
      const instance = createArrangedAuthoredSimulation(level, {
        allowZeroSuctionDefault: true,
        maxCollectPerSeatPerStep: 3,
        proportionalDrain: true,
        liveCellularMode: true,
        flipY: !level?.isCustom,
      });
      instance.clearStock = saveData.boosters?.clear ?? BOOSTER_FREE_LIMIT;
      return instance;
    }
    return new SandSimulation(level);
  }

  let sim = createSimulation(
    isAuthoredMode ? getAuthoredOrCustomLevelByIndex0(currentLevelIndex) : getRegisteredLevel(currentLevelIndex),
  );
  let clearTargetMode = false;
  let magnetTargetMode = false;
  let extraSlotsBought = 0;
  let retriesUsed = 0;
  let sandDirty = true;
  let heartSyncAccum = 0;
  let slotShakeTime = 0;
  let slotConfirmTimer = 0;
  let toastTimer = 0;
  let onboardingCard = null;
  const cartViews = new Map();
  const particles = [];
  const freeParticles = [];
  const MAX_PARTICLES = 360;
  const departingTrolleys = [];
  const beltEntryAnims = new Map();
  const popExitAnims = [];
  let shakeTrauma = 0;
  let flowFadeElapsed = 1;
  let elapsedTime = 0;

  function spawnParticle(x, y, vx, vy, life, color, radius = 3, gravity = 0) {
    let gfx = freeParticles.pop();
    if (!gfx) {
      if (particles.length >= MAX_PARTICLES) return;
      gfx = new Graphics().roundRect(-1, -1, 2, 2, 0.45).fill(0xffffff);
      effects.addChild(gfx);
    }
    gfx.visible = true;
    gfx.tint = color;
    gfx.scale.set(radius);
    gfx.alpha = 1;
    gfx.position.set(x, y);
    particles.push({ gfx, vx, vy, life, maxLife: life, gravity });
  }

  // Top HUD with Stitch-styled circular white/blue 2.5D icons and crisp white pills
  const hud = new Container();
  const pillTextStyle = new TextStyle({ fontFamily: DS_FONTS.mono, fontSize: 13, fontWeight: '700', fill: '#1e293b' });

  const drawVectorIcon = (kind) => {
    const icon = new Graphics();
    const ink = DS_COLORS.primary;
    if (kind === 'settings') {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        icon.circle(Math.cos(a) * 6.5, Math.sin(a) * 6.5, 2.3).fill(ink);
      }
      icon.circle(0, 0, 5.5).fill(ink).circle(0, 0, 2.6).fill(0xffffff);
    } else if (kind === 'replay') {
      icon.arc(0, 0, 6.5, -Math.PI * 0.75, Math.PI * 0.75).stroke({ width: 2.4, color: ink });
      icon.poly([-6, -6, -1, -7, -5, -2]).fill(ink);
    } else if (kind === 'home') {
      icon.poly([0, -8, -8, -1, 8, -1]).fill(ink);
      icon.rect(-6, -1, 12, 8).fill(ink);
      icon.rect(-2, 2, 4, 5).fill(0xffffff);
    } else if (kind === 'help') {
      icon
        .arc(0, -3, 4.5, Math.PI * 0.9, Math.PI * 0.25)
        .lineTo(0, 2)
        .stroke({ width: 2.6, color: ink })
        .circle(0, 6.5, 1.6)
        .fill(ink);
    }
    return icon;
  };

  const makeCircleBtn = (x, y, iconKind, onTap) => {
    const c = new Container();
    c.position.set(x, y);
    c.eventMode = 'static';
    c.cursor = 'pointer';
    c.hitArea = new Rectangle(-4, -4, 44, 44);
    const bevel = new Graphics().circle(18, 20, 18).fill(DS_COLORS.tileBorder);
    const g = new Graphics().circle(18, 18, 18).fill(DS_COLORS.surfaceLowest).stroke({ width: 2, color: DS_COLORS.tileBorder });
    const icon = drawVectorIcon(iconKind);
    icon.position.set(18, 18);
    c.addChild(bevel, g, icon);

    let pressed = false;
    c.on('pointerdown', () => {
      pressed = true;
      g.y = 2;
      icon.y = 20;
    });
    c.on('pointerup', () => {
      g.y = 0;
      icon.y = 18;
      if (pressed) {
        pressed = false;
        onTap();
      }
    });
    c.on('pointerupoutside', () => {
      pressed = false;
      g.y = 0;
      icon.y = 18;
    });
    return c;
  };

  const heartsPill = new Graphics()
    .roundRect(334, 20, 88, 32, 16).fill(DS_COLORS.tileBorder)
    .roundRect(334, 18, 88, 32, 16).fill(DS_COLORS.surfaceLowest).stroke({ width: 2, color: DS_COLORS.tileBorder });
  const heartVector = new Graphics()
    .circle(349, 32, 4.2).fill(DS_COLORS.heartRed)
    .circle(356, 32, 4.2).fill(DS_COLORS.heartRed)
    .poly([345, 34, 360, 34, 352.5, 42]).fill(DS_COLORS.heartRed);
  const heartsText = new Text({ text: 'FULL', style: new TextStyle({ ...pillTextStyle, fill: '#1e293b', fontSize: 13 }) });
  heartsText.anchor.set(0.5);
  heartsText.position.set(388, 34);

  const coinsPill = new Graphics()
    .roundRect(428, 20, 96, 32, 16).fill(DS_COLORS.tileBorder)
    .roundRect(428, 18, 96, 32, 16).fill(DS_COLORS.surfaceLowest).stroke({ width: 2, color: DS_COLORS.tileBorder });
  const coinVector = new Graphics()
    .circle(445, 34, 7.5).fill(DS_COLORS.goldCoin).stroke({ width: 1.5, color: DS_COLORS.goldCoinDeep })
    .circle(443.5, 32, 2.2).fill(0xfef08a);
  const coinsText = new Text({ text: '1000', style: new TextStyle({ ...pillTextStyle, fill: '#1e293b', fontSize: 13 }) });
  coinsText.anchor.set(0.5);
  coinsText.position.set(486, 34);
  hud.addChild(heartsPill, heartVector, heartsText, coinsPill, coinVector, coinsText);

  // Enlarged Sand Board Frame (472 x 468) + Cached Offscreen Sand Canvas (452 x 448)
  const boardW = 472;
  const boardH = 468;
  const boardX = (LOGICAL_W - boardW) / 2;
  const boardY = 64;
  const pad = 10;
  const innerW = boardW - pad * 2;
  const innerH = boardH - pad * 2;
  const BELT_Y = 544;
  const BELT_CART_Y = 556;
  const BELT_PULSE_Y = 582;
  const BELT_CART_SCALE = 0.85;
  const TRAY_X = 24;
  const TRAY_Y = 634;

  const boardFrame = new Graphics();
  boardFrame
    .roundRect(boardX, boardY, boardW, boardH, 20)
    .fill(DS_COLORS.sandFrame)
    .stroke({ width: 4, color: DS_COLORS.conveyorRim });
  boardFrame
    .roundRect(boardX + 6, boardY + 6, boardW - 12, boardH - 12, 14)
    .stroke({ width: 2, color: DS_COLORS.tileBorder });

  const finaleGlowFrame = new Graphics()
    .roundRect(boardX - 3, boardY - 3, boardW + 6, boardH + 6, 22)
    .stroke({ width: 5, color: 0xfde047, alpha: 0.9 });
  finaleGlowFrame.visible = false;

  const sandCanvas = document.createElement('canvas');
  sandCanvas.width = innerW;
  sandCanvas.height = innerH;
  const sandCtx = sandCanvas.getContext('2d');
  const sandTexture = Texture.from(sandCanvas);
  sandTexture.source.scaleMode = 'nearest';
  const sandSprite = new Sprite(sandTexture);
  sandSprite.position.set(boardX + pad, boardY + pad);
  const sandMask = new Graphics().roundRect(boardX + pad, boardY + pad, innerW, innerH, 12).fill(0xffffff);
  sandSprite.mask = sandMask;
  const sandOffscreenCanvas = document.createElement('canvas');
  const sandOffscreenCtx = sandOffscreenCanvas.getContext('2d');
  const streamGfx = new Graphics();
  effects.addChild(streamGfx);
  const streamParticles = [];
  let sandImageData = null;
  let sandUint32 = null;
  let sandImgCols = 0;
  let sandImgRows = 0;

  const levelBadge = new Container();
  const levelPillBg = new Graphics()
    .roundRect(-60, -16, 120, 34, 17)
    .fill({ color: 0xffffff, alpha: 0.78 })
    .stroke({ width: 1.5, color: DS_COLORS.tileBorder });
  const levelText = new Text({
    text: 'Level 1',
    style: new TextStyle({
      fontFamily: DS_FONTS.display,
      fontSize: 23,
      fontWeight: '400',
      fill: DS_COLORS.onSurface,
      stroke: { color: 0xffffff, width: 2 },
    }),
  });
  levelText.anchor.set(0.5);
  levelText.position.set(-7, 0);
  const levelChevron = new Text({
    text: '▾',
    style: new TextStyle({
      fontFamily: DS_FONTS.body,
      fontSize: 13,
      fontWeight: '700',
      fill: DS_COLORS.primary,
    }),
  });
  levelChevron.anchor.set(0.5);
  levelChevron.position.set(42, 1);
  levelBadge.addChild(levelPillBg, levelText, levelChevron);
  levelBadge.position.set(258, 34);
  levelBadge.hitArea = new Rectangle(-62, -22, 124, 44);
  levelBadge.eventMode = 'static';
  levelBadge.cursor = 'pointer';
  levelBadge.on('pointertap', () => {
    if (!activeModal && !activeFlowScreen) openProgressionMap();
  });

  // Continuous 3D Conveyor Belt (full-bleed 540px wide) + Belt Mask
  const railway = new RailwayTrackView(LOGICAL_W);
  railway.position.set(0, BELT_Y);

  const trackMask = new Graphics().rect(28, BELT_Y - 18, LOGICAL_W - 56, 120).fill(0xffffff);
  const trackCartsLayer = new Container();
  trackCartsLayer.position.set(0, BELT_CART_Y);
  trackCartsLayer.mask = trackMask;

  // Stitch Slot Counter ("0/5") + Green "+" Button
  const SLOT_BOOST_COST = 75;
  const slotCounterPill = new Container();
  slotCounterPill.eventMode = 'static';
  slotCounterPill.cursor = 'pointer';
  const slotOuterBg = new Graphics()
    .roundRect(-62, -20, 124, 40, 14)
    .fill(DS_COLORS.surfaceLowest)
    .stroke({ width: 2, color: DS_COLORS.conveyorRim });
  const slotPillBg = new Graphics()
    .roundRect(-54, -14, 72, 28, 8)
    .fill(DS_COLORS.secondary);
  const slotPillText = new Text({
    text: '0/5',
    style: new TextStyle({ fontFamily: DS_FONTS.mono, fontSize: 16, fontWeight: '700', fill: 0xffffff }),
  });
  slotPillText.anchor.set(0.5);
  slotPillText.position.set(-18, 0);

  const slotAddBevel = new Graphics().roundRect(24, -13, 30, 28, 8).fill(DS_COLORS.actionGreenDeep);
  const slotAddFace = new Graphics().roundRect(24, -15, 30, 28, 8).fill(DS_COLORS.actionGreen);
  const slotAddText = new Text({
    text: '+',
    style: new TextStyle({ fontFamily: DS_FONTS.display, fontSize: 22, fontWeight: '400', fill: 0xffffff }),
  });
  slotAddText.anchor.set(0.5);
  slotAddText.position.set(39, -1);

  slotCounterPill.addChild(slotOuterBg, slotPillBg, slotPillText, slotAddBevel, slotAddFace, slotAddText);
  slotCounterPill.hitArea = new Rectangle(-68, -30, 146, 60);
  slotCounterPill.position.set(LOGICAL_W / 2, 612);

  // Floating non-blocking status toast (e.g. "Need 25 more coins!")
  const toastPill = new Container();
  toastPill.position.set(LOGICAL_W / 2, 576);
  toastPill.visible = false;
  const toastBg = new Graphics().roundRect(-124, -14, 248, 28, 14).fill(0x0f172a).stroke({ width: 1.5, color: 0xf87171 });
  const toastText = new Text({
    text: '',
    style: new TextStyle({ fontFamily: DS_FONTS.body, fontSize: 12, fontWeight: '700', fill: '#fef2f2' }),
  });
  toastText.anchor.set(0.5);
  toastPill.addChild(toastBg, toastText);

  // Authored-mode banner: only visible when ?debug=1 is present.
  const authoredBanner = new Container();
  authoredBanner.visible = isAuthoredMode && isDebugMode;
  const authoredBannerBg = new Graphics()
    .roundRect(-264, -11, 528, 22, 11)
    .fill({ color: 0x0f172a, alpha: 0.82 })
    .stroke({ width: 1, color: 0xf59e0b });
  const authoredBannerText = new Text({
    text: 'Authored level · belt slots, bucket capacity & collection: Unknown — preview only',
    style: new TextStyle({ fontFamily: 'system-ui, sans-serif', fontSize: 11, fontWeight: '700', fill: '#fde68a' }),
  });
  authoredBannerText.anchor.set(0.5);
  authoredBanner.addChild(authoredBannerBg, authoredBannerText);
  authoredBanner.position.set(LOGICAL_W / 2, 620);

  function showToast(msg) {
    toastText.text = msg;
    toastPill.visible = true;
    toastPill.alpha = 1;
    toastTimer = 2.0;
  }

  function getSimLevel() {
    return sim.level || sim.descriptor;
  }

  function getCampaignLevelNumber() {
    return getSimLevel()?.campaignIndex ?? currentLevelIndex + 1;
  }

  function getOccupiedBeltCount() {
    if (sim.isAuthored) {
      let count = 0;
      for (const seat of sim.belt) {
        if (seat && seat.bucket) count += 1;
      }
      return count;
    }
    return sim.belt.length;
  }

  function updateSlotPillLabel() {
    if (sim.isAuthored && sim.state === 'authored-preview') {
      slotPillText.text = '?/?';
      return;
    }
    slotPillText.text = `${getOccupiedBeltCount()}/${sim.beltCapacity}`;
    if (slotConfirmTimer > 0) {
      const cost = isAuthoredMode ? AUTHORED_RUNTIME_CONFIG.boosters.addSlot.coinCost.value : SLOT_BOOST_COST;
      showToast(`Tap + again for +1 slot (-${cost} coins)`);
    }
  }

  slotCounterPill.on('pointerdown', () => {
    if (sim.isAuthored) {
      if (sim.state !== 'playing') {
        showToast(AUTHORED_BLOCKER_TOAST);
        return;
      }
      if (activeFlowScreen || activeModal) return;
      const campaignLevelNumber = getCampaignLevelNumber();
      const gate = checkAuthoredBoosterGate({ boosterKey: 'addSlot', campaignLevelNumber });
      if (!gate.allowed) {
        slotConfirmTimer = 0;
        slotShakeTime = 0.25;
        showToast(`Unlocks at Level ${gate.unlockLevel}`);
        return;
      }
      const maxSlots = AUTHORED_RUNTIME_CONFIG.maxConveyorSlotCount.value;
      if (sim.beltCapacity >= maxSlots) {
        slotConfirmTimer = 0;
        slotShakeTime = 0.25;
        showToast(`Max ${maxSlots} conveyor slots (inferred)!`);
        return;
      }
      if (saveData.coins < gate.coinCost) {
        slotConfirmTimer = 0;
        slotShakeTime = 0.25;
        showToast(`Need ${gate.coinCost - saveData.coins} more coins!`);
        return;
      }
      if (slotConfirmTimer <= 0) {
        slotConfirmTimer = 2.5;
        updateSlotPillLabel();
        return;
      }
      slotConfirmTimer = 0;
      const res = applyAuthoredAddSlotBooster({ sim, saveData, campaignLevelNumber });
      if (!res.success) {
        slotShakeTime = 0.25;
        showToast('Add Slot failed — no coins charged.');
        return;
      }
      saveData = res.saveData;
      extraSlotsBought += 1;
      sfx.playClear();
      syncHud();
      updateSlotPillLabel();
      showToast('+1 conveyor slot added!');
      return;
    }
    if (sim.state !== 'playing' || activeFlowScreen || activeModal) return;
    if (sim.beltCapacity >= 8) {
      slotShakeTime = 0.25;
      showToast('Max 8 conveyor slots reached!');
      return;
    }
    if (saveData.coins < SLOT_BOOST_COST) {
      slotConfirmTimer = 0;
      slotShakeTime = 0.25;
      showToast(`Need ${SLOT_BOOST_COST - saveData.coins} more coins!`);
      return;
    }
    if (slotConfirmTimer <= 0) {
      slotConfirmTimer = 2.5;
      updateSlotPillLabel();
      return;
    }
    slotConfirmTimer = 0;
    saveData.coins -= SLOT_BOOST_COST;
    saveData = saveState(saveData);
    sim.beltCapacity += 1;
    extraSlotsBought += 1;
    sfx.playClear();
    syncHud();
    updateSlotPillLabel();
    showToast('+1 conveyor slot added!');
  });

  const clearBoardDim = new Graphics()
    .rect(0, 0, LOGICAL_W, BELT_CART_Y)
    .fill({ color: 0x0f172a, alpha: 0.52 });
  clearBoardDim.visible = false;

  upperArena.addChild(
    hud,
    finaleGlowFrame,
    boardFrame,
    sandMask,
    sandSprite,
    levelBadge,
    railway,
    trackMask,
    trackCartsLayer,
    slotCounterPill,
    authoredBanner,
    toastPill,
    clearBoardDim,
  );

  // Lower Bucket Tray: compact 5x4 grid below the conveyor belt
  const stagingGrid = new Container();
  stagingGrid.position.set(TRAY_X, TRAY_Y);
  lowerFloor.addChild(stagingGrid);

  const trayBucketViews = [];
  let keyboardSelectedCol = -1;
  let prevEligibleIds = new Set();
  let prevMysteryIds = new Set();
  const pendingTunnelSpawnsByCell = new Map();

  function authoredPaletteOverride(colorId) {
    const idx = Number(String(colorId).replace(/^c/, ''));
    const paletteRgb = getSimLevel()?.paletteRgb;
    const rgb = paletteRgb && paletteRgb[idx];
    if (!rgb) return null;
    return { light: rgb.light, mid: rgb.hex, dark: rgb.dark, stroke: rgb.stroke, accent: rgb.light };
  }

  // Authored booster bar (Clear, Magnet, Shuffle) positioned below stagingGrid.
  const boosterBar = new Container();
  boosterBar.position.set(52, 882);
  boosterBar.visible = isAuthoredMode;
  lowerFloor.addChild(boosterBar);

  const clearStagingDim = new Graphics()
    .rect(0, 620, LOGICAL_W, 275)
    .fill({ color: 0x0f172a, alpha: 0.52 });
  clearStagingDim.visible = false;
  lowerFloor.addChild(clearStagingDim);

  function drawBoosterIcon(kind) {
    const g = new Graphics();
    if (kind === 'clear') {
      // Glossy yellow bucket + curved green arrow
      g.poly([-12, -6, 12, -6, 9, 13, -9, 13])
        .fill(0xf5b700)
        .stroke({ width: 2, color: 0x78350f, join: 'round' });
      g.ellipse(0, -6, 12, 4)
        .fill(0xfef08a)
        .stroke({ width: 1.8, color: 0x78350f });
      g.moveTo(-14, -14).quadraticCurveTo(-2, -19, 3, -9)
        .stroke({ width: 3.5, color: 0x22c55e, cap: 'round' });
      g.poly([3, -5, -2, -10, 7, -12]).fill(0x22c55e);
    } else if (kind === 'magnet') {
      // Red & silver U-shaped magnet
      g.arc(0, -2, 11, 0, Math.PI, false)
        .stroke({ width: 6, color: 0xef4444, cap: 'butt' });
      g.rect(-14, -12, 6, 10).fill(0xef4444).stroke({ width: 1.5, color: 0x991b1b });
      g.rect(8, -12, 6, 10).fill(0xef4444).stroke({ width: 1.5, color: 0x991b1b });
      g.rect(-14, -15, 6, 4).fill(0xe2e8f0).stroke({ width: 1.2, color: 0x64748b });
      g.rect(8, -15, 6, 4).fill(0xe2e8f0).stroke({ width: 1.2, color: 0x64748b });
    } else if (kind === 'shuffle') {
      // Green & red circular swap arrows
      g.arc(0, 0, 11, Math.PI * 1.05, Math.PI * 1.9, false)
        .stroke({ width: 4, color: 0x22c55e, cap: 'round' });
      g.poly([12, -2, 6, -8, 14, -9]).fill(0x22c55e);
      g.arc(0, 0, 11, Math.PI * 0.05, Math.PI * 0.9, false)
        .stroke({ width: 4, color: 0xef4444, cap: 'round' });
      g.poly([-12, 2, -6, 8, -14, 9]).fill(0xef4444);
    }
    return g;
  }

  const boosterDefs = [
    { key: 'clear', label: 'Clear' },
    { key: 'magnet', label: 'Magnet' },
    { key: 'shuffle', label: 'Shuffle' },
  ];
  const boosterButtons = {};

  function createBoosterIconButton(def, onPress) {
    const btn = new Container();
    const bg = new Graphics()
      .circle(0, 2, 32)
      .fill({ color: 0x64748b, alpha: 0.45 })
      .circle(0, 0, 31)
      .fill(0xf8fafc)
      .stroke({ width: 3, color: 0x38bdf8 });
    const inner = new Graphics()
      .circle(0, 0, 26)
      .fill(0xe0f2fe);
    const icon = drawBoosterIcon(def.key);

    const badgeBg = new Graphics()
      .circle(19, 17, 11)
      .fill(0xef4444)
      .stroke({ width: 2, color: 0xffffff });
    const badgeText = new Text({
      text: '2',
      style: new TextStyle({ fontFamily: DS_FONTS.mono, fontSize: 11, fontWeight: '800', fill: 0xffffff }),
    });
    badgeText.anchor.set(0.5);
    badgeText.position.set(19, 17);

    const lockPill = new Graphics()
      .roundRect(-24, 15, 48, 16, 8)
      .fill(0x64748b)
      .stroke({ width: 1.5, color: 0xffffff });
    const lockText = new Text({
      text: '',
      style: new TextStyle({ fontFamily: DS_FONTS.mono, fontSize: 9.5, fontWeight: '800', fill: 0xffffff }),
    });
    lockText.anchor.set(0.5);
    lockText.position.set(0, 23);

    const coinPill = new Graphics()
      .roundRect(-24, 14, 48, 17, 8.5)
      .fill(DS_COLORS.goldCoin)
      .stroke({ width: 1.5, color: DS_COLORS.goldCoinDeep })
      .circle(-13, 22.5, 4.5)
      .fill(0xfef08a)
      .stroke({ width: 1, color: DS_COLORS.goldCoinDeep });
    const coinText = new Text({
      text: `${BOOSTER_COIN_COST}`,
      style: new TextStyle({ fontFamily: DS_FONTS.mono, fontSize: 10.5, fontWeight: '800', fill: 0x422006 }),
    });
    coinText.anchor.set(0.5);
    coinText.position.set(6, 22.5);
    coinPill.visible = false;
    coinText.visible = false;

    const compatLabel = new Text({
      text: def.label,
      style: new TextStyle({
        fontFamily: DS_FONTS.body,
        fontSize: 12,
        fontWeight: '700',
        fill: 0xffffff,
        stroke: { color: 0x0f172a, width: 3 },
      }),
    });
    compatLabel.anchor.set(0.5, 0);
    compatLabel.position.set(0, 32);
    compatLabel.visible = true;

    btn.addChild(bg, inner, icon, badgeBg, badgeText, lockPill, lockText, coinPill, coinText, compatLabel);
    btn._label = compatLabel;
    btn._badgeBg = badgeBg;
    btn._badgeText = badgeText;
    btn._lockPill = lockPill;
    btn._lockText = lockText;
    btn._coinPill = coinPill;
    btn._coinText = coinText;
    btn._bg = bg;
    btn.eventMode = 'static';
    btn.cursor = 'pointer';
    btn.on('pointerdown', () => {
      btn.scale.set(0.92);
      onPress();
    });
    btn.on('pointerup', () => btn.scale.set(1));
    btn.on('pointerupoutside', () => btn.scale.set(1));
    return btn;
  }

  // Clear prompt banner matching original v1.20.0 Clear activation overlay
  const clearPromptBanner = new Container();
  clearPromptBanner.position.set(54, 882);
  clearPromptBanner.visible = false;
  const clearBannerBg = new Graphics()
    .roundRect(0, 0, 432, 62, 16)
    .fill(0xf8fafc)
    .stroke({ width: 3, color: 0x38bdf8 });
  const clearBannerIcon = drawBoosterIcon('clear');
  clearBannerIcon.position.set(34, 32);
  const clearBannerTitle = new Text({
    text: 'CLEAR',
    style: new TextStyle({ fontFamily: DS_FONTS.display, fontSize: 16, fontWeight: '900', fill: 0x0f172a }),
  });
  clearBannerTitle.anchor.set(0.5, 0);
  clearBannerTitle.position.set(216, 8);
  const clearBannerSub = new Text({
    text: 'Instantly fill a bucket with the correct color',
    style: new TextStyle({ fontFamily: DS_FONTS.body, fontSize: 13, fontWeight: '700', fill: 0x334155 }),
  });
  clearBannerSub.anchor.set(0.5, 0);
  clearBannerSub.position.set(216, 30);
  const clearCloseBtn = new Container();
  clearCloseBtn.position.set(424, 4);
  const clearCloseBg = new Graphics()
    .circle(0, 0, 15)
    .fill(0xef4444)
    .stroke({ width: 2.5, color: 0xffffff });
  const clearCloseTxt = new Text({
    text: '✕',
    style: new TextStyle({ fontFamily: DS_FONTS.display, fontSize: 14, fontWeight: '900', fill: 0xffffff }),
  });
  clearCloseTxt.anchor.set(0.5);
  clearCloseBtn.addChild(clearCloseBg, clearCloseTxt);
  clearCloseBtn.eventMode = 'static';
  clearCloseBtn.cursor = 'pointer';
  clearCloseBtn.on('pointerdown', () => handleBoosterButtonPress('clear'));
  clearPromptBanner.addChild(clearBannerBg, clearBannerIcon, clearBannerTitle, clearBannerSub, clearCloseBtn);
  lowerFloor.addChild(clearPromptBanner);

  const magnetPromptBanner = new Container();
  magnetPromptBanner.position.set(54, 882);
  magnetPromptBanner.visible = false;
  const magnetBannerBg = new Graphics()
    .roundRect(0, 0, 432, 62, 16)
    .fill(0xf8fafc)
    .stroke({ width: 3, color: 0x38bdf8 });
  const magnetBannerIcon = drawBoosterIcon('magnet');
  magnetBannerIcon.position.set(34, 32);
  const magnetBannerTitle = new Text({
    text: 'MAGNET',
    style: new TextStyle({ fontFamily: DS_FONTS.display, fontSize: 16, fontWeight: '900', fill: 0x0f172a }),
  });
  magnetBannerTitle.anchor.set(0.5, 0);
  magnetBannerTitle.position.set(216, 8);
  const magnetBannerSub = new Text({
    text: 'Tap any bucket to pull it onto the belt',
    style: new TextStyle({ fontFamily: DS_FONTS.body, fontSize: 13, fontWeight: '700', fill: 0x334155 }),
  });
  magnetBannerSub.anchor.set(0.5, 0);
  magnetBannerSub.position.set(216, 30);
  const magnetCloseBtn = new Container();
  magnetCloseBtn.position.set(424, 4);
  const magnetCloseBg = new Graphics()
    .circle(0, 0, 15)
    .fill(0xef4444)
    .stroke({ width: 2.5, color: 0xffffff });
  const magnetCloseTxt = new Text({
    text: '✕',
    style: new TextStyle({ fontFamily: DS_FONTS.display, fontSize: 14, fontWeight: '900', fill: 0xffffff }),
  });
  magnetCloseTxt.anchor.set(0.5);
  magnetCloseBtn.addChild(magnetCloseBg, magnetCloseTxt);
  magnetCloseBtn.eventMode = 'static';
  magnetCloseBtn.cursor = 'pointer';
  magnetCloseBtn.on('pointerdown', () => handleBoosterButtonPress('magnet'));
  magnetPromptBanner.addChild(magnetBannerBg, magnetBannerIcon, magnetBannerTitle, magnetBannerSub, magnetCloseBtn);
  lowerFloor.addChild(magnetPromptBanner);

  const pulseRings = [];
  const iceParticles = [];
  const flyingKeyAnims = [];
  const pufferExitAnims = [];
  const linkedChainViews = [];
  const comboCallouts = [];
  const pendingVisualUnlockIds = new Set();
  let shuffleBounceTime = 0;
  let pendingShuffleFromByColor = null;
  let completionCombo = 0;
  let lastCompletionTime = -99;
  let pufferSprite = null;
  let pufferBaseY = 0;
  let _pufferBounceTimer = 0;
  let _pufferDropTimer = 0;

  function spawnComboCallout(cx, cy, combo) {
    const txt = new Text({
      text: `${combo}x!`,
      style: new TextStyle({
        fontFamily: DS_FONTS.display,
        fontSize: 22,
        fontWeight: '900',
        fill: 0xfde047,
        stroke: { color: 0x78350f, width: 4 },
        dropShadow: { color: 0x0f172a, blur: 4, distance: 1, alpha: 0.45 },
      }),
    });
    txt.anchor.set(0.5);
    txt.position.set(cx, cy);
    effects.addChild(txt);
    comboCallouts.push({ view: txt, startY: cy, elapsed: 0, duration: 0.65 });
  }

  function spawnMagnetPulse(cx, cy, color = 0x38bdf8) {
    const outer = new Graphics().circle(0, 0, 22).stroke({ width: 3, color });
    outer.position.set(cx, cy);
    effects.addChild(outer);
    pulseRings.push({ gfx: outer, elapsed: 0, duration: 0.38 });

    const inner = new Graphics().circle(0, 0, 14).stroke({ width: 2.4, color: 0xfde047 });
    inner.position.set(cx, cy);
    effects.addChild(inner);
    pulseRings.push({ gfx: inner, elapsed: 0, duration: 0.28 });
  }

  function spawnGoldLockBurst(cx, cy) {
    const ring = new Graphics().circle(0, 0, 16).stroke({ width: 3, color: 0xfde047 });
    ring.position.set(cx, cy);
    effects.addChild(ring);
    pulseRings.push({ gfx: ring, elapsed: 0, duration: 0.35 });

    const goldCols = [0xfde047, 0xf59e0b, 0xffffff, 0xfacc15];
    for (let i = 0; i < 16; i++) {
      const col = goldCols[i % goldCols.length];
      const spark = new Graphics()
        .poly([0, -4.5, 2, 0, 0, 4.5, -2, 0])
        .fill({ color: col, alpha: 0.95 });
      spark.position.set(cx + (Math.random() - 0.5) * 14, cy + (Math.random() - 0.5) * 14);
      spark.rotation = Math.random() * Math.PI * 2;
      effects.addChild(spark);
      const angle = (Math.PI * 2 * i) / 16 + (Math.random() - 0.5) * 0.35;
      const speed = 95 + Math.random() * 115;
      iceParticles.push({
        gfx: spark,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 45,
        vr: (Math.random() - 0.5) * 14,
        elapsed: 0,
        duration: 0.45,
      });
    }
  }

  function spawnLinkSnapSparks(cx, cy) {
    const cols = [0xe2e8f0, 0x94a3b8, 0xfde047];
    for (let i = 0; i < 7; i++) {
      const angle = (Math.PI * 2 * i) / 7 + (Math.random() - 0.5) * 0.4;
      const speed = 65 + Math.random() * 75;
      spawnParticle(
        cx,
        cy,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed - 35,
        0.28,
        cols[i % cols.length],
        2.4,
        280,
      );
    }
  }

  function launchPufferExitAnim(pf) {
    if (!pf || pf.destroyed) return;
    if (pf.parent) pf.parent.removeChild(pf);
    pf.eventMode = 'none';
    pf.position.set(TRAY_X + pf.x, TRAY_Y + pf.y);
    effects.addChild(pf);
    pufferExitAnims.push({ view: pf, elapsed: 0, duration: 0.38 });
    if (pufferSprite === pf) pufferSprite = null;
  }

  function drawLinkChain(chainGfx, ax, ay, bx, by) {
    chainGfx.clear();
    const dx = bx - ax;
    const dy = by - ay;
    const dist = Math.hypot(dx, dy);
    if (dist < 4) return;
    const angle = Math.atan2(dy, dx);
    const links = Math.max(4, Math.floor(dist / 9));

    chainGfx
      .moveTo(ax, ay + 2.5)
      .lineTo(bx, by + 2.5)
      .stroke({ width: 5, color: 0x0f172a, alpha: 0.28, cap: 'round' });

    for (let k = 1; k < links; k++) {
      const t = k / links;
      const lx = ax + dx * t;
      const ly = ay + dy * t;
      const perp = (k % 2 === 0) ? 0 : Math.PI / 2;
      const cos = Math.cos(angle + perp);
      const sin = Math.sin(angle + perp);
      const rx = k % 2 === 0 ? 5.2 : 3.2;
      const ry = k % 2 === 0 ? 3.0 : 4.2;
      chainGfx
        .ellipse(lx, ly, rx, ry)
        .fill(0x475569)
        .stroke({ width: 1.4, color: 0x1e293b })
        .ellipse(lx - cos * 0.6, ly - sin * 0.6 - 0.6, rx * 0.65, ry * 0.55)
        .stroke({ width: 1.2, color: 0xe2e8f0 });
    }
  }

  function spawnIceShatterBurst(cx, cy) {
    const shardColors = [0xbae6fd, 0xe0f2fe, 0xffffff, 0x7dd3fc];
    for (let i = 0; i < 12; i++) {
      const col = shardColors[i % shardColors.length];
      const w = 3 + Math.random() * 4;
      const h = 4 + Math.random() * 5;
      const shard = new Graphics()
        .poly([0, -h, w, -1, 1.5, h * 0.7, -w * 0.8, 1.5])
        .fill({ color: col, alpha: 0.78 })
        .stroke({ width: 0.8, color: 0xffffff, alpha: 0.85 });
      shard.position.set(cx + (Math.random() - 0.5) * 20, cy + (Math.random() - 0.5) * 16);
      shard.rotation = Math.random() * Math.PI * 2;
      effects.addChild(shard);
      const angle = (Math.PI * 2 * i) / 12 + (Math.random() - 0.5) * 0.45;
      const speed = 85 + Math.random() * 110;
      iceParticles.push({
        gfx: shard,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 55,
        vr: (Math.random() - 0.5) * 18,
        elapsed: 0,
        duration: 0.45,
      });
    }
  }

  function spawnMysterySparkleBurst(cx, cy) {
    const sparkleCols = [0xfde047, 0xfacc15, 0xffffff, 0xa5b4fc];
    for (let i = 0; i < 10; i++) {
      const col = sparkleCols[i % sparkleCols.length];
      const star = new Graphics()
        .poly([0, -5, 1.5, -1.5, 5, 0, 1.5, 1.5, 0, 5, -1.5, 1.5, -5, 0, -1.5, -1.5])
        .fill({ color: col, alpha: 0.95 });
      star.position.set(cx + (Math.random() - 0.5) * 16, cy + (Math.random() - 0.5) * 12);
      effects.addChild(star);
      const angle = (Math.PI * 2 * i) / 10 + (Math.random() - 0.5) * 0.3;
      const speed = 55 + Math.random() * 70;
      iceParticles.push({
        gfx: star,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 35,
        vr: (Math.random() - 0.5) * 10,
        elapsed: 0,
        duration: 0.42,
      });
    }
  }

  function spawnFlyingKeyToLock(startX, startY, lockObj) {
    const gCellW = innerW / Math.max(1, sim.cols || 32);
    const gCellH = innerH / Math.max(1, sim.rows || 32);
    const targetX = boardX + pad + (lockObj.x + lockObj.width / 2) * gCellW;
    const targetY = boardY + pad + (lockObj.y + lockObj.height / 2) * gCellH;

    const keyView = new Graphics();
    keyView
      .ellipse(4, 6, 11, 6.5)
      .fill({ color: 0x0f172a, alpha: 0.26 })
      .circle(0, 0, 11)
      .fill({ color: 0x854d0e, alpha: 0.9 })
      .stroke({ width: 2.2, color: 0xfde047 })
      .circle(-4, 0, 4.5)
      .stroke({ width: 2.4, color: 0xfde047 })
      .moveTo(0.5, 0)
      .lineTo(10, 0)
      .lineTo(10, 4.5)
      .moveTo(6, 0)
      .lineTo(6, 3.8)
      .stroke({ width: 2.4, color: 0xfde047, cap: 'round', join: 'round' });
    keyView.position.set(startX, startY);
    effects.addChild(keyView);

    pendingVisualUnlockIds.add(lockObj.id);
    flyingKeyAnims.push({
      view: keyView,
      startX,
      startY,
      targetX,
      targetY,
      lockObj,
      elapsed: 0,
      duration: 0.32,
    });
  }

  function handleBoosterButtonPress(key) {
    if (!isAuthoredMode || activeModal || activeFlowScreen) return;
    if (sim.state !== 'playing') {
      showToast(AUTHORED_BLOCKER_TOAST);
      return;
    }
    const campaignLevelNumber = getCampaignLevelNumber();
    const gate = checkAuthoredBoosterGate({ boosterKey: key, campaignLevelNumber });
    if (!gate.allowed) {
      if (gate.reason === 'locked') {
        showToast(`${key[0].toUpperCase() + key.slice(1)} unlocks at Level ${gate.unlockLevel}`);
        return;
      }
      if (key === 'magnet' || key === 'shuffle') {
        const stock = saveData.boosters?.[key] ?? 0;
        const coinCost = BOOSTER_COIN_COST;
        if (key === 'magnet') {
          if (magnetTargetMode) {
            magnetTargetMode = false;
            updateBoosterBar();
            showToast('Magnet cancelled.');
            return;
          }
          if (stock <= 0 && saveData.coins < coinCost) {
            showToast(`Need ${coinCost - saveData.coins} more coins!`);
            return;
          }
          if (getOccupiedBeltCount() >= sim.beltCapacity) {
            showToast('Conveyor full!');
            return;
          }
          clearTargetMode = false;
          magnetTargetMode = true;
          updateBoosterBar();
          showToast('Tap any bucket in the tray to pull it to the belt!');
          return;
        }
        if (key === 'shuffle' && typeof sim.applyShufflePowerUp === 'function') {
          if (stock <= 0 && saveData.coins < coinCost) {
            showToast(`Need ${coinCost - saveData.coins} more coins!`);
            return;
          }
          const prevByColor = new Map();
          for (const tv of trayBucketViews) {
            const cid = tv._colorId || tv.colorKey;
            if (!prevByColor.has(cid)) prevByColor.set(cid, []);
            prevByColor.get(cid).push({ x: tv.x, y: tv.y });
          }
          const res = sim.applyShufflePowerUp();
          if (res.success) {
            saveData = saveState({
              ...saveData,
              coins: stock > 0 ? saveData.coins : Math.max(0, saveData.coins - coinCost),
              boosters: stock > 0
                ? { ...saveData.boosters, shuffle: Math.max(0, stock - 1) }
                : saveData.boosters,
            });
            pendingShuffleFromByColor = prevByColor;
            shuffleBounceTime = 0.2;
            syncHud();
            renderStagingFloor(false);
            pendingShuffleFromByColor = null;
            updateBoosterBar();
            sfx.playTap();
            soundFx.triggerHaptic(8);
            showToast(stock > 0 ? 'Shuffled waiting buckets!' : `Shuffled waiting buckets! (-${coinCost} coins)`);
          } else {
            showToast('Need at least 2 waiting buckets to shuffle!');
          }
          return;
        }
      }
      showToast(`${key[0].toUpperCase() + key.slice(1)} unavailable (semantics unverified)`);
      return;
    }

    if (key === 'clear') {
      if (clearTargetMode) {
        clearTargetMode = false;
    magnetTargetMode = false;
        updateBoosterBar();
        showToast('Clear cancelled.');
        return;
      }
      const stock = saveData.boosters?.clear ?? 0;
      if (stock <= 0 && saveData.coins < BOOSTER_COIN_COST) {
        showToast(`Need ${BOOSTER_COIN_COST - saveData.coins} more coins!`);
        return;
      }
      if (getOccupiedBeltCount() <= 0) {
        showToast('No bucket on belt to clear!');
        return;
      }
      clearTargetMode = true;
      updateBoosterBar();
      showToast('Tap a belt bucket to clear, or tap X to cancel');
    }
  }

  boosterDefs.forEach((def, idx) => {
    const btn = createBoosterIconButton(def, () => handleBoosterButtonPress(def.key));
    btn.position.set(68 + idx * 150, 20);
    boosterBar.addChild(btn);
    boosterButtons[def.key] = btn;
  });

  function updateBoosterBar() {
    if (!isAuthoredMode) return;
    const campaignLevelNumber = getCampaignLevelNumber();
    const isPlaying = sim.state === 'playing';
    clearBoardDim.visible = Boolean(clearTargetMode && isPlaying);
    clearStagingDim.visible = Boolean(clearTargetMode && isPlaying);
    clearPromptBanner.visible = Boolean(clearTargetMode && isPlaying);
    magnetPromptBanner.visible = Boolean(magnetTargetMode && isPlaying);

    for (const def of boosterDefs) {
      const btn = boosterButtons[def.key];
      const gate = checkAuthoredBoosterGate({ boosterKey: def.key, campaignLevelNumber });
      const stock = saveData.boosters?.[def.key] ?? 0;
      if (!gate.allowed && gate.reason === 'locked') {
        btn._label.text = def.label;
        btn._badgeBg.visible = false;
        btn._badgeText.visible = false;
        btn._coinPill.visible = false;
        btn._coinText.visible = false;
        btn._lockPill.visible = true;
        btn._lockText.visible = true;
        btn._lockText.text = `Lv ${gate.unlockLevel}`;
        btn.alpha = 0.65;
      } else if (def.key === 'clear' && clearTargetMode) {
        btn._label.text = 'Cancel';
        btn._badgeBg.visible = true;
        btn._badgeText.visible = true;
        btn._badgeText.text = '✕';
        btn._coinPill.visible = false;
        btn._coinText.visible = false;
        btn._lockPill.visible = false;
        btn._lockText.visible = false;
        btn.alpha = 1;
      } else if (def.key === 'magnet' && magnetTargetMode) {
        btn._label.text = 'Cancel';
        btn._badgeBg.visible = true;
        btn._badgeText.visible = true;
        btn._badgeText.text = '✕';
        btn._coinPill.visible = false;
        btn._coinText.visible = false;
        btn._lockPill.visible = false;
        btn._lockText.visible = false;
        btn.alpha = 1;
      } else {
        const coinCost = BOOSTER_COIN_COST;
        btn._label.text = def.label;
        btn._badgeBg.visible = stock > 0;
        btn._badgeText.visible = stock > 0;
        btn._badgeText.text = `${stock}`;
        btn._coinPill.visible = stock <= 0;
        btn._coinText.visible = stock <= 0;
        btn._coinText.text = `${coinCost}`;
        btn._lockPill.visible = false;
        btn._lockText.visible = false;
        btn.alpha = isPlaying ? 1 : 0.72;
      }
    }
  }

  // Authored bucket board: render the actual authored grid dimensions
  // and cells (type/value/direction/flags preserved in sim.tray).
  function renderAuthoredBucketBoard(animateFlips = false) {
    linkedChainViews.length = 0;
    const board = getSimLevel().bucketBoard;
    const bw = board.width;
    const bh = board.height;
    const availW = 492;
    const availH = 224;
    const cellW = Math.min(84, Math.floor(availW / bw));
    const cellH = Math.min(52, Math.floor(availH / bh));
    const gap = 5;
    const totalW = bw * (cellW + gap) - gap;
    const originX = Math.max(0, (availW - totalW) / 2);
    const byIndex = new Map();
    sim.tray.forEach((b, trayIdx) => {
      if (b) byIndex.set(b.cellIndex, { bucket: b, trayIdx });
    });
    const eligibilityMap = typeof sim.getBucketEligibilityMap === 'function'
      ? sim.getBucketEligibilityMap()
      : {};
    const nextEligibleIds = new Set();
    const nextMysteryIds = new Set();
    const linkedCellCenters = new Map();
    let anyMysteryRevealed = false;

    for (let i = 0; i < board.cells.length; i++) {
      const cx = originX + (i % bw) * (cellW + gap);
      const cy = Math.floor(i / bw) * (cellH + gap);
      const entry = byIndex.get(i);
      const bucket = entry ? entry.bucket : null;
      const isTunnel = !bucket && (board.cells[i]?.type === 'tunnel' || board.cells[i]?.type === 3);
      if (isTunnel) {
        const tData = (sim.tunnels || []).find((t) => t.cellIndex === i) || board.cells[i];
        const dir = tData?.dir || 'down';
        const qCount = Array.isArray(tData?.queue) ? tData.queue.length : 0;
        const pipe = new Container();
        pipe.position.set(cx, cy);

        const body = new Graphics()
          .roundRect(0, 0, cellW, cellH, 10)
          .fill(0x1e293b)
          .stroke({ width: 2, color: 0x64748b })
          .roundRect(3, 3, cellW - 6, cellH - 8, 8)
          .fill(0x334155)
          .stroke({ width: 1.5, color: 0x94a3b8 });
        // Recessed dark tunnel mouth + beveled rim oriented toward dir
        const mouthW = dir === 'left' || dir === 'right' ? Math.round(cellW * 0.46) : Math.round(cellW * 0.64);
        const mouthH = dir === 'left' || dir === 'right' ? Math.round(cellH * 0.62) : Math.round(cellH * 0.46);
        const mx = dir === 'left' ? 4 : dir === 'right' ? cellW - mouthW - 4 : Math.round((cellW - mouthW) / 2);
        const my = dir === 'up' ? 4 : dir === 'down' ? cellH - mouthH - 4 : Math.round((cellH - mouthH) / 2);
        body
          .roundRect(mx - 2, my - 2, mouthW + 4, mouthH + 4, 7)
          .fill(0x64748b)
          .roundRect(mx, my, mouthW, mouthH, 6)
          .fill(0x020617)
          .stroke({ width: 1.5, color: 0x0f172a });

        // Directional chevron
        const chevX = cellW / 2;
        const chevY = cellH / 2;
        const chev = new Graphics();
        const pts = dir === 'down'
          ? [chevX - 7, chevY - 3, chevX, chevY + 5, chevX + 7, chevY - 3]
          : dir === 'up'
            ? [chevX - 7, chevY + 3, chevX, chevY - 5, chevX + 7, chevY + 3]
            : dir === 'right'
              ? [chevX - 3, chevY - 7, chevX + 5, chevY, chevX - 3, chevY + 7]
              : [chevX + 3, chevY - 7, chevX - 5, chevY, chevX + 3, chevY + 7];
        chev.moveTo(pts[0], pts[1]).lineTo(pts[2], pts[3]).lineTo(pts[4], pts[5])
          .stroke({ width: 2.8, color: 0x38bdf8, cap: 'round', join: 'round' });

        // Count badge
        const badge = new Graphics()
          .circle(cellW - 11, 11, 9.5)
          .fill(qCount > 0 ? 0xf59e0b : 0x475569)
          .stroke({ width: 1.5, color: 0xffffff });
        const countTxt = new Text({
          text: String(qCount),
          style: new TextStyle({ fontFamily: DS_FONTS.mono, fontSize: 11, fontWeight: '800', fill: 0xffffff }),
        });
        countTxt.anchor.set(0.5);
        countTxt.position.set(cellW - 11, 11);

        pipe.addChild(body, chev, badge, countTxt);
        stagingGrid.addChild(pipe);
        continue;
      }
      const isBlocker = !bucket && board.cells[i]?.type === 2;
      if (isBlocker) {
        const stone = new Graphics()
          .roundRect(cx, cy, cellW, cellH, 8)
          .fill(0x334155)
          .roundRect(cx + 2, cy + 2, cellW - 4, cellH - 6, 6)
          .fill(0x475569)
          .stroke({ width: 1.5, color: 0x1e293b });
        // Diagonal stone barrier stripes & center lock cross
        stone
          .moveTo(cx + 10, cy + cellH - 12)
          .lineTo(cx + cellW - 12, cy + 10)
          .moveTo(cx + 10, cy + 10)
          .lineTo(cx + cellW - 12, cy + cellH - 12)
          .stroke({ width: 2.5, color: 0x94a3b8, alpha: 0.75, cap: 'round' })
          .roundRect(cx + cellW / 2 - 9, cy + cellH / 2 - 8, 18, 16, 4)
          .fill(0x1e293b)
          .stroke({ width: 1.5, color: 0xcbd5e1 });
        stagingGrid.addChild(stone);
        continue;
      }
      const cellBg = new Graphics()
        .roundRect(cx, cy, cellW, cellH, 8)
        .fill(bucket ? { color: DS_COLORS.tileCell, alpha: 0.96 } : { color: DS_COLORS.lowerTable, alpha: 0.5 })
        .stroke({ width: 1.5, color: bucket ? DS_COLORS.surfaceLowest : DS_COLORS.tileBorder });
      stagingGrid.addChild(cellBg);
      if (!bucket) continue;

      const isEligible = Boolean(eligibilityMap[bucket.cellIndex]);
      if (isEligible) nextEligibleIds.add(bucket.cellIndex);
      const isMystery = Boolean(bucket.mystery);
      if (isMystery) nextMysteryIds.add(bucket.cellIndex);
      const justRevealedMystery = animateFlips && !isMystery && prevMysteryIds.has(bucket.cellIndex);
      if (justRevealedMystery) anyMysteryRevealed = true;
      const justBecameEligible = animateFlips && isEligible && !prevEligibleIds.has(bucket.cellIndex);
      const initialOrientation = justBecameEligible ? 'inverted' : (isEligible ? 'upright' : 'inverted');

      const view = new HollowFloorTrolleyView(
        bucket.colorId,
        initialOrientation,
        authoredPaletteOverride(bucket.colorId),
        isMystery,
        bucket.iceLayers || 0,
        Boolean(bucket.hasKey),
      );
      const s = Math.min(cellW / 72, cellH / 66) * 0.86;
      view.pivot.set(36, 36);
      view.scale.set(s);
      view._baseScale = s;
      view.position.set(cx + cellW / 2, cy + cellH / 2);
      view._baseX = view.x;
      view._colorId = bucket.colorId;
      view._shakeTimer = 0;
      view._revealFlipTimer = justRevealedMystery ? 0.22 : 0;
      const spawnEv = pendingTunnelSpawnsByCell.get(bucket.cellIndex);
      if (spawnEv) {
        pendingTunnelSpawnsByCell.delete(bucket.cellIndex);
        const startX = originX + spawnEv.tunnelX * (cellW + gap) + cellW / 2;
        const startY = spawnEv.tunnelY * (cellH + gap) + cellH / 2;
        view._tunnelSpawnAnim = {
          elapsed: 0,
          duration: 0.22,
          startX,
          startY,
          targetX: cx + cellW / 2,
          targetY: cy + cellH / 2,
        };
        view.position.set(startX, startY);
        view.scale.set(s * 0.4);
      }

      const magnetRing = new Graphics()
        .roundRect(-34, -32, 68, 64, 10)
        .stroke({ width: 2.6, color: 0x38bdf8 });
      magnetRing.position.set(36, 36);
      magnetRing.visible = false;
      view.addChild(magnetRing);
      view._magnetRing = magnetRing;

      const kbdFocusRing = new Graphics()
        .roundRect(-36, -34, 72, 68, 12)
        .stroke({ width: 3, color: 0xfacc15 });
      kbdFocusRing.position.set(36, 36);
      view._isRow0Eligible = isEligible && bucket.boardY === 0;
      view._boardX = bucket.boardX;
      kbdFocusRing.visible = view._isRow0Eligible && keyboardSelectedCol === bucket.boardX;
      view.addChild(kbdFocusRing);
      view._kbdFocusRing = kbdFocusRing;

      if (pendingShuffleFromByColor) {
        const list = pendingShuffleFromByColor.get(bucket.colorId);
        if (list && list.length > 0) {
          const from = list.shift();
          view._shuffleFromX = from.x;
          view._shuffleFromY = from.y;
          view._shuffleTargetX = view.x;
          view._shuffleTargetY = view.y;
          view._shuffleTweenTimer = 0.24;
          view.position.set(from.x, from.y);
          view._baseX = from.x;
        }
      }
      if (justRevealedMystery) {
        spawnMysterySparkleBurst(TRAY_X + cx + cellW / 2, TRAY_Y + cy + cellH / 2);
      }
      view._linkId = bucket.linkId || null;
      if (bucket.linkId) {
        if (!linkedCellCenters.has(bucket.linkId)) linkedCellCenters.set(bucket.linkId, []);
        linkedCellCenters.get(bucket.linkId).push({
          x: cx + cellW / 2,
          y: cy + cellH / 2,
          cx,
          cy,
          cellIndex: bucket.cellIndex,
          view,
        });
      }
      if (justBecameEligible) {
        view.setOrientation('upright', true);
      }
      trayBucketViews.push(view);
      view.eventMode = 'static';
      view.cursor = 'pointer';
      view.on('pointerdown', () => {
        if (activeModal || activeFlowScreen) return;
        if (sim.state !== 'playing') {
          showToast(AUTHORED_BLOCKER_TOAST);
          return;
        }
        const liveIdx = sim.tray.findIndex((item) => item && item.cellIndex === bucket.cellIndex);
        if (liveIdx === -1) return;
        const animateEntry = (seatIdx, targetBucket = bucket, startCellX = cx, startCellY = cy, useTapSquash = false) => {
          const seat = sim.belt[seatIdx];
          const slotCount = Math.max(1, sim.beltCapacity || 5);
          const minGap = 0.7 / slotCount;
          const otherPositions = sim.belt
            .filter((s, idx) => idx !== seatIdx && s && s.bucket && Number.isFinite(s._beltPos))
            .map((s) => s._beltPos);
          let entryPos = 0.06;
          for (let cand = 0.04; cand <= 0.85; cand += 0.04) {
            const conflict = otherPositions.some((p) => {
              const d = Math.abs(p - cand);
              return Math.min(d, 1 - d) < minGap;
            });
            if (!conflict) {
              entryPos = cand;
              break;
            }
          }
          seat._beltPos = entryPos;
          const flyView = new TrackTrolleyCartView(targetBucket.colorId, authoredPaletteOverride(targetBucket.colorId));
          flyView.scale.set(0.58);
          const startX = TRAY_X + startCellX + cellW / 2 - 42;
          const startY = TRAY_Y + startCellY + cellH / 2 - 22;
          flyView.position.set(startX, startY);
          let squashView = null;
          if (useTapSquash) {
            squashView = new HollowFloorTrolleyView(
              targetBucket.colorId,
              'upright',
              authoredPaletteOverride(targetBucket.colorId),
              false,
              0,
              Boolean(targetBucket.hasKey),
            );
            squashView.pivot.set(36, 36);
            squashView.scale.set(s);
            squashView._baseScale = s;
            squashView.position.set(TRAY_X + startCellX + cellW / 2, TRAY_Y + startCellY + cellH / 2);
            effects.addChild(squashView);
            flyView.visible = false;
          }
          effects.addChild(flyView);
          beltEntryAnims.set(`authored-seat-${seatIdx}-${targetBucket.cellIndex}`, {
            startX,
            startY,
            flyView,
            squashView,
            anticipationElapsed: 0,
            anticipationDuration: useTapSquash ? 0.08 : 0,
            elapsed: 0,
            duration: 0.22,
          });
          return entryPos;
        };

        if (magnetTargetMode) {
          const magnetStock = saveData.boosters?.magnet ?? 0;
          const magnetCost = BOOSTER_COIN_COST;
          if (magnetStock <= 0 && saveData.coins < magnetCost) {
            magnetTargetMode = false;
            updateBoosterBar();
            showToast(`Need ${magnetCost - saveData.coins} more coins!`);
            return;
          }
          const wasMystery = Boolean(bucket.mystery);
          const magnetPartner = bucket.linkId
            ? sim.tray.find((item) => item && item.cellIndex !== bucket.cellIndex && item.linkId === bucket.linkId)
            : null;
          if (typeof sim.sendBucketViaMagnet === 'function' && sim.sendBucketViaMagnet(liveIdx)) {
            magnetTargetMode = false;
            saveData = saveState({
              ...saveData,
              coins: magnetStock > 0 ? saveData.coins : Math.max(0, saveData.coins - magnetCost),
              boosters: magnetStock > 0
                ? { ...saveData.boosters, magnet: Math.max(0, magnetStock - 1) }
                : saveData.boosters,
            });
            const seatIdx = sim.belt.findIndex((seat) => seat && seat.bucket && seat.bucket.cellIndex === bucket.cellIndex);
            if (seatIdx !== -1) {
              const entryPos = animateEntry(seatIdx, bucket, cx, cy, false);
              spawnMagnetPulse(-56 + entryPos * (LOGICAL_W + 32) + 59 * BELT_CART_SCALE, BELT_PULSE_Y, 0x38bdf8);
            }
            if (magnetPartner) {
              const pcx = originX + (magnetPartner.boardX % bw) * (cellW + gap);
              const pcy = magnetPartner.boardY * (cellH + gap);
              const midSnapX = TRAY_X + ((cx + pcx) * 0.5 + cellW * 0.5);
              const midSnapY = TRAY_Y + ((cy + pcy) * 0.5 + cellH * 0.5);
              spawnLinkSnapSparks(midSnapX, midSnapY);
            }
            dismissOnboarding();
            syncHud();
            sfx.playClear();
            if (wasMystery) {
              soundFx.setMuted(!saveData.soundEnabled);
              soundFx.playMysteryRevealChime();
            }
            if (Array.isArray(sim.lastIceCracks) && sim.lastIceCracks.length > 0) {
              soundFx.setMuted(!saveData.soundEnabled);
              soundFx.playIceShatter();
              for (const crack of sim.lastIceCracks) {
                const scx = TRAY_X + originX + crack.boardX * (cellW + gap) + cellW / 2;
                const scy = TRAY_Y + crack.boardY * (cellH + gap) + cellH / 2;
                spawnIceShatterBurst(scx, scy);
              }
              sim.lastIceCracks = [];
            }
            if (Array.isArray(sim.lastUnlockedPictureLocks) && sim.lastUnlockedPictureLocks.length > 0) {
              for (const lk of sim.lastUnlockedPictureLocks) {
                spawnFlyingKeyToLock(TRAY_X + cx + cellW / 2, TRAY_Y + cy + cellH / 2, lk);
              }
              sim.lastUnlockedPictureLocks = [];
            }
            if (Array.isArray(sim.lastTunnelSpawns) && sim.lastTunnelSpawns.length > 0) {
              soundFx.setMuted(!saveData.soundEnabled);
              soundFx.playTunnelDispense();
              for (const sp of sim.lastTunnelSpawns) pendingTunnelSpawnsByCell.set(sp.cellIndex, sp);
              sim.lastTunnelSpawns = [];
            }
            renderStagingFloor(true);
            updateSlotPillLabel();
            updateBoosterBar();
            showToast(magnetStock > 0 ? 'Magnet pulled bucket to belt!' : `Magnet pulled bucket (-${magnetCost} coins)`);
          } else {
            showToast(getOccupiedBeltCount() >= sim.beltCapacity ? 'Conveyor full!' : 'Cannot pull this bucket!');
          }
          return;
        }

        const partnerBeforeDispatch = bucket.linkId
          ? sim.tray.find((item) => item && item.cellIndex !== bucket.cellIndex && item.linkId === bucket.linkId)
          : null;
        if (sim.sendBucketToBelt(liveIdx)) {
          const seatIdx = sim.belt.findIndex((seat) => seat && seat.bucket && seat.bucket.cellIndex === bucket.cellIndex);
          if (seatIdx !== -1) {
            animateEntry(seatIdx, bucket, cx, cy, true);
          }
          if (partnerBeforeDispatch) {
            const pSeatIdx = sim.belt.findIndex(
              (seat) => seat && seat.bucket && seat.bucket.cellIndex === partnerBeforeDispatch.cellIndex,
            );
            if (pSeatIdx !== -1) {
              const pcx = originX + (partnerBeforeDispatch.boardX % bw) * (cellW + gap);
              const pcy = partnerBeforeDispatch.boardY * (cellH + gap);
              animateEntry(pSeatIdx, partnerBeforeDispatch, pcx, pcy, true);
            }
          }
          dismissOnboarding();
          sfx.playTap();
          soundFx.setMuted(!saveData.soundEnabled);
          soundFx.triggerHaptic(8);
          if (Array.isArray(sim.lastIceCracks) && sim.lastIceCracks.length > 0) {
            soundFx.setMuted(!saveData.soundEnabled);
            soundFx.playIceShatter();
            soundFx.triggerHaptic(18);
            for (const crack of sim.lastIceCracks) {
              const scx = TRAY_X + originX + crack.boardX * (cellW + gap) + cellW / 2;
              const scy = TRAY_Y + crack.boardY * (cellH + gap) + cellH / 2;
              spawnIceShatterBurst(scx, scy);
            }
            sim.lastIceCracks = [];
          }
          if (Array.isArray(sim.lastUnlockedPictureLocks) && sim.lastUnlockedPictureLocks.length > 0) {
            for (const lk of sim.lastUnlockedPictureLocks) {
              spawnFlyingKeyToLock(TRAY_X + cx + cellW / 2, TRAY_Y + cy + cellH / 2, lk);
            }
            sim.lastUnlockedPictureLocks = [];
          }
          if (Array.isArray(sim.lastTunnelSpawns) && sim.lastTunnelSpawns.length > 0) {
            soundFx.setMuted(!saveData.soundEnabled);
            soundFx.playTunnelDispense();
            for (const sp of sim.lastTunnelSpawns) pendingTunnelSpawnsByCell.set(sp.cellIndex, sp);
            sim.lastTunnelSpawns = [];
          }
          renderStagingFloor(true);
          updateSlotPillLabel();
        } else {
          const reason = sim.lastBlockedTap?.reason;
          const isBeltFull = getOccupiedBeltCount() >= sim.beltCapacity;
          const isFrozen = reason === 'frozen';
          const isNeed2Slots = reason === 'need_2_slots';
          const isLinkedBlocked = reason === 'linked_blocked';
          const isPuffer = reason === 'puffer_fish';
          if (isPuffer && typeof sim.tapPufferFish === 'function') {
            const res = sim.tapPufferFish();
            if (res.hit) {
              soundFx.setMuted(!saveData.soundEnabled);
              soundFx.playPufferBoing();
              if (res.chasedAway) {
                launchPufferExitAnim(pufferSprite);
                showToast('Puffer Fish shooed away!');
                renderStagingFloor(true);
              } else {
                _pufferBounceTimer = 0.22;
                renderStagingFloor(false);
                showToast('Tap again to shoo!');
              }
              return;
            }
          }
          if (isNeed2Slots || isLinkedBlocked) {
            for (const tv of trayBucketViews) {
              if (tv._linkId === bucket.linkId) {
                tv._shakeTimer = 0.25;
              }
            }
            soundFx.setMuted(!saveData.soundEnabled);
            soundFx.playBlockedThud();
            soundFx.triggerHaptic(25);
          } else if (!isBeltFull) {
            view._shakeTimer = 0.25;
            soundFx.setMuted(!saveData.soundEnabled);
            soundFx.playBlockedThud();
            soundFx.triggerHaptic(25);
          }
          showToast(
            isNeed2Slots
              ? 'Need 2 belt slots!'
              : isLinkedBlocked
                ? 'Partner bucket blocked!'
                : isBeltFull
                  ? 'Conveyor full!'
                  : isFrozen
                    ? 'Frozen! Clear adjacent bucket to crack ice.'
                    : 'Bucket blocked!',
          );
        }
      });
      stagingGrid.addChild(view);

      if (isDebugMode) {
        // Direction preserved visually (rotation only; semantics Unknown).
        const arrow = new Graphics();
        const a = bucket.direction * (Math.PI / 2);
        arrow.poly([-4, -3, 5, 0, -4, 3]).fill(0xffffff);
        arrow.position.set(cx + cellW - 10, cy + 10);
        arrow.rotation = a;
        stagingGrid.addChild(arrow);
      }

      const flagLetters = [
        bucket.flags?.isLock ? 'L' : '',
        bucket.flags?.isSticky ? 'S' : '',
        bucket.flags?.isDouble ? 'D' : '',
        bucket.flags?.isSwitch ? 'W' : '',
        bucket.flags?.isMix ? 'M' : '',
        bucket.cellType != null && bucket.cellType !== 1 ? `t${bucket.cellType}` : '',
      ].filter(Boolean).join(' ');
      if (isDebugMode && flagLetters) {
        const flagText = new Text({
          text: flagLetters,
          style: new TextStyle({ fontFamily: DS_FONTS.mono, fontSize: 10, fontWeight: '700', fill: 0xffffff, stroke: { color: 0x0f172a, width: 2 } }),
        });
        flagText.position.set(cx + 4, cy + 3);
        stagingGrid.addChild(flagText);
      }
    }
    for (const [, pts] of linkedCellCenters.entries()) {
      if (pts.length < 2) continue;
      const a = pts[0];
      const b = pts[1];
      const isHorizontal = Math.abs(a.y - b.y) < 4;
      const ayOff = isHorizontal ? -5 : 0;
      const byOff = isHorizontal ? -5 : 0;
      const chainGfx = new Graphics();
      drawLinkChain(chainGfx, a.x, a.y + ayOff, b.x, b.y + byOff);
      stagingGrid.addChild(chainGfx);
      linkedChainViews.push({
        gfx: chainGfx,
        viewA: a.view,
        viewB: b.view,
        ayOff,
        byOff,
        wasShaking: false,
      });
    }

    pufferSprite = null;
    if (sim.pufferFish && sim.pufferState?.active) {
      const px = originX + sim.pufferState.boardX * (cellW + gap) + cellW / 2;
      const py = sim.pufferState.boardY * (cellH + gap) + cellH / 2 - 4;
      const pf = new Container();
      pf.position.set(px, py);
      const pfScale = Math.min(cellW / 56, cellH / 48) * 0.78;
      pf.scale.set(pfScale);
      pf._baseScale = pfScale;
      pufferBaseY = py;
      pf.eventMode = 'static';
      pf.cursor = 'pointer';

      // Fluttering side fins
      const leftFin = new Graphics().ellipse(-19, 2, 5.5, 3.5).fill(0xfdba74).stroke({ width: 1.2, color: 0x9a3412 });
      const rightFin = new Graphics().ellipse(19, 2, 5.5, 3.5).fill(0xfdba74).stroke({ width: 1.2, color: 0x9a3412 });
      pf._leftFin = leftFin;
      pf._rightFin = rightFin;

      const body = new Graphics();
      // Directional cast shadow (+4, +6, alpha 0.26)
      body.ellipse(4, 18, 16, 4.8).fill({ color: 0x0f172a, alpha: 0.26 });
      // Spikes around perimeter
      const spikeCount = 12;
      for (let s = 0; s < spikeCount; s++) {
        const ang = (Math.PI * 2 * s) / spikeCount;
        const x1 = Math.cos(ang - 0.16) * 16;
        const y1 = Math.sin(ang - 0.16) * 14;
        const x2 = Math.cos(ang) * 24;
        const y2 = Math.sin(ang) * 21.5;
        const x3 = Math.cos(ang + 0.16) * 16;
        const y3 = Math.sin(ang + 0.16) * 14;
        body.poly([x1, y1, x2, y2, x3, y3]).fill(0xea580c).stroke({ width: 1.1, color: 0x7c2d12 });
      }
      // Shaded gradient body & cream belly
      body.ellipse(0, 0, 18.5, 16.5).fill(0xc2410c).stroke({ width: 2, color: 0x7c2d12 });
      body.ellipse(-1, -1.5, 16.5, 14).fill(0xf97316);
      body.ellipse(-4, -6, 9, 5).fill({ color: 0xfdba74, alpha: 0.65 });
      body.ellipse(0, 5.5, 13, 7.5).fill(0xfef3c7);
      // Top-left specular rim arc & bottom-right inner AO
      body.arc(0, 0, 15.5, Math.PI * 1.05, Math.PI * 1.55).stroke({ width: 1.8, color: 0xffffff, alpha: 0.42, cap: 'round' });
      body.arc(0, 0, 15.5, Math.PI * 0.08, Math.PI * 0.45).stroke({ width: 2.2, color: 0x7c2d12, alpha: 0.25, cap: 'round' });
      // Glossy expressive eyes with catchlights
      body.circle(-6, -3, 4.8).fill(0xffffff).stroke({ width: 1.2, color: 0x1e293b });
      body.circle(6, -3, 4.8).fill(0xffffff).stroke({ width: 1.2, color: 0x1e293b });
      body.circle(-5.5, -2.8, 2.2).fill(0x0f172a);
      body.circle(5.5, -2.8, 2.2).fill(0x0f172a);
      body.circle(-6.5, -4, 0.9).fill(0xffffff);
      body.circle(4.5, -4, 0.9).fill(0xffffff);
      // Puckered mouth
      body.circle(0, 4.5, 2.4).fill(0x7c2d12);
      // Tap badge
      body.circle(13, -12, 8.5).fill(0xef4444).stroke({ width: 1.6, color: 0xffffff });
      const tapTxt = new Text({
        text: String(sim.pufferState.tapsRemaining || 2),
        style: new TextStyle({ fontFamily: DS_FONTS.mono, fontSize: 10.5, fontWeight: '800', fill: 0xffffff }),
      });
      tapTxt.anchor.set(0.5);
      tapTxt.position.set(13, -12);
      pf.addChild(leftFin, rightFin, body, tapTxt);

      pf.on('pointerdown', () => {
        if (activeModal || activeFlowScreen || sim.state !== 'playing') return;
        const res = sim.tapPufferFish();
        if (!res.hit) return;
        soundFx.setMuted(!saveData.soundEnabled);
        soundFx.playPufferBoing();
        if (res.chasedAway) {
          launchPufferExitAnim(pf);
          showToast('Puffer Fish shooed away!');
          renderStagingFloor(true);
        } else {
          _pufferBounceTimer = 0.22;
          tapTxt.text = String(res.tapsRemaining);
          showToast('Tap again to shoo!');
        }
      });

      pufferSprite = pf;
      stagingGrid.addChild(pf);
    }

    prevEligibleIds = nextEligibleIds;
    prevMysteryIds = nextMysteryIds;
    if (anyMysteryRevealed) {
      soundFx.setMuted(!saveData.soundEnabled);
      soundFx.playMysteryRevealChime();
    }
  }

  function renderStagingFloor(animateFlips = false) {
    const old = stagingGrid.removeChildren();
    for (const c of old) c.destroy({ children: true });
    trayBucketViews.length = 0;

    if (sim.isAuthored) {
      renderAuthoredBucketBoard(animateFlips);
      return;
    }

    const cols = sim.trayCols || 5;
    const colW = 78;
    const colGap = 10;
    const maxRows = 4;
    const rowH = 74;

    // Draw 5 column lane cards
    for (let c = 0; c < cols; c++) {
      const colBuckets = sim.tray.filter((b) => b.col === c && b.row < maxRows);
      const laneRows = Math.max(1, Math.min(maxRows, colBuckets.length));
      const laneH = laneRows * rowH + 14;
      const lane = new Graphics()
        .roundRect(c * (colW + colGap), 0, colW, laneH, 10)
        .fill({ color: DS_COLORS.tileCell, alpha: 0.94 })
        .stroke({ width: 2, color: DS_COLORS.surfaceLowest });
      stagingGrid.addChild(lane);

      if (colBuckets.length === 0) {
        const emptySlot = new Graphics()
          .roundRect(c * (colW + colGap) + 8, 8, colW - 16, rowH - 12, 8)
          .fill({ color: DS_COLORS.lowerTable, alpha: 0.55 })
          .stroke({ width: 1.5, color: DS_COLORS.tileBorder });
        stagingGrid.addChild(emptySlot);
      }
    }

    const nextEligibleIds = new Set();
    for (let i = 0; i < sim.tray.length; i++) {
      const b = sim.tray[i];
      if (b.row >= maxRows) continue;

      const isEligible = sim.isBucketEligible(i);
      if (isEligible) nextEligibleIds.add(b.id);

      const justBecameEligible = animateFlips && isEligible && !prevEligibleIds.has(b.id);
      const initialOrientation = justBecameEligible ? 'inverted' : (b.orientation || (isEligible ? 'upright' : 'inverted'));

      const bucketView = new HollowFloorTrolleyView(b.colorId, initialOrientation);
      bucketView.position.set(b.col * (colW + colGap) + 3, 6 + b.row * rowH);

      if (justBecameEligible) {
        bucketView.setOrientation('upright', true);
      }

      if (isEligible) {
        bucketView.eventMode = 'static';
        bucketView.cursor = 'pointer';
        bucketView.on('pointerdown', () => {
          if (bucketView._departing) return;
          if (sim.state !== 'playing' || activeModal || activeFlowScreen) return;
          const currentIdx = sim.tray.findIndex((item) => item.id === b.id);
          if (!sim.isBucketEligible(currentIdx)) return;
          if (sim.belt.length + departingTrolleys.length >= sim.beltCapacity) return;

          dismissOnboarding();
          bucketView._departing = true;
          bucketView.eventMode = 'none';
          sfx.playTap();

          const globalPos = bucketView.getGlobalPosition();
          const localPos = effects.toLocal(globalPos);
          stagingGrid.removeChild(bucketView);
          bucketView.pivot.set(36, 36);
          bucketView.position.set(localPos.x + 36, localPos.y + 36);
          effects.addChild(bucketView);

          departingTrolleys.push({
            view: bucketView,
            bucketId: b.id,
            phase: 'anticipation',
            anticipationTime: 0,
            startX: localPos.x + 36,
            startY: localPos.y + 36,
            flyProgress: 0,
          });
        });
      } else {
        bucketView.eventMode = 'none';
        bucketView.cursor = 'default';
      }

      const kbdFocusRing = new Graphics()
        .roundRect(-36, -34, 72, 68, 12)
        .stroke({ width: 3, color: 0xfacc15 });
      kbdFocusRing.position.set(36, 36);
      bucketView._isRow0Eligible = isEligible && b.row === 0;
      bucketView._boardX = b.col;
      kbdFocusRing.visible = bucketView._isRow0Eligible && keyboardSelectedCol === b.col;
      bucketView.addChild(kbdFocusRing);
      bucketView._kbdFocusRing = kbdFocusRing;

      trayBucketViews.push(bucketView);
      stagingGrid.addChild(bucketView);
    }

    prevEligibleIds = nextEligibleIds;
    prevMysteryIds = nextMysteryIds;
    if (anyMysteryRevealed) {
      soundFx.setMuted(!saveData.soundEnabled);
      soundFx.playMysteryRevealChime();
    }
  }

  function syncHud() {
    heartsText.text = saveData.hearts >= 5 ? 'FULL' : `${saveData.hearts}`;
    coinsText.text = `${saveData.coins}`;
  }

  function clearModal() {
    if (activeModal) {
      modalLayer.removeChild(activeModal);
      activeModal.destroy({ children: true });
      activeModal = null;
    }
  }

  function openResetConfirmation() {
    clearModal();
    activeModal = new ResetConfirmationModal({
      width: LOGICAL_W,
      height: LOGICAL_H,
      onCancel: () => openSettingsModal(),
      onConfirmReset: () => {
        saveData = resetProgressState(saveData);
        syncHud();
        updateBoosterBar();
        clearModal();
        loadLevel(saveData.currentLevelIndex);
      },
    });
    modalLayer.addChild(activeModal);
  }

  function openHowToPlayModal() {
    clearModal();
    activeModal = new HowToPlayModal({
      width: LOGICAL_W,
      height: LOGICAL_H,
      currentLevel: getCampaignLevelNumber(),
      onClose: () => clearModal(),
    });
    modalLayer.addChild(activeModal);
  }

  function openSettingsModal() {
    clearModal();
    activeModal = new SettingsModal({
      width: LOGICAL_W,
      height: LOGICAL_H,
      soundEnabled: saveData.soundEnabled,
      onToggleSound: (enabled) => {
        saveData.soundEnabled = enabled;
        sfx.setEnabled(enabled);
        saveData = saveState(saveData);
      },
      onHelp: () => openHowToPlayModal(),
      onResume: () => clearModal(),
      onRequestReset: () => openResetConfirmation(),
    });
    modalLayer.addChild(activeModal);
  }

  function openOutOfHeartsModal(pendingIndex = currentLevelIndex) {
    clearModal();
    let refillHandled = false;
    activeModal = new OutOfHeartsModal({
      width: LOGICAL_W,
      height: LOGICAL_H,
      coins: saveData.coins,
      hearts: saveData.hearts,
      singleCost: HEART_SINGLE_COST,
      fullCost: heartFullCost,
      allowSinglePurchase: !isAuthoredMode,
      getHearts: () => saveData.hearts,
      getRemainingMs: () => {
        saveData = syncHeartsRegen(saveData, Date.now(), heartIntervalMs);
        if (saveData.hearts > 0) {
          saveData = saveState(saveData);
          syncHud();
        }
        return getNextHeartRemainingMs(saveData, Date.now(), heartIntervalMs);
      },
      onBuyOne: () => {
        if (isAuthoredMode || refillHandled) return;
        const res = refillHeartsWithCoins(saveData, { amount: 1, cost: HEART_SINGLE_COST });
        if (res.success) {
          refillHandled = true;
          saveData = saveState(res.saveData);
          syncHud();
          clearModal();
          loadLevel(pendingIndex);
        }
      },
      onBuyFull: () => {
        if (refillHandled) return;
        const res = applyAuthoredHeartRefill({ saveData, isAuthoredMode });
        if (res.success) {
          refillHandled = true;
          saveData = res.saveData;
          syncHud();
          clearModal();
          loadLevel(pendingIndex);
        }
      },
      onResumePlay: () => {
        clearModal();
        loadLevel(pendingIndex);
      },
      onClose: () => {
        clearModal();
        openProgressionMap();
      },
    });
    modalLayer.addChild(activeModal);
  }

  function tryStartLevel(idx, isRetry = false) {
    const check = canPlayWithHearts(saveData, Date.now(), heartIntervalMs);
    saveData = saveState(check.saveData);
    syncHud();
    if (!check.allowed) {
      openOutOfHeartsModal(idx);
      return false;
    }
    if (isRetry) {
      retriesUsed += 1;
    } else {
      retriesUsed = 0;
    }
    loadLevel(idx);
    return true;
  }

  function handleSelectLevel(idx) {
    const res = selectLevel(saveData, idx);
    if (!res.allowed) return;
    saveData = saveState(res.saveData);
    tryStartLevel(saveData.currentLevelIndex, false);
  }

  function openRestartConfirmation() {
    clearModal();
    let restartHandled = false;
    activeModal = new RestartConfirmationModal({
      width: LOGICAL_W,
      height: LOGICAL_H,
      onCancel: () => clearModal(),
      onConfirmRestart: () => {
        if (restartHandled) return;
        restartHandled = true;
        saveData = applyAuthoredRestartConfirm({
          saveData,
          isAuthoredMode,
          intervalMs: heartIntervalMs,
        });
        syncHud();
        clearModal();
        tryStartLevel(currentLevelIndex, true);
      },
    });
    modalLayer.addChild(activeModal);
  }

  function openLeaveConfirmation(onConfirmLeave) {
    clearModal();
    activeModal = new RestartConfirmationModal({
      width: LOGICAL_W,
      height: LOGICAL_H,
      titleText: 'Leave Level?',
      descriptionText: 'Your current board progress will be lost.',
      confirmLabel: 'Leave',
      iconKind: 'home',
      onCancel: () => clearModal(),
      onConfirmRestart: () => {
        clearModal();
        onConfirmLeave();
      },
    });
    modalLayer.addChild(activeModal);
  }

  function dismissOnboarding() {
    if (onboardingCard) {
      effects.removeChild(onboardingCard);
      onboardingCard.destroy({ children: true });
      onboardingCard = null;
    }
    if (!saveData.onboardingSeen) {
      saveData.onboardingSeen = true;
      saveData = saveState(saveData);
    }
  }

  function showOnboardingIfFirstRun() {
    if (isStudioPreview) return;
    if (saveData.onboardingSeen || currentLevelIndex !== 0 || onboardingCard) return;
    let step = 1;
    const cardW = 440;
    const cardH = 104;
    const card = new Container();
    card.position.set((LOGICAL_W - cardW) / 2, 434);

    const bgCard = new Graphics()
      .roundRect(0, 3, cardW, cardH, 16)
      .fill(0x0c4a6e)
      .roundRect(0, 0, cardW, cardH, 16)
      .fill(0xffffff)
      .stroke({ width: 2, color: 0x38bdf8 });

    const stepBadge = new Text({
      text: 'Tip 1 of 2',
      style: new TextStyle({ fontFamily: DS_FONTS.body, fontSize: 12, fontWeight: '700', fill: 0x0284c7 }),
    });
    stepBadge.position.set(16, 12);

    const tips = new Text({
      text: 'Tap upright front buckets to send them onto the belt',
      style: new TextStyle({
        fontFamily: DS_FONTS.body,
        fontSize: 14,
        fill: 0x0f172a,
        lineHeight: 20,
        wordWrap: true,
        wordWrapWidth: 300,
      }),
    });
    tips.position.set(16, 36);

    const nextBtn = createBevelButton('Next', 94, 38, 0x22c55e, 0x15803d, () => {
      if (step === 1) {
        step = 2;
        stepBadge.text = 'Tip 2 of 2';
        tips.text = 'Match colors to drain sand before all 5 belt slots fill';
        nextBtn._label.text = 'Got It';
      } else {
        dismissOnboarding();
      }
    }, 0xffffff, 15);
    nextBtn.position.set(cardW - 110, 52);

    const skipBtn = createBevelButton('✕', 34, 34, 0xf1f5f9, 0xcbd5e1, () => dismissOnboarding(), 0x475569, 14);
    skipBtn.position.set(cardW - 48, 10);

    card.addChild(bgCard, stepBadge, tips, nextBtn, skipBtn);
    onboardingCard = card;
    effects.addChild(card);
  }

  function openProgressionMap() {
    showFlowScreen(
      new LevelProgressionMapScreen({
        saveData,
        showStars: !isAuthoredMode,
        width: LOGICAL_W,
        height: LOGICAL_H,
        onSelectLevel: (idx) => handleSelectLevel(idx),
        onBack: () => {
          clearFlowScreen();
          if (saveData.hearts <= 0 && sim.state !== 'playing') {
            openOutOfHeartsModal(currentLevelIndex);
          }
        },
      }),
    );
  }

  function clearFlowScreen() {
    if (activeFlowScreen) {
      flowLayer.removeChild(activeFlowScreen);
      activeFlowScreen.destroy({ children: true });
      activeFlowScreen = null;
    }
  }

  async function showFlowScreen(screen, fadeIn = true) {
    clearFlowScreen();
    activeFlowScreen = screen;
    flowLayer.alpha = fadeIn ? 0 : 1;
    flowFadeElapsed = fadeIn ? 0 : 1;
    flowLayer.addChild(screen);
    if (typeof screen.mount === 'function') {
      await screen.mount(LOGICAL_W, LOGICAL_H);
    }
  }

  let sandHashTable = new Float32Array(0);
  let sandHashYTable = new Float32Array(0);

  function hash2D(x, y) {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return n - Math.floor(n);
  }

  function rebuildSandHashTable(cols, rows) {
    const len = cols * rows;
    sandHashTable = new Float32Array(len);
    sandHashYTable = new Float32Array(len);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        sandHashTable[i] = hash2D(x, y);
        sandHashYTable[i] = hash2D(y, x);
      }
    }
  }

  function applyLoadedLevel(simLevel) {
    rebuildSandHashTable(sim.cols, sim.rows);
    sandDirty = true;
    levelText.text = simLevel?.name && isStudioPreview
      ? simLevel.name
      : isAuthoredMode
        ? `Level ${simLevel.campaignIndex ?? simLevel.id}`
        : `Level ${simLevel.id}`;
    authoredBanner.visible = Boolean(isDebugMode && sim.isAuthored && sim.state === 'authored-preview');
    slotConfirmTimer = 0;
    updateSlotPillLabel();
    updateBoosterBar();
    if (!(activeFlowScreen instanceof LoadingScreen)) {
      clearFlowScreen();
    }
    for (const p of particles) {
      p.gfx.visible = false;
      freeParticles.push(p.gfx);
    }
    particles.length = 0;
    for (const d of departingTrolleys) {
      effects.removeChild(d.view);
      d.view.destroy({ children: true });
    }
    departingTrolleys.length = 0;
    for (const anim of beltEntryAnims.values()) {
      if (anim.flyView && anim.flyView.parent) {
        anim.flyView.parent.removeChild(anim.flyView);
        anim.flyView.destroy({ children: true });
      }
    }
    for (const p of popExitAnims) {
      if (p.view && p.view.parent) {
        p.view.parent.removeChild(p.view);
        p.view.destroy({ children: true });
      }
    }
    popExitAnims.length = 0;
    beltEntryAnims.clear();
    for (const pr of pulseRings) {
      if (pr.gfx.parent) pr.gfx.parent.removeChild(pr.gfx);
      pr.gfx.destroy();
    }
    pulseRings.length = 0;
    for (const ip of iceParticles) {
      if (ip.gfx.parent) ip.gfx.parent.removeChild(ip.gfx);
      ip.gfx.destroy();
    }
    iceParticles.length = 0;
    for (const fk of flyingKeyAnims) {
      if (fk.view.parent) fk.view.parent.removeChild(fk.view);
      fk.view.destroy({ children: true });
    }
    flyingKeyAnims.length = 0;
    for (const pe of pufferExitAnims) {
      if (pe.view.parent) pe.view.parent.removeChild(pe.view);
      pe.view.destroy({ children: true });
    }
    pufferExitAnims.length = 0;
    linkedChainViews.length = 0;
    for (const cc of comboCallouts) {
      if (cc.view.parent) cc.view.parent.removeChild(cc.view);
      cc.view.destroy();
    }
    comboCallouts.length = 0;
    completionCombo = 0;
    lastCompletionTime = -99;
    finaleGlowFrame.visible = false;
    _pufferDropTimer = 0;
    pendingVisualUnlockIds.clear();
    shuffleBounceTime = 0;
    streamParticles.length = 0;
    renderStagingFloor(true);
    syncHud();
    renderSand();
  }

  function loadCustomPreviewLevel(rawLevel) {
    if (!rawLevel || !Array.isArray(rawLevel.customGrid)) return;
    extraSlotsBought = 0;
    clearTargetMode = false;
    magnetTargetMode = false;
    const previewLevel = {
      ...structuredClone(rawLevel),
      isCustom: true,
    };
    sim = createSimulation(previewLevel);
    terminalGuard.reset(sim);
    applyLoadedLevel(getSimLevel());
  }

  function loadLevel(index) {
    currentLevelIndex = index;
    extraSlotsBought = 0;
    clearTargetMode = false;
    magnetTargetMode = false;
    if (isAuthoredMode) {
      const level = getAuthoredOrCustomLevelByIndex0(currentLevelIndex);
      if ((!level.isAuthored && !level.isCustom) || !Array.isArray(level.customGrid)) {
        throw new Error(`Authored campaign level ${currentLevelIndex + 1} is invalid; refusing procedural fallback.`);
      }
      sim = createSimulation(level);
    } else {
      sim = createSimulation(getRegisteredLevel(currentLevelIndex));
    }
    terminalGuard.reset(sim);
    applyLoadedLevel(getSimLevel());
    streamGfx.clear();
    shakeTrauma = 0;
    slotShakeTime = 0;
    upperArena.position.set(0, 0);
    for (const view of cartViews.values()) {
      trackCartsLayer.removeChild(view);
      view.destroy({ children: true });
    }
    cartViews.clear();
    // Authored mechanic data: pre-filled belt buckets in authored-preview
    // are rendered statically; when playing, the ticker syncs sim.belt.
    if (sim.isAuthored && sim.state === 'authored-preview' && Array.isArray(simLevel.beltBucketData)) {
      for (const bb of simLevel.beltBucketData) {
        const view = new TrackTrolleyCartView(`c${bb.colorValue}`, authoredPaletteOverride(`c${bb.colorValue}`));
        view.scale.set(0.75);
        view.alpha = 0.9;
        const slotCount = Math.max(1, simLevel.beltBucketData.length);
        view.position.set(30 + ((bb.slot + 0.5) / slotCount) * (LOGICAL_W - 60), 0);
        trackCartsLayer.addChild(view);
        cartViews.set(`authored-beltbucket-${bb.slot}`, view);
      }
    }
    prevEligibleIds = new Set();
    prevMysteryIds = new Set();
    renderStagingFloor(false);
    renderSand();
  }

  // Verification handle (used by e2e/screenshot scripts; read-only intent).
  if (typeof window !== 'undefined') {
    window.__sandloop = {
      getMode: () => gameMode,
      getSim: () => sim,
      getSave: () => saveData,
      getCurrentLevelIndex: () => currentLevelIndex,
      loadLevel: (i) => loadLevel(i),
      authoredLevelAt: (pos1) => (isAuthoredMode ? getAuthoredLevelByIndex0(pos1 - 1) : null),
    };
  }

  const hexCssCache = new Map();
  function toCssHex(num) {
    let s = hexCssCache.get(num);
    if (!s) {
      s = `#${num.toString(16).padStart(6, '0')}`;
      hexCssCache.set(num, s);
    }
    return s;
  }

  function packAbgr(hex, mul = 1) {
    const r = Math.max(0, Math.min(255, Math.round(((hex >> 16) & 0xff) * mul)));
    const g = Math.max(0, Math.min(255, Math.round(((hex >> 8) & 0xff) * mul)));
    const b = Math.max(0, Math.min(255, Math.round((hex & 0xff) * mul)));
    return (0xff << 24) | (b << 16) | (g << 8) | r;
  }

  function renderSand() {
    if (!sandDirty || !sandCtx) return;
    sandDirty = false;

    const paletteRgb = getSimLevel()?.paletteRgb;

    if (sim.isAuthored && sim.caGrid) {
      const cols = sim.cols;
      const rows = sim.rows;
      const subScale = 3;
      const subW = cols * subScale;
      const subH = rows * subScale;
      if (sandOffscreenCanvas.width !== subW || sandOffscreenCanvas.height !== subH || !sandUint32 || sandImgCols !== cols || sandImgRows !== rows) {
        sandOffscreenCanvas.width = subW;
        sandOffscreenCanvas.height = subH;
        sandImgCols = cols;
        sandImgRows = rows;
        sandImageData = sandOffscreenCtx.createImageData(subW, subH);
        sandUint32 = new Uint32Array(sandImageData.data.buffer);
      }
      const emptyAbgr = packAbgr(0x3d4048, 1);
      const abgrCache = new Map();
      const grid = sim.caGrid;

      const getShadeAbgr = (caVal, bucket, borderBit, rim, shadow) => {
        const cacheKey = (caVal << 5) | (bucket << 3) | (borderBit << 2) | (rim << 1) | shadow;
        let abgr = abgrCache.get(cacheKey);
        if (abgr === undefined) {
          const colorId = sim._caPalette[caVal];
          const c = COLORS[colorId] || (paletteRgb ? paletteRgb[Number(String(colorId).replace(/^c/, ''))] : null);
          const hex = c ? c.hex : 0xf5b700;
          const hashMul = bucket === 0 ? 0.94 : bucket === 2 ? 1.06 : 1;
          const dirMul = 1 + (rim ? 0.14 : 0) - (shadow ? 0.16 : 0) - (borderBit ? 0.10 : 0);
          abgr = packAbgr(hex, hashMul * dirMul);
          abgrCache.set(cacheKey, abgr);
        }
        return abgr;
      };

      for (let y = 0; y < rows; y++) {
        const rowOff = y * cols;
        const isTopBorder = y === 0;
        const isBotBorder = y === rows - 1;
        const baseSubY = y * subScale;
        for (let x = 0; x < cols; x++) {
          const i = rowOff + x;
          const caVal = grid[i];
          const baseSubX = x * subScale;
          const subRow0 = baseSubY * subW + baseSubX;
          const subRow1 = subRow0 + subW;
          const subRow2 = subRow1 + subW;

          if (caVal === 0) {
            sandUint32[subRow0] = emptyAbgr;
            sandUint32[subRow0 + 1] = emptyAbgr;
            sandUint32[subRow0 + 2] = emptyAbgr;
            sandUint32[subRow1] = emptyAbgr;
            sandUint32[subRow1 + 1] = emptyAbgr;
            sandUint32[subRow1 + 2] = emptyAbgr;
            sandUint32[subRow2] = emptyAbgr;
            sandUint32[subRow2 + 1] = emptyAbgr;
            sandUint32[subRow2 + 2] = emptyAbgr;
            continue;
          }

          const topEmpty = (y > 0 && grid[i - cols] === 0) ? 1 : 0;
          const leftEmpty = (x > 0 && grid[i - 1] === 0) ? 1 : 0;
          const botEmpty = (y < rows - 1 && grid[i + cols] === 0) ? 1 : 0;
          const rightEmpty = (x < cols - 1 && grid[i + 1] === 0) ? 1 : 0;
          const borderBit = (isTopBorder || isBotBorder || x === 0 || x === cols - 1) ? 1 : 0;
          const h = sandHashTable[i];
          const bucket = h < 0.14 ? 0 : h > 0.86 ? 2 : 1;

          const baseAbgr = getShadeAbgr(caVal, bucket, borderBit, 0, 0);
          sandUint32[subRow0] = (topEmpty || leftEmpty) ? getShadeAbgr(caVal, bucket, borderBit, 1, 0) : baseAbgr;
          sandUint32[subRow0 + 1] = topEmpty ? getShadeAbgr(caVal, bucket, borderBit, 1, 0) : baseAbgr;
          sandUint32[subRow0 + 2] = (topEmpty || rightEmpty) ? getShadeAbgr(caVal, bucket, borderBit, topEmpty, rightEmpty) : baseAbgr;
          sandUint32[subRow1] = leftEmpty ? getShadeAbgr(caVal, bucket, borderBit, 1, 0) : baseAbgr;
          sandUint32[subRow1 + 1] = baseAbgr;
          sandUint32[subRow1 + 2] = rightEmpty ? getShadeAbgr(caVal, bucket, borderBit, 0, 1) : baseAbgr;
          sandUint32[subRow2] = (botEmpty || leftEmpty) ? getShadeAbgr(caVal, bucket, borderBit, leftEmpty, botEmpty) : baseAbgr;
          sandUint32[subRow2 + 1] = botEmpty ? getShadeAbgr(caVal, bucket, borderBit, 0, 1) : baseAbgr;
          sandUint32[subRow2 + 2] = (botEmpty || rightEmpty) ? getShadeAbgr(caVal, bucket, borderBit, 0, 1) : baseAbgr;
        }
      }
      sandOffscreenCtx.putImageData(sandImageData, 0, 0);
      sandCtx.imageSmoothingEnabled = false;
      sandCtx.clearRect(0, 0, innerW, innerH);
      sandCtx.drawImage(sandOffscreenCanvas, 0, 0, innerW, innerH);
      drawPictureLocksOnSandCtx();
      sandTexture.source.update();
      return;
    }

    function drawPictureLocksOnSandCtx() {
      const locks = sim.pictureLocks;
      if (!Array.isArray(locks) || locks.length === 0) return;
      const cw = innerW / Math.max(1, sim.cols);
      const ch = innerH / Math.max(1, sim.rows);
      for (const lock of locks) {
        if (!lock || (lock.unlocked && !pendingVisualUnlockIds.has(lock.id))) continue;
        const rx = lock.x * cw;
        const ry = lock.y * ch;
        const rw = lock.width * cw;
        const rh = lock.height * ch;
        sandCtx.save();
        // Frosted glass vault fill
        const grad = sandCtx.createLinearGradient(rx, ry, rx + rw, ry + rh);
        grad.addColorStop(0, 'rgba(226, 232, 240, 0.45)');
        grad.addColorStop(0.5, 'rgba(148, 163, 184, 0.36)');
        grad.addColorStop(1, 'rgba(100, 116, 139, 0.44)');
        sandCtx.fillStyle = grad;
        sandCtx.fillRect(rx, ry, rw, rh);
        // Metallic bevel frame
        sandCtx.strokeStyle = '#475569';
        sandCtx.lineWidth = 3.5;
        sandCtx.strokeRect(rx + 1.5, ry + 1.5, Math.max(1, rw - 3), Math.max(1, rh - 3));
        sandCtx.strokeStyle = '#e2e8f0';
        sandCtx.lineWidth = 1.5;
        sandCtx.strokeRect(rx + 3, ry + 3, Math.max(1, rw - 6), Math.max(1, rh - 6));
        // Crossed steel chains
        sandCtx.beginPath();
        sandCtx.moveTo(rx + 4, ry + 4);
        sandCtx.lineTo(rx + rw - 4, ry + rh - 4);
        sandCtx.moveTo(rx + rw - 4, ry + 4);
        sandCtx.lineTo(rx + 4, ry + rh - 4);
        sandCtx.strokeStyle = '#475569';
        sandCtx.lineWidth = 4;
        sandCtx.stroke();
        sandCtx.strokeStyle = '#cbd5e1';
        sandCtx.lineWidth = 2;
        sandCtx.stroke();
        // 4 brass corner rivets
        const rivets = [
          [rx + 7, ry + 7],
          [rx + rw - 7, ry + 7],
          [rx + 7, ry + rh - 7],
          [rx + rw - 7, ry + rh - 7],
        ];
        for (const [rvx, rvy] of rivets) {
          sandCtx.beginPath();
          sandCtx.arc(rvx, rvy, 2.8, 0, Math.PI * 2);
          sandCtx.fillStyle = '#facc15';
          sandCtx.fill();
          sandCtx.strokeStyle = '#854d0e';
          sandCtx.lineWidth = 1;
          sandCtx.stroke();
        }
        // Central brass padlock
        const cx = rx + rw / 2;
        const cy = ry + rh / 2;
        sandCtx.strokeStyle = '#e2e8f0';
        sandCtx.lineWidth = 3;
        sandCtx.beginPath();
        sandCtx.arc(cx, cy - 5, 6, Math.PI, 0);
        sandCtx.stroke();
        sandCtx.fillStyle = '#f59e0b';
        sandCtx.strokeStyle = '#854d0e';
        sandCtx.lineWidth = 1.8;
        sandCtx.fillRect(cx - 9, cy - 4, 18, 14);
        sandCtx.strokeRect(cx - 9, cy - 4, 18, 14);
        sandCtx.fillStyle = '#fde047';
        sandCtx.fillRect(cx - 7, cy - 2, 5, 10);
        sandCtx.fillStyle = '#1e293b';
        sandCtx.beginPath();
        sandCtx.arc(cx, cy + 2, 2, 0, Math.PI * 2);
        sandCtx.fill();
        sandCtx.restore();
      }
    }

    if (sandCanvas.width !== innerW || sandCanvas.height !== innerH) {
      sandCanvas.width = innerW;
      sandCanvas.height = innerH;
      sandSprite.width = innerW;
      sandSprite.height = innerH;
    }

    const cellW = innerW / sim.cols;
    const cellH = innerH / sim.rows;

    sandCtx.fillStyle = '#3d4048';
    sandCtx.fillRect(0, 0, innerW, innerH);

    function getCellColorId(x, y) {
      if (sim.grid) return sim.grid[sim.idx(x, y)];
      const cell = sim.board?.[y]?.[x];
      return cell && cell.hasGrain ? cell.colourId : null;
    }

    for (let y = 0; y < sim.rows; y++) {
      for (let x = 0; x < sim.cols; x++) {
        const i = sim.idx(x, y);
        const colorId = getCellColorId(x, y);
        if (!colorId) continue;
        const c =
          COLORS[colorId] ||
          (sim.isAuthored && paletteRgb
            ? paletteRgb[Number(String(colorId).replace(/^c/, ''))]
            : null);
        if (!c) continue;
        const h = sandHashTable[i];
        const x0 = Math.round(x * cellW);
        const y0 = Math.round(y * cellH);
        const cw = Math.max(1, Math.round((x + 1) * cellW) - x0);
        const ch = Math.max(1, Math.round((y + 1) * cellH) - y0);

        sandCtx.fillStyle = toCssHex(c.hex);
        sandCtx.fillRect(x0, y0, cw, ch);

        if (h < 0.14) {
          sandCtx.fillStyle = toCssHex(c.dark);
          sandCtx.globalAlpha = 0.08;
          sandCtx.fillRect(x0, y0, cw, ch);
          sandCtx.globalAlpha = 1;
        } else if (h > 0.86) {
          sandCtx.fillStyle = toCssHex(c.light);
          sandCtx.globalAlpha = 0.08;
          sandCtx.fillRect(x0, y0, cw, ch);
          sandCtx.globalAlpha = 1;
        }

        if (y > 0 && !getCellColorId(x, y - 1)) {
          sandCtx.fillStyle = toCssHex(c.light);
          sandCtx.globalAlpha = 0.45;
          sandCtx.fillRect(x0, y0, cw, Math.max(1, Math.round(ch * 0.2)));
          sandCtx.globalAlpha = 1;
        }
        if (!sim.isAuthored) {
          if (colorId === 'coral' && (x + y) % 2 === 0) {
            sandCtx.fillStyle = toCssHex(c.light);
            sandCtx.globalAlpha = 0.22;
            sandCtx.fillRect(x0, y0, cw * 0.5, ch * 0.5);
            sandCtx.globalAlpha = 1;
          } else if (colorId === 'pink' && x % 2 === 0 && y % 2 === 0) {
            sandCtx.fillStyle = toCssHex(c.light);
            sandCtx.globalAlpha = 0.24;
            sandCtx.fillRect(x0 + cw * 0.2, y0 + ch * 0.2, cw * 0.5, ch * 0.5);
            sandCtx.globalAlpha = 1;
          } else if (colorId === 'red' && (x + y) % 3 === 0) {
            sandCtx.fillStyle = toCssHex(c.dark);
            sandCtx.globalAlpha = 0.24;
            sandCtx.fillRect(x0, y0, cw * 0.6, ch * 0.6);
            sandCtx.globalAlpha = 1;
          } else if (colorId === 'sky' && y % 2 === 0) {
            sandCtx.fillStyle = toCssHex(c.light);
            sandCtx.globalAlpha = 0.16;
            sandCtx.fillRect(x0, y0, cw, ch * 0.45);
            sandCtx.globalAlpha = 1;
          } else if (colorId === 'mint' && x % 2 === 0) {
            sandCtx.fillStyle = toCssHex(c.dark);
            sandCtx.globalAlpha = 0.16;
            sandCtx.fillRect(x0, y0, cw * 0.45, ch);
            sandCtx.globalAlpha = 1;
          } else if (colorId === 'gold' && (x + y * 2) % 4 === 0) {
            sandCtx.fillStyle = toCssHex(c.dark);
            sandCtx.globalAlpha = 0.24;
            sandCtx.fillRect(x0 + cw * 0.2, y0 + ch * 0.2, cw * 0.5, ch * 0.5);
            sandCtx.globalAlpha = 1;
          } else if (colorId === 'violet' && (x - y + 64) % 3 === 0) {
            sandCtx.fillStyle = toCssHex(c.light);
            sandCtx.globalAlpha = 0.22;
            sandCtx.fillRect(x0, y0, cw * 0.55, ch * 0.55);
            sandCtx.globalAlpha = 1;
          } else if (colorId === 'peach' && x % 2 === 1 && y % 2 === 1) {
            sandCtx.fillStyle = toCssHex(c.dark);
            sandCtx.globalAlpha = 0.22;
            sandCtx.fillRect(x0 + cw * 0.25, y0 + ch * 0.25, cw * 0.5, ch * 0.5);
            sandCtx.globalAlpha = 1;
          }
        }
      }
    }

    sandTexture.source.update();
  }

  function spawnDrainParticle(ev) {
    const cellW = innerW / sim.cols;
    const c = COLORS[ev.colorId] || authoredPaletteOverride(ev.colorId) || COLORS.gold;
    let sx = boardX + pad + ev.x * cellW + cellW / 2;
    const sy = boardY + boardH - pad - 2;
    let targetX;
    let targetY = 390;
    if (sim.isAuthored && Number.isInteger(ev.seatIndex)) {
      let liveView = null;
      for (const [id, v] of cartViews.entries()) {
        if (v._seatIndex === ev.seatIndex) {
          const anim = beltEntryAnims.get(id);
          liveView = anim?.flyView || v;
          targetY = anim?.flyView ? anim.flyView.y + 22 : BELT_CART_Y + v.y + 22;
          break;
        }
      }
      if (liveView) {
        targetX = liveView.x + 59 * (liveView.scale?.x ?? BELT_CART_SCALE);
      } else {
        const slotCount = Math.max(1, sim.beltCapacity || 5);
        const pos = ((ev.seatIndex / slotCount) + elapsedTime * 0.14) % 1;
        targetX = -56 + pos * (LOGICAL_W + 32) + 59 * BELT_CART_SCALE;
      }
      // Pour straight down from the bottom edge directly above the bucket when under the board
      const minBoardX = boardX + pad + 8;
      const maxBoardX = boardX + boardW - pad - 8;
      sx = Math.max(minBoardX, Math.min(maxBoardX, targetX + (Math.random() - 0.5) * 14));
    } else {
      targetX = 30 + (ev.bucketPos ?? 0.5) * (LOGICAL_W - 60);
    }
    const gravity = 1100;
    const baseColor = c.hex ?? c.mid ?? c.light;
    const lightColor = c.light ?? baseColor;
    for (let k = 0; k < 4; k++) {
      const flightTime = 0.15 + k * 0.022;
      const ox = (Math.random() - 0.5) * 6;
      const oy = (Math.random() - 0.5) * 3;
      const vx = (targetX + ox * 0.3 - (sx + ox)) / flightTime;
      const vy = (targetY - (sy + oy) - 0.5 * gravity * flightTime * flightTime) / flightTime;
      const col = k % 2 === 0 ? baseColor : lightColor;
      const sz = k === 0 ? 3.5 : 2.7;
      spawnParticle(sx + ox, sy + oy, vx, vy, flightTime, col, sz, gravity);
    }
  }

  hud.addChild(
    makeCircleBtn(12, 16, 'settings', () => openSettingsModal()),
    makeCircleBtn(60, 16, 'replay', () => {
      if (sim.state === 'playing' && (sim.drainedTotal > 0 || getOccupiedBeltCount() > 0 || departingTrolleys.length > 0)) {
        openRestartConfirmation();
      } else {
        tryStartLevel(currentLevelIndex, true);
      }
    }),
    makeCircleBtn(108, 16, 'help', () => openHowToPlayModal())
  );

  if (typeof window !== 'undefined') {
    const activateButton = (btn) => {
      if (!btn || !btn.visible) return false;
      btn.emit('pointerdown', {});
      btn.emit('pointerup', {});
      return true;
    };
    const updateKeyboardFocusRings = () => {
      for (const tv of trayBucketViews) {
        if (tv._kbdFocusRing) {
          tv._kbdFocusRing.visible = Boolean(tv._isRow0Eligible && !tv._departing && tv._boardX === keyboardSelectedCol);
        }
      }
    };
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (e.key === 'Escape' && activeModal) {
        if (typeof activeModal.onEscape === 'function') {
          activeModal.onEscape();
        } else {
          clearModal();
        }
        return;
      }

      if (e.key === 'Enter' || e.key === ' ') {
        if (activeModal instanceof OutOfHeartsModal) {
          e.preventDefault();
          const primary = activeModal.hearts > 0 && activeModal.resumeBtn?.visible
            ? activeModal.resumeBtn
            : (activeModal.oneBtn?.visible ? activeModal.oneBtn : activeModal.fullBtn);
          activateButton(primary);
          return;
        }
        if (activeFlowScreen instanceof VictoryScreen) {
          e.preventDefault();
          activateButton(activeFlowScreen.nextBtn);
          return;
        }
        if (activeFlowScreen instanceof OutOfSlotModal) {
          e.preventDefault();
          activateButton(activeFlowScreen.keepPlayingBtn);
          return;
        }
      }

      if (activeModal || activeFlowScreen || sim.state !== 'playing') return;

      if (e.key === '1') {
        handleBoosterButtonPress('clear');
        return;
      }
      if (e.key === '2') {
        handleBoosterButtonPress('magnet');
        return;
      }
      if (e.key === '3') {
        handleBoosterButtonPress('shuffle');
        return;
      }

      const eligibleRow0 = trayBucketViews
        .filter((v) => v._isRow0Eligible && !v._departing)
        .sort((a, b) => a._boardX - b._boardX);
      if (eligibleRow0.length === 0) return;

      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        const curIdx = eligibleRow0.findIndex((v) => v._boardX === keyboardSelectedCol);
        const dir = e.key === 'ArrowRight' ? 1 : -1;
        const nextIdx = curIdx === -1
          ? (dir > 0 ? 0 : eligibleRow0.length - 1)
          : (curIdx + dir + eligibleRow0.length) % eligibleRow0.length;
        keyboardSelectedCol = eligibleRow0[nextIdx]._boardX;
        updateKeyboardFocusRings();
        return;
      }

      if (e.key === 'Enter') {
        e.preventDefault();
        const target = eligibleRow0.find((v) => v._boardX === keyboardSelectedCol) || eligibleRow0[0];
        if (target) {
          keyboardSelectedCol = target._boardX;
          target.emit('pointerdown', {});
        }
      }
    });
  }

  if (isStudioPreview && typeof window !== 'undefined') {
    syncHud();
    loadLevel(currentLevelIndex);
    window.addEventListener('message', (event) => {
      const data = event?.data;
      if (!data || data.type !== 'STUDIO_LOAD_PREVIEW_LEVEL' || !data.level) return;
      loadCustomPreviewLevel(data.level);
    });
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: 'STUDIO_PREVIEW_READY' }, '*');
    }
  } else {
    // Mount LoadingScreen synchronously onto flowLayer BEFORE loading the initial level
    // so frame 0 never flashes the gameplay board on slow/cold network loads.
    const loadingScreen = new LoadingScreen('v2.4.0');
    const mountPromise = showFlowScreen(loadingScreen, false);
    syncHud();
    loadLevel(currentLevelIndex);
    await mountPromise;
    const preloadUrls = [
      '/images/loading_sand_loop_bg.png',
    ];
    let loadedAssets = 0;
    let assetsReady = false;
    let visualProgress = 0.15;
    loadingScreen.setProgress(visualProgress);

    Promise.allSettled(
      preloadUrls.map((url) =>
        Assets.load(url).finally(() => {
          loadedAssets++;
        }),
      ),
    ).finally(() => {
      assetsReady = true;
    });

    let loadElapsed = 0;
    const loadTicker = (ticker) => {
      const dt = Math.min(ticker.deltaMS / 1000, 0.05);
      loadElapsed += dt;
      const minDurationReady = loadElapsed >= 0.75;
      const targetProgress = assetsReady && minDurationReady ? 1 : Math.min(0.9, 0.15 + 0.75 * (loadElapsed / 0.75));
      visualProgress += (targetProgress - visualProgress) * Math.min(1, dt * 8);
      if (assetsReady && minDurationReady && visualProgress > 0.985) {
        visualProgress = 1;
      }
      loadingScreen.setProgress(visualProgress);
      if (assetsReady && minDurationReady && visualProgress >= 1) {
        app.ticker.remove(loadTicker);
        clearFlowScreen();
        showOnboardingIfFirstRun();
      }
    };
    app.ticker.add(loadTicker);
  }

  app.ticker.add((ticker) => {
    const dt = Math.min(ticker.deltaMS / 1000, 0.05);

    heartSyncAccum += dt;
    if (heartSyncAccum >= 1) {
      heartSyncAccum = 0;
      const synced = syncHeartsRegen(saveData, Date.now(), heartIntervalMs);
      if (synced !== saveData) {
        saveData = saveState(synced);
        syncHud();
      }
    }

    if (slotConfirmTimer > 0) {
      slotConfirmTimer = Math.max(0, slotConfirmTimer - dt);
      if (slotConfirmTimer === 0) {
        updateSlotPillLabel();
      }
    }

    if (toastTimer > 0) {
      toastTimer = Math.max(0, toastTimer - dt);
      toastPill.alpha = toastTimer < 0.35 ? Math.max(0, toastTimer / 0.35) : 1;
      if (toastTimer === 0) {
        toastPill.visible = false;
      }
    }

    if (slotShakeTime > 0) {
      slotShakeTime = Math.max(0, slotShakeTime - dt);
      const p = slotShakeTime / 0.25;
      slotCounterPill.x = LOGICAL_W / 2 + Math.sin(p * Math.PI * 6) * 6 * p;
    } else {
      slotCounterPill.x = LOGICAL_W / 2;
    }

    if (flowFadeElapsed < 1) {
      flowFadeElapsed = Math.min(1, flowFadeElapsed + dt * 6);
      flowLayer.alpha = flowFadeElapsed;
    }

    elapsedTime += dt;

    if (activeFlowScreen && typeof activeFlowScreen.update === 'function') {
      activeFlowScreen.update(dt);
    }
    if (activeModal && typeof activeModal.update === 'function') {
      activeModal.update(dt);
    }

    const showMagnetHighlight = Boolean(magnetTargetMode && sim.state === 'playing' && !activeModal && !activeFlowScreen);
    for (const tv of trayBucketViews) {
      if (typeof tv.update === 'function') tv.update(dt);
      if (tv._magnetRing) {
        tv._magnetRing.visible = showMagnetHighlight;
        if (showMagnetHighlight) {
          tv._magnetRing.alpha = 0.45 + 0.45 * Math.sin(elapsedTime * 6.5);
          tv._magnetRing.tint = Math.sin(elapsedTime * 6.5) >= 0 ? 0xffffff : 0xfde047;
        }
      }
      if (tv._shuffleTweenTimer > 0) {
        tv._shuffleTweenTimer = Math.max(0, tv._shuffleTweenTimer - dt);
        const sp = 1 - tv._shuffleTweenTimer / 0.24;
        const ease = 1 - Math.pow(1 - sp, 3);
        tv.x = tv._shuffleFromX + (tv._shuffleTargetX - tv._shuffleFromX) * ease;
        tv.y = tv._shuffleFromY + (tv._shuffleTargetY - tv._shuffleFromY) * ease - Math.sin(sp * Math.PI) * 10;
        tv._baseX = tv.x;
        if (tv._shuffleTweenTimer <= 0) {
          tv.x = tv._shuffleTargetX;
          tv.y = tv._shuffleTargetY;
          tv._baseX = tv._shuffleTargetX;
        }
      }
      if (tv._tunnelSpawnAnim) {
        const ts = tv._tunnelSpawnAnim;
        ts.elapsed = Math.min(ts.duration, ts.elapsed + dt);
        const p = ts.elapsed / ts.duration;
        const easeOut = 1 - (1 - p) ** 3;
        const popScale = p < 0.7 ? 0.4 + 0.65 * (p / 0.7) : 1.05 - 0.05 * ((p - 0.7) / 0.3);
        const base = tv._baseScale || 1;
        tv.x = ts.startX + (ts.targetX - ts.startX) * easeOut;
        tv.y = ts.startY + (ts.targetY - ts.startY) * easeOut;
        tv._baseX = tv.x;
        tv.scale.set(base * popScale);
        if (ts.elapsed >= ts.duration) {
          tv.x = ts.targetX;
          tv.y = ts.targetY;
          tv._baseX = ts.targetX;
          tv.scale.set(base);
          tv._tunnelSpawnAnim = null;
        }
      } else if (tv._revealFlipTimer > 0) {
        tv._revealFlipTimer = Math.max(0, tv._revealFlipTimer - dt);
        const progress = 1 - tv._revealFlipTimer / 0.22;
        const popScale = 1 + 0.26 * Math.sin(progress * Math.PI);
        const flipX = Math.max(0.08, Math.abs(Math.cos(progress * Math.PI)));
        const base = tv._baseScale || 1;
        tv.scale.set(base * flipX * popScale, base * popScale);
      } else if (Number.isFinite(tv._baseScale)) {
        tv.scale.set(tv._baseScale);
      }
      if (tv._shakeTimer > 0) {
        tv._shakeTimer = Math.max(0, tv._shakeTimer - dt);
        tv.x = tv._baseX + Math.sin((0.25 - tv._shakeTimer) * 60) * 5 * (tv._shakeTimer / 0.25);
      } else if (Number.isFinite(tv._baseX)) {
        tv.x = tv._baseX;
      }
    }

    for (const lc of linkedChainViews) {
      if (!lc.gfx || lc.gfx.destroyed || !lc.viewA || !lc.viewB) continue;
      const shaking = lc.viewA._shakeTimer > 0 || lc.viewB._shakeTimer > 0;
      if (shaking || lc.wasShaking) {
        drawLinkChain(lc.gfx, lc.viewA.x, lc.viewA.y + lc.ayOff, lc.viewB.x, lc.viewB.y + lc.byOff);
        lc.wasShaking = shaking;
      }
    }

    if (pufferSprite && !pufferSprite.destroyed && pufferSprite.parent) {
      const nowMs = performance.now();
      const pfBase = pufferSprite._baseScale || 0.78;
      if (_pufferDropTimer > 0) {
        _pufferDropTimer = Math.max(0, _pufferDropTimer - dt);
        const p = 1 - _pufferDropTimer / 0.28;
        const easeOut = 1 - Math.pow(1 - p, 3);
        pufferSprite.y = pufferBaseY - 46 * (1 - easeOut);
        const sy = p < 0.55
          ? 0.7 + 0.45 * (p / 0.55)
          : 1.15 - 0.15 * ((p - 0.55) / 0.45);
        const sx = 1 + (1 - sy) * 0.5;
        pufferSprite.scale.set(pfBase * sx, pfBase * sy);
      } else {
        const bob = Math.sin(nowMs * 0.008) * 3;
        pufferSprite.y = pufferBaseY + bob;
        if (_pufferBounceTimer > 0) {
          _pufferBounceTimer = Math.max(0, _pufferBounceTimer - dt);
          const p = 1 - _pufferBounceTimer / 0.22;
          const squash = Math.sin(p * Math.PI * 2) * 0.22 * (1 - p);
          pufferSprite.scale.set(pfBase * (1 + squash), pfBase * (1 - squash));
        } else {
          pufferSprite.scale.set(pfBase, pfBase);
        }
      }
      if (pufferSprite._leftFin && pufferSprite._rightFin) {
        const flap = Math.sin(nowMs * 0.018) * 0.28;
        pufferSprite._leftFin.rotation = flap;
        pufferSprite._rightFin.rotation = -flap;
      }
    }

    for (let i = flyingKeyAnims.length - 1; i >= 0; i--) {
      const fk = flyingKeyAnims[i];
      fk.elapsed += dt;
      const t = Math.min(1, fk.elapsed / fk.duration);
      const ease = 1 - Math.pow(1 - t, 3);
      const arcY = -65 * Math.sin(t * Math.PI);
      fk.view.x = fk.startX + (fk.targetX - fk.startX) * ease;
      fk.view.y = fk.startY + (fk.targetY - fk.startY) * ease + arcY;
      fk.view.rotation = ease * Math.PI * 2;
      fk.view.scale.set(1 + 0.35 * Math.sin(t * Math.PI));
      if (t >= 1) {
        if (fk.view.parent) fk.view.parent.removeChild(fk.view);
        fk.view.destroy({ children: true });
        pendingVisualUnlockIds.delete(fk.lockObj.id);
        soundFx.setMuted(!saveData.soundEnabled);
        soundFx.playLockUnlock();
        spawnGoldLockBurst(fk.targetX, fk.targetY);
        sandDirty = true;
        flyingKeyAnims.splice(i, 1);
      }
    }

    for (let i = pufferExitAnims.length - 1; i >= 0; i--) {
      const pe = pufferExitAnims[i];
      pe.elapsed += dt;
      const t = Math.min(1, pe.elapsed / pe.duration);
      const s = t < 0.25 ? 1 + 0.35 * (t / 0.25) : 1.35 * (1 - (t - 0.25) / 0.75);
      pe.view.scale.set(Math.max(0.05, s));
      pe.view.rotation = t * Math.PI * 3.5;
      pe.view.y -= 280 * dt;
      pe.view.x += 120 * dt;
      pe.view.alpha = 1 - t;
      if (t >= 1) {
        if (pe.view.parent) pe.view.parent.removeChild(pe.view);
        pe.view.destroy({ children: true });
        pufferExitAnims.splice(i, 1);
      }
    }

    if (sim.state === 'authored-preview' && !activeModal && !activeFlowScreen) {
      streamGfx.clear();
      soundFx.updatePourStream(false, 0);
      // Authored preview: settle sand only. No collection, no win/lose.
      sim.step(sim.isAuthored ? dt * 1000 : dt, 2);
      sandDirty = true;
    } else if (sim.state === 'playing' && !activeModal && !activeFlowScreen) {
      if (sim.isAuthored && sim.pufferFish && sim.pufferState?.justLanded) {
        sim.pufferState.justLanded = false;
        _pufferDropTimer = 0.28;
        renderStagingFloor(true);
      }
      const CONVEYOR_SPEED = 2.5;
      const CONVEYOR_REV_PER_SEC = (CONVEYOR_SPEED * 60) / (LOGICAL_W + 32);
      railway.updateBelt(dt, CONVEYOR_REV_PER_SEC);
      if (sim.isAuthored) {
        const slotCount = Math.max(1, sim.beltCapacity || 5);
        const gridLeft = boardX + pad;
        const gridRight = gridLeft + innerW;
        const catchHalf = 22; // ~bucketWidth * 0.4
        for (let seatIdx = 0; seatIdx < sim.belt.length; seatIdx++) {
          const seat = sim.belt[seatIdx];
          if (!seat || !seat.bucket) continue;
          if (!Number.isFinite(seat._beltPos)) {
            seat._beltPos = ((seatIdx / slotCount) + elapsedTime * CONVEYOR_REV_PER_SEC) % 1;
          } else {
            seat._beltPos = (seat._beltPos + dt * CONVEYOR_REV_PER_SEC) % 1;
          }
          const pos = seat._beltPos;
          const centerX = -56 + pos * (LOGICAL_W + 32) + 59;
          if (centerX + catchHalf < gridLeft || centerX - catchHalf > gridRight) {
            seat._gridMinX = null;
            seat._gridMaxX = null;
          } else {
            seat._gridMinX = Math.max(0, Math.floor(((centerX - catchHalf - gridLeft) / innerW) * sim.cols));
            seat._gridMaxX = Math.min(sim.cols - 1, Math.floor(((centerX + catchHalf - gridLeft) / innerW) * sim.cols));
          }
        }
      }
      const stepRes = sim.step(sim.isAuthored ? dt * 1000 : dt, 2);
      const events = sim.isAuthored ? (sim.lastDrainEvents || []) : (Array.isArray(stepRes) ? stepRes : []);
      if (sim.isAuthored && sim.caGrid) {
        sandDirty = true;
      } else if (events.length > 0 || sim.drainedTotal > 0) {
        sandDirty = true;
      }
      if (events.length > 0) {
        sfx.playGrain();
      }
      let maxFillRatio = 0;
      for (let i = 0; i < events.length; i++) {
        const ev = events[i];
        const seat = Number.isInteger(ev?.seatIndex) ? sim.belt?.[ev.seatIndex] : null;
        if (seat && seat.capacity > 0) {
          maxFillRatio = Math.max(maxFillRatio, seat.filled / seat.capacity);
        }
      }
      soundFx.setMuted(!saveData.soundEnabled);
      soundFx.updatePourStream(events.length > 0, maxFillRatio);
      streamGfx.clear();
      if (sim.isAuthored) {
        const DRAIN_PER_FRAME = 3;
        const cellW = innerW / sim.cols;
        const bottomY = boardY + boardH - pad - 2;
        const slotCount = Math.max(1, sim.beltCapacity || 5);
        const bySeat = new Map();
        for (let i = 0; i < events.length; i++) {
          const ev = events[i];
          if (!Number.isInteger(ev.seatIndex)) continue;
          let g = bySeat.get(ev.seatIndex);
          if (!g) {
            g = { count: 0, sumX: 0, colorId: ev.colorId };
            bySeat.set(ev.seatIndex, g);
          }
          g.count += 1;
          g.sumX += boardX + pad + ev.x * cellW + cellW / 2;
        }
        for (const [seatIdx, g] of bySeat.entries()) {
          const drainedCount = Math.min(DRAIN_PER_FRAME, g.count);
          const avgDrainX = g.sumX / g.count;
          const seatObj = sim.belt[seatIdx];
          const pos = Number.isFinite(seatObj?._beltPos)
            ? seatObj._beltPos
            : ((seatIdx / slotCount) + elapsedTime * CONVEYOR_REV_PER_SEC) % 1;
          let targetX = -56 + pos * (LOGICAL_W + 32) + 59 * BELT_CART_SCALE;
          let targetY = BELT_CART_Y + 12;
          for (const [id, v] of cartViews.entries()) {
            if (v._seatIndex === seatIdx) {
              const anim = beltEntryAnims.get(id);
              const liveV = anim?.flyView || v;
              targetX = liveV.x + 59 * (liveV.scale?.x ?? BELT_CART_SCALE);
              targetY = anim?.flyView ? anim.flyView.y + 12 : BELT_CART_Y + v.y + 12;
              break;
            }
          }
          const c = COLORS[g.colorId] || authoredPaletteOverride(g.colorId) || COLORS.gold;
          const col = c.hex ?? c.mid ?? 0xf5b700;
          const lightCol = c.light ?? col;
          const darkCol = c.dark ?? col;
          const ratio = drainedCount / DRAIN_PER_FRAME;
          const outerTopW = Math.max(7, 13 * ratio);
          const outerBotW = Math.max(3.5, 7 * ratio);
          const outerMidW = (outerTopW + outerBotW) * 0.5;
          const innerTopW = Math.max(2.5, 4.5 * ratio);
          const innerBotW = Math.max(1.5, 2.5 * ratio);
          const innerMidW = (innerTopW + innerBotW) * 0.5;
          const midY = (bottomY + targetY) * 0.5;
          const ctrlX = targetX - CONVEYOR_SPEED * 8;

          // Subtle bottom drain suction highlight glow along sandCanvas bottom edge
          streamGfx
            .ellipse(avgDrainX, bottomY - 1, outerTopW * 1.15, 5)
            .fill({ color: col, alpha: 0.24 })
            .ellipse(avgDrainX, bottomY - 1, innerTopW * 0.9, 2.5)
            .fill({ color: 0xffffff, alpha: 0.45 });

          // Layer 1: Soft, slightly wider translucent outer glow/ribbon (alpha = 0.25)
          streamGfx
            .moveTo(avgDrainX - outerTopW * 0.5, bottomY)
            .quadraticCurveTo(ctrlX - outerMidW * 0.5, midY, targetX - outerBotW * 0.5, targetY)
            .lineTo(targetX + outerBotW * 0.5, targetY)
            .quadraticCurveTo(ctrlX + outerMidW * 0.5, midY, avgDrainX + outerTopW * 0.5, bottomY)
            .closePath()
            .fill({ color: col, alpha: 0.25 });

          // Layer 2: Bright inner core (alpha = 0.85)
          streamGfx
            .moveTo(avgDrainX - innerTopW * 0.5, bottomY)
            .quadraticCurveTo(ctrlX - innerMidW * 0.5, midY, targetX - innerBotW * 0.5, targetY)
            .lineTo(targetX + innerBotW * 0.5, targetY)
            .quadraticCurveTo(ctrlX + innerMidW * 0.5, midY, avgDrainX + innerTopW * 0.5, bottomY)
            .closePath()
            .fill({ color: lightCol, alpha: 0.85 });

          // Layer 3: 2 animated dashed highlight strands flowing downward (dash [5, 7], offset ~ performance.now() * 0.22)
          const curveLen = Math.max(16, Math.hypot(targetX - avgDrainX, targetY - bottomY));
          const dashPeriod = 12; // 5px dash + 7px gap
          const dashLen = 5;
          const flowPx = (typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.22;
          const evalBez = (u, xOff) => {
            const inv = 1 - u;
            return {
              x: inv * inv * (avgDrainX + xOff) + 2 * inv * u * (ctrlX + xOff * 0.65) + u * u * (targetX + xOff * 0.4),
              y: inv * inv * bottomY + 2 * inv * u * midY + u * u * targetY,
            };
          };
          for (const strandOff of [-innerTopW * 0.45, innerTopW * 0.45]) {
            const phase = (flowPx + (strandOff > 0 ? 6 : 0)) % dashPeriod;
            for (let dist = -dashPeriod + phase; dist < curveLen; dist += dashPeriod) {
              const t0 = Math.max(0, dist / curveLen);
              const t1 = Math.min(1, (dist + dashLen) / curveLen);
              if (t1 <= t0) continue;
              const pA = evalBez(t0, strandOff);
              const pB = evalBez(t1, strandOff);
              streamGfx
                .moveTo(pA.x, pA.y)
                .lineTo(pB.x, pB.y)
                .stroke({ width: 1.4, color: 0xffffff, alpha: 0.78 });
            }
          }

          // Spawn 2-3 tiny (2x2px and 3x3px) stream grain particles along the curve (~160ms travel)
          const spawnCount = 2 + (Math.random() < 0.5 ? 1 : 0);
          const shadeChoices = [col, lightCol, darkCol];
          for (let sp = 0; sp < spawnCount && streamParticles.length < 180; sp++) {
            streamParticles.push({
              p0x: avgDrainX + (Math.random() - 0.5) * 6,
              p0y: bottomY,
              ctrlX,
              midY,
              targetX,
              targetY,
              t: 0,
              duration: 0.15 + Math.random() * 0.02,
              size: Math.random() < 0.5 ? 2 : 3,
              jitterAmp: (Math.random() - 0.5) * 5,
              phase: Math.random() * Math.PI * 2,
              color: shadeChoices[Math.floor(Math.random() * shadeChoices.length)],
            });
          }
        }

        // Advance & render stream grain particles along their quadratic bezier curve
        for (let i = streamParticles.length - 1; i >= 0; i--) {
          const sp = streamParticles[i];
          sp.t += dt / sp.duration;
          if (sp.t >= 1) {
            for (let k = 0; k < 3; k++) {
              spawnParticle(
                sp.targetX + (Math.random() - 0.5) * 10,
                sp.targetY - 2,
                (Math.random() - 0.5) * 80,
                -35 - Math.random() * 65,
                0.2,
                sp.color,
                2,
                260,
              );
            }
            streamParticles[i] = streamParticles[streamParticles.length - 1];
            streamParticles.pop();
            continue;
          }
          const u = sp.t;
          const inv = 1 - u;
          const bx = inv * inv * sp.p0x + 2 * inv * u * sp.ctrlX + u * u * sp.targetX
            + Math.sin(u * Math.PI * 3 + sp.phase) * sp.jitterAmp;
          const by = inv * inv * sp.p0y + 2 * inv * u * sp.midY + u * u * sp.targetY;
          streamGfx.rect(bx - sp.size * 0.5, by - sp.size * 0.5, sp.size, sp.size).fill({ color: sp.color, alpha: 0.92 });
        }
      } else {
        for (let i = 0; i < Math.min(events.length, 12); i++) {
          spawnDrainParticle(events[i]);
        }
      }

      // Sync TrackTrolleyCartViews with sim.belt
      const activeIds = new Set();
      if (sim.isAuthored) {
        for (let seatIdx = 0; seatIdx < sim.belt.length; seatIdx++) {
          const seat = sim.belt[seatIdx];
          if (seat && seat.bucket) {
            activeIds.add(`authored-seat-${seatIdx}-${seat.bucket.cellIndex}`);
          }
        }
      } else {
        for (const b of sim.belt) {
          activeIds.add(b.id);
        }
      }

      for (const [id, view] of cartViews.entries()) {
        if (!activeIds.has(id)) {
          const orphanAnim = beltEntryAnims.get(id);
          if (orphanAnim) {
            if (orphanAnim.squashView && orphanAnim.squashView.parent) {
              orphanAnim.squashView.parent.removeChild(orphanAnim.squashView);
              orphanAnim.squashView.destroy({ children: true });
            }
            if (orphanAnim.flyView && orphanAnim.flyView.parent) {
              orphanAnim.flyView.parent.removeChild(orphanAnim.flyView);
              orphanAnim.flyView.destroy({ children: true });
            }
            beltEntryAnims.delete(id);
          }
          // Trolley cleared! Spawn pop-out animation + pooled burst + micro-shake + chime
          sfx.playClear();
          if (elapsedTime - lastCompletionTime <= 3.0) {
            completionCombo += 1;
          } else {
            completionCombo = 1;
          }
          lastCompletionTime = elapsedTime;
          soundFx.setMuted(!saveData.soundEnabled);
          soundFx.playBucketCompletePop(completionCombo);
          soundFx.triggerHaptic([12, 20, 15]);
          if (completionCombo >= 2) {
            spawnComboCallout(view.x + 59 * BELT_CART_SCALE, BELT_CART_Y - 6, completionCombo);
          }
          shakeTrauma = Math.min(1, shakeTrauma + 0.25);
          const c = COLORS[view.colorKey] || authoredPaletteOverride(view.colorKey) || COLORS.gold;
          const popView = new TrackTrolleyCartView(view.colorKey, view.paletteOverride || null);
          popView.updateFill(1);
          popView.scale.set(BELT_CART_SCALE);
          popView.position.set(view.x, BELT_CART_Y + view.y);
          effects.addChild(popView);
          popExitAnims.push({ view: popView, elapsed: 0, duration: 0.16, baseScale: BELT_CART_SCALE });
          for (let p = 0; p < 14; p++) {
            spawnParticle(
              view.x + 59 * BELT_CART_SCALE,
              BELT_PULSE_Y,
              (Math.random() - 0.5) * 200,
              -70 - Math.random() * 150,
              0.42,
              c.light ?? c.hex,
              3.4,
              420,
            );
          }
          trackCartsLayer.removeChild(view);
          view.destroy({ children: true });
          cartViews.delete(id);
        }
      }

      if (sim.isAuthored) {
        const slotCount = Math.max(1, sim.beltCapacity || 5);
        for (let seatIdx = 0; seatIdx < sim.belt.length; seatIdx++) {
          const seat = sim.belt[seatIdx];
          if (!seat || !seat.bucket) continue;
          const id = `authored-seat-${seatIdx}-${seat.bucket.cellIndex}`;
          let view = cartViews.get(id);
          if (!view) {
            view = new TrackTrolleyCartView(seat.bucket.colorId, authoredPaletteOverride(seat.bucket.colorId));
            view.scale.set(0.58);
            view.alpha = 0.85;
            view._entryTime = 0;
            view._seatIndex = seatIdx;
            view.eventMode = 'static';
            view.cursor = 'pointer';
            view.on('pointerdown', () => {
              if (!clearTargetMode || sim.state !== 'playing' || activeModal || activeFlowScreen) return;
              const res = applyAuthoredClearBooster({
                sim,
                saveData,
                seatIndex: view._seatIndex,
                campaignLevelNumber: getCampaignLevelNumber(),
                coinCostOverride: BOOSTER_COIN_COST,
              });
              if (res.success) {
                clearTargetMode = false;
    magnetTargetMode = false;
                saveData = res.saveData;
                syncHud();
                updateBoosterBar();
                updateSlotPillLabel();
                sfx.playClear();
                sandDirty = true;
                showToast(res.usedStock ? 'Cleared 1 bucket!' : `Cleared 1 bucket (-${res.cost} coins)`);
              } else {
                showToast(
                  res.reason === 'insufficient_coins'
                    ? `Need ${res.needed} more coins!`
                    : 'Clear failed — no charge.',
                );
              }
            });
            cartViews.set(id, view);
            trackCartsLayer.addChild(view);
          }
          view._seatIndex = seatIdx;
          if (typeof view.update === 'function') view.update(dt);
          view._entryTime += dt;
          const pos = Number.isFinite(seat._beltPos)
            ? seat._beltPos
            : ((seatIdx / slotCount) + elapsedTime * ((2.5 * 60) / (LOGICAL_W + 32))) % 1;
          const beltX = -56 + pos * (LOGICAL_W + 32);
          const targetFill = seat.capacity > 0 ? seat.filled / seat.capacity : 0;
          view._visualFill = (view._visualFill ?? 0) + (targetFill - (view._visualFill ?? 0)) * Math.min(1, dt * 12);
          const entryAnim = beltEntryAnims.get(id);
          if (entryAnim && (entryAnim.anticipationElapsed < entryAnim.anticipationDuration || entryAnim.elapsed < entryAnim.duration)) {
            view.visible = false;
            view.x = beltX;
            view.y = 0;
            if (entryAnim.anticipationElapsed < entryAnim.anticipationDuration) {
              entryAnim.anticipationElapsed = Math.min(entryAnim.anticipationDuration, entryAnim.anticipationElapsed + dt);
              const ap = entryAnim.anticipationElapsed / entryAnim.anticipationDuration;
              if (entryAnim.squashView) {
                const sq = 1 - 0.12 * Math.sin(ap * Math.PI);
                const bs = entryAnim.squashView._baseScale || 0.6;
                entryAnim.squashView.scale.set(bs * (1 + (1 - sq) * 0.6), bs * sq);
              }
              if (entryAnim.anticipationElapsed >= entryAnim.anticipationDuration) {
                if (entryAnim.squashView && entryAnim.squashView.parent) {
                  entryAnim.squashView.parent.removeChild(entryAnim.squashView);
                  entryAnim.squashView.destroy({ children: true });
                }
                entryAnim.squashView = null;
                if (entryAnim.flyView) entryAnim.flyView.visible = true;
              }
            } else {
              entryAnim.elapsed = Math.min(entryAnim.duration, entryAnim.elapsed + dt);
              const t = entryAnim.elapsed / entryAnim.duration;
              const ease = 1 - Math.pow(1 - t, 3);
              if (entryAnim.flyView) {
                entryAnim.flyView.visible = true;
                entryAnim.flyView.x = entryAnim.startX + (beltX - entryAnim.startX) * ease;
                entryAnim.flyView.y = entryAnim.startY + (BELT_CART_Y - entryAnim.startY) * ease - Math.sin(t * Math.PI) * 32;
                const arcScale = 0.72 + 0.13 * Math.sin(t * Math.PI);
                entryAnim.flyView.scale.set(arcScale);
                entryAnim.flyView.updateFill(seat.capacity > 0 ? seat.filled / seat.capacity : 0);
              }
              if (entryAnim.elapsed >= entryAnim.duration) {
                if (entryAnim.flyView && entryAnim.flyView.parent) {
                  entryAnim.flyView.parent.removeChild(entryAnim.flyView);
                  entryAnim.flyView.destroy({ children: true });
                }
                beltEntryAnims.delete(id);
                view.visible = true;
              }
            }
          } else {
            view.visible = true;
            view.scale.x += (BELT_CART_SCALE - view.scale.x) * Math.min(1, dt * 14);
            view.scale.y = view.scale.x;
            view.alpha += (1 - view.alpha) * Math.min(1, dt * 12);
            const bounce = view._entryTime < 0.35 ? Math.sin((view._entryTime / 0.35) * Math.PI) * 5 : 0;
            const rattle = seat._blockedUnderSand ? Math.sin(performance.now() * 0.04) * 1.8 : 0;
            view.tint = seat._blockedUnderSand ? 0xcbd5e1 : 0xffffff;
            view.y = -bounce;
            view.x = beltX + rattle;
          }
          view.updateFill(view._visualFill, targetFill);
        }
      } else {
        for (const b of sim.belt) {
          let view = cartViews.get(b.id);
          if (!view) {
            view = new TrackTrolleyCartView(b.colorId);
            view.scale.set(0.75);
            view.alpha = 0.85;
            view._entryTime = 0;
            cartViews.set(b.id, view);
            trackCartsLayer.addChild(view);

            // 5 pooled dust particles when landing on the track
            for (let p = 0; p < 5; p++) {
              spawnParticle(
                28 + (Math.random() - 0.5) * 10,
                415 + (Math.random() - 0.5) * 6,
                -25 - Math.random() * 45,
                -15 - Math.random() * 35,
                0.32,
                0xd6c7b2,
                3 + Math.random() * 2,
              );
            }
          }
          if (typeof view.update === 'function') view.update(dt);
          view._entryTime += dt;
          // Smooth roll-in with scale easing and squash-settle bounce
          view.scale.x += (1 - view.scale.x) * Math.min(1, dt * 14);
          view.scale.y = view.scale.x;
          view.alpha += (1 - view.alpha) * Math.min(1, dt * 12);
          const bounce = view._entryTime < 0.35 ? Math.sin((view._entryTime / 0.35) * Math.PI) * 5 : 0;
          view.y = -bounce;
          view.x = -56 + b.pos * (LOGICAL_W + 32);
          view.updateFill(b.filled / b.capacity);
        }
      }

      updateSlotPillLabel();
      const occupiedCount = getOccupiedBeltCount();
      if (slotConfirmTimer > 0) {
        slotPillBg.tint = 0x22c55e;
        slotCounterPill.scale.set(1 + 0.03 * Math.sin(elapsedTime * 6));
      } else if (occupiedCount >= sim.beltCapacity) {
        slotPillBg.tint = 0xef4444;
        slotCounterPill.scale.set(1 + 0.045 * Math.sin(elapsedTime * 8));
      } else if (occupiedCount >= sim.beltCapacity - 1) {
        slotPillBg.tint = 0xf59e0b;
        slotCounterPill.scale.set(1 + 0.025 * Math.sin(elapsedTime * 5));
      } else {
        slotPillBg.tint = 0xffffff;
        slotCounterPill.scale.set(1);
      }

      const remRatio = sim.totalGrains > 0 ? sim.remainingGrains / sim.totalGrains : 1;
      if (remRatio > 0 && remRatio < 0.12) {
        finaleGlowFrame.visible = true;
        finaleGlowFrame.alpha = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(elapsedTime * 6));
      } else {
        finaleGlowFrame.visible = false;
      }
    } else {
      finaleGlowFrame.visible = false;
      streamGfx.clear();
      soundFx.updatePourStream(false, 0);
      const terminalEvent = popExitAnims.length === 0
        ? terminalGuard.shouldProcessTerminal(sim, {
            hasActiveFlowScreen: Boolean(activeFlowScreen),
            hasActiveModal: Boolean(activeModal),
          })
        : null;
      if (terminalEvent === 'won') {
        const wonLevelIndex = currentLevelIndex;
        const victory = applyAuthoredVictory({
          saveData,
          levelIndex: wonLevelIndex,
          extraSlotsBought,
          retriesUsed,
          isAuthoredMode,
        });
        saveData = victory.saveData;
        const result = victory.result;
        retriesUsed = 0;
        syncHud();
        sfx.playWin();
        soundFx.setMuted(!saveData.soundEnabled);
        soundFx.playWinFanfare();
        const confettiColors = [0xf03e3e, 0xf5b700, 0x38bdf8, 0x22c55e, 0xf472b6];
        for (let i = 0; i < 40; i++) {
          spawnParticle(
            LOGICAL_W / 2 + (Math.random() - 0.5) * 120,
            LOGICAL_H / 2 - 60,
            (Math.random() - 0.5) * 320,
            -120 - Math.random() * 240,
            1.1,
            confettiColors[i % confettiColors.length],
            4,
          );
        }
        let victoryNavHandled = false;
        showFlowScreen(
          new VictoryScreen({
            levelNumber: result.completedLevelId,
            coins: saveData.coins,
            hearts: saveData.hearts,
            starsEarned: victory.starsEarned,
            showStars: !isAuthoredMode,
            rewardCoins: victory.rewardCoins,
            hasNextLevel: result.hasNextLevel,
            allLevelsCompleted: result.allLevelsCompleted,
            onNextLevel: () => {
              if (victoryNavHandled) return;
              if (result.hasNextLevel) {
                victoryNavHandled = true;
                tryStartLevel(result.nextLevelIndex, false);
              }
            },
            onReplay: () => {
              if (victoryNavHandled) return;
              victoryNavHandled = true;
              const replayRes = selectLevel(saveData, wonLevelIndex);
              if (replayRes.allowed) {
                saveData = saveState(replayRes.saveData);
              }
              tryStartLevel(wonLevelIndex, false);
            },
            onHome: () => {
              if (victoryNavHandled) return;
              victoryNavHandled = true;
              terminalGuard.markVictoryHome(sim);
              openProgressionMap();
            },
            onSettings: () => openSettingsModal(),
          }),
        );
      } else if (terminalEvent === 'lost' && isAuthoredMode) {
        let lossResolved = false;
        const reviveCost = getReviveCost(sim.paidRevivesUsed ?? 0);
        const clearCount = saveData.boosters?.clear ?? 0;
        const shuffleCount = saveData.boosters?.shuffle ?? 0;
        const rescueKind = clearCount > 0 ? 'clear' : (shuffleCount > 0 ? 'shuffle' : null);
        showFlowScreen(
          new OutOfSlotModal({
            hearts: saveData.hearts,
            coins: saveData.coins,
            reviveCost,
            onRescuePowerUp: rescueKind
              ? () => {
                  if (lossResolved) return;
                  lossResolved = true;
                  terminalGuard.markLossRevived(sim);
                  sim.state = 'playing';
                  sim.isJamming = false;
                  sim.loseCheckFrames = 0;
                  sim.loseDelayRemainingMs = 0;
                  clearFlowScreen();
                  handleBoosterButtonPress(rescueKind);
                }
              : null,
            rescueLabel: rescueKind === 'clear' ? 'Use Clear Power-Up' : 'Use Shuffle Power-Up',
            onKeepPlaying: () => {
              if (lossResolved) return;
              const res = applyAuthoredRevive({ sim, saveData });
              if (res.success) {
                lossResolved = true;
                terminalGuard.markLossRevived(sim);
                saveData = res.saveData;
                syncHud();
                clearFlowScreen();
                updateSlotPillLabel();
                sfx.playClear();
              } else {
                showToast(
                  res.reason === 'insufficient_coins'
                    ? `Need ${res.needed} more coins!`
                    : 'Revive failed — no coins charged.',
                );
              }
            },
            onRetry: () => {
              if (lossResolved) return;
              lossResolved = true;
              terminalGuard.markLossDeclined(sim);
              saveData = applyAuthoredLossDecline({ saveData, intervalMs: heartIntervalMs });
              syncHud();
              clearFlowScreen();
              tryStartLevel(currentLevelIndex, true);
            },
            onHome: () => {
              if (lossResolved) return;
              lossResolved = true;
              terminalGuard.markLossDeclined(sim);
              saveData = applyAuthoredLossDecline({ saveData, intervalMs: heartIntervalMs });
              syncHud();
              clearFlowScreen();
              openProgressionMap();
            },
            onSettings: () => openSettingsModal(),
          }),
        );
      } else if (terminalEvent === 'lost') {
        saveData = saveState(consumeHeart(saveData));
        syncHud();
        showFlowScreen(
          new LevelFailedScreen({
            hearts: saveData.hearts,
            coins: saveData.coins,
            beltUsed: sim.belt.length,
            beltCapacity: sim.beltCapacity,
            onAddSlots: () => {
              if (saveData.coins >= 100) {
                saveData.coins -= 100;
                saveData = saveState(saveData);
                syncHud();
                sim.beltCapacity += 2;
                extraSlotsBought += 2;
                sim.state = 'playing';
                terminalGuard.markLossRevived(sim);
                clearFlowScreen();
              }
            },
            onTryAgain: () => tryStartLevel(currentLevelIndex, true),
            onHome: () => {
              terminalGuard.markLossDeclined(sim);
              openProgressionMap();
            },
            onSettings: () => openSettingsModal(),
          }),
        );
      }
    }

    // Damped micro screen-shake
    if (shakeTrauma > 0.001) {
      const mag = shakeTrauma * shakeTrauma * 5;
      upperArena.position.set((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
      shakeTrauma = Math.max(0, shakeTrauma - dt * 3.2);
    } else {
      upperArena.position.set(0, 0);
    }

    for (let i = departingTrolleys.length - 1; i >= 0; i--) {
      const d = departingTrolleys[i];
      if (d.phase === 'anticipation') {
        d.anticipationTime += dt;
        const p = Math.min(1, d.anticipationTime / 0.06);
        d.view.scale.set(1 + 0.08 * Math.sin(p * Math.PI), 1 - 0.1 * Math.sin(p * Math.PI));
        if (p >= 1) {
          d.view.scale.set(1);
          d.phase = 'fly';
        }
      } else {
        d.flyProgress = Math.min(1, d.flyProgress + dt * 5.2);
        const t = d.flyProgress;
        const ease = 1 - Math.pow(1 - t, 3);
        const targetX = 56;
        const targetY = BELT_PULSE_Y;
        d.view.x = d.startX + (targetX - d.startX) * ease;
        d.view.y = d.startY + (targetY - d.startY) * ease - Math.sin(t * Math.PI) * 34;
        d.view.scale.set(1 - 0.15 * ease);
        if (t >= 1) {
          effects.removeChild(d.view);
          d.view.destroy({ children: true });
          departingTrolleys.splice(i, 1);
          const idx = sim.tray.findIndex((item) => item.id === d.bucketId);
          if (idx !== -1 && sim.sendBucketToBelt(idx)) {
            renderStagingFloor(true);
          }
        }
      }
    }

    if (shuffleBounceTime > 0) {
      shuffleBounceTime = Math.max(0, shuffleBounceTime - dt);
      const p = shuffleBounceTime / 0.2;
      const s = 1 + 0.16 * Math.sin(p * Math.PI);
      for (const tv of trayBucketViews) {
        tv.scale.set(s * (tv._baseScale || 1));
      }
    }

    for (let i = pulseRings.length - 1; i >= 0; i--) {
      const pr = pulseRings[i];
      pr.elapsed += dt;
      const t = Math.min(1, pr.elapsed / pr.duration);
      pr.gfx.scale.set(1 + t * 1.6);
      pr.gfx.alpha = 1 - t;
      if (t >= 1) {
        if (pr.gfx.parent) pr.gfx.parent.removeChild(pr.gfx);
        pr.gfx.destroy();
        pulseRings.splice(i, 1);
      }
    }

    for (let i = iceParticles.length - 1; i >= 0; i--) {
      const ip = iceParticles[i];
      ip.elapsed += dt;
      ip.vy += 320 * dt;
      ip.gfx.x += ip.vx * dt;
      ip.gfx.y += ip.vy * dt;
      ip.gfx.rotation += ip.vr * dt;
      const t = Math.min(1, ip.elapsed / ip.duration);
      ip.gfx.alpha = 1 - t;
      ip.gfx.scale.set(1 - t * 0.45);
      if (t >= 1) {
        if (ip.gfx.parent) ip.gfx.parent.removeChild(ip.gfx);
        ip.gfx.destroy();
        iceParticles.splice(i, 1);
      }
    }

    for (let i = comboCallouts.length - 1; i >= 0; i--) {
      const cc = comboCallouts[i];
      cc.elapsed += dt;
      const t = Math.min(1, cc.elapsed / cc.duration);
      const ease = 1 - Math.pow(1 - t, 3);
      cc.view.y = cc.startY - 34 * ease;
      const s = t < 0.25 ? 0.7 + 0.55 * (t / 0.25) : 1.25 - 0.25 * ((t - 0.25) / 0.75);
      cc.view.scale.set(s);
      cc.view.alpha = t > 0.65 ? Math.max(0, 1 - (t - 0.65) / 0.35) : 1;
      if (t >= 1) {
        if (cc.view.parent) cc.view.parent.removeChild(cc.view);
        cc.view.destroy();
        comboCallouts.splice(i, 1);
      }
    }

    for (let i = popExitAnims.length - 1; i >= 0; i--) {
      const p = popExitAnims[i];
      p.elapsed += dt;
      const t = Math.min(1, p.elapsed / p.duration);
      const baseScale = p.baseScale ?? BELT_CART_SCALE;
      const s = baseScale * (t < 0.35 ? 1 + 0.25 * (t / 0.35) : 1.25 * (1 - (t - 0.35) / 0.65));
      p.view.scale.set(Math.max(0.01, s));
      p.view.alpha = 1 - t;
      if (t >= 1) {
        if (p.view.parent) p.view.parent.removeChild(p.view);
        p.view.destroy({ children: true });
        popExitAnims.splice(i, 1);
      }
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.gravity) p.vy += p.gravity * dt;
      p.gfx.x += p.vx * dt;
      p.gfx.y += p.vy * dt;
      p.gfx.alpha = Math.max(0, p.life / Math.min(0.25, p.maxLife));
      if (p.life <= 0) {
        p.gfx.visible = false;
        freeParticles.push(p.gfx);
        particles.splice(i, 1);
      }
    }

    if (!activeFlowScreen && !activeModal) {
      renderSand();
    }
  });
}

boot();
