import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { createBevelButton, TOKENS } from './flowScreens.js';
import { formatCountdown, HEART_FULL_COST, HEART_SINGLE_COST } from './heartsSystem.js';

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
  constructor({ soundEnabled, onToggleSound, onResume, onRequestReset, width = 540, height = 960 }) {
    super();
    this.soundEnabled = soundEnabled;

    // Full-screen blocker so clicks never pass through
    const backdrop = new Graphics()
      .rect(0, 0, width, height)
      .fill({ color: 0x0f172a, alpha: 0.62 });
    backdrop.eventMode = 'static';
    this.addChild(backdrop);

    const cardW = 340;
    const cardH = 310;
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
    const gear = new Text({
      text: '⚙',
      style: new TextStyle({ fontFamily: 'system-ui, sans-serif', fontSize: 20, fill: 0xffffff }),
    });
    gear.anchor.set(0.5);
    gear.position.set(38, 36);

    const heading = new Text({
      text: 'Settings',
      style: new TextStyle({
        fontFamily: 'Boogaloo, system-ui, sans-serif',
        fontSize: 28,
        fontWeight: '900',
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
        fontWeight: '700',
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
    resumeBtn.position.set(20, 152);

    // Reset Progress CTA (#BA1A1A)
    const resetBtn = createBevelButton(
      'Reset Progress',
      cardW - 40,
      46,
      0xba1a1a,
      TOKENS.bucketRedDeep,
      onRequestReset,
      0xffffff,
      18,
    );
    resetBtn.position.set(20, 216);

    card.addChild(cardBevel, cardBg, gearBadge, gear, heading, closeBtn, rowBg, sfxLabel, toggleBtn, resumeBtn, resetBtn);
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

    const backdrop = new Graphics()
      .rect(0, 0, width, height)
      .fill({ color: 0x0f172a, alpha: 0.72 });
    backdrop.eventMode = 'static';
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
    const warnIcon = new Text({
      text: '⚠',
      style: new TextStyle({ fontFamily: 'system-ui, sans-serif', fontSize: 28, fill: 0xba1a1a }),
    });
    warnIcon.anchor.set(0.5);
    warnIcon.position.set(cardW / 2, 50);

    const title = new Text({
      text: 'Reset All Progress?',
      style: new TextStyle({
        fontFamily: 'Boogaloo, system-ui, sans-serif',
        fontSize: 26,
        fontWeight: '900',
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

export class OutOfHeartsModal extends Container {
  constructor({
    coins,
    getRemainingMs,
    onBuyOne,
    onBuyFull,
    onClose,
    width = 540,
    height = 960,
  }) {
    super();
    this.getRemainingMs = getRemainingMs;
    this.shakeTime = 0;

    const backdrop = new Graphics()
      .rect(0, 0, width, height)
      .fill({ color: 0x0f172a, alpha: 0.72 });
    backdrop.eventMode = 'static';
    this.addChild(backdrop);

    const cardW = 340;
    const cardH = 340;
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
      text: '♥ 0',
      style: new TextStyle({ fontFamily: 'Boogaloo, system-ui, sans-serif', fontSize: 24, fontWeight: '900', fill: TOKENS.heartRed }),
    });
    heartIcon.anchor.set(0.5);
    heartIcon.position.set(cardW / 2, 46);

    const title = new Text({
      text: 'Out of Hearts!',
      style: new TextStyle({
        fontFamily: 'Boogaloo, system-ui, sans-serif',
        fontSize: 28,
        fontWeight: '900',
        fill: TOKENS.inverseSurface,
      }),
    });
    title.anchor.set(0.5, 0);
    title.position.set(cardW / 2, 86);

    const timerText = new Text({
      text: `Next ♥ in ${formatCountdown(this.getRemainingMs ? this.getRemainingMs() : 0)}`,
      style: new TextStyle({
        fontFamily: '"Source Code Pro", monospace',
        fontSize: 15,
        fontWeight: '800',
        fill: TOKENS.lightPrimary,
      }),
    });
    timerText.anchor.set(0.5, 0);
    timerText.position.set(cardW / 2, 124);
    this.timerText = timerText;

    const canBuyOne = coins >= HEART_SINGLE_COST;
    const oneBtn = createBevelButton(
      `+1 Heart (● ${HEART_SINGLE_COST})`,
      cardW - 40,
      46,
      canBuyOne ? TOKENS.actionGreen : 0x94a3b8,
      canBuyOne ? TOKENS.actionGreenDeep : 0x64748b,
      () => {
        if (!canBuyOne) {
          this.shakeTime = 0.28;
          return;
        }
        onBuyOne();
      },
      0xffffff,
      18,
    );
    oneBtn.position.set(20, 160);

    const canBuyFull = coins >= HEART_FULL_COST;
    const fullBtn = createBevelButton(
      `Full Refill (● ${HEART_FULL_COST})`,
      cardW - 40,
      46,
      canBuyFull ? TOKENS.goldCoin : 0x94a3b8,
      canBuyFull ? TOKENS.goldCoinDeep : 0x64748b,
      () => {
        if (!canBuyFull) {
          this.shakeTime = 0.28;
          return;
        }
        onBuyFull();
      },
      canBuyFull ? TOKENS.onWarning : 0xffffff,
      18,
    );
    fullBtn.position.set(20, 218);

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
    closeBtn.position.set(20, 276);

    card.addChild(cardBevel, cardBg, heartCircle, heartIcon, title, timerText, oneBtn, fullBtn, closeBtn);
    setupCardEntrance(this, card, cardW, cardH, width, height);
    this.card = card;
    this.cardBaseX = this._cardBaseX;
    this.addChild(card);
  }

  update(dt) {
    stepCardEntrance(this, dt);
    if (this.timerText && this.getRemainingMs) {
      this.timerText.text = `Next ♥ in ${formatCountdown(this.getRemainingMs())}`;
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
