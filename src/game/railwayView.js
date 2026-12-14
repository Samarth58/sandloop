import { Container, Graphics, FillGradient, Text, TextStyle } from 'pixi.js';

export const TROLLEY_PALETTES = {
  pink: { light: 0xf9a8d4, mid: 0xf472b6, dark: 0xbe3b7e, stroke: 0x831843, accent: 0xfbcfe8 },
  ice: { light: 0xe0f2fe, mid: 0xbae6fd, dark: 0x7dd3fc, stroke: 0x0c69a8, accent: 0x38bdf8 },
  sky: { light: 0xe0f2fe, mid: 0xbae6fd, dark: 0x7dd3fc, stroke: 0x0c69a8, accent: 0x38bdf8 },
  dark: { light: 0x475569, mid: 0x334155, dark: 0x1e293b, stroke: 0x0f172a, accent: 0x94a3b8 },
  violet: { light: 0xc4b5fd, mid: 0xa78bfa, dark: 0x6d28d9, stroke: 0x4c1d95, accent: 0xddd6fe },
  red: { light: 0xf87171, mid: 0xf03e3e, dark: 0xb91c1c, stroke: 0x7f1d1d, accent: 0xfecaca },
  coral: { light: 0xf87171, mid: 0xf03e3e, dark: 0xb91c1c, stroke: 0x7f1d1d, accent: 0xfecaca },
  gold: { light: 0xfde047, mid: 0xf5b700, dark: 0xb45309, stroke: 0x78350f, accent: 0xfef08a },
  blue: { light: 0x60a5fa, mid: 0x1d9bf0, dark: 0x0284c7, stroke: 0x0c4a6e, accent: 0xbae6fd },
  mint: { light: 0x6ee7b7, mid: 0x34d399, dark: 0x059669, stroke: 0x064e3b, accent: 0xa7f3d0 },
  peach: { light: 0xfdba74, mid: 0xfb923c, dark: 0xc2410c, stroke: 0x7c2d12, accent: 0xfed7aa },
};

export const TROLLEY_COLORS = ['ice', 'dark', 'red', 'gold', 'blue'];

export class SandBoardView extends Container {
  constructor() {
    super();
    this.boardWidth = 380;
    this.boardHeight = 280;
    this.drawBoard();
  }

  hash(n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  drawBoard() {
    const g = new Graphics();

    // Outer frame & warm desert ground
    g.roundRect(0, 0, this.boardWidth, this.boardHeight, 22)
      .fill(0xc7b293)
      .stroke({ width: 14, color: 0xd4c3a8 });

    g.roundRect(7, 7, this.boardWidth - 14, this.boardHeight - 14, 16)
      .stroke({ width: 2.5, color: 0xf3ead8 });

    // Continuous smooth sand dune silhouettes
    g.moveTo(12, 272).lineTo(12, 180).lineTo(68, 56).lineTo(136, 272).closePath().fill(0x2d3546);
    g.moveTo(240, 272).lineTo(298, 54).lineTo(368, 200).lineTo(368, 272).closePath().fill(0x2d3546);
    g.moveTo(116, 272)
      .bezierCurveTo(128, 128, 148, 66, 190, 24)
      .bezierCurveTo(232, 66, 252, 128, 264, 272)
      .closePath()
      .fill(0x2d3546);

    // Center gold peak + coral-red body
    g.moveTo(154, 114)
      .quadraticCurveTo(170, 56, 190, 44)
      .quadraticCurveTo(210, 56, 226, 114)
      .quadraticCurveTo(190, 102, 154, 114)
      .closePath()
      .fill(0xf5b700);
    g.moveTo(132, 272)
      .bezierCurveTo(138, 162, 146, 118, 154, 108)
      .quadraticCurveTo(190, 98, 226, 108)
      .bezierCurveTo(234, 118, 242, 162, 248, 272)
      .closePath()
      .fill(0xf03e3e);

    // Ice-blue left dune & ocean-blue right dune
    g.moveTo(12, 272)
      .lineTo(12, 182)
      .quadraticCurveTo(60, 174, 104, 188)
      .quadraticCurveTo(114, 224, 112, 272)
      .closePath()
      .fill(0xbae6fd);
    g.moveTo(268, 272)
      .quadraticCurveTo(286, 184, 336, 172)
      .lineTo(368, 180)
      .lineTo(368, 272)
      .closePath()
      .fill(0x1d9bf0);

    // Deterministic fine sand-grain micro-speckles
    const tones = [0xfef3c7, 0xe7d7bd, 0x9c8669, 0xffffff];
    for (let i = 0; i < 620; i++) {
      const rx = 10 + this.hash(i * 3 + 1) * (this.boardWidth - 20);
      const ry = 10 + this.hash(i * 3 + 2) * (this.boardHeight - 20);
      const r = 0.75 + this.hash(i * 3 + 3) * 0.95;
      const color = tones[i % tones.length];
      const alpha = 0.14 + this.hash(i * 7 + 5) * 0.22;
      g.circle(rx, ry, r).fill({ color, alpha });
    }

    this.addChild(g);
  }
}

export class MiningTunnelPortal extends Container {
  constructor(side, trackWidth = 540) {
    super();
    const g = new Graphics();

    // Outer cliff face & angled stone rim
    g.moveTo(0, 4)
      .lineTo(24, 6)
      .quadraticCurveTo(36, 14, 36, 40)
      .lineTo(36, 82)
      .lineTo(0, 82)
      .closePath()
      .fill(0x475569)
      .stroke({ width: 1.5, color: 0x334155 });

    // 3/4 dark cavern mouth turned inward toward the trolley side
    g.moveTo(12, 16).quadraticCurveTo(32, 16, 34, 38).lineTo(34, 75).lineTo(12, 75).closePath().fill(0x0f172a);
    g.moveTo(12, 20).quadraticCurveTo(23, 20, 25, 40).lineTo(25, 75).lineTo(12, 75).closePath().fill(0x020617);

    // Timber portal post + angled lintel + diagonal brace
    const beamGrad = new FillGradient({
      type: 'linear',
      start: { x: 29, y: 0 },
      end: { x: 36, y: 0 },
      textureSpace: 'global',
      colorStops: [
        { offset: 0, color: 0x78350f },
        { offset: 0.5, color: 0xb45309 },
        { offset: 1, color: 0x78350f },
      ],
    });
    g.roundRect(29, 15, 7, 67, 1.5).fill(beamGrad).stroke({ width: 1.4, color: 0x451a03 });
    g.moveTo(6, 9).lineTo(38, 13).lineTo(36, 21).lineTo(6, 17).closePath().fill(0xd97706).stroke({ width: 1.4, color: 0x451a03 });
    g.moveTo(19, 18).lineTo(30, 27).stroke({ width: 3, color: 0x92400e, cap: 'round' });

    // Glowing mine lantern inside the mouth
    g.circle(22, 29, 10).fill({ color: 0xf59e0b, alpha: 0.35 });
    g.roundRect(19, 24, 6, 8, 1.5).fill(0xfde047).stroke({ width: 1.2, color: 0x78350f });

    g.scale.set(1.22);
    g.y = -14;

    if (side === 'right') {
      g.scale.x = -1.22;
      g.x = trackWidth;
    }

    this.addChild(g);
  }
}

export class RailwayTrackView extends Container {
  constructor(trackWidth = 540) {
    super();
    this.trackWidth = trackWidth;
    this.drawTrack();
    this.addChild(new MiningTunnelPortal('left', trackWidth), new MiningTunnelPortal('right', trackWidth));
  }

  drawTrack() {
    const g = new Graphics();

    // Raised gravel ballast embankment (edge-to-edge)
    g.rect(0, 44, this.trackWidth, 31)
      .fill({ color: 0x94a3b8, alpha: 0.45 })
      .stroke({ width: 1, color: 0x64748b, alpha: 0.4 });

    // Wooden sleepers with steel rail tie plates
    for (let x = 22; x <= this.trackWidth - 34; x += 24) {
      g.roundRect(x, 47, 12, 26, 2).fill(0x78350f);
      g.roundRect(x, 47, 12, 21, 2).fill(0xfbbf24).stroke({ width: 1, color: 0x78350f });
      g.roundRect(x + 1, 49, 10, 4, 0.5).fill(0x64748b);
      g.roundRect(x + 1, 60, 10, 4, 0.5).fill(0x64748b);
    }

    // Two chrome-topped steel rails
    const railGrad = new FillGradient({
      type: 'linear',
      start: { x: 0, y: 48 },
      end: { x: 0, y: 54 },
      textureSpace: 'global',
      colorStops: [
        { offset: 0, color: 0xffffff },
        { offset: 0.6, color: 0x94a3b8 },
        { offset: 1, color: 0x475569 },
      ],
    });
    g.rect(0, 48.5, this.trackWidth, 6).fill(railGrad).stroke({ width: 1.2, color: 0x475569 });
    g.rect(0, 60.5, this.trackWidth, 6).fill(railGrad).stroke({ width: 1.2, color: 0x475569 });

    this.addChild(g);
  }
}

export function drawColorAccessibilityMark(g, colorKey, cx, cy) {
  const ink = colorKey === 'gold' || colorKey === 'peach' ? 0x1e293b : 0xffffff;
  const alpha = colorKey === 'gold' || colorKey === 'peach' ? 0.72 : 0.84;

  if (colorKey === 'pink') {
    // Hollow ring
    g.circle(cx, cy, 4).stroke({ width: 1.8, color: ink, alpha });
  } else if (colorKey === 'red') {
    // Upward triangle
    g.poly([cx, cy - 4.5, cx - 4.5, cy + 3.5, cx + 4.5, cy + 3.5]).fill({ color: ink, alpha });
  } else if (colorKey === 'coral') {
    // Plus / cross
    g.rect(cx - 4.5, cy - 1.2, 9, 2.4).fill({ color: ink, alpha });
    g.rect(cx - 1.2, cy - 4.5, 2.4, 9).fill({ color: ink, alpha });
  } else if (colorKey === 'sky') {
    // Diamond
    g.poly([cx, cy - 4.8, cx + 4.4, cy, cx, cy + 4.8, cx - 4.4, cy]).stroke({ width: 1.8, color: ink, alpha });
  } else if (colorKey === 'mint') {
    // Double horizontal bars (=)
    g.rect(cx - 4.2, cy - 2.6, 8.4, 2).fill({ color: ink, alpha });
    g.rect(cx - 4.2, cy + 0.8, 8.4, 2).fill({ color: ink, alpha });
  } else if (colorKey === 'gold') {
    // 4-point star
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
    // Diagonal X
    g.moveTo(cx - 3.6, cy - 3.6).lineTo(cx + 3.6, cy + 3.6).stroke({ width: 2, color: ink, alpha, cap: 'round' });
    g.moveTo(cx + 3.6, cy - 3.6).lineTo(cx - 3.6, cy + 3.6).stroke({ width: 2, color: ink, alpha, cap: 'round' });
  } else if (colorKey === 'peach') {
    // Hollow square
    g.rect(cx - 3.8, cy - 3.8, 7.6, 7.6).stroke({ width: 1.8, color: ink, alpha });
  }
}

export class TrackTrolleyCartView extends Container {
  constructor(colorKey) {
    super();
    this.colorKey = TROLLEY_PALETTES[colorKey] ? colorKey : 'ice';
    this.stridePhase = 0;
    this.legLeft = new Graphics();
    this.legRight = new Graphics();
    this.sandMound = new Graphics();
    this.wheelLeft = new Graphics();
    this.wheelRight = new Graphics();
    this.fillText = new Text({
      text: '0%',
      style: new TextStyle({
        fontFamily: 'system-ui, sans-serif',
        fontSize: 11,
        fontWeight: '800',
        fill: 0xffffff,
        stroke: { color: 0x0f172a, width: 2.5 },
      }),
    });
    this.fillText.anchor.set(0.5);
    this.fillText.position.set(59, 39);
    this.buildCart();
  }

  buildCart() {
    const p = TROLLEY_PALETTES[this.colorKey];
    const g = new Graphics();

    // Striding legs & boots (animated via updateStride)
    this.legLeft.moveTo(12, 46).lineTo(8, 58).stroke({ width: 4.5, color: p.stroke, cap: 'round' });
    this.legLeft.ellipse(7.5, 59, 3.5, 2).fill(0x0f172a);
    this.legRight.moveTo(18, 46).lineTo(22, 58).stroke({ width: 4.5, color: p.dark, cap: 'round' });
    this.legRight.ellipse(23.5, 59, 3.8, 2).fill(0x0f172a);

    // Worker torso, head & pushing arm
    g.ellipse(15, 40, 7.5, 9).fill(p.dark).stroke({ width: 2, color: p.stroke });
    g.circle(15, 25, 8.5).fill(p.mid).stroke({ width: 2, color: p.stroke });
    g.moveTo(21, 37).lineTo(31, 37).stroke({ width: 3.5, color: p.stroke, cap: 'round' });

    // Handheld vacuum cleaner (canister + status bar + hose + flared nozzle)
    g.roundRect(0, 20, 10, 15, 3).fill(0x475569).stroke({ width: 1.5, color: 0x0f172a });
    g.roundRect(1.5, 23, 7, 3, 1).fill(p.accent);
    g.moveTo(5, 20).quadraticCurveTo(4, 10, 9, 7).stroke({ width: 3, color: 0x64748b, cap: 'round' });
    g.poly([7, 7, 13, 7, 15, 3, 5, 3]).fill(0xcbd5e1).stroke({ width: 1.2, color: 0x0f172a });

    // Under-cart rail shadow + trapezoid 3D mining cart + spinning steel wheels
    g.ellipse(59, 55, 28, 4).fill({ color: 0x0f172a, alpha: 0.28 });
    g.poly([28, 28, 90, 28, 84, 49, 34, 49]).fill(p.mid).stroke({ width: 2, color: p.stroke, join: 'round' });
    drawColorAccessibilityMark(g, this.colorKey, 39, 39);
    this.fillText.position.set(63, 39);

    const drawWheel = (w) => {
      w.circle(0, 0, 5).fill(0x1e293b);
      w.circle(0, 0, 2).fill(0x94a3b8);
      w.moveTo(-4, 0).lineTo(4, 0).stroke({ width: 1.2, color: 0x64748b });
    };
    drawWheel(this.wheelLeft);
    drawWheel(this.wheelRight);
    this.wheelLeft.position.set(41, 51);
    this.wheelRight.position.set(77, 51);

    this.addChild(this.legLeft, this.legRight, this.sandMound, g, this.wheelLeft, this.wheelRight, this.fillText);
    this.setFill(0);
  }

  setFill(ratio) {
    const p = TROLLEY_PALETTES[this.colorKey];
    const r = Math.max(0, Math.min(1, ratio));
    this.fillText.text = `${Math.floor(r * 100)}%`;
    this.sandMound.clear();
    if (r <= 0.01) return;
    const peakH = 14 * r;
    this.sandMound
      .moveTo(32, 29)
      .quadraticCurveTo(46, 29 - peakH, 60, 29 - peakH * 0.85)
      .quadraticCurveTo(74, 29 - peakH, 86, 29)
      .closePath()
      .fill(p.light)
      .stroke({ width: 1.5, color: p.dark });
  }

  updateStride(dt, speed) {
    this.stridePhase += dt * speed * 0.15;
    const swing = Math.sin(this.stridePhase) * 3;
    this.legLeft.x = swing;
    this.legRight.x = -swing;
    const wheelRot = (speed * dt) / 5;
    this.wheelLeft.rotation += wheelRot;
    this.wheelRight.rotation += wheelRot;
  }
}

export class HollowFloorTrolleyView extends Container {
  constructor(colorKey) {
    super();
    this.colorKey = TROLLEY_PALETTES[colorKey] ? colorKey : 'ice';
    this.eventMode = 'static';
    this.cursor = 'pointer';
    this.drawFloorTrolley();
  }

  drawFloorTrolley() {
    const p = TROLLEY_PALETTES[this.colorKey];
    const g = new Graphics();

    // Soft floor shadow & 4 side wheels
    g.ellipse(26, 50, 24, 40).fill({ color: 0x1e293b, alpha: 0.24 });
    [
      [4, 20],
      [4, 60],
      [46, 20],
      [46, 60],
    ].forEach(([wx, wy]) => g.circle(wx, wy, 4.5).fill(0x0f172a));

    // 3D hollow trolley chassis + recessed inner walls
    g.roundRect(6, 10, 38, 68, 9).fill(p.stroke);
    g.roundRect(6, 4, 38, 69, 9).fill(p.mid).stroke({ width: 2.2, color: p.stroke });
    g.roundRect(10, 8, 30, 60, 5.5).fill(p.dark);
    g.poly([10, 8, 40, 8, 35, 17, 15, 17]).fill({ color: p.stroke, alpha: 0.78 });
    g.roundRect(15, 17, 20, 42, 3).fill({ color: p.stroke, alpha: 0.62 });
    drawColorAccessibilityMark(g, this.colorKey, 25, 38);

    // Top-down worker with striding boots, shoulders, head & pushing arm
    g.ellipse(21, 101, 3.2, 4.5).fill(0x0f172a);
    g.ellipse(31, 99, 3.2, 4.5).fill(0x0f172a);
    g.ellipse(26, 92, 11, 8).fill(p.dark).stroke({ width: 2, color: p.stroke });
    g.circle(26, 92, 9.5).fill(p.mid).stroke({ width: 2, color: p.stroke });
    g.moveTo(29, 83).lineTo(29, 75).stroke({ width: 3.2, color: p.stroke, cap: 'round' });

    // Handheld vacuum cleaner in left hand
    g.roundRect(2, 84, 11, 16, 3.5).fill(0x475569).stroke({ width: 1.5, color: 0x0f172a });
    g.roundRect(4, 88, 7, 3.5, 1).fill(0x38bdf8);
    g.moveTo(13, 92).lineTo(19, 92).stroke({ width: 2.5, color: 0x0f172a, cap: 'round' });
    g.moveTo(7.5, 84).quadraticCurveTo(7, 77, 7.5, 72).stroke({ width: 3, color: 0x64748b, cap: 'round' });
    g.poly([4.5, 73, 10.5, 73, 12.5, 68, 2.5, 68]).fill(0xe2e8f0).stroke({ width: 1.3, color: 0x0f172a });

    this.addChild(g);
  }
}
