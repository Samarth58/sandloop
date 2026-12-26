import { Assets, Container, FillGradient, Graphics, Rectangle, Sprite, Text, TextStyle } from 'pixi.js';
import { DS_COLORS, DS_FONTS } from './designSystem.js';

export const TOKENS = {
  lightPrimary: DS_COLORS.primary,
  lightTertiary: DS_COLORS.tertiary,
  actionGreen: DS_COLORS.actionGreen,
  actionGreenDeep: DS_COLORS.actionGreenDeep,
  goldCoin: DS_COLORS.goldCoin,
  goldCoinDeep: DS_COLORS.goldCoinDeep,
  bucketRed: DS_COLORS.bucketRed,
  bucketRedDeep: DS_COLORS.bucketRedDeep,
  surfaceLowest: DS_COLORS.surfaceLowest,
  tileBorder: DS_COLORS.tileBorder,
  inverseSurface: DS_COLORS.inverseSurface,
  inverseOnSurface: DS_COLORS.inverseOnSurface,
  heartRed: DS_COLORS.heartRed,
  onWarning: 0x451a03,
};

const LOADING_KEY_ART_URL = '/images/loading_sand_loop_bg.png';

/**
 * Full-bleed Stitch key-art screen (used for Game Loading).
 */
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
    // Draw opaque sky-to-sand gradient synchronously so frame 0 never flashes the game behind it
    const fallback = new Graphics()
      .rect(0, 0, width, height)
      .fill(
        new FillGradient({
          type: 'linear',
          start: { x: 0, y: 0 },
          end: { x: 0, y: 1 },
          colorStops: [
            { offset: 0, color: DS_COLORS.skyTop },
            { offset: 0.45, color: 0xfde68a },
            { offset: 1, color: 0xf59e0b },
          ],
        }),
      );
    this.bgContainer.addChild(fallback);
    this.buildUI(width, height);

    try {
      const texture = await Assets.load(LOADING_KEY_ART_URL);
      if (this.destroyed || this.bgContainer.destroyed) return;
      const bg = new Sprite(texture);
      const scale = Math.max(width / texture.width, height / texture.height);
      this.baseBgScale = scale;
      bg.scale.set(scale);
      // object-cover object-top
      bg.anchor.set(0.5, 0);
      bg.position.set(width / 2, 0);
      this.bgSprite = bg;
      this.bgContainer.addChild(bg);
    } catch {
      // Keep the synchronous gradient fallback
    }
  }

  buildUI(_width, _height) {}

  update(dt) {
    this.elapsed += dt;
  }
}

/**
 * Cardless dark-translucent Stitch overlay screen (used for Victory & Level Failed).
 */
export class CardlessOverlayScreen extends Container {
  constructor() {
    super();
    this.eventMode = 'static';
    this.bgContainer = new Container();
    this.uiLayer = new Container();
    this.elapsed = 0;
    this.addChild(this.bgContainer, this.uiLayer);
  }

  async mount(width = 540, height = 960) {
    const backdrop = new Graphics()
      .rect(0, 0, width, height)
      .fill({ color: DS_COLORS.inverseSurface, alpha: 0.85 });
    this.bgContainer.addChild(backdrop);
    this.buildUI(width, height);
  }

  buildUI(_width, _height) {}

  update(dt) {
    this.elapsed += dt;
  }
}

/**
 * Stitch Loading Progress Bar: dark slate track, crisp 4px white border, ocean-deep ring, green fill + highlight.
 */
export class LoadingProgressBar extends Container {
  constructor() {
    super();
    this.barWidth = 360;
    this.barHeight = 32;
    this.fill = new Graphics();

    const outerRing = new Graphics()
      .roundRect(-2, -2, this.barWidth + 4, this.barHeight + 4, 18)
      .fill(DS_COLORS.bucketOceanDeep);
    const whiteBorder = new Graphics()
      .roundRect(0, 0, this.barWidth, this.barHeight, 16)
      .fill(DS_COLORS.surfaceLowest);
    const track = new Graphics()
      .roundRect(4, 4, this.barWidth - 8, this.barHeight - 8, 12)
      .fill(DS_COLORS.inverseSurface);

    this.addChild(outerRing, whiteBorder, track, this.fill);
    this.setProgress(0);
  }

  setProgress(ratio) {
    if (!this.fill || this.fill.destroyed) return;
    const clamped = Math.max(0, Math.min(1, ratio));
    const maxInner = this.barWidth - 14;
    const innerWidth = Math.max(16, maxInner * clamped);
    this.fill.clear();
    if (clamped <= 0) return;
    this.fill
      .roundRect(7, 7, innerWidth, this.barHeight - 14, 9)
      .fill(TOKENS.actionGreen);
    // Subtle top specular highlight strip
    this.fill
      .roundRect(10, 9, Math.max(8, innerWidth - 6), 4, 2)
      .fill({ color: 0xffffff, alpha: 0.35 });
  }
}

export function createBevelButton(
  label,
  width,
  height,
  fillColor,
  bevelColor,
  onPress,
  textColor = 0xffffff,
  fontSize = 20,
) {
  const btn = new Container();
  btn.eventMode = 'static';
  btn.cursor = 'pointer';

  const bevel = new Graphics().roundRect(0, 4, width, height, 16).fill(bevelColor);
  const face = new Graphics().roundRect(0, 0, width, height, 16).fill(fillColor).stroke({ width: 2, color: bevelColor });
  const highlight = new Graphics().roundRect(6, 3, width - 12, Math.max(6, height * 0.3), 10).fill({ color: 0xffffff, alpha: 0.22 });
  const text = new Text({
    text: label,
    style: new TextStyle({
      fontFamily: DS_FONTS.display,
      fontSize,
      fontWeight: '400',
      fill: textColor,
      stroke: textColor === 0xffffff ? { color: bevelColor, width: 2.5 } : undefined,
    }),
  });
  text.anchor.set(0.5);
  text.position.set(width / 2, height / 2);

  btn.addChild(bevel, face, highlight, text);

  let isDown = false;
  btn.on('pointerdown', () => {
    isDown = true;
    face.y = 2;
    highlight.y = 2;
    text.y = height / 2 + 2;
  });
  btn.on('pointerup', () => {
    face.y = 0;
    highlight.y = 0;
    text.y = height / 2;
    if (isDown) {
      isDown = false;
      if (typeof onPress === 'function') onPress();
    }
  });
  btn.on('pointerupoutside', () => {
    isDown = false;
    face.y = 0;
    highlight.y = 0;
    text.y = height / 2;
  });
  btn._label = text;
  return btn;
}

export function drawVectorGlyph(kind, color = 0xffffff, innerColor = TOKENS.lightPrimary) {
  const g = new Graphics();
  if (kind === 'settings') {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      g.circle(Math.cos(a) * 6.5, Math.sin(a) * 6.5, 2.3).fill(color);
    }
    g.circle(0, 0, 5.5).fill(color).circle(0, 0, 2.6).fill(innerColor);
  } else if (kind === 'replay') {
    g.arc(0, 0, 6.5, -Math.PI * 0.75, Math.PI * 0.75).stroke({ width: 2.5, color });
    g.poly([-6, -6, -1, -7, -5, -2]).fill(color);
  } else if (kind === 'home') {
    g.poly([0, -8, -8, -1, 8, -1]).fill(color);
    g.rect(-6, -1, 12, 8).fill(color);
    g.rect(-2, 2, 4, 5).fill(innerColor);
  } else if (kind === 'coin') {
    g.circle(0, 0, 9).fill(TOKENS.goldCoin).stroke({ width: 1.8, color: TOKENS.goldCoinDeep });
    g.circle(-2, -2, 2.5).fill(0xfef08a);
  } else if (kind === 'warn') {
    g.poly([0, -8, -8, 7, 8, 7]).fill(color);
    g.rect(-1.2, -3, 2.4, 5).fill(innerColor);
    g.circle(0, 4.5, 1.3).fill(innerColor);
  }
  return g;
}

export function createIconCircleButton(kind, onPress, size = 44, { fill = TOKENS.surfaceLowest, border = TOKENS.tileBorder, iconColor = TOKENS.lightPrimary } = {}) {
  const btn = new Container();
  btn.eventMode = 'static';
  btn.cursor = 'pointer';
  const r = size / 2;

  const bevel = new Graphics().circle(r, r + 3, r).fill(border);
  const bg = new Graphics().circle(r, r, r).fill(fill).stroke({ width: 2, color: border });
  const icon = drawVectorGlyph(kind, iconColor, fill);
  icon.position.set(r, r);
  btn.addChild(bevel, bg, icon);

  let pressed = false;
  btn.on('pointerdown', () => {
    pressed = true;
    bg.y = 2;
    icon.y = r + 2;
  });
  btn.on('pointerup', () => {
    bg.y = 0;
    icon.y = r;
    if (pressed) {
      pressed = false;
      if (typeof onPress === 'function') onPress();
    }
  });
  btn.on('pointerupoutside', () => {
    pressed = false;
    bg.y = 0;
    icon.y = r;
  });
  return btn;
}

function createHudBar(heartsLabel, coinsValue, onSettings) {
  const hud = new Container();

  if (typeof onSettings === 'function') {
    const settingsBtn = createIconCircleButton('settings', onSettings, 36);
    settingsBtn.position.set(16, 16);
    hud.addChild(settingsBtn);
  }

  // Heart pill
  const heartPill = new Graphics()
    .roundRect(334, 18, 86, 32, 16)
    .fill(TOKENS.surfaceLowest)
    .stroke({ width: 2, color: TOKENS.tileBorder });
  const heartText = new Text({
    text: heartsLabel === 'FULL' ? '♥ FULL' : `♥ ${heartsLabel}`,
    style: new TextStyle({
      fontFamily: DS_FONTS.mono,
      fontSize: 12.5,
      fontWeight: '700',
      fill: TOKENS.heartRed,
    }),
  });
  heartText.anchor.set(0.5);
  heartText.position.set(377, 34);

  // Coin pill
  const coinPill = new Graphics()
    .roundRect(428, 18, 96, 32, 16)
    .fill(TOKENS.surfaceLowest)
    .stroke({ width: 2, color: TOKENS.tileBorder });
  const coinGlyph = drawVectorGlyph('coin');
  coinGlyph.position.set(444, 34);
  const coinText = new Text({
    text: `${coinsValue}`,
    style: new TextStyle({
      fontFamily: DS_FONTS.mono,
      fontSize: 13,
      fontWeight: '700',
      fill: TOKENS.inverseSurface,
    }),
  });
  coinText.anchor.set(0.5);
  coinText.position.set(484, 34);

  hud.addChild(heartPill, heartText, coinPill, coinGlyph, coinText);
  hud._heartText = heartText;
  hud._coinText = coinText;
  return hud;
}

/**
 * Draw the Stitch curved 3D red ribbon banner with folded tails and white Boogaloo title.
 */
function createRedRibbonBanner(line1, line2 = '') {
  const banner = new Container();

  const g = new Graphics();
  // Left folded tail
  g.poly([-152, -16, -94, -24, -94, 32, -152, 28, -132, 6])
    .fill(0xb91c1c)
    .stroke({ width: 2.5, color: 0x7f1d1d, join: 'round' });
  // Right folded tail
  g.poly([152, -16, 94, -24, 94, 32, 152, 28, 132, 6])
    .fill(0xb91c1c)
    .stroke({ width: 2.5, color: 0x7f1d1d, join: 'round' });
  // Main curved banner
  g.moveTo(-114, -34)
    .quadraticCurveTo(0, -52, 114, -34)
    .lineTo(102, 40)
    .quadraticCurveTo(0, 22, -102, 40)
    .closePath()
    .fill(0xf03e3e)
    .stroke({ width: 3, color: 0x7f1d1d, join: 'round' });
  // Top highlight arc
  g.moveTo(-98, -28)
    .quadraticCurveTo(0, -44, 98, -28)
    .stroke({ width: 3, color: 0xfca5a5, alpha: 0.7, cap: 'round' });

  const titleText = line2 ? `${line1}\n${line2}` : line1;
  const title = new Text({
    text: titleText,
    style: new TextStyle({
      fontFamily: DS_FONTS.display,
      fontSize: 30,
      fontWeight: '400',
      fill: 0xffffff,
      align: 'center',
      lineHeight: 30,
      stroke: { color: 0x7f1d1d, width: 3.5 },
    }),
  });
  title.anchor.set(0.5);
  title.position.set(0, -2);

  banner.addChild(g, title);
  return banner;
}

/**
 * Draw the Stitch golden sand-filled trophy with yellow shovel, cyan shell, pink starfish & purple gem.
 */
function createSandTrophyIllustration() {
  const container = new Container();
  const g = new Graphics();

  // Radiant glow behind trophy
  g.circle(0, 0, 96).fill({ color: 0xfde047, alpha: 0.22 });
  g.circle(0, 0, 66).fill({ color: 0xfde047, alpha: 0.28 });

  // Yellow toy shovel sticking out of sand (tilted left)
  g.save?.();
  g.poly([-48, -68, -22, -76, -16, -56, -42, -48])
    .stroke({ width: 6, color: 0xf59e0b, join: 'round' });
  g.poly([-34, -52, -26, -55, -16, -24, -24, -21])
    .fill(0xfbbf24)
    .stroke({ width: 1.8, color: 0xd97706 });

  // Left & right handles
  g.moveTo(-50, -24).bezierCurveTo(-84, -28, -84, 16, -44, 22).stroke({ width: 10, color: 0xf59e0b, cap: 'round' });
  g.moveTo(50, -24).bezierCurveTo(84, -28, 84, 16, 44, 22).stroke({ width: 10, color: 0xf59e0b, cap: 'round' });

  // Pedestal base
  g.roundRect(-16, 30, 32, 22, 4).fill(0xd97706).stroke({ width: 2, color: 0x92400e });
  g.ellipse(0, 66, 46, 12).fill(0xb45309).stroke({ width: 2.5, color: 0x78350f });
  g.ellipse(0, 56, 42, 12).fill(0xfcd34d).stroke({ width: 2.5, color: 0x92400e });

  // Golden bowl
  g.moveTo(-56, -34)
    .lineTo(56, -34)
    .bezierCurveTo(54, 20, 28, 38, 0, 38)
    .bezierCurveTo(-28, 38, -54, 20, -56, -34)
    .closePath()
    .fill(0xf59e0b)
    .stroke({ width: 2.5, color: 0xb45309 });
  g.ellipse(0, -34, 56, 14).fill(0xfde047).stroke({ width: 2.5, color: 0xb45309 });

  // Cream beach sand mound overflowing rim
  g.moveTo(-52, -34)
    .bezierCurveTo(-50, -56, 50, -56, 52, -34)
    .bezierCurveTo(48, -24, 22, -26, 0, -22)
    .bezierCurveTo(-22, -20, -48, -24, -52, -34)
    .closePath()
    .fill(0xfef3c7)
    .stroke({ width: 2, color: 0xf59e0b });

  // Cyan seashell on left
  g.moveTo(-36, -34)
    .bezierCurveTo(-36, -45, -18, -45, -18, -34)
    .lineTo(-24, -28)
    .lineTo(-30, -28)
    .closePath()
    .fill(0x22eeff)
    .stroke({ width: 1.8, color: 0x0891b2 });

  // Pink starfish on right
  g.poly([24, -56, 29, -48, 38, -48, 31, -42, 34, -33, 24, -38, 15, -33, 18, -42, 11, -48, 20, -48])
    .fill(0xf43f5e)
    .stroke({ width: 1.8, color: 0x9f1239 });

  // Purple diamond gem on cup front
  g.poly([0, -10, 14, 4, 0, 18, -14, 4])
    .fill(0xa855f7)
    .stroke({ width: 2.2, color: 0x6b21a8 });
  g.poly([0, -6, 9, 4, 0, 14, -9, 4])
    .fill({ color: 0xe879f9, alpha: 0.55 });

  container.addChild(g);
  return container;
}

/**
 * Draw 3D stacked gold coins icon for Victory reward.
 */
function createCoinStackIllustration() {
  const g = new Graphics();
  const drawCoin = (cx, cy, topColor) => {
    g.ellipse(cx, cy, 16, 6).fill(topColor).stroke({ width: 1.5, color: 0x78350f });
  };
  drawCoin(-16, 14, 0xb45309);
  drawCoin(-16, 8, 0xf59e0b);
  drawCoin(-16, 2, 0xfcd34d);
  drawCoin(14, 14, 0xb45309);
  drawCoin(14, 8, 0xfcd34d);
  drawCoin(0, -6, 0xb45309);
  drawCoin(0, -12, 0xfde047);
  return g;
}

/**
 * Draw 3D gradient broken heart emblem for Level Failed.
 */
function createBrokenHeartIllustration() {
  const g = new Graphics();
  // Left half
  g.moveTo(-4, -22)
    .bezierCurveTo(-16, -38, -46, -34, -46, -8)
    .bezierCurveTo(-46, 18, -14, 36, -2, 48)
    .lineTo(-8, 24)
    .lineTo(2, 8)
    .lineTo(-10, -8)
    .closePath()
    .fill(0xef4444)
    .stroke({ width: 3, color: 0x7f1d1d, join: 'round' });
  // Right half
  g.moveTo(4, -22)
    .bezierCurveTo(16, -38, 46, -34, 46, -8)
    .bezierCurveTo(46, 18, 14, 36, 2, 48)
    .lineTo(-2, 24)
    .lineTo(8, 8)
    .lineTo(-4, -8)
    .closePath()
    .fill(0xdc2626)
    .stroke({ width: 3, color: 0x7f1d1d, join: 'round' });
  return g;
}

export class LoadingScreen extends FullBleedKeyArtScreen {
  constructor(version = 'v2.4.0') {
    super('loading');
    this.version = version;
    this.progressBar = new LoadingProgressBar();
    this.pctText = null;
  }

  buildUI(width, height) {
    const footer = new Container();
    footer.position.set(width / 2, height - 92);

    const loadingLabel = new Text({
      text: 'Loading...',
      style: new TextStyle({
        fontFamily: DS_FONTS.display,
        fontSize: 24,
        fontWeight: '400',
        fill: DS_COLORS.onSurface,
        stroke: { color: 0xffffff, width: 3 },
      }),
    });
    loadingLabel.anchor.set(0, 1);
    loadingLabel.position.set(-172, -10);

    const pctText = new Text({
      text: '0%',
      style: new TextStyle({
        fontFamily: DS_FONTS.mono,
        fontSize: 18,
        fontWeight: '700',
        fill: DS_COLORS.onSurface,
        stroke: { color: 0xffffff, width: 3 },
      }),
    });
    pctText.anchor.set(1, 1);
    pctText.position.set(172, -10);
    this.pctText = pctText;

    this.progressBar.position.set(-180, -2);
    footer.addChild(loadingLabel, pctText, this.progressBar);
    this.uiLayer.addChild(footer);
  }

  setProgress(ratio) {
    const clamped = Math.max(0, Math.min(1, ratio));
    this.progressBar.setProgress(clamped);
    if (this.pctText && !this.pctText.destroyed) {
      this.pctText.text = `${Math.round(clamped * 100)}%`;
    }
  }
}

export class VictoryScreen extends CardlessOverlayScreen {
  constructor({
    levelNumber,
    coins,
    hearts = 5,
    starsEarned = 3,
    showStars = true,
    rewardCoins = 50,
    hasNextLevel = true,
    allLevelsCompleted = false,
    onNextLevel,
    onReplay,
    onHome,
    onSettings,
  }) {
    super();
    this.levelNumber = levelNumber;
    this.coins = coins;
    this.hearts = hearts;
    this.starsEarned = Math.max(1, Math.min(3, Math.floor(starsEarned)));
    this.showStars = Boolean(showStars);
    this.rewardCoins = rewardCoins;
    this.hasNextLevel = hasNextLevel;
    this.allLevelsCompleted = allLevelsCompleted;
    this.onNextLevel = onNextLevel;
    this.onReplay = onReplay;
    this.onHome = onHome;
    this.onSettings = onSettings;
    this.hud = null;
    this.banner = null;
    this.trophy = null;
    this.stars = [];
    this.nextBtn = null;
    this.sparkles = [];
  }

  buildUI(width, height) {
    const heartLabel = this.hearts >= 5 ? 'FULL' : `${this.hearts}`;
    this.hud = createHudBar(heartLabel, Math.max(0, this.coins - this.rewardCoins), this.onSettings);
    this.uiLayer.addChild(this.hud);

    // Confetti burst across upper canvas
    const confettiColors = [0xfde047, 0x22eeff, 0xf472b6, 0x22c55e, 0xf03e3e, 0x1d9bf0];
    for (let i = 0; i < 24; i++) {
      const isDot = i % 3 === 0;
      const sp = new Graphics();
      const col = confettiColors[i % confettiColors.length];
      if (isDot) {
        sp.circle(0, 0, 3.2).fill(col);
      } else {
        sp.roundRect(-6, -2.5, 12, 5, 2).fill(col);
        sp.rotation = ((i * 37) % 180) * (Math.PI / 180);
      }
      sp.position.set(44 + ((i * 41) % (width - 88)), 92 + ((i * 29) % 240));
      this.uiLayer.addChild(sp);
      this.sparkles.push({
        gfx: sp,
        phase: i * 0.6,
        speed: 1.8 + (i % 4) * 0.5,
      });
    }

    // Curved Red 3D Ribbon Banner: Level Complete
    const banner = createRedRibbonBanner('Level', 'Complete');
    banner.position.set(width / 2, 168);
    this.banner = banner;
    this.uiLayer.addChild(banner);

    // Golden Sand-Filled Trophy
    const trophy = createSandTrophyIllustration();
    trophy.position.set(width / 2, 340);
    this.trophy = trophy;
    this.uiLayer.addChild(trophy);

    // Earned Stars Row (legacy mode only; omitted in authored mode)
    this.stars = this.showStars
      ? [-36, 0, 36].map((sx, idx) => {
          const earned = idx < this.starsEarned;
          const star = new Text({
            text: '★',
            style: new TextStyle({
              fontFamily: DS_FONTS.body,
              fontSize: idx === 1 ? 30 : 24,
              fontWeight: '900',
              fill: earned ? TOKENS.goldCoin : 0x475569,
            }),
          });
          star.anchor.set(0.5);
          star.position.set(width / 2 + sx, 444);
          star.scale.set(0);
          this.uiLayer.addChild(star);
          return star;
        })
      : [];

    const starOffset = this.showStars ? 0 : -44;

    // Gold Coin Stack + xReward
    const coinStack = createCoinStackIllustration();
    coinStack.position.set(width / 2, 514 + starOffset);
    const rewardLabel = new Text({
      text: `x${this.rewardCoins}`,
      style: new TextStyle({
        fontFamily: DS_FONTS.display,
        fontSize: 34,
        fontWeight: '400',
        fill: 0xffffff,
        stroke: { color: DS_COLORS.inverseSurface, width: 3 },
      }),
    });
    rewardLabel.anchor.set(0.5);
    rewardLabel.position.set(width / 2, 558 + starOffset);
    this.uiLayer.addChild(coinStack, rewardLabel);

    // Primary Green CONTINUE → CTA
    const primaryBtn = this.hasNextLevel
      ? createBevelButton(
          this.allLevelsCompleted ? 'ALL COMPLETE!' : 'CONTINUE  →',
          260,
          56,
          TOKENS.actionGreen,
          TOKENS.actionGreenDeep,
          this.onNextLevel,
          0xffffff,
          28,
        )
      : createBevelButton(
          'WORLD MAP  →',
          260,
          56,
          TOKENS.lightPrimary,
          0x075985,
          this.onHome,
          0xffffff,
          26,
        );
    primaryBtn.pivot.set(130, 28);
    primaryBtn.position.set(width / 2, 646 + starOffset);
    this.nextBtn = primaryBtn;
    this.uiLayer.addChild(primaryBtn);

    // Secondary compact icon buttons (Replay & Map)
    const replayBtn = createIconCircleButton('replay', this.onReplay, 48);
    replayBtn.position.set(width / 2 - 58, 704 + starOffset);
    const homeBtn = createIconCircleButton('home', this.onHome, 48);
    homeBtn.position.set(width / 2 + 10, 704 + starOffset);
    this.uiLayer.addChild(replayBtn, homeBtn);
  }

  update(dt) {
    super.update(dt);
    const t = this.elapsed;

    if (this.hud && this.hud._coinText) {
      const coinProgress = Math.min(1, Math.max(0, (t - 0.15) / 0.6));
      const startCoins = Math.max(0, this.coins - this.rewardCoins);
      this.hud._coinText.text = `${Math.round(startCoins + this.rewardCoins * coinProgress)}`;
    }

    this.stars.forEach((star, idx) => {
      const st = Math.max(0, t - (0.15 + idx * 0.14));
      if (st <= 0) return;
      const p = Math.min(1, st / 0.28);
      const scale = p < 0.6 ? (p / 0.6) * 1.25 : 1.25 - ((p - 0.6) / 0.4) * 0.25;
      star.scale.set(scale);
    });

    for (const sp of this.sparkles) {
      sp.gfx.alpha = 0.45 + 0.45 * Math.sin(t * sp.speed + sp.phase);
    }

    if (this.nextBtn) {
      this.nextBtn.scale.set(1 + 0.025 * Math.sin(t * 3.2));
    }
  }
}

export class LevelFailedScreen extends CardlessOverlayScreen {
  constructor({ hearts, coins, beltUsed, beltCapacity, onAddSlots, onTryAgain, onHome, onSettings }) {
    super();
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
    this.reviveBtn = null;
    this.actionStack = null;
    this.dockShakeTime = 0;
    this.stackBaseX = 0;
  }

  buildUI(width, height) {
    this.hud = createHudBar(`${this.hearts}`, this.coins, this.onSettings);
    this.uiLayer.addChild(this.hud);

    // Curved Red 3D Ribbon Banner: Out of Slots!
    const banner = createRedRibbonBanner('Out of', 'Slots!');
    banner.position.set(width / 2, 188);
    this.banner = banner;
    this.uiLayer.addChild(banner);

    // 3D Broken Heart Emblem
    const brokenHeart = createBrokenHeartIllustration();
    brokenHeart.position.set(width / 2, 336);
    this.uiLayer.addChild(brokenHeart);

    const canAfford = this.coins >= 100;
    const helper = new Text({
      text: canAfford
        ? 'So close! Add +2 slots on the belt to keep collecting sand.'
        : `Need ${100 - this.coins} more coins for +2 slots.`,
      style: new TextStyle({
        fontFamily: DS_FONTS.body,
        fontSize: 14,
        fill: canAfford ? DS_COLORS.inverseOnSurface : 0xfca5a5,
        align: 'center',
        wordWrap: true,
        wordWrapWidth: 280,
        lineHeight: 20,
      }),
    });
    helper.anchor.set(0.5, 0);
    helper.position.set(width / 2, 412);
    this.uiLayer.addChild(helper);

    // Direct Action Stack (Cardless, 300px wide)
    const stackW = 300;
    const stack = new Container();
    this.stackBaseX = (width - stackW) / 2;
    stack.position.set(this.stackBaseX, 492);
    this.actionStack = stack;

    const reviveBtn = createBevelButton(
      'Add +2 Slots',
      stackW,
      56,
      canAfford ? TOKENS.actionGreen : 0x64748b,
      canAfford ? TOKENS.actionGreenDeep : 0x475569,
      () => {
        if (!canAfford) {
          this.dockShakeTime = 0.28;
          helper.text = `Need ${100 - this.coins} more coins!`;
          return;
        }
        this.onAddSlots();
      },
      0xffffff,
      24,
    );
    reviveBtn._label.position.set(108, 28);
    this.reviveBtn = reviveBtn;

    // Embedded 100 Gold Coin Pill inside Add +2 Slots button
    const costPill = new Graphics()
      .roundRect(216, 13, 70, 30, 15)
      .fill(canAfford ? TOKENS.goldCoin : 0x94a3b8)
      .stroke({ width: 1.5, color: canAfford ? TOKENS.goldCoinDeep : 0x475569 });
    const costCoin = drawVectorGlyph('coin');
    costCoin.scale.set(0.78);
    costCoin.position.set(232, 28);
    const costText = new Text({
      text: '100',
      style: new TextStyle({
        fontFamily: DS_FONTS.mono,
        fontSize: 13,
        fontWeight: '700',
        fill: canAfford ? TOKENS.onWarning : 0x1e293b,
      }),
    });
    costText.anchor.set(0.5);
    costText.position.set(262, 28);

    // Secondary Row: Circular Home button + Retry Level button
    const homeBtn = createIconCircleButton('home', this.onHome, 48);
    homeBtn.position.set(0, 72);

    const tryAgainBtn = createBevelButton(
      '↻  Retry Level',
      240,
      48,
      TOKENS.surfaceLowest,
      TOKENS.tileBorder,
      this.onTryAgain,
      DS_COLORS.onSurface,
      18,
    );
    tryAgainBtn.position.set(60, 72);

    stack.addChild(reviveBtn, costPill, costCoin, costText, homeBtn, tryAgainBtn);
    this.uiLayer.addChild(stack);
  }

  update(dt) {
    super.update(dt);
    const t = this.elapsed;

    if (this.banner) {
      if (t < 0.45) {
        const decay = 1 - t / 0.45;
        this.banner.x = 270 + Math.sin(t * 48) * 8 * decay;
      } else {
        this.banner.x = 270;
      }
    }

    if (this.actionStack) {
      if (this.dockShakeTime > 0) {
        this.dockShakeTime = Math.max(0, this.dockShakeTime - dt);
        const sp = this.dockShakeTime / 0.28;
        this.actionStack.x = this.stackBaseX + Math.sin(sp * Math.PI * 6) * 8 * sp;
      } else {
        this.actionStack.x = this.stackBaseX;
      }
    }
  }
}

/**
 * Authored-mode OUT OF SLOT revive modal (VQA-05).
 * Non-dismissible on outside tap, supports HOLD TO SEE THE BOARD peek,
 * Keep Playing coin ladder (900/1900/2900), and -1 heart badge on decline/retry.
 */
export class OutOfSlotModal extends CardlessOverlayScreen {
  constructor({ hearts, coins, reviveCost = 900, onKeepPlaying, onRescuePowerUp = null, rescueLabel = 'Use Clear / Shuffle', onRetry, onHome, onSettings }) {
    super();
    this.hearts = hearts;
    this.coins = coins;
    this.reviveCost = reviveCost;
    this.onKeepPlaying = onKeepPlaying;
    this.onRescuePowerUp = onRescuePowerUp;
    this.rescueLabel = rescueLabel;
    this.onRetry = onRetry;
    this.onHome = onHome;
    this.onSettings = onSettings;
    this.hud = null;
    this.cardContainer = null;
    this.banner = null;
    this.titleText = null;
    this.keepPlayingBtn = null;
    this.retryBtn = null;
    this.homeBtn = null;
    this.peekBtn = null;
    this.actionStack = null;
    this.dockShakeTime = 0;
    this.stackBaseX = 0;
  }

  buildUI(width, height) {
    this.bgContainer.eventMode = 'static';
    const heartLabel = this.hearts >= 5 ? 'FULL' : `${this.hearts}`;
    this.hud = createHudBar(heartLabel, this.coins, this.onSettings);
    this.uiLayer.addChild(this.hud);

    const card = new Container();
    this.cardContainer = card;
    this.uiLayer.addChild(card);

    const banner = createRedRibbonBanner('Out of', 'Slots!');
    banner.position.set(width / 2, 188);
    this.banner = banner;
    card.addChild(banner);

    const titleText = new Text({
      text: 'Out of Slots!',
      style: new TextStyle({
        fontFamily: DS_FONTS.display,
        fontSize: 22,
        fontWeight: '400',
        fill: 0xffffff,
      }),
    });
    titleText.anchor.set(0.5);
    titleText.position.set(width / 2, 248);
    titleText.visible = false;
    this.titleText = titleText;
    card.addChild(titleText);

    const brokenHeart = createBrokenHeartIllustration();
    brokenHeart.position.set(width / 2, 336);
    card.addChild(brokenHeart);

    const canAfford = this.coins >= this.reviveCost;
    const useBoosterPrimary = !canAfford && typeof this.onRescuePowerUp === 'function';
    const helper = new Text({
      text: 'Clear 1 bucket from the conveyor to save space!',
      style: new TextStyle({
        fontFamily: DS_FONTS.body,
        fontSize: 14,
        fill: DS_COLORS.inverseOnSurface,
        align: 'center',
        wordWrap: true,
        wordWrapWidth: 300,
        lineHeight: 20,
      }),
    });
    helper.anchor.set(0.5, 0);
    helper.position.set(width / 2, 412);
    card.addChild(helper);

    const stackW = 300;
    const stack = new Container();
    this.stackBaseX = (width - stackW) / 2;
    stack.position.set(this.stackBaseX, 492);
    this.actionStack = stack;

    const keepPlayingBtn = createBevelButton(
      useBoosterPrimary ? this.rescueLabel : 'Keep Playing',
      stackW,
      56,
      useBoosterPrimary ? 0x0284c7 : canAfford ? TOKENS.actionGreen : 0x64748b,
      useBoosterPrimary ? 0x0369a1 : canAfford ? TOKENS.actionGreenDeep : 0x475569,
      () => {
        if (useBoosterPrimary) {
          this.onRescuePowerUp();
          return;
        }
        if (this.coins < this.reviveCost) {
          this.dockShakeTime = 0.28;
          helper.text = `Need ${this.reviveCost - this.coins} more coins!`;
          helper.style.fill = 0xfca5a5;
          return;
        }
        if (typeof this.onKeepPlaying === 'function') {
          this.onKeepPlaying();
        }
      },
      0xffffff,
      useBoosterPrimary ? 18 : 24,
    );
    if (!useBoosterPrimary) {
      keepPlayingBtn._label.position.set(104, 28);
    }
    this.keepPlayingBtn = keepPlayingBtn;

    const homeBtn = createIconCircleButton('home', this.onHome, 48);
    homeBtn.position.set(0, 72);
    this.homeBtn = homeBtn;

    const retryBtn = createBevelButton(
      'Retry Level (-1 ♥)',
      stackW - 60,
      48,
      TOKENS.surfaceLowest,
      TOKENS.tileBorder,
      this.onRetry,
      DS_COLORS.onSurface,
      18,
    );
    retryBtn.position.set(60, 72);
    this.retryBtn = retryBtn;

    stack.addChild(keepPlayingBtn, homeBtn, retryBtn);
    if (!useBoosterPrimary) {
      const costPill = new Graphics()
        .roundRect(212, 13, 76, 30, 15)
        .fill(canAfford ? TOKENS.goldCoin : 0x94a3b8)
        .stroke({ width: 1.5, color: canAfford ? TOKENS.goldCoinDeep : 0x475569 });
      const costCoin = drawVectorGlyph('coin');
      costCoin.scale.set(0.78);
      costCoin.position.set(228, 28);
      const costText = new Text({
        text: `${this.reviveCost}`,
        style: new TextStyle({
          fontFamily: DS_FONTS.mono,
          fontSize: 13,
          fontWeight: '700',
          fill: canAfford ? TOKENS.onWarning : 0x1e293b,
        }),
      });
      costText.anchor.set(0.5);
      costText.position.set(260, 28);
      stack.addChild(costPill, costCoin, costText);
    }
    card.addChild(stack);

    // Compact top-right eye icon (👁) to peek at the jammed board (44x44 hit area)
    const peekBtn = new Container();
    peekBtn.position.set(width - 62, 74);
    peekBtn.eventMode = 'static';
    peekBtn.cursor = 'pointer';
    peekBtn.hitArea = new Rectangle(0, 0, 44, 44);
    const peekBg = new Graphics()
      .circle(22, 24, 20)
      .fill(0x0f172a)
      .circle(22, 22, 20)
      .fill(0x1e293b)
      .stroke({ width: 2, color: 0x94a3b8 });
    const eyeGfx = new Graphics()
      .moveTo(11, 22)
      .quadraticCurveTo(22, 12, 33, 22)
      .quadraticCurveTo(22, 32, 11, 22)
      .stroke({ width: 2.2, color: 0xf8fafc })
      .circle(22, 22, 4)
      .fill(0x38bdf8);
    peekBtn.addChild(peekBg, eyeGfx);
    const showBoard = () => {
      if (this.cardContainer) this.cardContainer.alpha = 0;
      if (this.bgContainer) this.bgContainer.alpha = 0.08;
    };
    const restoreModal = () => {
      if (this.cardContainer) this.cardContainer.alpha = 1;
      if (this.bgContainer) this.bgContainer.alpha = 1;
    };
    peekBtn.on('pointerdown', showBoard);
    peekBtn.on('pointerup', restoreModal);
    peekBtn.on('pointerupoutside', restoreModal);
    this.peekBtn = peekBtn;
    this.uiLayer.addChild(peekBtn);
  }

  update(dt) {
    super.update(dt);
    const t = this.elapsed;

    if (this.banner) {
      if (t < 0.45) {
        const decay = 1 - t / 0.45;
        this.banner.x = 270 + Math.sin(t * 48) * 8 * decay;
      } else {
        this.banner.x = 270;
      }
    }

    if (this.actionStack) {
      if (this.dockShakeTime > 0) {
        this.dockShakeTime = Math.max(0, this.dockShakeTime - dt);
        const sp = this.dockShakeTime / 0.28;
        this.actionStack.x = this.stackBaseX + Math.sin(sp * Math.PI * 6) * 8 * sp;
      } else {
        this.actionStack.x = this.stackBaseX;
      }
    }
  }
}
