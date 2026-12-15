import { Assets, Application, Container, FillGradient, Graphics, Sprite, Text, TextStyle, Texture } from 'pixi.js';
import { COLORS } from './game/colors.js';
import { createBevelButton, LevelFailedScreen, LoadingScreen, VictoryScreen } from './game/flowScreens.js';
import {
  canPlayWithHearts,
  consumeHeart,
  getNextHeartRemainingMs,
  HEART_FULL_COST,
  HEART_SINGLE_COST,
  refillHeartsWithCoins,
  syncHeartsRegen,
} from './game/heartsSystem.js';
import { getRegisteredLevel } from './game/levelRegistry.js';
import { HowToPlayModal, OutOfHeartsModal, ResetConfirmationModal, RestartConfirmationModal, SettingsModal } from './game/modals.js';
import { calculateLevelStars, completeLevel, selectLevel } from './game/progression.js';
import { LevelProgressionMapScreen } from './game/progressionScreens.js';
import { SandSimulation } from './game/sandSim.js';
import { loadSave, resetProgressState, saveState } from './game/saveSystem.js';
import { sfx } from './game/sfx.js';
import {
  HollowFloorTrolleyView,
  RailwayTrackView,
  TrackTrolleyCartView,
} from './game/railwayView.js';

const LOGICAL_W = 540;
const LOGICAL_H = 960;

async function boot() {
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
    background: '#dde6f5',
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
      { offset: 0, color: 0xb8bfce },
      { offset: 0.5, color: 0x9ea5b6 },
      { offset: 1, color: 0x848b9d },
    ],
  });
  const screenBg = new Graphics();
  const root = new Container();
  app.stage.addChild(screenBg, root);

  // Soft ambient studio glow behind the staging floor (gradient is owned by full-viewport screenBg)
  const bg = new Graphics();
  bg.circle(LOGICAL_W / 2, 660, 260).fill({ color: 0xcbd5e1, alpha: 0.16 });
  root.addChild(bg);

  const upperArena = new Container();
  const effects = new Container();
  const lowerFloor = new Container();
  const flowLayer = new Container();
  const modalLayer = new Container();
  root.addChild(upperArena, lowerFloor, effects, flowLayer, modalLayer);

  let saveData = syncHeartsRegen(loadSave());
  saveData = saveState(saveData);
  sfx.setEnabled(saveData.soundEnabled);
  let currentLevelIndex = saveData.currentLevelIndex;
  let activeFlowScreen = null;
  let activeModal = null;
  let sim = new SandSimulation(getRegisteredLevel(currentLevelIndex));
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
  const MAX_PARTICLES = 90;
  const departingTrolleys = [];
  let shakeTrauma = 0;
  let flowFadeElapsed = 1;
  let elapsedTime = 0;

  function spawnParticle(x, y, vx, vy, life, color, radius = 3) {
    let gfx = freeParticles.pop();
    if (!gfx) {
      if (particles.length >= MAX_PARTICLES) return;
      gfx = new Graphics().circle(0, 0, 1).fill(0xffffff);
      effects.addChild(gfx);
    }
    gfx.visible = true;
    gfx.tint = color;
    gfx.scale.set(radius);
    gfx.alpha = 1;
    gfx.position.set(x, y);
    particles.push({ gfx, vx, vy, life, maxLife: life });
  }

  // Top HUD with vector icons
  const hud = new Container();
  const pillTextStyle = new TextStyle({ fontFamily: 'system-ui, sans-serif', fontSize: 15, fontWeight: '800', fill: '#1e293b' });

  const drawVectorIcon = (kind) => {
    const icon = new Graphics();
    if (kind === 'settings') {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        icon.circle(Math.cos(a) * 6.5, Math.sin(a) * 6.5, 2.3).fill(0xffffff);
      }
      icon.circle(0, 0, 5.5).fill(0xffffff).circle(0, 0, 2.6).fill(0x38bdf8);
    } else if (kind === 'replay') {
      icon.arc(0, 0, 6.5, -Math.PI * 0.75, Math.PI * 0.75).stroke({ width: 2.4, color: 0xffffff });
      icon.poly([-6, -6, -1, -7, -5, -2]).fill(0xffffff);
    } else if (kind === 'home') {
      icon.poly([0, -8, -8, -1, 8, -1]).fill(0xffffff);
      icon.rect(-6, -1, 12, 8).fill(0xffffff);
      icon.rect(-2, 2, 4, 5).fill(0x38bdf8);
    }
    return icon;
  };

  const makeCircleBtn = (x, y, iconKind, onTap) => {
    const c = new Container();
    c.position.set(x, y);
    c.eventMode = 'static';
    c.cursor = 'pointer';
    let pressed = false;
    c.on('pointerdown', () => {
      pressed = true;
      c.scale.set(0.94);
    });
    c.on('pointerup', () => {
      c.scale.set(1);
      if (pressed) {
        pressed = false;
        onTap();
      }
    });
    c.on('pointerupoutside', () => {
      pressed = false;
      c.scale.set(1);
    });
    const g = new Graphics().circle(20, 20, 20).fill(0x38bdf8).stroke({ width: 2.5, color: 0xffffff });
    const icon = drawVectorIcon(iconKind);
    icon.position.set(20, 20);
    c.addChild(g, icon);
    return c;
  };

  const heartsPill = new Graphics().roundRect(330, 22, 86, 32, 16).fill(0xffffff).stroke({ width: 2, color: 0x94a3b8 });
  const heartVector = new Graphics()
    .circle(345, 36, 4.2).fill(0xef4444)
    .circle(352, 36, 4.2).fill(0xef4444)
    .poly([341, 38, 356, 38, 348.5, 46]).fill(0xef4444);
  const heartsText = new Text({ text: 'FULL', style: new TextStyle({ ...pillTextStyle, fill: '#ef4444', fontSize: 13 }) });
  heartsText.anchor.set(0.5);
  heartsText.position.set(383, 38);

  const coinsPill = new Graphics().roundRect(426, 22, 92, 32, 16).fill(0xffffff).stroke({ width: 2, color: 0x94a3b8 });
  const coinVector = new Graphics()
    .circle(443, 38, 6.5).fill(0xfbbf24).stroke({ width: 1.5, color: 0xb45309 })
    .circle(441.5, 36.5, 2).fill(0xfef08a);
  const coinsText = new Text({ text: '1000', style: new TextStyle({ ...pillTextStyle, fill: '#b45309', fontSize: 13 }) });
  coinsText.anchor.set(0.5);
  coinsText.position.set(481, 38);
  hud.addChild(heartsPill, heartVector, heartsText, coinsPill, coinVector, coinsText);

  // Sand Board Frame (380 x 280) + Cached Offscreen Sand Canvas
  const boardX = (LOGICAL_W - 380) / 2;
  const boardY = 96;
  const boardW = 380;
  const boardH = 280;
  const pad = 12;
  const innerW = boardW - pad * 2;
  const innerH = boardH - pad * 2;

  const boardFrame = new Graphics();
  boardFrame
    .roundRect(boardX, boardY, boardW, boardH, 22)
    .fill(0xc7b293)
    .stroke({ width: 14, color: 0xd4c3a8 });
  boardFrame
    .roundRect(boardX + 7, boardY + 7, boardW - 14, boardH - 14, 16)
    .stroke({ width: 2.5, color: 0xf3ead8 });

  const sandCanvas = document.createElement('canvas');
  sandCanvas.width = innerW;
  sandCanvas.height = innerH;
  const sandCtx = sandCanvas.getContext('2d');
  const sandTexture = Texture.from(sandCanvas);
  const sandSprite = new Sprite(sandTexture);
  sandSprite.position.set(boardX + pad, boardY + pad);
  const sandMask = new Graphics().roundRect(boardX + pad, boardY + pad, innerW, innerH, 12).fill(0xffffff);
  sandSprite.mask = sandMask;

  const levelBadge = new Container();
  const levelBg = new Graphics().roundRect(-64, -16, 128, 32, 12).fill(0xffffff).stroke({ width: 2.5, color: 0x8b9bb4 });
  const levelText = new Text({ text: 'Level 1', style: pillTextStyle });
  levelText.anchor.set(0.5);
  levelBadge.addChild(levelBg, levelText);
  levelBadge.position.set(LOGICAL_W / 2, boardY);

  // Railway Track (full-bleed 540px wide) + Tunnel Mask
  const railway = new RailwayTrackView(LOGICAL_W);
  railway.position.set(0, 386);

  const trackMask = new Graphics().rect(24, 360, LOGICAL_W - 48, 120).fill(0xffffff);
  const trackCartsLayer = new Container();
  trackCartsLayer.position.set(0, 394);
  trackCartsLayer.mask = trackMask;

  // Interactive Slot Counter & Booster Pill ("0/5  +1 (75●)") with 2-tap confirm
  const SLOT_BOOST_COST = 75;
  const slotCounterPill = new Container();
  slotCounterPill.eventMode = 'static';
  slotCounterPill.cursor = 'pointer';
  const slotPillBg = new Graphics().roundRect(-72, -15, 144, 30, 15).fill(0x1e293b).stroke({ width: 2, color: 0x8b9bb4 });
  const slotPillText = new Text({
    text: `0/5  +1 (${SLOT_BOOST_COST}●)`,
    style: new TextStyle({ fontFamily: '"Source Code Pro", monospace', fontSize: 12.5, fontWeight: '800', fill: '#f8fafc' }),
  });
  slotPillText.anchor.set(0.5);
  slotCounterPill.addChild(slotPillBg, slotPillText);
  slotCounterPill.position.set(LOGICAL_W / 2, 474);

  // Floating non-blocking status toast (e.g. "Need 25 more coins!")
  const toastPill = new Container();
  toastPill.position.set(LOGICAL_W / 2, 438);
  toastPill.visible = false;
  const toastBg = new Graphics().roundRect(-124, -14, 248, 28, 14).fill(0x0f172a).stroke({ width: 1.5, color: 0xf87171 });
  const toastText = new Text({
    text: '',
    style: new TextStyle({ fontFamily: 'system-ui, sans-serif', fontSize: 12, fontWeight: '800', fill: '#fef2f2' }),
  });
  toastText.anchor.set(0.5);
  toastPill.addChild(toastBg, toastText);

  function showToast(msg) {
    toastText.text = msg;
    toastPill.visible = true;
    toastPill.alpha = 1;
    toastTimer = 2.0;
  }

  function updateSlotPillLabel() {
    if (slotConfirmTimer > 0) {
      slotPillText.text = `Tap +1 (-${SLOT_BOOST_COST}●)?`;
    } else if (sim.beltCapacity >= 8) {
      slotPillText.text = `${sim.belt.length}/${sim.beltCapacity} MAX`;
    } else {
      slotPillText.text = `${sim.belt.length}/${sim.beltCapacity}  +1 (${SLOT_BOOST_COST}●)`;
    }
  }

  slotCounterPill.on('pointerdown', () => {
    if (sim.state !== 'playing' || activeFlowScreen || activeModal) return;
    if (sim.beltCapacity >= 8) {
      slotShakeTime = 0.25;
      showToast('Max 8 railway slots reached!');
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
  });

  upperArena.addChild(
    hud,
    boardFrame,
    sandMask,
    sandSprite,
    levelBadge,
    railway,
    trackMask,
    trackCartsLayer,
    slotCounterPill,
    toastPill,
  );

  // Lower Staging Floor: 4 lanes x 2 rows
  const stagingGrid = new Container();
  stagingGrid.position.set(76, 520);
  lowerFloor.addChild(stagingGrid);

  function renderStagingFloor() {
    const old = stagingGrid.removeChildren();
    for (const c of old) c.destroy({ children: true });

    const colW = 104;
    const rowH = 132;
    const maxVisible = Math.min(sim.tray.length, 8);
    for (let i = 0; i < maxVisible; i++) {
      const col = i % 4;
      const row = Math.floor(i / 4);
      const b = sim.tray[i];
      const trolley = new HollowFloorTrolleyView(b.colorId);
      trolley.position.set(col * colW, row * rowH);
      trolley.on('pointerdown', () => {
        if (trolley._departing) return;
        if (sim.belt.length + departingTrolleys.length >= sim.beltCapacity) return;
        dismissOnboarding();
        trolley._departing = true;
        trolley.eventMode = 'none';
        sfx.playTap();

        const globalPos = trolley.getGlobalPosition();
        const localPos = effects.toLocal(globalPos);
        stagingGrid.removeChild(trolley);
        trolley.pivot.set(44, 52);
        trolley.position.set(localPos.x + 44, localPos.y + 52);
        effects.addChild(trolley);

        departingTrolleys.push({
          view: trolley,
          bucketId: b.id,
          phase: 'anticipation',
          anticipationTime: 0,
          straightDist: 0,
        });
      });
      stagingGrid.addChild(trolley);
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
    activeModal = new OutOfHeartsModal({
      width: LOGICAL_W,
      height: LOGICAL_H,
      coins: saveData.coins,
      hearts: saveData.hearts,
      getHearts: () => saveData.hearts,
      getRemainingMs: () => {
        saveData = syncHeartsRegen(saveData);
        if (saveData.hearts > 0) {
          saveData = saveState(saveData);
          syncHud();
        }
        return getNextHeartRemainingMs(saveData);
      },
      onBuyOne: () => {
        const res = refillHeartsWithCoins(saveData, { amount: 1, cost: HEART_SINGLE_COST });
        if (res.success) {
          saveData = saveState(res.saveData);
          syncHud();
          clearModal();
          loadLevel(pendingIndex);
        }
      },
      onBuyFull: () => {
        const res = refillHeartsWithCoins(saveData, { amount: 5, cost: HEART_FULL_COST });
        if (res.success) {
          saveData = saveState(res.saveData);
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
    const check = canPlayWithHearts(saveData);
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
    activeModal = new RestartConfirmationModal({
      width: LOGICAL_W,
      height: LOGICAL_H,
      onCancel: () => clearModal(),
      onConfirmRestart: () => {
        clearModal();
        tryStartLevel(currentLevelIndex, true);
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
    if (saveData.onboardingSeen || currentLevelIndex !== 0 || onboardingCard) return;
    const cardW = 468;
    const cardH = 124;
    const card = new Container();
    card.position.set((LOGICAL_W - cardW) / 2, LOGICAL_H - cardH - 18);

    const bgCard = new Graphics()
      .roundRect(0, 3, cardW, cardH, 16)
      .fill(0x0c4a6e)
      .roundRect(0, 0, cardW, cardH, 16)
      .fill(0xffffff)
      .stroke({ width: 2, color: 0x38bdf8 });

    const title = new Text({
      text: 'How to Play Sand Loop',
      style: new TextStyle({ fontFamily: 'Boogaloo, system-ui, sans-serif', fontSize: 19, fontWeight: '400', fill: 0x0f172a }),
    });
    title.position.set(16, 10);

    const tips = new Text({
      text: '• Tap a trolley below to send it onto the railway.\n• Trolleys vacuum matching sand. Full track loses!\n• Tap +1 (75●) to buy an extra slot when tight.',
      style: new TextStyle({ fontFamily: 'system-ui, sans-serif', fontSize: 12, fontWeight: '600', fill: 0x334155, lineHeight: 18 }),
    });
    tips.position.set(16, 36);

    const gotItBtn = createBevelButton('Got It', 88, 34, 0x22c55e, 0x15803d, () => dismissOnboarding(), 0xffffff, 15);
    gotItBtn.position.set(cardW - 102, 10);

    card.addChild(bgCard, title, tips, gotItBtn);
    onboardingCard = card;
    effects.addChild(card);
  }

  function openProgressionMap() {
    showFlowScreen(
      new LevelProgressionMapScreen({
        saveData,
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

  function loadLevel(index) {
    currentLevelIndex = index;
    extraSlotsBought = 0;
    sim = new SandSimulation(getRegisteredLevel(currentLevelIndex));
    rebuildSandHashTable(sim.cols, sim.rows);
    sandDirty = true;
    levelText.text = `Level ${sim.level.id}`;
    slotConfirmTimer = 0;
    updateSlotPillLabel();
    clearFlowScreen();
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
    shakeTrauma = 0;
    slotShakeTime = 0;
    upperArena.position.set(0, 0);
    for (const view of cartViews.values()) {
      trackCartsLayer.removeChild(view);
      view.destroy({ children: true });
    }
    cartViews.clear();
    renderStagingFloor();
    renderSand();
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

  function renderSand() {
    if (!sandDirty || !sandCtx) return;
    sandDirty = false;

    const cellW = innerW / sim.cols;
    const cellH = innerH / sim.rows;

    sandCtx.fillStyle = '#3d4048';
    sandCtx.fillRect(0, 0, innerW, innerH);

    for (let y = 0; y < sim.rows; y++) {
      for (let x = 0; x < sim.cols; x++) {
        const i = sim.idx(x, y);
        const colorId = sim.grid[i];
        if (!colorId) continue;
        const c = COLORS[colorId];
        const h = sandHashTable[i];
        const shade = h < 0.22 ? c.dark : h > 0.78 ? c.light : c.hex;
        const gx = x * cellW;
        const gy = y * cellH;

        sandCtx.fillStyle = toCssHex(shade);
        sandCtx.fillRect(gx, gy, cellW + 0.5, cellH + 0.5);

        if (y > 0 && !sim.grid[i - sim.cols]) {
          sandCtx.fillStyle = toCssHex(c.light);
          sandCtx.globalAlpha = 0.75;
          sandCtx.fillRect(gx, gy, cellW + 0.5, 1.2);
          sandCtx.globalAlpha = 1;
        }
        if (colorId === 'coral' && (x + y) % 2 === 0) {
          sandCtx.fillStyle = toCssHex(c.light);
          sandCtx.globalAlpha = 0.22;
          sandCtx.fillRect(gx, gy, cellW * 0.5, cellH * 0.5);
          sandCtx.globalAlpha = 1;
        } else if (colorId === 'pink' && x % 2 === 0 && y % 2 === 0) {
          sandCtx.fillStyle = toCssHex(c.light);
          sandCtx.globalAlpha = 0.24;
          sandCtx.fillRect(gx + cellW * 0.2, gy + cellH * 0.2, cellW * 0.5, cellH * 0.5);
          sandCtx.globalAlpha = 1;
        } else if (colorId === 'red' && (x + y) % 3 === 0) {
          sandCtx.fillStyle = toCssHex(c.dark);
          sandCtx.globalAlpha = 0.24;
          sandCtx.fillRect(gx, gy, cellW * 0.6, cellH * 0.6);
          sandCtx.globalAlpha = 1;
        } else if (colorId === 'sky' && y % 2 === 0) {
          sandCtx.fillStyle = toCssHex(c.light);
          sandCtx.globalAlpha = 0.16;
          sandCtx.fillRect(gx, gy, cellW, cellH * 0.45);
          sandCtx.globalAlpha = 1;
        } else if (colorId === 'mint' && x % 2 === 0) {
          sandCtx.fillStyle = toCssHex(c.dark);
          sandCtx.globalAlpha = 0.16;
          sandCtx.fillRect(gx, gy, cellW * 0.45, cellH);
          sandCtx.globalAlpha = 1;
        } else if (colorId === 'gold' && (x + y * 2) % 4 === 0) {
          sandCtx.fillStyle = toCssHex(c.dark);
          sandCtx.globalAlpha = 0.24;
          sandCtx.fillRect(gx + cellW * 0.2, gy + cellH * 0.2, cellW * 0.5, cellH * 0.5);
          sandCtx.globalAlpha = 1;
        } else if (colorId === 'violet' && (x - y + 64) % 3 === 0) {
          sandCtx.fillStyle = toCssHex(c.light);
          sandCtx.globalAlpha = 0.22;
          sandCtx.fillRect(gx, gy, cellW * 0.55, cellH * 0.55);
          sandCtx.globalAlpha = 1;
        } else if (colorId === 'peach' && x % 2 === 1 && y % 2 === 1) {
          sandCtx.fillStyle = toCssHex(c.dark);
          sandCtx.globalAlpha = 0.22;
          sandCtx.fillRect(gx + cellW * 0.25, gy + cellH * 0.25, cellW * 0.5, cellH * 0.5);
          sandCtx.globalAlpha = 1;
        }
        if (h > 0.68) {
          sandCtx.fillStyle = toCssHex(c.light);
          sandCtx.globalAlpha = 0.25;
          sandCtx.beginPath();
          sandCtx.arc(gx + cellW * h, gy + cellH * sandHashYTable[i], 0.7, 0, Math.PI * 2);
          sandCtx.fill();
          sandCtx.globalAlpha = 1;
        }
      }
    }

    sandTexture.source.update();
  }

  function spawnDrainParticle(ev) {
    const cellW = innerW / sim.cols;
    const c = COLORS[ev.colorId];
    const sx = boardX + pad + ev.x * cellW + cellW / 2;
    const sy = boardY + boardH - pad;
    const targetX = 30 + ev.bucketPos * (LOGICAL_W - 60);
    spawnParticle(
      sx,
      sy,
      (targetX - sx) * 6 + (Math.random() - 0.5) * 30,
      (395 - sy) * 6,
      0.2,
      c.light,
      3,
    );
  }

  hud.addChild(
    makeCircleBtn(24, 18, 'settings', () => openSettingsModal()),
    makeCircleBtn(74, 18, 'replay', () => {
      if (sim.state === 'playing' && (sim.drainedTotal > 0 || sim.belt.length > 0 || departingTrolleys.length > 0)) {
        openRestartConfirmation();
      } else {
        tryStartLevel(currentLevelIndex, true);
      }
    }),
    makeCircleBtn(124, 18, 'home', () => openProgressionMap())
  );

  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && activeModal) {
        if (typeof activeModal.onEscape === 'function') {
          activeModal.onEscape();
        } else {
          clearModal();
        }
      }
    });
  }

  // Show LoadingScreen on boot before loading the level so gameplay never flashes underneath
  const loadingScreen = new LoadingScreen('v2.4.0');
  await showFlowScreen(loadingScreen, false);

  syncHud();
  loadLevel(currentLevelIndex);
  const preloadUrls = [
    '/images/loading_trolley_bg.jpg',
    '/images/victory_trolley_bg.jpg',
    '/images/failed_trolley_bg.jpg',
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

  const loadTicker = (ticker) => {
    const dt = Math.min(ticker.deltaMS / 1000, 0.05);
    const targetProgress = assetsReady ? 1 : 0.15 + 0.75 * (loadedAssets / preloadUrls.length);
    visualProgress += (targetProgress - visualProgress) * Math.min(1, dt * 8);
    if (assetsReady && visualProgress > 0.985) {
      visualProgress = 1;
    }
    loadingScreen.setProgress(visualProgress);
    if (assetsReady && visualProgress >= 1) {
      app.ticker.remove(loadTicker);
      clearFlowScreen();
      showOnboardingIfFirstRun();
    }
  };
  app.ticker.add(loadTicker);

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

  app.ticker.add((ticker) => {
    const dt = Math.min(ticker.deltaMS / 1000, 0.05);

    heartSyncAccum += dt;
    if (heartSyncAccum >= 1) {
      heartSyncAccum = 0;
      const synced = syncHeartsRegen(saveData);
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

    if (sim.state === 'playing' && !activeModal && !activeFlowScreen) {
      const events = sim.step(dt, 2);
      if (events.length > 0 || sim.drainedTotal > 0) {
        sandDirty = true;
      }
      if (events.length > 0) {
        sfx.playGrain();
      }
      for (let i = 0; i < Math.min(events.length, 6); i++) {
        spawnDrainParticle(events[i]);
      }

      // Sync TrackTrolleyCartViews with sim.belt
      const activeIds = new Set(sim.belt.map((b) => b.id));
      for (const [id, view] of cartViews.entries()) {
        if (!activeIds.has(id)) {
          // Trolley cleared! Spawn pooled burst + micro-shake + chime
          sfx.playClear();
          shakeTrauma = Math.min(1, shakeTrauma + 0.35);
          const c = COLORS[view.colorKey] || COLORS.gold;
          for (let p = 0; p < 10; p++) {
            spawnParticle(
              view.x + 45,
              405,
              (Math.random() - 0.5) * 180,
              -60 - Math.random() * 140,
              0.45,
              c.light,
              3.5,
            );
          }
          trackCartsLayer.removeChild(view);
          view.destroy({ children: true });
          cartViews.delete(id);
        }
      }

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
        view._entryTime += dt;
        // Smooth roll-in with scale easing and squash-settle bounce
        view.scale.x += (1 - view.scale.x) * Math.min(1, dt * 14);
        view.scale.y = view.scale.x;
        view.alpha += (1 - view.alpha) * Math.min(1, dt * 12);
        const bounce = view._entryTime < 0.35 ? Math.sin((view._entryTime / 0.35) * Math.PI) * 5 : 0;
        view.y = -bounce;
        view.x = -60 + b.pos * (LOGICAL_W + 40);
        view.setFill(b.filled / b.capacity);
        view.updateStride(dt, 162);
      }

      updateSlotPillLabel();
      if (slotConfirmTimer > 0) {
        slotPillBg.tint = 0x22c55e;
        slotCounterPill.scale.set(1 + 0.03 * Math.sin(elapsedTime * 6));
      } else if (sim.belt.length >= sim.beltCapacity) {
        slotPillBg.tint = 0xef4444;
        slotCounterPill.scale.set(1 + 0.045 * Math.sin(elapsedTime * 8));
      } else if (sim.belt.length >= sim.beltCapacity - 1) {
        slotPillBg.tint = 0xf59e0b;
        slotCounterPill.scale.set(1 + 0.025 * Math.sin(elapsedTime * 5));
      } else {
        slotPillBg.tint = 0xffffff;
        slotCounterPill.scale.set(1);
      }
    } else if (!activeFlowScreen && !activeModal) {
      if (sim.state === 'won') {
        const wonLevelIndex = currentLevelIndex;
        const starsEarned = calculateLevelStars({ extraSlotsBought, retriesUsed });
        const result = completeLevel(saveData, wonLevelIndex, { stars: starsEarned, rewardCoins: 50 });
        saveData = saveState(result.saveData);
        retriesUsed = 0;
        syncHud();
        sfx.playWin();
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
        showFlowScreen(
          new VictoryScreen({
            levelNumber: result.completedLevelId,
            coins: saveData.coins,
            hearts: saveData.hearts,
            starsEarned,
            rewardCoins: 50,
            hasNextLevel: result.hasNextLevel,
            allLevelsCompleted: result.allLevelsCompleted,
            onNextLevel: () => {
              if (result.hasNextLevel) {
                tryStartLevel(result.nextLevelIndex, false);
              }
            },
            onReplay: () => {
              const replayRes = selectLevel(saveData, wonLevelIndex);
              if (replayRes.allowed) {
                saveData = saveState(replayRes.saveData);
              }
              tryStartLevel(wonLevelIndex, false);
            },
            onHome: () => openProgressionMap(),
            onSettings: () => openSettingsModal(),
          }),
        );
      } else {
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
                clearFlowScreen();
              }
            },
            onTryAgain: () => tryStartLevel(currentLevelIndex, true),
            onHome: () => openProgressionMap(),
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
      const speed = 520;
      if (d.phase === 'anticipation') {
        d.anticipationTime += dt;
        const p = Math.min(1, d.anticipationTime / 0.06);
        d.view.scale.set(1 + 0.08 * Math.sin(p * Math.PI), 1 - 0.1 * Math.sin(p * Math.PI));
        if (p >= 1) {
          d.view.scale.set(1);
          d.phase = 'straight';
        }
      } else if (d.phase === 'straight') {
        const step = speed * dt;
        d.view.y -= step;
        d.straightDist += step;
        if (d.straightDist >= 55) {
          d.phase = 'left';
        }
      } else {
        d.view.x -= speed * 1.25 * dt;
        d.view.rotation += (-Math.PI / 2 - d.view.rotation) * Math.min(1, dt * 14);
        if (d.view.x < -110) {
          effects.removeChild(d.view);
          d.view.destroy({ children: true });
          departingTrolleys.splice(i, 1);
          const idx = sim.tray.findIndex((item) => item.id === d.bucketId);
          if (idx !== -1 && sim.sendBucketToBelt(idx)) {
            renderStagingFloor();
          }
        }
      }
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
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
