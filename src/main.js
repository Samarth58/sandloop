import { Assets, Application, Container, FillGradient, Graphics, Sprite, Text, TextStyle, Texture } from 'pixi.js';
import { DS_COLORS, DS_FONTS } from './game/designSystem.js';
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
import { GAME_MODES, AUTHORED_BLOCKER_TOAST, resolveGameMode } from './game/runtimeConfig.js';
import {
  getAuthoredLevelByIndex0,
  getAuthoredLevelDescriptors,
  initAuthoredCampaign,
} from './game/authoredCampaign.js';
import { getRegisteredLevel, setActiveLevels } from './game/levelRegistry.js';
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
  // M2 mode selection: normal path = authored Control-20261117 campaign.
  // Legacy procedural levels only via explicit ?mode=legacy-dev (or the
  // sandloop_mode storage flag). No silent fallback: if authored data
  // cannot load, boot fails loudly instead of generating levels.
  const gameMode = resolveGameMode();
  const isAuthoredMode = gameMode === GAME_MODES.AUTHORED;
  if (isAuthoredMode) {
    try {
      const campaignModule = await import('./data/original/control-20261117.json');
      initAuthoredCampaign(campaignModule.default || campaignModule);
      setActiveLevels(getAuthoredLevelDescriptors());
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
      { offset: 0.45, color: DS_COLORS.skyBottom },
      { offset: 0.46, color: DS_COLORS.lowerTable },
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
  bg.rect(0, 0, LOGICAL_W, 446).fill(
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
  bg.rect(0, 446, LOGICAL_W, LOGICAL_H - 446).fill(DS_COLORS.lowerTable);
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
  let sim = new SandSimulation(
    isAuthoredMode ? getAuthoredLevelByIndex0(currentLevelIndex) : getRegisteredLevel(currentLevelIndex),
  );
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
    }
    return icon;
  };

  const makeCircleBtn = (x, y, iconKind, onTap) => {
    const c = new Container();
    c.position.set(x, y);
    c.eventMode = 'static';
    c.cursor = 'pointer';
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

  // Sand Board Frame (348 x 264) + Cached Offscreen Sand Canvas (Stitch sand-frame & conveyor-rim)
  const boardW = 348;
  const boardH = 264;
  const boardX = (LOGICAL_W - boardW) / 2;
  const boardY = 78;
  const pad = 10;
  const innerW = boardW - pad * 2;
  const innerH = boardH - pad * 2;

  const boardFrame = new Graphics();
  boardFrame
    .roundRect(boardX, boardY, boardW, boardH, 20)
    .fill(DS_COLORS.sandFrame)
    .stroke({ width: 4, color: DS_COLORS.conveyorRim });
  boardFrame
    .roundRect(boardX + 6, boardY + 6, boardW - 12, boardH - 12, 14)
    .stroke({ width: 2, color: DS_COLORS.tileBorder });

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
  const levelText = new Text({
    text: 'Level 1',
    style: new TextStyle({
      fontFamily: DS_FONTS.display,
      fontSize: 25,
      fontWeight: '400',
      fill: DS_COLORS.onSurface,
      stroke: { color: 0xffffff, width: 2.5 },
    }),
  });
  levelText.anchor.set(0.5);
  levelBadge.addChild(levelText);
  levelBadge.position.set(LOGICAL_W / 2, 34);

  // Continuous 3D Conveyor Belt (full-bleed 540px wide) + Belt Mask
  const railway = new RailwayTrackView(LOGICAL_W);
  railway.position.set(0, 354);

  const trackMask = new Graphics().rect(28, 336, LOGICAL_W - 56, 120).fill(0xffffff);
  const trackCartsLayer = new Container();
  trackCartsLayer.position.set(0, 366);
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
  slotCounterPill.position.set(LOGICAL_W / 2, 444);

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

  // Authored-mode banner: explains the isolated Unknown-parameter limits.
  const authoredBanner = new Container();
  authoredBanner.visible = isAuthoredMode;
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
  authoredBanner.position.set(LOGICAL_W / 2, 470);

  function showToast(msg) {
    toastText.text = msg;
    toastPill.visible = true;
    toastPill.alpha = 1;
    toastTimer = 2.0;
  }

  function updateSlotPillLabel() {
    // Authored: slot count is Unknown in the original game — never invent one.
    slotPillText.text = sim.isAuthored ? '?/?' : `${sim.belt.length}/${sim.beltCapacity}`;
    if (slotConfirmTimer > 0) {
      showToast(`Tap + again for +1 slot (-${SLOT_BOOST_COST} coins)`);
    }
  }

  slotCounterPill.on('pointerdown', () => {
    if (sim.isAuthored) {
      showToast(AUTHORED_BLOCKER_TOAST);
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
    authoredBanner,
    toastPill,
  );

  // Lower Bucket Tray: 5 column lanes matching Stitch Gameplay design
  const stagingGrid = new Container();
  stagingGrid.position.set(52, 494);
  lowerFloor.addChild(stagingGrid);

  const trayBucketViews = [];
  let prevEligibleIds = new Set();

  function authoredPaletteOverride(colorId) {
    const idx = Number(String(colorId).replace(/^c/, ''));
    const rgb = sim.level.paletteRgb && sim.level.paletteRgb[idx];
    if (!rgb) return null;
    return { light: rgb.light, mid: rgb.hex, dark: rgb.dark, stroke: rgb.stroke, accent: rgb.light };
  }

  // Authored bucket board: render the actual authored grid dimensions
  // and cells (type/value/direction/flags preserved in sim.tray).
  function renderAuthoredBucketBoard() {
    const board = sim.level.bucketBoard;
    const bw = board.width;
    const bh = board.height;
    const availW = 436;
    const availH = 392;
    const cellW = Math.min(84, Math.floor(availW / bw));
    const cellH = Math.min(76, Math.floor(availH / bh));
    const gap = 6;
    const totalW = bw * (cellW + gap) - gap;
    const originX = Math.max(0, (availW - totalW) / 2);
    const byIndex = new Map(sim.tray.map((b) => [b.cellIndex, b]));

    for (let i = 0; i < board.cells.length; i++) {
      const cx = originX + (i % bw) * (cellW + gap);
      const cy = Math.floor(i / bw) * (cellH + gap);
      const bucket = byIndex.get(i);
      const cellBg = new Graphics()
        .roundRect(cx, cy, cellW, cellH, 8)
        .fill(bucket ? { color: DS_COLORS.tileCell, alpha: 0.96 } : { color: DS_COLORS.lowerTable, alpha: 0.5 })
        .stroke({ width: 1.5, color: bucket ? DS_COLORS.surfaceLowest : DS_COLORS.tileBorder });
      stagingGrid.addChild(cellBg);
      if (!bucket) continue;

      const view = new HollowFloorTrolleyView(bucket.colorId, 'upright', authoredPaletteOverride(bucket.colorId));
      const s = Math.min(cellW / 72, cellH / 66);
      view.pivot.set(36, 36);
      view.scale.set(s);
      view.position.set(cx + cellW / 2, cy + cellH / 2);
      view.eventMode = 'static';
      view.cursor = 'pointer';
      view.on('pointerdown', () => {
        if (activeModal || activeFlowScreen) return;
        showToast(AUTHORED_BLOCKER_TOAST);
      });
      stagingGrid.addChild(view);

      // Direction preserved visually (rotation only; semantics Unknown).
      const arrow = new Graphics();
      const a = bucket.direction * (Math.PI / 2);
      arrow.poly([-4, -3, 5, 0, -4, 3]).fill(0xffffff);
      arrow.position.set(cx + cellW - 10, cy + 10);
      arrow.rotation = a;
      stagingGrid.addChild(arrow);

      const flagLetters = [
        bucket.flags?.isLock ? 'L' : '',
        bucket.flags?.isSticky ? 'S' : '',
        bucket.flags?.isDouble ? 'D' : '',
        bucket.flags?.isSwitch ? 'W' : '',
        bucket.flags?.isMix ? 'M' : '',
        bucket.cellType !== 1 ? `t${bucket.cellType}` : '',
      ].filter(Boolean).join(' ');
      if (flagLetters) {
        const flagText = new Text({
          text: flagLetters,
          style: new TextStyle({ fontFamily: DS_FONTS.mono, fontSize: 10, fontWeight: '700', fill: 0xffffff, stroke: { color: 0x0f172a, width: 2 } }),
        });
        flagText.position.set(cx + 4, cy + 3);
        stagingGrid.addChild(flagText);
      }
    }
  }

  function renderStagingFloor(animateFlips = false) {
    const old = stagingGrid.removeChildren();
    for (const c of old) c.destroy({ children: true });
    trayBucketViews.length = 0;

    if (sim.isAuthored) {
      renderAuthoredBucketBoard();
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

      trayBucketViews.push(bucketView);
      stagingGrid.addChild(bucketView);
    }

    prevEligibleIds = nextEligibleIds;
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
    if (isAuthoredMode) return; // authored banner explains the preview limits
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
      text: '• Tap an upright open bucket below to send it onto the belt.\n• Closed buckets flip open once the one above leaves.\n• Tap + on the belt counter (75 coins) for an extra slot.',
      style: new TextStyle({
        fontFamily: DS_FONTS.body,
        fontSize: 11,
        fill: 0x334155,
        lineHeight: 17,
        wordWrap: true,
        wordWrapWidth: 342,
      }),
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
    if (isAuthoredMode) {
      const level = getAuthoredLevelByIndex0(currentLevelIndex);
      if (!level.isAuthored || !Array.isArray(level.customGrid)) {
        throw new Error(`Authored campaign level ${currentLevelIndex + 1} is invalid; refusing procedural fallback.`);
      }
      sim = new SandSimulation(level);
    } else {
      sim = new SandSimulation(getRegisteredLevel(currentLevelIndex));
    }
    rebuildSandHashTable(sim.cols, sim.rows);
    sandDirty = true;
    levelText.text = isAuthoredMode ? `Level ${sim.level.campaignIndex}` : `Level ${sim.level.id}`;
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
    // Authored mechanic data: pre-filled belt buckets are rendered as
    // authored belt contents (static preview; slot semantics Unknown).
    if (sim.isAuthored && Array.isArray(sim.level.beltBucketData)) {
      for (const bb of sim.level.beltBucketData) {
        const view = new TrackTrolleyCartView(`c${bb.colorValue}`, authoredPaletteOverride(`c${bb.colorValue}`));
        view.scale.set(0.75);
        view.alpha = 0.9;
        const slotCount = Math.max(1, sim.level.beltBucketData.length);
        view.position.set(30 + ((bb.slot + 0.5) / slotCount) * (LOGICAL_W - 60), 0);
        trackCartsLayer.addChild(view);
        cartViews.set(`authored-beltbucket-${bb.slot}`, view);
      }
    }
    prevEligibleIds = new Set();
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
        const c =
          COLORS[colorId] ||
          (sim.isAuthored
            ? sim.level.paletteRgb[Number(String(colorId).replace(/^c/, ''))]
            : null);
        if (!c) continue;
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
    makeCircleBtn(16, 16, 'settings', () => openSettingsModal()),
    makeCircleBtn(58, 16, 'replay', () => {
      if (sim.state === 'playing' && (sim.drainedTotal > 0 || sim.belt.length > 0 || departingTrolleys.length > 0)) {
        openRestartConfirmation();
      } else {
        tryStartLevel(currentLevelIndex, true);
      }
    }),
    makeCircleBtn(100, 16, 'home', () => openProgressionMap())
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

  // Load initial level first, then show LoadingScreen on top until assets & min duration complete
  syncHud();
  loadLevel(currentLevelIndex);
  const loadingScreen = new LoadingScreen('v2.4.0');
  await showFlowScreen(loadingScreen, false);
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

    for (const tv of trayBucketViews) {
      if (typeof tv.update === 'function') tv.update(dt);
    }

    if (sim.state === 'authored-preview' && !activeModal && !activeFlowScreen) {
      // Authored preview: settle sand only. No collection, no win/lose.
      sim.step(dt, 2);
      sandDirty = true;
    } else if (sim.state === 'playing' && !activeModal && !activeFlowScreen) {
      railway.updateBelt(dt, 0.28);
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
        view.x = -56 + b.pos * (LOGICAL_W + 32);
        view.updateFill(b.filled / b.capacity);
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
    } else if (!activeFlowScreen && !activeModal && (sim.state === 'won' || sim.state === 'lost')) {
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
        const targetY = 392;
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
