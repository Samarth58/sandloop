import { Container, Graphics, Text, TextStyle } from 'pixi.js';

/**
 * Unified Design System Tokens for Sand Loop (540x960 portrait)
 * Derived from sand_clear_design_system.md and ZIP reference screens.
 */
export const DS_COLORS = {
  skyTop: 0x8ec5fc,
  skyBottom: 0xdce9fa,
  lowerTable: 0x7f8bb5,
  conveyorBody: 0xd5dfed,
  conveyorRim: 0x8b9bb4,
  conveyorTrack: 0x5b687d,
  sandCavity: 0x3d4048,
  sandFrame: 0xf4f7fb,
  tileCell: 0xe9f1fc,
  tileBorder: 0xc3d5ee,
  goldCoin: 0xf5b700,
  goldCoinDeep: 0xb87e00,
  heartRed: 0xef4444,
  heartRedDeep: 0xb91c1c,
  bucketRed: 0xf03e3e,
  bucketRedDeep: 0xb51e1e,
  bucketPink: 0xf472b6,
  bucketPinkDeep: 0xbe3b7e,
  bucketOcean: 0x1d9bf0,
  bucketOceanDeep: 0x0c69a8,
  bucketSunny: 0xf5b700,
  bucketSunnyDeep: 0xbd8800,
  bucketMint: 0x22c55e,
  bucketMintDeep: 0x15803d,
  actionGreen: 0x22c55e,
  actionGreenDeep: 0x15803d,
  hintCream: 0xfff3d6,
  hintCreamBorder: 0xe6c98a,
  success: 0x1fb57a,
  warning: 0xf5b700,
  primary: 0x0c69a8,
  primaryContainer: 0x1d9bf0,
  secondary: 0x5b687d,
  tertiary: 0x15803d,
  surfaceLowest: 0xffffff,
  surfaceLow: 0xeff5fd,
  surface: 0xe2ecf9,
  surfaceHigh: 0xd5e3f5,
  surfaceHighest: 0xc6d8f0,
  onSurface: 0x1e293b,
  onSurfaceVariant: 0x475569,
  outline: 0x64748b,
  inverseSurface: 0x1e293b,
  inverseOnSurface: 0xf8fafc,
};

export const DS_FONTS = {
  display: 'Boogaloo, sans-serif',
  body: 'Capriola, sans-serif',
  mono: '"Source Code Pro", monospace',
};

export function createText(content, {
  font = DS_FONTS.body,
  size = 16,
  fill = DS_COLORS.onSurface,
  align = 'center',
  stroke = null,
  strokeWidth = 0,
  letterSpacing = 0,
  wordWrap = false,
  wordWrapWidth = 300,
} = {}) {
  const style = new TextStyle({
    fontFamily: font,
    fontSize: size,
    fill,
    align,
    letterSpacing,
    wordWrap,
    wordWrapWidth,
    ...(stroke !== null ? { stroke: { color: stroke, width: strokeWidth } } : {}),
  });
  return new Text({ text: String(content), style });
}

/**
 * Chunky 2.5D tactile button with bottom bevel and press feedback.
 */
export function createTactileButton({
  label = '',
  width = 220,
  height = 56,
  radius = 20,
  fill = DS_COLORS.actionGreen,
  bevel = DS_COLORS.actionGreenDeep,
  textColor = 0xffffff,
  fontSize = 24,
  font = DS_FONTS.display,
  onPress = null,
} = {}) {
  const btn = new Container();
  btn.eventMode = 'static';
  btn.cursor = 'pointer';

  const bg = new Graphics();
  const draw = (pressed = false) => {
    bg.clear();
    const yOff = pressed ? 3 : 0;
    // Bottom 2.5D bevel
    bg.roundRect(-width / 2, -height / 2 + 4, width, height, radius).fill(bevel);
    // Main face
    bg.roundRect(-width / 2, -height / 2 + yOff, width, height, radius)
      .fill(fill)
      .stroke({ width: 2, color: bevel });
    // Top highlight
    bg.roundRect(-width / 2 + 6, -height / 2 + 3 + yOff, width - 12, height * 0.35, radius * 0.6)
      .fill({ color: 0xffffff, alpha: 0.22 });
  };
  draw(false);
  btn.addChild(bg);

  const txt = createText(label, {
    font,
    size: fontSize,
    fill: textColor,
    stroke: bevel,
    strokeWidth: font === DS_FONTS.display ? 3 : 0,
  });
  txt.anchor.set(0.5);
  btn.addChild(txt);

  btn.on('pointerdown', () => {
    draw(true);
    txt.y = 3;
  });
  const reset = () => {
    draw(false);
    txt.y = 0;
  };
  btn.on('pointerup', () => {
    reset();
    if (onPress) onPress();
  });
  btn.on('pointerupoutside', reset);
  btn.on('pointerout', reset);

  btn.setLabel = (newLabel) => {
    txt.text = String(newLabel);
  };
  return btn;
}

/**
 * Circular 2.5D icon button (used in HUD, modals, and boosters).
 */
export function createIconCircleButton({
  size = 42,
  fill = DS_COLORS.surfaceLowest,
  border = DS_COLORS.tileBorder,
  iconDraw = null,
  onPress = null,
} = {}) {
  const btn = new Container();
  btn.eventMode = 'static';
  btn.cursor = 'pointer';
  const r = size / 2;

  const bg = new Graphics();
  const draw = (pressed = false) => {
    bg.clear();
    const yOff = pressed ? 2 : 0;
    bg.circle(0, 3, r).fill(border);
    bg.circle(0, yOff, r).fill(fill).stroke({ width: 2, color: border });
  };
  draw(false);
  btn.addChild(bg);

  const iconLayer = new Container();
  if (iconDraw) {
    const g = new Graphics();
    iconDraw(g);
    iconLayer.addChild(g);
  }
  btn.addChild(iconLayer);

  btn.on('pointerdown', () => {
    draw(true);
    iconLayer.y = 2;
  });
  const reset = () => {
    draw(false);
    iconLayer.y = 0;
  };
  btn.on('pointerup', () => {
    reset();
    if (onPress) onPress();
  });
  btn.on('pointerupoutside', reset);
  btn.on('pointerout', reset);

  return btn;
}

/**
 * Currency / Status Pill (Coins or Hearts)
 */
export function createHudPill({
  width = 96,
  height = 34,
  type = 'coin',
  value = '0',
} = {}) {
  const pill = new Container();
  const bg = new Graphics();
  bg.roundRect(0, 2, width, height, height / 2).fill(DS_COLORS.tileBorder);
  bg.roundRect(0, 0, width, height, height / 2)
    .fill(DS_COLORS.surfaceLowest)
    .stroke({ width: 2, color: DS_COLORS.tileBorder });
  pill.addChild(bg);

  const icon = new Graphics();
  if (type === 'coin') {
    icon.circle(17, height / 2, 11).fill(DS_COLORS.goldCoin).stroke({ width: 1.5, color: DS_COLORS.goldCoinDeep });
    icon.circle(15, height / 2 - 2, 4).fill({ color: 0xffffff, alpha: 0.45 });
  } else {
    // Heart icon
    const cx = 17;
    const cy = height / 2 + 1;
    icon.moveTo(cx, cy + 8)
      .bezierCurveTo(cx - 12, cy - 1, cx - 10, cy - 10, cx, cy - 4)
      .bezierCurveTo(cx + 10, cy - 10, cx + 12, cy - 1, cx, cy + 8)
      .fill(DS_COLORS.heartRed)
      .stroke({ width: 1.5, color: DS_COLORS.heartRedDeep });
  }
  pill.addChild(icon);

  const label = createText(value, {
    font: DS_FONTS.mono,
    size: 14,
    fill: DS_COLORS.onSurface,
  });
  label.anchor.set(1, 0.5);
  label.position.set(width - 10, height / 2);
  pill.addChild(label);

  pill.setValue = (v) => {
    label.text = String(v);
  };
  return pill;
}

/**
 * Draw a glossy cylindrical 3D upright (open/eligible) bucket.
 */
export function drawBucket3D(g, {
  x = 0,
  y = 0,
  width = 48,
  height = 44,
  fillColor = DS_COLORS.bucketOcean,
  deepColor = DS_COLORS.bucketOceanDeep,
  lightColor = null,
  strokeColor = null,
  fillRatio = 0,
  sandColor = null,
  bounceOffset = 0,
} = {}) {
  const hw = width / 2;
  const hh = height / 2;
  const bottomW = width * 0.72;
  const hbw = bottomW / 2;
  const rimRy = Math.max(6, height * 0.2);
  const strokeCol = strokeColor ?? deepColor;
  const hiCol = lightColor ?? 0xffffff;

  // Soft ground contact shadow (ambient + tight core)
  g.ellipse(x, y + hh + 3, hbw + 5, 6).fill({ color: 0x0f172a, alpha: 0.24 });
  g.ellipse(x, y + hh + 2, hbw + 1, 3.5).fill({ color: 0x0f172a, alpha: 0.22 });

  // Bucket tapered body
  g.moveTo(x - hw, y - hh + rimRy)
    .lineTo(x - hbw, y + hh - 3)
    .bezierCurveTo(x - hbw, y + hh + 4, x + hbw, y + hh + 4, x + hbw, y + hh - 3)
    .lineTo(x + hw, y - hh + rimRy)
    .closePath()
    .fill(fillColor)
    .stroke({ width: 2, color: strokeCol });

  // Multi-stop cylindrical shading: right shadow band + far-right dark edge
  g.moveTo(x + hw * 0.22, y - hh + rimRy + 2)
    .lineTo(x + hbw * 0.22, y + hh - 1)
    .lineTo(x + hbw - 1, y + hh - 3)
    .lineTo(x + hw - 1, y - hh + rimRy)
    .closePath()
    .fill({ color: deepColor, alpha: 0.48 });
  g.moveTo(x + hw * 0.65, y - hh + rimRy + 1)
    .lineTo(x + hbw * 0.65, y + hh - 2)
    .lineTo(x + hbw - 1, y + hh - 3)
    .lineTo(x + hw - 1, y - hh + rimRy)
    .closePath()
    .fill({ color: 0x0f172a, alpha: 0.16 });

  // Left specular highlight band + crisp rim-streak
  g.moveTo(x - hw + 4, y - hh + rimRy + 3)
    .lineTo(x - hbw + 3.5, y + hh - 4)
    .lineTo(x - hbw + 12, y + hh - 3)
    .lineTo(x - hw + 14, y - hh + rimRy + 3)
    .closePath()
    .fill({ color: hiCol, alpha: lightColor ? 0.5 : 0.34 });
  g.moveTo(x - hw + 7, y - hh + rimRy + 4)
    .lineTo(x - hbw + 6, y + hh - 5)
    .lineTo(x - hbw + 8.5, y + hh - 5)
    .lineTo(x - hw + 9.5, y - hh + rimRy + 4)
    .closePath()
    .fill({ color: 0xffffff, alpha: 0.32 });

  // Rounded 3D top rim lip + inner dark cavity wall
  g.ellipse(x, y - hh + rimRy, hw, rimRy).fill(fillColor).stroke({ width: 2.2, color: strokeCol });
  g.ellipse(x, y - hh + rimRy - 0.5, hw - 2, rimRy - 1).stroke({ width: 1.2, color: 0xffffff, alpha: 0.32 });
  g.ellipse(x, y - hh + rimRy + 0.6, hw - 5.5, rimRy * 0.66).fill(deepColor);
  g.ellipse(x, y - hh + rimRy + 1.2, hw - 6.5, rimRy * 0.56).fill({ color: 0x0f172a, alpha: 0.28 });

  // Curved dome sand mound with grain speckles + spring bounce
  if (fillRatio > 0 && sandColor !== null) {
    const clamped = Math.max(0.12, Math.min(1, fillRatio));
    const sy = y - hh + rimRy + 2 - clamped * 3.2 + bounceOffset;
    const rx = (hw - 6.5) * (0.68 + 0.32 * clamped);
    const ry = rimRy * 0.54;
    const domeH = 4.5 * clamped;
    g.moveTo(x - rx, sy)
      .bezierCurveTo(x - rx * 0.5, sy - domeH - ry, x + rx * 0.5, sy - domeH - ry, x + rx, sy)
      .bezierCurveTo(x + rx * 0.6, sy + ry * 0.8, x - rx * 0.6, sy + ry * 0.8, x - rx, sy)
      .closePath()
      .fill(sandColor);
    // Dome crest highlight & subtle grain speckles
    g.ellipse(x - rx * 0.22, sy - domeH * 0.45, rx * 0.38, ry * 0.35).fill({ color: 0xffffff, alpha: 0.32 });
    g.circle(x - rx * 0.35, sy - domeH * 0.2, 1.1).fill({ color: deepColor, alpha: 0.45 });
    g.circle(x + rx * 0.28, sy - domeH * 0.1, 1.0).fill({ color: 0xffffff, alpha: 0.55 });
    g.circle(x + rx * 0.05, sy + ry * 0.25, 1.0).fill({ color: deepColor, alpha: 0.38 });
  }
}

/**
 * Draw an inverted (closed/ineligible) 3D bucket: dome-top up, dark rim & bail handle at bottom.
 */
export function drawInvertedBucket3D(g, {
  x = 0,
  y = 0,
  width = 48,
  height = 42,
  fillColor = DS_COLORS.bucketOcean,
  deepColor = DS_COLORS.bucketOceanDeep,
  lightColor = null,
  strokeColor = null,
} = {}) {
  const hw = width / 2;
  const hh = height / 2;
  const topW = width * 0.76;
  const htw = topW / 2;
  const strokeCol = strokeColor ?? deepColor;
  const hiCol = lightColor ?? 0xffffff;

  // Soft ground contact shadow
  g.ellipse(x, y + hh + 1, hw + 2, 5.5).fill({ color: 0x0f172a, alpha: 0.28 });

  // Dark closed rim base at bottom
  g.ellipse(x, y + hh - 4, hw + 1, 7).fill(0x334155).stroke({ width: 1.8, color: 0x1e293b });

  // Curved bail handle underneath rim
  g.moveTo(x - hw + 2, y + hh - 9)
    .quadraticCurveTo(x, y + hh + 6, x + hw - 2, y + hh - 9)
    .stroke({ width: 2.8, color: 0x64748b, cap: 'round' });

  // Upside-down bucket body (narrower rounded dome at top, wider base at bottom)
  g.moveTo(x - htw, y - hh + 8)
    .bezierCurveTo(x - htw, y - hh - 2, x + htw, y - hh - 2, x + htw, y - hh + 8)
    .lineTo(x + hw - 2, y + hh - 7)
    .bezierCurveTo(x + hw - 2, y + hh - 2, x - hw + 2, y + hh - 2, x - hw + 2, y + hh - 7)
    .closePath()
    .fill(fillColor)
    .stroke({ width: 1.8, color: strokeCol });

  // Right-side shadow
  g.moveTo(x + htw * 0.25, y - hh + 3)
    .lineTo(x + htw, y - hh + 8)
    .lineTo(x + hw - 2, y + hh - 7)
    .lineTo(x + hw * 0.25, y + hh - 5)
    .closePath()
    .fill({ color: deepColor, alpha: 0.42 });

  // Top-left glossy highlight on dome
  g.ellipse(x - htw * 0.35, y - hh + 10, 6, 3).fill({ color: hiCol, alpha: lightColor ? 0.55 : 0.42 });
}
