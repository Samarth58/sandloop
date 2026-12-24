import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { DS_COLORS, DS_FONTS, drawBucket3D, drawInvertedBucket3D } from './designSystem.js';

export const TROLLEY_PALETTES = {
  pink: { light: 0xf9a8d4, mid: 0xf472b6, dark: 0xbe3b7e, stroke: 0x831843, accent: 0xfbcfe8 },
  ice: { light: 0xe0f2fe, mid: 0xbae6fd, dark: 0x7dd3fc, stroke: 0x0c69a8, accent: 0x38bdf8 },
  sky: { light: 0xe0f2fe, mid: 0x38bdf8, dark: 0x0284c7, stroke: 0x0c4a6e, accent: 0xbae6fd },
  dark: { light: 0x475569, mid: 0x334155, dark: 0x1e293b, stroke: 0x0f172a, accent: 0x94a3b8 },
  violet: { light: 0xc4b5fd, mid: 0xa78bfa, dark: 0x6d28d9, stroke: 0x4c1d95, accent: 0xddd6fe },
  red: { light: 0xf87171, mid: 0xf03e3e, dark: 0xb91c1c, stroke: 0x7f1d1d, accent: 0xfecaca },
  coral: { light: 0xfca5a5, mid: 0xf97316, dark: 0xc2410c, stroke: 0x7c2d12, accent: 0xfed7aa },
  gold: { light: 0xfde047, mid: 0xf5b700, dark: 0xb45309, stroke: 0x78350f, accent: 0xfef08a },
  blue: { light: 0x60a5fa, mid: 0x1d9bf0, dark: 0x0284c7, stroke: 0x0c4a6e, accent: 0xbae6fd },
  mint: { light: 0x6ee7b7, mid: 0x22c55e, dark: 0x15803d, stroke: 0x064e3b, accent: 0xa7f3d0 },
  peach: { light: 0xfdba74, mid: 0xfb923c, dark: 0xc2410c, stroke: 0x7c2d12, accent: 0xfed7aa },
};

export const TROLLEY_COLORS = ['ice', 'dark', 'red', 'gold', 'blue'];

export class SandBoardView extends Container {
  constructor() {
    super();
    this.boardWidth = 380;
    this.boardHeight = 280;
    const g = new Graphics();
    g.roundRect(0, 0, this.boardWidth, this.boardHeight, 22)
      .fill(DS_COLORS.sandCavity)
      .stroke({ width: 12, color: DS_COLORS.sandFrame });
    g.roundRect(6, 6, this.boardWidth - 12, this.boardHeight - 12, 16)
      .stroke({ width: 2, color: DS_COLORS.tileBorder });
    this.addChild(g);
  }
}

/**
 * Clean 3D Conveyor End-Cap Housing (left and right angled silver-blue brackets).
 */
export class MiningTunnelPortal extends Container {
  constructor(side = 'left', trackWidth = 540) {
    super();
    const g = new Graphics();
    // Outer angled bracket shadow
    g.poly([4, 24, 34, 8, 50, 14, 50, 80, 12, 80, 4, 68])
      .fill(0x94a3b8)
      .stroke({ width: 2.2, color: 0x475569, join: 'round' });
    // Top metallic bevel face
    g.poly([6, 25, 34, 10, 48, 15, 48, 70, 14, 70, 6, 60])
      .fill(0xd5dfed);
    // Specular highlight strip
    g.poly([10, 26, 34, 14, 44, 18, 44, 24, 12, 33])
      .fill({ color: 0xffffff, alpha: 0.55 });
    // Inner entry slot shadow
    g.roundRect(38, 28, 10, 34, 4)
      .fill(0x334155);

    if (side === 'right') {
      g.scale.x = -1;
      g.x = trackWidth;
    }
    this.addChild(g);
  }
}

/**
 * Continuous 3D Conveyor Belt with animated segmented slats and silver-blue side frames.
 */
export class RailwayTrackView extends Container {
  constructor(trackWidth = 540) {
    super();
    this.trackWidth = trackWidth;
    this.slatSpacing = 22;
    this.slatOffset = 0;
    this.slatsGfx = null;
    this.beltStartX = 44;
    this.beltWidth = this.trackWidth - 88;
    this.beltY = 26;
    this.beltH = 38;
    this.drawTrack();
    this.addChild(new MiningTunnelPortal('left', trackWidth), new MiningTunnelPortal('right', trackWidth));
  }

  drawTrack() {
    const frame = new Graphics();
    const outerX = 16;
    const outerW = this.trackWidth - 32;

    // Lower housing shadow lip
    frame.roundRect(outerX, 20, outerW, 56, 14)
      .fill(0x94a3b8)
      .stroke({ width: 2.2, color: 0x475569 });

    // Top silver-blue metallic rail frame
    frame.roundRect(outerX + 2, 18, outerW - 4, 48, 12)
      .fill(DS_COLORS.conveyorBody);

    // Top specular highlight
    frame.roundRect(outerX + 12, 20, outerW - 24, 4, 2)
      .fill({ color: 0xffffff, alpha: 0.6 });

    // Continuous dark-slate belt surface
    frame.roundRect(this.beltStartX, this.beltY, this.beltWidth, this.beltH, 6)
      .fill(0x526075)
      .stroke({ width: 2, color: 0x334155 });

    // Subtle top & bottom belt edge shading for 3D depth
    frame.rect(this.beltStartX + 2, this.beltY + 2, this.beltWidth - 4, 5)
      .fill({ color: 0x94a3b8, alpha: 0.35 });
    frame.rect(this.beltStartX + 2, this.beltY + this.beltH - 7, this.beltWidth - 4, 5)
      .fill({ color: 0x1e293b, alpha: 0.35 });

    this.addChild(frame);

    // Clipped animated belt slats
    const beltMask = new Graphics()
      .roundRect(this.beltStartX + 2, this.beltY + 2, this.beltWidth - 4, this.beltH - 4, 5)
      .fill(0xffffff);
    this.slatsGfx = new Graphics();
    this.slatsGfx.mask = beltMask;
    this.addChild(beltMask, this.slatsGfx);
    this.drawSlats();
  }

  drawSlats() {
    if (!this.slatsGfx) return;
    this.slatsGfx.clear();
    const start = this.beltStartX - this.slatSpacing + (this.slatOffset % this.slatSpacing);
    const end = this.beltStartX + this.beltWidth + this.slatSpacing;
    for (let sx = start; sx <= end; sx += this.slatSpacing) {
      this.slatsGfx
        .rect(sx, this.beltY + 3, 3, this.beltH - 6)
        .fill({ color: 0x334155, alpha: 0.55 });
      this.slatsGfx
        .rect(sx + 3, this.beltY + 3, 2, this.beltH - 6)
        .fill({ color: 0x94a3b8, alpha: 0.28 });
    }
  }

  /**
   * Advance belt slat animation in sync with simulation belt speed.
   */
  updateBelt(dt, beltSpeedRatio = 0.28) {
    this.slatOffset = (this.slatOffset + beltSpeedRatio * this.trackWidth * dt) % this.slatSpacing;
    this.drawSlats();
  }
}

export function drawColorAccessibilityMark(g, colorKey, cx, cy) {
  const ink = colorKey === 'gold' || colorKey === 'peach' ? 0x1e293b : 0xffffff;
  const alpha = colorKey === 'gold' || colorKey === 'peach' ? 0.72 : 0.84;

  if (colorKey === 'pink') {
    g.circle(cx, cy, 4).stroke({ width: 1.8, color: ink, alpha });
  } else if (colorKey === 'red') {
    g.poly([cx, cy - 4.5, cx - 4.5, cy + 3.5, cx + 4.5, cy + 3.5]).fill({ color: ink, alpha });
  } else if (colorKey === 'coral') {
    g.rect(cx - 4.5, cy - 1.2, 9, 2.4).fill({ color: ink, alpha });
    g.rect(cx - 1.2, cy - 4.5, 2.4, 9).fill({ color: ink, alpha });
  } else if (colorKey === 'sky') {
    g.poly([cx, cy - 4.8, cx + 4.4, cy, cx, cy + 4.8, cx - 4.4, cy]).stroke({ width: 1.8, color: ink, alpha });
  } else if (colorKey === 'mint') {
    g.rect(cx - 4.2, cy - 2.6, 8.4, 2).fill({ color: ink, alpha });
    g.rect(cx - 4.2, cy + 0.8, 8.4, 2).fill({ color: ink, alpha });
  } else if (colorKey === 'gold') {
    g.poly([
      cx, cy - 5,
      cx + 1.5, cy - 1.5,
      cx + 5, cy,
      cx + 1.5, cy + 1.5,
      cx, cy + 5,
      cx - 1.5, cy + 1.5,
      cx - 5, cy,
      cx - 1.5, cy - 1.5,
    ]).fill({ color: ink, alpha });
  } else if (colorKey === 'violet') {
    g.moveTo(cx - 3.6, cy - 3.6).lineTo(cx + 3.6, cy + 3.6).stroke({ width: 2, color: ink, alpha, cap: 'round' });
    g.moveTo(cx + 3.6, cy - 3.6).lineTo(cx - 3.6, cy + 3.6).stroke({ width: 2, color: ink, alpha, cap: 'round' });
  } else if (colorKey === 'peach') {
    g.rect(cx - 3.8, cy - 3.8, 7.6, 7.6).stroke({ width: 1.8, color: ink, alpha });
  }
}

/**
 * Glossy 3D Bucket seated on the conveyor belt with a 0% dark pill badge.
 */
export class TrackTrolleyCartView extends Container {
  constructor(colorKey, paletteOverride = null) {
    super();
    // Authored colours are arbitrary RGB: caller may pass an explicit
    // RGB-derived palette override ({light,mid,dark,stroke,accent}).
    this.paletteOverride = paletteOverride;
    this.colorKey = TROLLEY_PALETTES[colorKey] ? colorKey : 'ice';
    this.shadowGraphics = new Graphics()
      .ellipse(63, 47, 20, 7.5)
      .fill({ color: 0x0f172a, alpha: 0.26 });
    this.bodyGraphics = new Graphics();
    this.markGraphics = new Graphics();
    this.badgeBg = new Graphics().roundRect(41, 44, 36, 16, 8).fill(0x1e293b).stroke({ width: 1.5, color: 0x0f172a });
    this.fillText = new Text({
      text: '0%',
      style: new TextStyle({
        fontFamily: DS_FONTS.mono,
        fontSize: 10.5,
        fontWeight: '700',
        fill: 0xffffff,
      }),
    });
    this.fillText.anchor.set(0.5);
    this.fillText.position.set(59, 52);
    this.addChild(this.shadowGraphics, this.bodyGraphics, this.markGraphics, this.badgeBg, this.fillText);
    this._lastPct = -1;
    this.fillBounceOffset = 0;
    this.fillBounceVel = 0;
    this.updateFill(0);
  }

  updateFill(ratio, labelRatio = ratio) {
    const p = this.paletteOverride || TROLLEY_PALETTES[this.colorKey];
    const pct = Math.min(100, Math.round(labelRatio * 100));
    const prevRatio = this._lastVisualRatio ?? -1;
    if (pct === this._lastPct && Math.abs(ratio - prevRatio) < 0.002) return;
    if (prevRatio >= 0 && ratio > prevRatio + 0.002) {
      this.fillBounceVel = Math.max(this.fillBounceVel - 9, -20);
    }
    this._lastPct = pct;
    this._lastVisualRatio = ratio;
    this.fillText.text = `${pct}%`;
    this._redrawSandFill(ratio, p);
  }

  _redrawSandFill(ratio, p = this.paletteOverride || TROLLEY_PALETTES[this.colorKey]) {
    this.bodyGraphics.clear();
    drawBucket3D(this.bodyGraphics, {
      x: 59,
      y: 26,
      width: 44,
      height: 40,
      fillColor: p.mid,
      deepColor: p.dark,
      lightColor: p.light,
      strokeColor: p.stroke,
      fillRatio: ratio,
      sandColor: p.light,
      bounceOffset: this.fillBounceOffset,
    });

    // Top-left specular rim arc & bottom-right inner AO
    this.bodyGraphics
      .arc(59, 13, 18, Math.PI * 1.08, Math.PI * 1.58)
      .stroke({ width: 1.6, color: 0xffffff, alpha: 0.42, cap: 'round' })
      .arc(59, 13, 18, Math.PI * 0.08, Math.PI * 0.42)
      .stroke({ width: 2, color: 0x0f172a, alpha: 0.22, cap: 'round' });

    this.markGraphics.clear();
    drawColorAccessibilityMark(this.markGraphics, this.colorKey, 59, 28);
  }

  update(dt) {
    if (Math.abs(this.fillBounceOffset) > 0.02 || Math.abs(this.fillBounceVel) > 0.05) {
      const k = 180;
      const damp = 12;
      const acc = -k * this.fillBounceOffset - damp * this.fillBounceVel;
      this.fillBounceVel += acc * dt;
      this.fillBounceOffset += this.fillBounceVel * dt;
      if (Math.abs(this.fillBounceOffset) <= 0.02 && Math.abs(this.fillBounceVel) <= 0.05) {
        this.fillBounceOffset = 0;
        this.fillBounceVel = 0;
      }
      this._redrawSandFill(this._lastVisualRatio ?? 0);
    }
  }

  setFill(ratio) {
    this.updateFill(ratio);
  }

  updateStride(_dt, _speed) {
    // Conveyor belt slats animate continuously; bucket rides smoothly on the belt.
  }

  animateWheels() {
    // Kept for backwards compatibility.
  }
}

const MYSTERY_PALETTE = {
  light: 0xa5b4fc,
  mid: 0x4f46e5,
  dark: 0x312e81,
  stroke: 0x1e1b4b,
  accent: 0xe0e7ff,
};

/**
 * Glossy 3D Bucket in the staging tray.
 * Supports upright (eligible, open) and inverted (ineligible, closed) orientations with smooth flip animation,
 * plus neutral slate-purple Mystery (?) shell until revealed.
 */
export class HollowFloorTrolleyView extends Container {
  constructor(colorKey, orientation = 'upright', paletteOverride = null, isMystery = false, iceLayers = 0, hasKey = false) {
    super();
    this.paletteOverride = paletteOverride;
    this.colorKey = TROLLEY_PALETTES[colorKey] ? colorKey : 'ice';
    this.isMystery = Boolean(isMystery);
    this.iceLayers = Math.max(0, Math.min(2, Math.floor(Number(iceLayers) || 0)));
    this.hasKey = Boolean(hasKey);
    this.orientation = orientation === 'inverted' ? 'inverted' : 'upright';
    this.visualOrientation = this.orientation;
    this._flipping = false;
    this._flipElapsed = 0;
    this._flipDuration = 0.24;

    this.visualRoot = new Container();
    this.visualRoot.position.set(36, 36);
    this.shadowGraphics = new Graphics();
    this.bodyGraphics = new Graphics();
    this.markGraphics = new Graphics();
    this.mysteryLabel = new Text({
      text: '?',
      style: new TextStyle({
        fontFamily: DS_FONTS.display,
        fontSize: 27,
        fontWeight: '900',
        fill: 0xfef08a,
        stroke: { color: 0x1e1b4b, width: 4 },
        dropShadow: { color: 0x818cf8, blur: 6, distance: 0, alpha: 0.7 },
      }),
    });
    this.mysteryLabel.anchor.set(0.5);
    this.mysterySheen = new Graphics();
    this._sheenPhase = Math.random() * Math.PI * 2;
    this.iceGraphics = new Graphics();
    this.keyGraphics = new Graphics();
    this._keyPulsePhase = Math.random() * Math.PI * 2;
    this.visualRoot.addChild(
      this.shadowGraphics,
      this.bodyGraphics,
      this.markGraphics,
      this.mysterySheen,
      this.mysteryLabel,
      this.iceGraphics,
      this.keyGraphics,
    );
    this.addChild(this.visualRoot);

    this._redraw();
  }

  _redraw() {
    const p = this.isMystery
      ? MYSTERY_PALETTE
      : (this.paletteOverride || TROLLEY_PALETTES[this.colorKey]);
    this.shadowGraphics.clear();
    this.bodyGraphics.clear();
    this.markGraphics.clear();
    this.iceGraphics.clear();
    this.keyGraphics.clear();
    this.mysteryLabel.visible = this.isMystery;

    if (this.visualOrientation === 'upright') {
      this.shadowGraphics.ellipse(4, 21, 22, 8).fill({ color: 0x0f172a, alpha: 0.26 });
      drawBucket3D(this.bodyGraphics, {
        x: 0,
        y: 0,
        width: 52,
        height: 48,
        fillColor: p.mid,
        deepColor: p.dark,
        lightColor: p.light,
        strokeColor: p.stroke,
      });
      this.bodyGraphics
        .arc(0, -14, 21, Math.PI * 1.08, Math.PI * 1.58)
        .stroke({ width: 1.8, color: 0xffffff, alpha: 0.42, cap: 'round' })
        .arc(0, -14, 21, Math.PI * 0.08, Math.PI * 0.42)
        .stroke({ width: 2.2, color: 0x0f172a, alpha: 0.22, cap: 'round' });
      if (this.isMystery) {
        this.mysteryLabel.position.set(0, 4);
      } else {
        drawColorAccessibilityMark(this.markGraphics, this.colorKey, 0, 5);
      }
    } else {
      this.shadowGraphics.ellipse(4, 19, 21, 7.5).fill({ color: 0x0f172a, alpha: 0.26 });
      drawInvertedBucket3D(this.bodyGraphics, {
        x: 0,
        y: 0,
        width: 50,
        height: 44,
        fillColor: p.mid,
        deepColor: p.dark,
        lightColor: p.light,
        strokeColor: p.stroke,
      });
      this.bodyGraphics
        .moveTo(-18, -17)
        .lineTo(14, -17)
        .stroke({ width: 1.8, color: 0xffffff, alpha: 0.42, cap: 'round' })
        .moveTo(-12, 18)
        .lineTo(20, 18)
        .stroke({ width: 2.2, color: 0x0f172a, alpha: 0.22, cap: 'round' });
      if (this.isMystery) {
        this.mysteryLabel.position.set(0, 2);
      } else {
        drawColorAccessibilityMark(this.markGraphics, this.colorKey, 0, 2);
      }
    }

    if (this.iceLayers > 0) {
      const isThick = this.iceLayers >= 2;
      // Beveled translucent 3D ice block shell
      this.iceGraphics
        .roundRect(-30, -28, 60, 56, 12)
        .fill({ color: 0xbae6fd, alpha: isThick ? 0.38 : 0.2 })
        .stroke({ width: isThick ? 3.5 : 2.2, color: 0xe0f2fe, alpha: isThick ? 0.95 : 0.85 });
      this.iceGraphics
        .roundRect(-27, -25, 54, 50, 9)
        .stroke({ width: 1.4, color: 0x38bdf8, alpha: isThick ? 0.65 : 0.45 });
      // Top-left specular rim & bottom-right inner AO on ice shell
      this.iceGraphics
        .moveTo(-26, -12)
        .lineTo(-26, -22)
        .quadraticCurveTo(-26, -26, -22, -26)
        .lineTo(-2, -26)
        .stroke({ width: 2.0, color: 0xffffff, alpha: 0.42, cap: 'round' })
        .moveTo(4, 26)
        .lineTo(22, 26)
        .quadraticCurveTo(26, 26, 26, 22)
        .lineTo(26, 6)
        .stroke({ width: 2.2, color: 0x0c4a6e, alpha: 0.24, cap: 'round' });
      // Diagonal glass specular streaks
      this.iceGraphics
        .poly([-24, -22, -10, -22, -24, -6])
        .fill({ color: 0xffffff, alpha: isThick ? 0.55 : 0.36 })
        .poly([-14, -22, -6, -22, -24, -2, -24, -10])
        .fill({ color: 0xffffff, alpha: isThick ? 0.32 : 0.2 })
        .poly([24, 22, 10, 22, 24, 8])
        .fill({ color: 0x7dd3fc, alpha: isThick ? 0.42 : 0.26 });
      if (!isThick) {
        // Procedural frost crack veins at iceLayers === 1
        this.iceGraphics
          .moveTo(-25, -11)
          .lineTo(-10, -3)
          .lineTo(-15, 9)
          .lineTo(4, 19)
          .moveTo(-10, -3)
          .lineTo(1, -13)
          .moveTo(23, -17)
          .lineTo(8, -5)
          .lineTo(16, 8)
          .lineTo(6, 17)
          .stroke({ width: 1.8, color: 0xffffff, alpha: 0.92, cap: 'round', join: 'round' });
      }
    }

    if (this.hasKey) {
      // 3D-shaded golden key badge on the bottom-left front of the bucket
      const kx = -15;
      const ky = 12;
      this.keyGraphics
        .circle(kx, ky + 1.5, 9)
        .fill({ color: 0x0f172a, alpha: 0.35 })
        .circle(kx, ky, 9)
        .fill(0x334155)
        .stroke({ width: 1.6, color: 0xfacc15 })
        .circle(kx - 2.4, ky - 0.8, 3.2)
        .fill(0x854d0e)
        .stroke({ width: 1.8, color: 0xfde047 })
        .moveTo(kx + 0.6, ky - 0.8)
        .lineTo(kx + 5.8, ky - 0.8)
        .lineTo(kx + 5.8, ky + 2.6)
        .moveTo(kx + 3.4, ky - 0.8)
        .lineTo(kx + 3.4, ky + 2)
        .stroke({ width: 1.9, color: 0xfde047, cap: 'round', join: 'round' });
    }
  }

  setOrientation(nextOrientation, animate = false) {
    const normalized = nextOrientation === 'inverted' ? 'inverted' : 'upright';
    if (this.orientation === normalized && !this._flipping) return;
    this.orientation = normalized;
    if (!animate) {
      this._flipping = false;
      this.visualOrientation = normalized;
      this.visualRoot.scale.set(1, 1);
      this._redraw();
      return;
    }
    this._flipping = true;
    this._flipElapsed = 0;
  }

  update(dt) {
    if (this.isMystery) {
      this._sheenPhase = (this._sheenPhase + dt * 2.2) % (Math.PI * 2);
      const sx = Math.sin(this._sheenPhase) * 14;
      this.mysterySheen.clear();
      this.mysterySheen
        .poly([sx - 6, -18, sx + 2, -18, sx - 10, 18, sx - 18, 18])
        .fill({ color: 0xe0e7ff, alpha: 0.18 });
    } else {
      this.mysterySheen.clear();
    }
    if (this.hasKey) {
      this._keyPulsePhase = (this._keyPulsePhase + dt * 3.5) % (Math.PI * 2);
      this.keyGraphics.y = Math.sin(this._keyPulsePhase) * 1.3;
    }
    if (!this._flipping) return;
    this._flipElapsed = Math.min(this._flipDuration, this._flipElapsed + dt);
    const p = this._flipElapsed / this._flipDuration;

    if (p >= 0.5 && this.visualOrientation !== this.orientation) {
      this.visualOrientation = this.orientation;
      this._redraw();
    }

    const scaleY = Math.max(0.08, Math.abs(Math.cos(p * Math.PI)));
    const pop = 1 + 0.1 * Math.sin(p * Math.PI);
    this.visualRoot.scale.set(pop, scaleY * pop);

    if (p >= 1) {
      this._flipping = false;
      this.visualRoot.scale.set(1, 1);
    }
  }
}
