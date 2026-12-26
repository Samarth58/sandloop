import { Container, Graphics, Rectangle, Text, TextStyle } from 'pixi.js';
import { createBevelButton, drawVectorGlyph, TOKENS } from './flowScreens.js';
import { formatCountdown, HEART_FULL_COST, HEART_SINGLE_COST } from './heartsSystem.js';

function createDismissibleBackdrop(width, height, alpha, onDismiss) {
  const backdrop = new Graphics().rect(0, 0, width, height).fill({ color: 0x0f172a, alpha });
  backdrop.eventMode = 'static';
  if (typeof onDismiss === 'function') {
    let pressed = false;
    backdrop.on('pointerdown', (e) => {
      if (e.target === backdrop) pressed = true;
    });
    backdrop.on('pointerup', (e) => {
      if (pressed && e.target === backdrop) {
        pressed = false;
        onDismiss();
      }
      pressed = false;
    });
  }
  return backdrop;
}

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function setupCardEntrance(modal, card, cardW, cardH, screenW, screenH) {
  card.pivot.set(cardW / 2, cardH / 2);
  card.position.set(screenW / 2, screenH / 2);
  card.scale.set(0.88);
  card.alpha = 0;
  modal._card = card;
  modal._cardBaseX = screenW / 2;
  modal._introElapsed = 0;
}

function stepCardEntrance(modal, dt) {
  if (!modal._card || modal._introElapsed >= 0.22) return;
  modal._introElapsed = Math.min(0.22, modal._introElapsed + dt);
  const p = modal._introElapsed / 0.22;
  const eased = easeOutBack(p);
  modal._card.alpha = Math.min(1, p * 1.35);
  modal._card.scale.set(0.88 + 0.12 * eased);
}

export class SettingsModal extends Container {
  constructor({ soundEnabled, onToggleSound, onHelp, onResume, onRequestReset, width = 540, height = 960 }) {
    super();
    this.soundEnabled = soundEnabled;
    this.onEscape = onResume;

    // Full-screen blocker so clicks never pass through; tapping backdrop closes Settings
    const backdrop = createDismissibleBackdrop(width, height, 0.62, onResume);
    this.addChild(backdrop);

    const cardW = 340;
    const cardH = 348;
    const card = new Container();
    card.position.set((width - cardW) / 2, (height - cardH) / 2);

    const cardBevel = new Graphics()
      .roundRect(0, 4, cardW, cardH, 20)
      .fill(TOKENS.tileBorder);
    const cardBg = new Graphics()
      .roundRect(0, 0, cardW, cardH, 20)
      .fill(TOKENS.surfaceLowest)
      .stroke({ width: 2, color: TOKENS.tileBorder });

    // Header: 36x36 blue gear badge + Settings + Close
    const gearBadge = new Graphics().circle(38, 36, 18).fill(TOKENS.lightPrimary);
    const gear = drawVectorGlyph('settings', 0xffffff, TOKENS.lightPrimary);
    gear.position.set(38, 36);

    const heading = new Text({
      text: 'Settings',
      style: new TextStyle({
        fontFamily: 'Boogaloo, system-ui, sans-serif',
        fontSize: 28,
        fontWeight: '400',
        fill: TOKENS.inverseSurface,
      }),
    });
    heading.position.set(66, 20);

    const closeBtn = createBevelButton('✕', 40, 40, TOKENS.surfaceLowest, TOKENS.tileBorder, onResume, TOKENS.lightPrimary, 16);
    closeBtn.position.set(cardW - 58, 16);

    // Sound Effects Row (#EFF5FD)
    const rowBg = new Graphics()
      .roundRect(20, 74, cardW - 40, 56, 14)
      .fill(0xeff5fd)
      .stroke({ width: 1.5, color: TOKENS.tileBorder });

    const sfxLabel = new Text({
      text: 'Sound Effects',
      style: new TextStyle({
        fontFamily: 'Capriola, system-ui, sans-serif',
        fontSize: 16,
        fontWeight: '400',
        fill: TOKENS.inverseSurface,
      }),
    });
    sfxLabel.position.set(36, 92);

    const toggleBtn = new Container();
    toggleBtn.position.set(cardW - 108, 84);
    toggleBtn.eventMode = 'static';
    toggleBtn.cursor = 'pointer';

    const toggleBg = new Graphics();
    const toggleText = new Text({
      text: '',
      style: new TextStyle({
        fontFamily: '"Source Code Pro", monospace',
        fontSize: 13,
        fontWeight: '800',
        fill: 0xffffff,
      }),
    });
    toggleText.anchor.set(0.5);
    toggleText.position.set(36, 18);

    const drawToggle = () => {
      toggleBg
        .clear()
        .roundRect(0, 2, 72, 36, 18)
        .fill(this.soundEnabled ? TOKENS.actionGreenDeep : 0x64748b)
        .roundRect(0, 0, 72, 36, 18)
        .fill(this.soundEnabled ? TOKENS.actionGreen : 0x94a3b8);
      toggleText.text = this.soundEnabled ? 'ON' : 'OFF';
    };
    drawToggle();

    toggleBtn.on('pointerup', () => {
      this.soundEnabled = !this.soundEnabled;
      drawToggle();
      onToggleSound(this.soundEnabled);
    });
    toggleBtn.addChild(toggleBg, toggleText);

    // How to Play CTA
    const helpBtn = createBevelButton(
      'How to Play',
      cardW - 40,
      46,
      TOKENS.lightPrimary,
      0x0284c7,
      () => {
        if (typeof onHelp === 'function') onHelp();
      },
      0xffffff,
      19,
    );
    helpBtn.position.set(20, 146);

    // Resume Game CTA
    const resumeBtn = createBevelButton(
      'Resume Game',
      cardW - 40,
      48,
      TOKENS.actionGreen,
      TOKENS.actionGreenDeep,
      onResume,
      0xffffff,
      20,
    );
    resumeBtn.position.set(20, 206);

    // Reset Progress: subtle, spaced-out ghost/text link near the bottom of the card
    const resetBtn = new Container();
    resetBtn.position.set(cardW / 2, 312);
    resetBtn.eventMode = 'static';
    resetBtn.cursor = 'pointer';
    resetBtn.hitArea = new Rectangle(-76, -16, 152, 32);
    const resetLabel = new Text({
      text: 'Reset Progress',
      style: new TextStyle({
        fontFamily: 'Capriola, system-ui, sans-serif',
        fontSize: 13.5,
        fontWeight: '400',
        fill: 0x991b1b,
      }),
    });
    resetLabel.anchor.set(0.5);
    resetLabel.alpha = 0.68;
    const resetUnderline = new Graphics()
      .moveTo(-52, 9)
      .lineTo(52, 9)
      .stroke({ width: 1, color: 0x991b1b, alpha: 0.42 });
    resetBtn.addChild(resetLabel, resetUnderline);
    resetBtn.on('pointerover', () => {
      resetLabel.alpha = 1;
    });
    resetBtn.on('pointerout', () => {
      resetLabel.alpha = 0.68;
    });
    resetBtn.on('pointerup', () => {
      if (typeof onRequestReset === 'function') onRequestReset();
    });

    card.addChild(cardBevel, cardBg, gearBadge, gear, heading, closeBtn, rowBg, sfxLabel, toggleBtn, helpBtn, resumeBtn, resetBtn);
    setupCardEntrance(this, card, cardW, cardH, width, height);
    this.addChild(card);
  }

  update(dt) {
    stepCardEntrance(this, dt);
  }
}

export class ResetConfirmationModal extends Container {
  constructor({ onCancel, onConfirmReset, width = 540, height = 960 }) {
    super();
    this.onEscape = onCancel;

    const backdrop = createDismissibleBackdrop(width, height, 0.72, onCancel);
    this.addChild(backdrop);

    const cardW = 330;
    const cardH = 290;
    const card = new Container();
    card.position.set((width - cardW) / 2, (height - cardH) / 2);

    const cardBevel = new Graphics().roundRect(0, 4, cardW, cardH, 20).fill(TOKENS.tileBorder);
    const cardBg = new Graphics()
      .roundRect(0, 0, cardW, cardH, 20)
      .fill(TOKENS.surfaceLowest)
      .stroke({ width: 2, color: TOKENS.tileBorder });

    // 64x64 warning icon circle
    const warnCircle = new Graphics()
      .circle(cardW / 2, 50, 32)
      .fill(0xffdad6)
      .stroke({ width: 2, color: TOKENS.bucketRed });
    const warnIcon = drawVectorGlyph('warn', 0xba1a1a, 0xffdad6);
    warnIcon.scale.set(1.5);
    warnIcon.position.set(cardW / 2, 50);

    const title = new Text({
      text: 'Reset All Progress?',
      style: new TextStyle({
        fontFamily: 'Boogaloo, system-ui, sans-serif',
        fontSize: 26,
        fontWeight: '400',
        fill: TOKENS.inverseSurface,
      }),
    });
    title.anchor.set(0.5, 0);
    title.position.set(cardW / 2, 94);

    const desc = new Text({
      text: 'Your coins, hearts and unlocked levels will be reset. This action cannot be undone.',
      style: new TextStyle({
        fontFamily: 'Capriola, system-ui, sans-serif',
        fontSize: 14,
        fill: 0x475569,
        align: 'center',
        wordWrap: true,
        wordWrapWidth: cardW - 44,
      }),
    });
    desc.anchor.set(0.5, 0);
    desc.position.set(cardW / 2, 134);

    const cancelBtn = createBevelButton('Cancel', 136, 46, TOKENS.surfaceLowest, TOKENS.tileBorder, onCancel, TOKENS.inverseSurface, 18);
    cancelBtn.position.set(20, 218);

    const resetBtn = createBevelButton('Reset', 136, 46, 0xba1a1a, TOKENS.bucketRedDeep, onConfirmReset, 0xffffff, 18);
    resetBtn.position.set(cardW - 156, 218);

    card.addChild(cardBevel, cardBg, warnCircle, warnIcon, title, desc, cancelBtn, resetBtn);
    setupCardEntrance(this, card, cardW, cardH, width, height);
    this.addChild(card);
  }

  update(dt) {
    stepCardEntrance(this, dt);
  }
}

export class RestartConfirmationModal extends Container {
  constructor({
    onCancel,
    onConfirmRestart,
    titleText = 'Restart Level?',
    descriptionText = 'Your current board progress will be reset.',
    confirmLabel = 'Restart',
    iconKind = 'replay',
    width = 540,
    height = 960,
  }) {
    super();
    this.onEscape = onCancel;

    const backdrop = createDismissibleBackdrop(width, height, 0.68, onCancel);
    this.addChild(backdrop);

    const cardW = 320;
    const cardH = 260;
    const card = new Container();

    const cardBevel = new Graphics().roundRect(0, 4, cardW, cardH, 20).fill(TOKENS.tileBorder);
    const cardBg = new Graphics()
      .roundRect(0, 0, cardW, cardH, 20)
      .fill(TOKENS.surfaceLowest)
      .stroke({ width: 2, color: TOKENS.tileBorder });

    const iconCircle = new Graphics()
      .circle(cardW / 2, 46, 28)
      .fill(0xe0f2fe)
      .stroke({ width: 2, color: TOKENS.lightPrimary });
    const replayIcon = drawVectorGlyph(iconKind, TOKENS.lightPrimary, 0xe0f2fe);
    replayIcon.scale.set(1.4);
    replayIcon.position.set(cardW / 2, 46);

    const title = new Text({
      text: titleText,
      style: new TextStyle({
        fontFamily: 'Boogaloo, system-ui, sans-serif',
        fontSize: 26,
        fontWeight: '400',
        fill: TOKENS.inverseSurface,
      }),
    });
    title.anchor.set(0.5, 0);
    title.position.set(cardW / 2, 86);

    const desc = new Text({
      text: descriptionText,
      style: new TextStyle({
        fontFamily: 'Capriola, system-ui, sans-serif',
        fontSize: 13.5,
        fill: 0x475569,
        align: 'center',
        wordWrap: true,
        wordWrapWidth: cardW - 44,
      }),
    });
    desc.anchor.set(0.5, 0);
    desc.position.set(cardW / 2, 126);

    const cancelBtn = createBevelButton('Cancel', 130, 44, TOKENS.surfaceLowest, TOKENS.tileBorder, onCancel, TOKENS.inverseSurface, 17);
    cancelBtn.position.set(20, 192);

    const restartBtn = createBevelButton(confirmLabel, 130, 44, TOKENS.actionGreen, TOKENS.actionGreenDeep, onConfirmRestart, 0xffffff, 17);
    restartBtn.position.set(cardW - 150, 192);

    card.addChild(cardBevel, cardBg, iconCircle, replayIcon, title, desc, cancelBtn, restartBtn);
    setupCardEntrance(this, card, cardW, cardH, width, height);
    this.addChild(card);
  }

  update(dt) {
    stepCardEntrance(this, dt);
  }
}

function drawObstacleBadge(kind) {
  const g = new Container();
  const bg = new Graphics().roundRect(-14, -14, 28, 28, 8);
  if (kind === 'mystery') {
    bg.fill(0x8b5cf6).stroke({ width: 1.5, color: 0xffffff });
    const txt = new Text({
      text: '?',
      style: new TextStyle({ fontFamily: 'Boogaloo, Capriola, sans-serif', fontSize: 18, fill: 0xffffff }),
    });
    txt.anchor.set(0.5);
    g.addChild(bg, txt);
  } else if (kind === 'ice') {
    bg.fill(0xbae6fd).stroke({ width: 1.5, color: 0x0284c7 });
    const crack = new Graphics()
      .moveTo(-8, -6).lineTo(0, 2).lineTo(8, -5)
      .moveTo(-2, 0).lineTo(-6, 8)
      .stroke({ width: 2, color: 0xffffff });
    g.addChild(bg, crack);
  } else if (kind === 'key') {
    bg.fill(0xfef08a).stroke({ width: 1.5, color: 0xb45309 });
    const key = new Graphics()
      .circle(-4, 0, 5).stroke({ width: 2, color: 0xb45309 })
      .moveTo(1, 0).lineTo(9, 0).lineTo(9, 5)
      .moveTo(6, 0).lineTo(6, 4)
      .stroke({ width: 2, color: 0xb45309 });
    g.addChild(bg, key);
  } else if (kind === 'linked') {
    bg.fill(0xe2e8f0).stroke({ width: 1.5, color: 0x475569 });
    const chain = new Graphics()
      .roundRect(-9, -4, 10, 8, 4).stroke({ width: 2, color: 0x334155 })
      .roundRect(-1, -4, 10, 8, 4).stroke({ width: 2, color: 0x334155 });
    g.addChild(bg, chain);
  } else if (kind === 'tunnel') {
    bg.fill(0x1e293b).stroke({ width: 1.5, color: 0x94a3b8 });
    const arch = new Graphics()
      .roundRect(-7, -6, 14, 14, 6).fill(0x0f172a)
      .moveTo(0, -2).lineTo(0, 5).moveTo(-4, 2).lineTo(0, 6).lineTo(4, 2)
      .stroke({ width: 2, color: 0x38bdf8 });
    g.addChild(bg, arch);
  } else if (kind === 'puffer') {
    bg.fill(0xfef3c7).stroke({ width: 1.5, color: 0xd97706 });
    const fish = new Graphics()
      .circle(0, 0, 7).fill(0xf59e0b).stroke({ width: 1.5, color: 0x92400e })
      .circle(-2.5, -2, 1.4).fill(0x0f172a)
      .circle(2.5, -2, 1.4).fill(0x0f172a);
    g.addChild(bg, fish);
  }
  return g;
}

export class HowToPlayModal extends Container {
  constructor({ onClose, currentLevel = 1, width = 540, height = 960 }) {
    super();
    this.onEscape = onClose;
    this.currentLevel = currentLevel;
    this.activeTab = 'basics';

    const backdrop = createDismissibleBackdrop(width, height, 0.68, onClose);
    this.addChild(backdrop);

    const cardW = 420;
    const cardH = 456;
    const card = new Container();

    const cardBevel = new Graphics().roundRect(0, 4, cardW, cardH, 20).fill(TOKENS.tileBorder);
    const cardBg = new Graphics()
      .roundRect(0, 0, cardW, cardH, 20)
      .fill(TOKENS.surfaceLowest)
      .stroke({ width: 2, color: TOKENS.tileBorder });

    const badge = new Graphics()
      .circle(38, 36, 18)
      .fill(TOKENS.lightPrimary);
    const badgeMark = new Text({
      text: '?',
      style: new TextStyle({
        fontFamily: 'Boogaloo, Capriola, sans-serif',
        fontSize: 24,
        fontWeight: '400',
        fill: 0xffffff,
      }),
    });
    badgeMark.anchor.set(0.5);
    badgeMark.position.set(38, 36);

    const heading = new Text({
      text: 'How to Play Sand Loop',
      style: new TextStyle({
        fontFamily: 'Boogaloo, Capriola, sans-serif',
        fontSize: 22,
        fontWeight: '400',
        fill: TOKENS.inverseSurface,
      }),
    });
    heading.position.set(64, 24);

    const closeBtn = createBevelButton('✕', 44, 44, TOKENS.surfaceLowest, TOKENS.tileBorder, onClose, TOKENS.lightPrimary, 16);
    closeBtn.position.set(cardW - 58, 14);

    // Tab switcher: "Basics" vs "Obstacles"
    const createTabBtn = (label, x, tabKey) => {
      const btn = new Container();
      btn.position.set(x, 70);
      btn.eventMode = 'static';
      btn.cursor = 'pointer';
      btn.hitArea = new Rectangle(0, 0, 186, 36);
      const bg = new Graphics();
      const txt = new Text({
        text: label,
        style: new TextStyle({
          fontFamily: 'Capriola, system-ui, sans-serif',
          fontSize: 14,
          fontWeight: '400',
          fill: 0x475569,
        }),
      });
      txt.anchor.set(0.5);
      txt.position.set(93, 18);
      btn.addChild(bg, txt);
      btn._bg = bg;
      btn._txt = txt;
      btn._tabKey = tabKey;
      btn.on('pointerup', () => this.setActiveTab(tabKey));
      return btn;
    };

    this.basicsTabBtn = createTabBtn('Basics', 20, 'basics');
    this.obstaclesTabBtn = createTabBtn('Obstacles', 214, 'obstacles');

    // Tab 1: Basics (3 core rules at 14px Capriola)
    const basicsContent = new Container();
    const corePanel = new Graphics()
      .roundRect(18, 120, cardW - 36, 252, 14)
      .fill(0xeff5fd)
      .stroke({ width: 1.5, color: TOKENS.tileBorder });

    const instructions = new Text({
      text: [
        '1. Tap upright front buckets to send them onto the belt.',
        '2. Match colors to drain sand before all 5 belt slots fill.',
        '3. Tap + on the belt counter or use boosters when stuck.',
      ].join('\n\n'),
      style: new TextStyle({
        fontFamily: 'Capriola, system-ui, sans-serif',
        fontSize: 14,
        fontWeight: '400',
        fill: 0x1e293b,
        lineHeight: 22,
        wordWrap: true,
        wordWrapWidth: cardW - 64,
      }),
    });
    instructions.position.set(32, 140);
    basicsContent.addChild(corePanel, instructions);
    this.basicsContent = basicsContent;

    // Tab 2: Obstacles (unlocked up to currentLevel + 2 at 13px Capriola; future ones dimmed as "Unlocks Lv X")
    const obstaclesContent = new Container();
    obstaclesContent.visible = false;
    const obsPanel = new Graphics()
      .roundRect(18, 120, cardW - 36, 252, 14)
      .fill(0xf8fafc)
      .stroke({ width: 1.5, color: TOKENS.tileBorder });
    obstaclesContent.addChild(obsPanel);

    const obstacleItems = [
      { kind: 'mystery', unlockLevel: 7, label: 'Mystery ?', desc: 'Reveals in front' },
      { kind: 'ice', unlockLevel: 10, label: 'Frozen Ice', desc: 'Melts near sends' },
      { kind: 'tunnel', unlockLevel: 12, label: 'Tunnel', desc: 'Feeds new buckets' },
      { kind: 'key', unlockLevel: 13, label: 'Key & Lock', desc: 'Unlocks sealed sand' },
      { kind: 'linked', unlockLevel: 16, label: 'Linked', desc: 'Sends as a pair' },
      { kind: 'puffer', unlockLevel: 19, label: 'Puffer Fish', desc: 'Tap twice to shoo' },
    ];

    obstacleItems.forEach((item, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const ix = 38 + col * 190;
      const iy = 162 + row * 76;
      const isRevealed = this.currentLevel + 2 >= item.unlockLevel;
      const rowGroup = new Container();
      rowGroup.alpha = isRevealed ? 1 : 0.52;

      const icon = drawObstacleBadge(item.kind);
      icon.position.set(ix, iy);
      const titleTxt = new Text({
        text: item.label,
        style: new TextStyle({ fontFamily: 'Capriola, system-ui, sans-serif', fontSize: 13.5, fill: 0x0f172a }),
      });
      titleTxt.position.set(ix + 20, iy - 16);
      const descTxt = new Text({
        text: isRevealed ? item.desc : `Unlocks Lv ${item.unlockLevel}`,
        style: new TextStyle({
          fontFamily: 'Capriola, system-ui, sans-serif',
          fontSize: 13,
          fill: isRevealed ? 0x475569 : 0x64748b,
          wordWrap: true,
          wordWrapWidth: 146,
        }),
      });
      descTxt.position.set(ix + 20, iy + 2);
      rowGroup.addChild(icon, titleTxt, descTxt);
      obstaclesContent.addChild(rowGroup);
    });
    this.obstaclesContent = obstaclesContent;

    const gotItBtn = createBevelButton('Got It', cardW - 40, 48, TOKENS.actionGreen, TOKENS.actionGreenDeep, onClose, 0xffffff, 19);
    gotItBtn.position.set(20, 390);

    card.addChild(
      cardBevel,
      cardBg,
      badge,
      badgeMark,
      heading,
      closeBtn,
      this.basicsTabBtn,
      this.obstaclesTabBtn,
      basicsContent,
      obstaclesContent,
      gotItBtn,
    );

    this.setActiveTab('basics');
    setupCardEntrance(this, card, cardW, cardH, width, height);
    this.addChild(card);
  }

  setActiveTab(tabKey) {
    this.activeTab = tabKey === 'obstacles' ? 'obstacles' : 'basics';
    this.basicsContent.visible = this.activeTab === 'basics';
    this.obstaclesContent.visible = this.activeTab === 'obstacles';
    for (const btn of [this.basicsTabBtn, this.obstaclesTabBtn]) {
      const isActive = btn._tabKey === this.activeTab;
      btn._bg
        .clear()
        .roundRect(0, 0, 186, 36, 12)
        .fill(isActive ? TOKENS.lightPrimary : 0xf1f5f9)
        .stroke({ width: 1.5, color: isActive ? TOKENS.lightPrimary : TOKENS.tileBorder });
      btn._txt.style.fill = isActive ? 0xffffff : 0x475569;
    }
  }

  update(dt) {
    stepCardEntrance(this, dt);
  }
}

export class OutOfHeartsModal extends Container {
  constructor({
    coins,
    hearts = 0,
    getHearts,
    getRemainingMs,
    singleCost = HEART_SINGLE_COST,
    fullCost = HEART_FULL_COST,
    allowSinglePurchase = true,
    onBuyOne,
    onBuyFull,
    onResumePlay,
    onClose,
    width = 540,
    height = 960,
  }) {
    super();
    this.getRemainingMs = getRemainingMs;
    this.getHearts = getHearts;
    this.allowSinglePurchase = Boolean(allowSinglePurchase);
    this.onEscape = onClose;
    this.hearts = typeof getHearts === 'function' ? getHearts() : hearts;
    this.shakeTime = 0;

    const backdrop = createDismissibleBackdrop(width, height, 0.72, onClose);
    this.addChild(backdrop);

    const cardW = 340;
    const cardH = 360;
    const card = new Container();
    card.position.set((width - cardW) / 2, (height - cardH) / 2);
    this.card = card;
    this.cardBaseX = (width - cardW) / 2;

    const cardBevel = new Graphics().roundRect(0, 4, cardW, cardH, 20).fill(TOKENS.tileBorder);
    const cardBg = new Graphics()
      .roundRect(0, 0, cardW, cardH, 20)
      .fill(TOKENS.surfaceLowest)
      .stroke({ width: 2, color: TOKENS.tileBorder });

    const heartCircle = new Graphics()
      .circle(cardW / 2, 46, 30)
      .fill(0xffe4e6)
      .stroke({ width: 2, color: TOKENS.heartRed });
    const heartIcon = new Text({
      text: `♥ ${this.hearts}`,
      style: new TextStyle({ fontFamily: 'Boogaloo, system-ui, sans-serif', fontSize: 24, fontWeight: '400', fill: TOKENS.heartRed }),
    });
    heartIcon.anchor.set(0.5);
    heartIcon.position.set(cardW / 2, 46);
    this.heartIcon = heartIcon;

    const title = new Text({
      text: this.hearts > 0 ? 'Heart Ready!' : 'Out of Hearts!',
      style: new TextStyle({
        fontFamily: 'Boogaloo, system-ui, sans-serif',
        fontSize: 28,
        fontWeight: '400',
        fill: TOKENS.inverseSurface,
      }),
    });
    title.anchor.set(0.5, 0);
    title.position.set(cardW / 2, 84);
    this.title = title;

    const timerText = new Text({
      text: this.hearts > 0 ? '♥ Ready to play!' : `Next ♥ in ${formatCountdown(this.getRemainingMs ? this.getRemainingMs() : 0)}`,
      style: new TextStyle({
        fontFamily: '"Source Code Pro", monospace',
        fontSize: 15,
        fontWeight: '800',
        fill: TOKENS.lightPrimary,
      }),
    });
    timerText.anchor.set(0.5, 0);
    timerText.position.set(cardW / 2, 120);
    this.timerText = timerText;

    const feedbackText = new Text({
      text: this.hearts > 0 ? 'A heart regenerated. Ready to continue!' : 'Wait for a heart or refill with coins:',
      style: new TextStyle({
        fontFamily: 'Capriola, system-ui, sans-serif',
        fontSize: 12,
        fontWeight: '400',
        fill: 0x475569,
      }),
    });
    feedbackText.anchor.set(0.5, 0);
    feedbackText.position.set(cardW / 2, 145);
    this.feedbackText = feedbackText;

    const canBuyOne = coins >= singleCost;
    const oneBtn = createBevelButton(
      `+1 Heart (${singleCost} coins)`,
      cardW - 40,
      46,
      canBuyOne ? TOKENS.actionGreen : 0xe2e8f0,
      canBuyOne ? TOKENS.actionGreenDeep : 0x94a3b8,
      () => {
        if (!canBuyOne) {
          this.shakeTime = 0.28;
          feedbackText.text = `Need ${singleCost - coins} more coins for +1 Heart!`;
          feedbackText.style.fill = 0xb91c1c;
          return;
        }
        onBuyOne();
      },
      canBuyOne ? 0xffffff : 0x334155,
      18,
    );
    oneBtn.position.set(20, 174);
    oneBtn.visible = this.allowSinglePurchase && this.hearts <= 0;
    this.oneBtn = oneBtn;

    const resumeBtn = createBevelButton(
      'Resume Level',
      cardW - 40,
      46,
      TOKENS.actionGreen,
      TOKENS.actionGreenDeep,
      () => {
        if (typeof onResumePlay === 'function') {
          onResumePlay();
        } else if (typeof onClose === 'function') {
          onClose();
        }
      },
      0xffffff,
      19,
    );
    resumeBtn.position.set(20, 174);
    resumeBtn.visible = this.hearts > 0;
    this.resumeBtn = resumeBtn;

    const canBuyFull = coins >= fullCost;
    const fullBtn = createBevelButton(
      `Full Refill (${fullCost} coins)`,
      cardW - 40,
      46,
      canBuyFull ? TOKENS.goldCoin : 0xe2e8f0,
      canBuyFull ? TOKENS.goldCoinDeep : 0x94a3b8,
      () => {
        if (!canBuyFull) {
          this.shakeTime = 0.28;
          feedbackText.text = `Need ${fullCost - coins} more coins for Full Refill!`;
          feedbackText.style.fill = 0xb91c1c;
          return;
        }
        onBuyFull();
      },
      canBuyFull ? TOKENS.onWarning : 0x334155,
      18,
    );
    fullBtn.position.set(20, 232);
    this.fullBtn = fullBtn;

    const closeBtn = createBevelButton(
      'Back to Map',
      cardW - 40,
      44,
      TOKENS.surfaceLowest,
      TOKENS.tileBorder,
      onClose,
      TOKENS.inverseSurface,
      17,
    );
    closeBtn.position.set(20, 294);

    card.addChild(cardBevel, cardBg, heartCircle, heartIcon, title, timerText, feedbackText, oneBtn, resumeBtn, fullBtn, closeBtn);
    setupCardEntrance(this, card, cardW, cardH, width, height);
    this.card = card;
    this.cardBaseX = this._cardBaseX;
    this.addChild(card);
  }

  syncHeartState() {
    if (typeof this.getHearts !== 'function') return;
    const latestHearts = this.getHearts();
    if (latestHearts === this.hearts) return;
    this.hearts = latestHearts;
    this.heartIcon.text = `♥ ${latestHearts}`;
    if (latestHearts > 0) {
      this.title.text = 'Heart Ready!';
      this.timerText.text = '♥ Ready to play!';
      this.feedbackText.text = 'A heart regenerated. Ready to continue!';
      this.feedbackText.style.fill = 0x15803d;
      this.oneBtn.visible = false;
      this.resumeBtn.visible = true;
    } else {
      this.title.text = 'Out of Hearts!';
      this.feedbackText.text = 'Wait for a heart or refill with coins:';
      this.feedbackText.style.fill = 0x475569;
      this.oneBtn.visible = this.allowSinglePurchase;
      this.resumeBtn.visible = false;
    }
  }

  update(dt) {
    stepCardEntrance(this, dt);
    if (this.getRemainingMs) {
      const remaining = this.getRemainingMs();
      this.syncHeartState();
      if (this.hearts <= 0 && this.timerText) {
        this.timerText.text = `Next ♥ in ${formatCountdown(remaining)}`;
      }
    } else {
      this.syncHeartState();
    }
    if (this.shakeTime > 0 && this.card) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const p = this.shakeTime / 0.28;
      this.card.x = this.cardBaseX + Math.sin(p * Math.PI * 6) * 8 * p;
    } else if (this.card) {
      this.card.x = this.cardBaseX;
    }
  }
}
