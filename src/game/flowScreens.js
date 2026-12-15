import { Assets, Container, FillGradient, Graphics, Sprite, Text, TextStyle } from 'pixi.js';
import { TrackTrolleyCartView } from './railwayView.js';

export const TOKENS = {
  lightPrimary: 0x0c69a8,
  lightTertiary: 0x15803d,
  actionGreen: 0x22c55e,
  actionGreenDeep: 0x15803d,
  goldCoin: 0xf5b700,
  goldCoinDeep: 0xb87e00,
  bucketRed: 0xf03e3e,
  bucketRedDeep: 0xb51e1e,
  surfaceLowest: 0xffffff,
  tileBorder: 0xc3d5ee,
  inverseSurface: 0x1e293b,
  inverseOnSurface: 0xf8fafc,
  heartRed: 0xef4444,
  onWarning: 0x451a03,
};

const KEY_ART_URLS = {
  loading: '/images/loading_trolley_bg.jpg',
  victory: '/images/victory_trolley_bg.jpg',
  level_failed: '/images/failed_trolley_bg.jpg',
};

export class FullBleedKeyArtScreen extends Container {
  constructor(kind) {
    super();
    this.eventMode = 'static';
    this.kind = kind;
    this.bgContainer = new Container();
    this.uiLayer = new Container();
    this.bgSprite = null;
    this.baseBgScale = 1;
    this.elapsed = 0;
    this.addChild(this.bgContainer, this.uiLayer);
  }

  async mount(width = 540, height = 960) {
    try {
      const texture = await Assets.load(KEY_ART_URLS[this.kind]);
      const bg = new Sprite(texture);
      const scale = Math.max(width / texture.width, height / texture.height);
      this.baseBgScale = scale;
      bg.scale.set(scale);
      bg.anchor.set(0.5);
      bg.position.set(width / 2, height / 2);
      this.bgSprite = bg;
      this.bgContainer.addChild(bg);
    } catch {
      // Fallback gradient if image asset is not yet available
      const fallback = new Graphics()
        .rect(0, 0, width, height)
        .fill(
          new FillGradient({
            type: 'linear',
            start: { x: 0, y: 0 },
            end: { x: 0, y: 1 },
            colorStops: [
              { offset: 0, color: 0x0f172a },
              { offset: 0.6, color: 0x1e293b },
              { offset: 1, color: 0xd97706 },
            ],
          }),
        );
      this.bgContainer.addChild(fallback);
    }
    this.buildUI(width, height);
  }

  buildUI(_width, _height) {
    // Subclasses populate top banner (y: 24..210) and bottom dock (y: 710..936)
    // leaving y: 210..710 completely open for the 3D trolley & miner showcase.
  }

  update(dt) {
    this.elapsed += dt;
    if (this.bgSprite) {
      const breath = 1 + 0.02 * (1 - Math.cos(this.elapsed * 0.7));
      this.bgSprite.scale.set(this.baseBgScale * breath);
    }
  }
}

export class LoadingProgressBar extends Container {
  constructor() {
    super();
    this.barWidth = 260;
    this.barHeight = 24;
    this.fill = new Graphics();

    const bevel = new Graphics()
      .roundRect(0, 2, this.barWidth, this.barHeight, 12)
      .fill(TOKENS.lightPrimary);
    const track = new Graphics()
      .roundRect(0, 0, this.barWidth, this.barHeight, 12)
      .fill(TOKENS.surfaceLowest)
      .stroke({ width: 2, color: TOKENS.lightPrimary });

    this.addChild(bevel, track, this.fill);
    this.setProgress(0);
  }

  setProgress(ratio) {
    if (!this.fill || this.fill.destroyed) return;
    const clamped = Math.max(0, Math.min(1, ratio));
    const innerWidth = Math.max(14, (this.barWidth - 8) * clamped);
    this.fill
      .clear()
      .roundRect(4, 4, innerWidth, this.barHeight - 8, 8)
      .fill(TOKENS.actionGreen)
      .stroke({ width: 1.5, color: TOKENS.actionGreenDeep });
  }
}

export function createBevelButton(
  label,
  width,
  height,
  fillColor,
  bevelColor,
  onTap,
  textColor = 0xffffff,
  fontSize = 22,
) {
  const btn = new Container();
  btn.eventMode = 'static';
  btn.cursor = 'pointer';

  const bg = new Graphics()
    .roundRect(0, 4, width, height, 14)
    .fill(bevelColor)
    .roundRect(0, 0, width, height, 14)
    .fill(fillColor)
    .stroke({ width: 2, color: bevelColor });

  const text = new Text({
    text: label,
    style: new TextStyle({
      fontFamily: 'Boogaloo, system-ui, sans-serif',
      fontSize,
      fontWeight: '400',
      fill: textColor,
    }),
  });
  text.anchor.set(0.5);
  text.position.set(width / 2, height / 2);

  let pressed = false;
  btn.on('pointerover', () => {
    btn.scale.set(1.03);
  });
  btn.on('pointerout', () => {
    btn.scale.set(1);
  });
  btn.on('pointerdown', () => {
    pressed = true;
    btn.y += 2;
    btn.scale.set(0.97);
  });
  btn.on('pointerup', () => {
    if (!pressed) return;
    pressed = false;
    btn.y -= 2;
    btn.scale.set(1.03);
    onTap();
  });
  btn.on('pointerupoutside', () => {
    if (!pressed) return;
    pressed = false;
    btn.y -= 2;
    btn.scale.set(1);
  });

  btn.addChild(bg, text);
  return btn;
}

export function drawVectorGlyph(kind, color = 0x0c69a8, bgHole = 0xffffff) {
  const g = new Graphics();
  if (kind === 'settings') {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      g.circle(Math.cos(a) * 6.5, Math.sin(a) * 6.5, 2.3).fill(color);
    }
    g.circle(0, 0, 5.5).fill(color).circle(0, 0, 2.5).fill(bgHole);
  } else if (kind === 'replay') {
    g.arc(0, 0, 6.5, -Math.PI * 0.75, Math.PI * 0.75).stroke({ width: 2.4, color });
    g.poly([-6, -6, -1, -7, -5, -2]).fill(color);
  } else if (kind === 'home') {
    g.poly([0, -8, -8, -1, 8, -1]).fill(color);
    g.rect(-6, -1, 12, 8).fill(color);
    g.rect(-2, 2, 4, 5).fill(bgHole);
  } else if (kind === 'warn') {
    g.poly([0, -9, -9, 7, 9, 7]).fill(color);
    g.roundRect(-1.3, -4, 2.6, 6, 1).fill(bgHole);
    g.circle(0, 4.2, 1.4).fill(bgHole);
  } else if (kind === 'coin') {
    g.circle(0, 0, 6.5).fill(0xfbbf24).stroke({ width: 1.5, color: 0xb45309 });
    g.circle(-1.5, -1.5, 2).fill(0xfef08a);
  }
  return g;
}

function createIconCircleButton(symbolOrKind, onTap, size = 40) {
  const isVector = ['settings', 'replay', 'home', 'warn'].includes(symbolOrKind);
  const btn = createBevelButton(
    isVector ? '' : symbolOrKind,
    size,
    size,
    TOKENS.surfaceLowest,
    TOKENS.tileBorder,
    onTap,
    TOKENS.lightPrimary,
    18,
  );
  if (isVector) {
    const glyph = drawVectorGlyph(symbolOrKind, TOKENS.lightPrimary, TOKENS.surfaceLowest);
    glyph.position.set(size / 2, size / 2);
    btn.addChild(glyph);
  }
  return btn;
}

function createHudBar(heartsLabel, coinsValue, onSettings) {
  const hud = new Container();

  const settingsBtn = createIconCircleButton('settings', onSettings || (() => {}), 40);
  settingsBtn.position.set(20, 20);
  hud.addChild(settingsBtn);

  // Heart pill
  const heartPill = new Graphics()
    .roundRect(334, 22, 86, 34, 17)
    .fill(TOKENS.surfaceLowest)
    .stroke({ width: 2, color: TOKENS.tileBorder });
  const heartText = new Text({
    text: `♥ ${heartsLabel}`,
    style: new TextStyle({
      fontFamily: 'system-ui, sans-serif',
      fontSize: 13,
      fontWeight: '800',
      fill: TOKENS.heartRed,
    }),
  });
  heartText.anchor.set(0.5);
  heartText.position.set(377, 39);

  // Coin pill with vector coin icon
  const coinPill = new Graphics()
    .roundRect(428, 22, 92, 34, 17)
    .fill(TOKENS.surfaceLowest)
    .stroke({ width: 2, color: TOKENS.tileBorder });
  const coinGlyph = drawVectorGlyph('coin');
  coinGlyph.position.set(444, 39);
  const coinText = new Text({
    text: `${coinsValue}`,
    style: new TextStyle({
      fontFamily: '"Source Code Pro", monospace',
      fontSize: 13,
      fontWeight: '800',
      fill: TOKENS.goldCoinDeep,
    }),
  });
  coinText.anchor.set(0.5);
  coinText.position.set(482, 39);

  hud.addChild(heartPill, heartText, coinPill, coinGlyph, coinText);
  hud._heartText = heartText;
  hud._coinText = coinText;
  return hud;
}

export class LoadingScreen extends FullBleedKeyArtScreen {
  constructor(version = 'v2.4.0') {
    super('loading');
    this.version = version;
    this.progressBar = new LoadingProgressBar();
    this.logo = null;
  }

  buildUI(width, height) {
    // Top Logo Plaque (y: 36..164)
    const logo = new Container();
    logo.position.set(width / 2, 102);
    this.logo = logo;

    const splash = new Graphics()
      .roundRect(-130, -56, 260, 112, 28)
      .fill(0xfde047)
      .stroke({ width: 4, color: 0x92400e });

    const sandText = new Text({
      text: 'SAND',
      style: new TextStyle({
        fontFamily: 'Boogaloo, system-ui, sans-serif',
        fontSize: 52,
        fontWeight: '400',
        fill: 0xfef9c3,
        stroke: { color: 0x78350f, width: 6 },
        dropShadow: { color: 0x78350f, distance: 3, angle: Math.PI / 2, alpha: 0.7 },
      }),
    });
    sandText.anchor.set(0.5);
    sandText.position.set(0, -18);

    const clearText = new Text({
      text: 'LOOP',
      style: new TextStyle({
        fontFamily: 'Boogaloo, system-ui, sans-serif',
        fontSize: 42,
        fontWeight: '400',
        fill: 0xe0f2fe,
        stroke: { color: 0x0c4a6e, width: 6 },
        dropShadow: { color: 0x0c4a6e, distance: 3, angle: Math.PI / 2, alpha: 0.7 },
      }),
    });
    clearText.anchor.set(0.5);
    clearText.position.set(0, 26);

    logo.addChild(splash, sandText, clearText);
    this.uiLayer.addChild(logo);

    // Bottom Loading Dock (y: 790..920)
    const dock = new Container();
    dock.position.set(width / 2, height - 120);

    const loadingPill = new Graphics()
      .roundRect(-72, -46, 144, 30, 15)
      .fill(TOKENS.inverseSurface)
      .stroke({ width: 2, color: TOKENS.surfaceLowest });
    const loadingLabel = new Text({
      text: 'LOADING...',
      style: new TextStyle({
        fontFamily: 'Boogaloo, system-ui, sans-serif',
        fontSize: 16,
        fontWeight: '400',
        fill: TOKENS.inverseOnSurface,
      }),
    });
    loadingLabel.anchor.set(0.5);
    loadingLabel.position.set(0, -31);

    this.progressBar.position.set(-130, -4);

    const versionPill = new Graphics()
      .roundRect(-38, 32, 76, 22, 11)
      .fill(TOKENS.surfaceLowest)
      .stroke({ width: 1.5, color: TOKENS.tileBorder });
    const versionLabel = new Text({
      text: this.version,
      style: new TextStyle({
        fontFamily: '"Source Code Pro", monospace',
        fontSize: 11,
        fontWeight: '700',
        fill: TOKENS.inverseSurface,
      }),
    });
    versionLabel.anchor.set(0.5);
    versionLabel.position.set(0, 43);

    dock.addChild(loadingPill, loadingLabel, this.progressBar, versionPill, versionLabel);
    this.uiLayer.addChild(dock);
  }

  setProgress(ratio) {
    this.progressBar.setProgress(ratio);
  }

  update(dt) {
    super.update(dt);
    if (this.logo) {
      this.logo.y = 102 + Math.sin(this.elapsed * 2.2) * 3;
    }
  }
}

export class VictoryScreen extends FullBleedKeyArtScreen {
  constructor({
    levelNumber,
    coins,
    hearts = 5,
    starsEarned = 3,
    rewardCoins = 50,
    hasNextLevel = true,
    allLevelsCompleted = false,
    onNextLevel,
    onReplay,
    onHome,
    onSettings,
  }) {
    super('victory');
    this.levelNumber = levelNumber;
    this.coins = coins;
    this.hearts = hearts;
    this.starsEarned = Math.max(1, Math.min(3, Math.floor(starsEarned)));
    this.rewardCoins = rewardCoins;
    this.hasNextLevel = hasNextLevel;
    this.allLevelsCompleted = allLevelsCompleted;
    this.onNextLevel = onNextLevel;
    this.onReplay = onReplay;
    this.onHome = onHome;
    this.onSettings = onSettings;
    this.hud = null;
    this.banner = null;
    this.dock = null;
    this.stars = [];
    this.nextBtn = null;
    this.sparkles = [];
    this.dockTargetY = 0;
    this.victoryTrolley = null;
  }

  buildUI(width, height) {
    const heartLabel = this.hearts >= 5 ? 'FULL' : `${this.hearts}`;
    this.hud = createHudBar(heartLabel, Math.max(0, this.coins - this.rewardCoins), this.onSettings);
    this.hud.alpha = 0;
    this.hud.y = -24;
    this.uiLayer.addChild(this.hud);

    // Top Victory Banner (y: 72..176)
    const banner = new Container();
    banner.position.set(width / 2, 118);
    banner.alpha = 0;
    this.banner = banner;

    const starPill = new Graphics()
      .roundRect(-64, -46, 128, 34, 17)
      .fill(TOKENS.inverseSurface)
      .stroke({ width: 2, color: TOKENS.goldCoin });

    this.stars = [-34, 0, 34].map((sx, idx) => {
      const earned = idx < this.starsEarned;
      const star = new Text({
        text: '★',
        style: new TextStyle({
          fontFamily: 'system-ui, sans-serif',
          fontSize: idx === 1 ? 24 : 19,
          fontWeight: '900',
          fill: earned ? TOKENS.goldCoin : 0x475569,
        }),
      });
      star.anchor.set(0.5);
      star.position.set(sx, -29);
      star.scale.set(0);
      return star;
    });

    const plaqueBevel = new Graphics()
      .roundRect(-168, -2, 336, 48, 14)
      .fill(TOKENS.goldCoinDeep);
    const plaque = new Graphics()
      .roundRect(-168, -6, 336, 48, 14)
      .fill(TOKENS.goldCoin)
      .stroke({ width: 2, color: TOKENS.goldCoinDeep });
    const titleText = this.allLevelsCompleted
      ? `LEVEL ${this.levelNumber} • ALL COMPLETE!`
      : `LEVEL ${this.levelNumber} COMPLETE!`;
    const title = new Text({
      text: titleText,
      style: new TextStyle({
        fontFamily: 'Boogaloo, system-ui, sans-serif',
        fontSize: this.allLevelsCompleted ? 23 : 26,
        fontWeight: '400',
        fill: TOKENS.onWarning,
      }),
    });
    title.anchor.set(0.5);
    title.position.set(0, 18);

    banner.addChild(starPill, ...this.stars, plaqueBevel, plaque, title);
    this.uiLayer.addChild(banner);

    // Ambient gold sparkles in sky zone
    for (let i = 0; i < 12; i++) {
      const sp = new Graphics().circle(0, 0, 2.5).fill(TOKENS.goldCoin);
      sp.position.set(40 + Math.random() * (width - 80), 40 + Math.random() * 140);
      sp.alpha = 0;
      this.uiLayer.addChild(sp);
      this.sparkles.push({
        gfx: sp,
        phase: Math.random() * Math.PI * 2,
        speed: 1.5 + Math.random() * 1.5,
      });
    }

    // Bottom Rewards & CTA Dock (y: 748..928)
    const dockW = 340;
    const dockH = 148;
    const dock = new Container();
    this.dockTargetY = height - dockH - 28;
    dock.position.set((width - dockW) / 2, this.dockTargetY + 40);
    dock.alpha = 0;
    this.dock = dock;

    const cardBevel = new Graphics()
      .roundRect(0, 4, dockW, dockH, 16)
      .fill(TOKENS.tileBorder);
    const card = new Graphics()
      .roundRect(0, 0, dockW, dockH, 16)
      .fill(TOKENS.surfaceLowest)
      .stroke({ width: 2, color: TOKENS.tileBorder });

    // 2-Column Reward Grid
    const coinBadge = new Graphics()
      .roundRect(16, 16, 148, 44, 12)
      .fill(0xfef9c3)
      .stroke({ width: 2, color: TOKENS.goldCoin });
    const coinRewardGlyph = drawVectorGlyph('coin');
    coinRewardGlyph.position.set(50, 38);
    const coinReward = new Text({
      text: `+${this.rewardCoins}`,
      style: new TextStyle({
        fontFamily: '"Source Code Pro", monospace',
        fontSize: 18,
        fontWeight: '800',
        fill: TOKENS.goldCoinDeep,
      }),
    });
    coinReward.anchor.set(0.5);
    coinReward.position.set(96, 38);

    const pctBadge = new Graphics()
      .roundRect(176, 16, 148, 44, 12)
      .fill(this.allLevelsCompleted ? 0xfef3c7 : 0xdcfce7)
      .stroke({ width: 2, color: this.allLevelsCompleted ? TOKENS.goldCoin : TOKENS.actionGreen });
    const pctText = new Text({
      text: this.allLevelsCompleted ? '🏆 ALL DONE!' : '✔ 100%',
      style: new TextStyle({
        fontFamily: '"Source Code Pro", monospace',
        fontSize: this.allLevelsCompleted ? 15 : 18,
        fontWeight: '800',
        fill: this.allLevelsCompleted ? TOKENS.onWarning : TOKENS.actionGreenDeep,
      }),
    });
    pctText.anchor.set(0.5);
    pctText.position.set(250, 38);

    // Action Row
    const primaryBtn = this.hasNextLevel
      ? createBevelButton(
          `▶ Next Level ${this.levelNumber + 1}`,
          196,
          48,
          TOKENS.actionGreen,
          TOKENS.actionGreenDeep,
          this.onNextLevel,
          0xffffff,
          20,
        )
      : createBevelButton(
          '🏆 Level Selection',
          196,
          48,
          TOKENS.lightPrimary,
          0x075985,
          this.onHome,
          0xffffff,
          19,
        );
    primaryBtn.position.set(16, 78);
    this.nextBtn = primaryBtn;

    const replayBtn = createIconCircleButton('replay', this.onReplay, 48);
    replayBtn.position.set(222, 78);

    const homeBtn = createIconCircleButton('home', this.onHome, 48);
    homeBtn.position.set(276, 78);

    dock.addChild(
      cardBevel,
      card,
      coinBadge,
      coinRewardGlyph,
      coinReward,
      pctBadge,
      pctText,
      primaryBtn,
      replayBtn,
      homeBtn,
    );
    this.uiLayer.addChild(dock);
  }

  update(dt) {
    super.update(dt);
    const t = this.elapsed;

    // Staggered entrances
    if (this.hud) {
      const p = Math.min(1, t / 0.3);
      this.hud.alpha = p;
      this.hud.y = -24 * (1 - p);
      if (this.hud._coinText) {
        const coinProgress = Math.min(1, Math.max(0, (t - 0.25) / 0.65));
        const startCoins = Math.max(0, this.coins - this.rewardCoins);
        const currentCoins = Math.round(startCoins + this.rewardCoins * coinProgress);
        this.hud._coinText.text = `${currentCoins}`;
      }
    }
    if (this.banner) {
      const p = Math.min(1, Math.max(0, (t - 0.08) / 0.32));
      this.banner.alpha = p;
      this.banner.y = 118 - 30 * (1 - p);
    }
    if (this.dock) {
      const p = Math.min(1, Math.max(0, (t - 0.16) / 0.35));
      this.dock.alpha = p;
      this.dock.y = this.dockTargetY + 40 * (1 - p);
    }

    // Sequential 3-star pop + gentle idle shimmer
    this.stars.forEach((star, idx) => {
      const st = Math.max(0, t - (0.25 + idx * 0.15));
      if (st <= 0) return;
      const p = Math.min(1, st / 0.28);
      const scale = p < 0.6 ? (p / 0.6) * 1.3 : 1.3 - ((p - 0.6) / 0.4) * 0.3;
      const shimmer = p >= 1 ? 1 + 0.06 * Math.sin(t * 4 + idx * 1.2) : 1;
      star.scale.set(scale * shimmer);
    });

    // Gold sparkles
    for (const sp of this.sparkles) {
      sp.gfx.alpha = 0.35 + 0.45 * Math.sin(t * sp.speed + sp.phase);
    }

    // Pulsing Next Level button
    if (this.nextBtn) {
      const s = 1 + 0.025 * Math.sin(t * 3.2);
      this.nextBtn.scale.set(s);
    }
  }
}

export class LevelFailedScreen extends FullBleedKeyArtScreen {
  constructor({ hearts, coins, beltUsed, beltCapacity, onAddSlots, onTryAgain, onHome, onSettings }) {
    super('level_failed');
    this.hearts = hearts;
    this.coins = coins;
    this.beltUsed = beltUsed;
    this.beltCapacity = beltCapacity;
    this.onAddSlots = onAddSlots;
    this.onTryAgain = onTryAgain;
    this.onHome = onHome;
    this.onSettings = onSettings;
    this.hud = null;
    this.banner = null;
    this.warnPill = null;
    this.reviveBtn = null;
    this.dock = null;
    this.dockTargetY = 0;
  }

  buildUI(width, height) {
    this.hud = createHudBar(`${this.hearts}`, this.coins, this.onSettings);
    this.uiLayer.addChild(this.hud);

    // Top Failure Banner (y: 72..176)
    const banner = new Container();
    banner.position.set(width / 2, 118);
    this.banner = banner;

    const warnPill = new Graphics()
      .roundRect(-84, -46, 168, 32, 16)
      .fill(TOKENS.inverseSurface)
      .stroke({ width: 2, color: TOKENS.heartRed });
    this.warnPill = warnPill;
    const warnText = new Text({
      text: `⚠ ${this.beltUsed}/${this.beltCapacity} TRACK FULL`,
      style: new TextStyle({
        fontFamily: '"Source Code Pro", monospace',
        fontSize: 12,
        fontWeight: '800',
        fill: TOKENS.inverseOnSurface,
      }),
    });
    warnText.anchor.set(0.5);
    warnText.position.set(0, -30);

    const plaqueBevel = new Graphics()
      .roundRect(-146, -2, 292, 48, 14)
      .fill(TOKENS.bucketRedDeep);
    const plaque = new Graphics()
      .roundRect(-146, -6, 292, 48, 14)
      .fill(TOKENS.bucketRed)
      .stroke({ width: 2, color: TOKENS.bucketRedDeep });
    const title = new Text({
      text: 'OUT OF SLOTS!',
      style: new TextStyle({
        fontFamily: 'Boogaloo, system-ui, sans-serif',
        fontSize: 28,
        fontWeight: '400',
        fill: 0xffffff,
      }),
    });
    title.anchor.set(0.5);
    title.position.set(0, 18);

    banner.addChild(warnPill, warnText, plaqueBevel, plaque, title);
    this.uiLayer.addChild(banner);

    // Bottom Continue & Retry Dock (y: 722..930)
    const dockW = 340;
    const dockH = 176;
    const dock = new Container();
    this.dockTargetY = height - dockH - 28;
    dock.position.set((width - dockW) / 2, this.dockTargetY + 32);
    dock.alpha = 0;
    this.dock = dock;

    const cardBevel = new Graphics()
      .roundRect(0, 4, dockW, dockH, 16)
      .fill(TOKENS.tileBorder);
    const card = new Graphics()
      .roundRect(0, 0, dockW, dockH, 16)
      .fill(TOKENS.surfaceLowest)
      .stroke({ width: 2, color: TOKENS.tileBorder });

    const canAfford = this.coins >= 100;
    this.dockShakeTime = 0;
    this.dockBaseX = (width - dockW) / 2;

    const helper = new Text({
      text: canAfford
        ? 'Clear 2 railway slots to keep mining!'
        : `Need ${100 - this.coins} more coins for +2 slots`,
      style: new TextStyle({
        fontFamily: 'system-ui, sans-serif',
        fontSize: 12.5,
        fontWeight: '700',
        fill: canAfford ? TOKENS.inverseSurface : TOKENS.bucketRedDeep,
      }),
    });
    helper.anchor.set(0.5);
    helper.position.set(dockW / 2, 24);

    // Primary Revive CTA
    const reviveBtn = createBevelButton(
      'Add +2 Slots',
      308,
      48,
      canAfford ? TOKENS.actionGreen : 0xe2e8f0,
      canAfford ? TOKENS.actionGreenDeep : 0x94a3b8,
      () => {
        if (!canAfford) {
          this.dockShakeTime = 0.28;
          helper.text = `Need ${100 - this.coins} more coins!`;
          return;
        }
        this.onAddSlots();
      },
      canAfford ? 0xffffff : 0x334155,
      20,
    );
    reviveBtn.position.set(16, 44);
    this.reviveBtn = reviveBtn;

    const costPill = new Graphics()
      .roundRect(234, 54, 74, 28, 14)
      .fill(canAfford ? TOKENS.goldCoin : 0xcbd5e1)
      .stroke({ width: 1.5, color: canAfford ? TOKENS.goldCoinDeep : 0x64748b });
    const costCoin = drawVectorGlyph('coin');
    costCoin.scale.set(0.8);
    costCoin.position.set(248, 68);
    const costText = new Text({
      text: '100',
      style: new TextStyle({
        fontFamily: '"Source Code Pro", monospace',
        fontSize: 13,
        fontWeight: '800',
        fill: canAfford ? TOKENS.onWarning : 0x334155,
      }),
    });
    costText.anchor.set(0.5);
    costText.position.set(279, 68);

    // Secondary Row
    const tryAgainBtn = createBevelButton(
      'Try Again',
      248,
      48,
      TOKENS.surfaceLowest,
      TOKENS.tileBorder,
      this.onTryAgain,
      TOKENS.inverseSurface,
      19,
    );
    tryAgainBtn.position.set(16, 108);

    const homeBtn = createIconCircleButton('home', this.onHome, 48);
    homeBtn.position.set(276, 108);

    dock.addChild(
      cardBevel,
      card,
      helper,
      reviveBtn,
      costPill,
      costCoin,
      costText,
      tryAgainBtn,
      homeBtn,
    );
    this.uiLayer.addChild(dock);
  }

  update(dt) {
    super.update(dt);
    const t = this.elapsed;

    // Damped shake on OUT OF SLOTS plaque
    if (this.banner) {
      if (t < 0.55) {
        const decay = 1 - t / 0.55;
        this.banner.x = 270 + Math.sin(t * 48) * 10 * decay;
      } else {
        this.banner.x = 270;
      }
    }

    // Red warning pulse on TRACK FULL pill
    if (this.warnPill) {
      this.warnPill.alpha = 0.72 + 0.28 * Math.sin(t * 6);
    }

    // Heart decrement feedback
    if (this.hud && this.hud._heartText) {
      if (t < 0.7) {
        const s = 1 + 0.22 * Math.sin((t / 0.7) * Math.PI);
        this.hud._heartText.scale.set(s);
      } else {
        this.hud._heartText.scale.set(1);
      }
    }

    // Periodic attention pulse on Add +2 Slots
    if (this.reviveBtn) {
      const cycle = t % 2.4;
      const pulse = cycle < 0.5 ? 1 + 0.03 * Math.sin((cycle / 0.5) * Math.PI) : 1;
      this.reviveBtn.scale.set(pulse);
    }

    // Smooth slide-up entrance for bottom dock + insufficient-coin shake
    if (this.dock) {
      const p = Math.min(1, t / 0.32);
      const ease = 1 - Math.pow(1 - p, 3);
      this.dock.alpha = p;
      this.dock.y = this.dockTargetY + 32 * (1 - ease);
      if (this.dockShakeTime > 0) {
        this.dockShakeTime = Math.max(0, this.dockShakeTime - dt);
        const sp = this.dockShakeTime / 0.28;
        this.dock.x = this.dockBaseX + Math.sin(sp * Math.PI * 6) * 8 * sp;
      } else {
        this.dock.x = this.dockBaseX;
      }
    }
  }
}
