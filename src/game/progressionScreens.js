import { Container, FillGradient, Graphics, Text, TextStyle } from 'pixi.js';
import { createBevelButton, drawVectorGlyph, TOKENS } from './flowScreens.js';
import { getAllLevels, loadCustomLevels } from './levelRegistry.js';
import { clampLevelIndex, getLevelStatus } from './progression.js';
import { HollowFloorTrolleyView } from './railwayView.js';

function createTopStatsBar({ coins, hearts, onBack }) {
  const bar = new Container();

  const backBtn = createBevelButton('←', 44, 40, TOKENS.surfaceLowest, TOKENS.tileBorder, onBack, TOKENS.lightPrimary, 20);
  backBtn.position.set(20, 20);
  bar.addChild(backBtn);

  const heartPill = new Graphics()
    .roundRect(334, 22, 86, 34, 17)
    .fill(TOKENS.surfaceLowest)
    .stroke({ width: 2, color: TOKENS.tileBorder });
  const heartText = new Text({
    text: hearts >= 5 ? '♥ FULL' : `♥ ${hearts}`,
    style: new TextStyle({ fontFamily: 'system-ui, sans-serif', fontSize: 13, fontWeight: '800', fill: TOKENS.heartRed }),
  });
  heartText.anchor.set(0.5);
  heartText.position.set(377, 39);

  const coinPill = new Graphics()
    .roundRect(428, 22, 92, 34, 17)
    .fill(TOKENS.surfaceLowest)
    .stroke({ width: 2, color: TOKENS.tileBorder });
  const coinGlyph = drawVectorGlyph('coin');
  coinGlyph.position.set(444, 39);
  const coinText = new Text({
    text: `${coins}`,
    style: new TextStyle({ fontFamily: '"Source Code Pro", monospace', fontSize: 13, fontWeight: '800', fill: TOKENS.goldCoinDeep }),
  });
  coinText.anchor.set(0.5);
  coinText.position.set(482, 39);

  bar.addChild(heartPill, heartText, coinPill, coinGlyph, coinText);
  return bar;
}

function attachVerticalScroll(container, viewportY, viewportH, contentH, { initialScrollY = 0, trackX = 524 } = {}) {
  let maxScroll = Math.max(0, contentH - viewportH);
  let scrollY = Math.max(-maxScroll, Math.min(0, initialScrollY));
  let targetScrollY = scrollY;
  let dragging = false;
  let lastY = 0;
  let lastMoveMs = 0;
  let velY = 0;

  container.y = viewportY + scrollY;

  // Subtle vertical scrollbar indicator
  const scrollbarTrack = new Graphics();
  const scrollbarThumb = new Graphics();
  const drawTrack = () => {
    scrollbarTrack.clear();
    if (maxScroll > 4) {
      scrollbarTrack
        .roundRect(trackX, viewportY + 4, 5, viewportH - 8, 2.5)
        .fill({ color: 0x0f172a, alpha: 0.1 });
    }
  };
  drawTrack();

  const updateThumb = () => {
    scrollbarThumb.clear();
    if (maxScroll <= 4) return;
    const trackH = viewportH - 8;
    const thumbH = Math.max(32, (viewportH / Math.max(1, contentH)) * trackH);
    const ratio = maxScroll > 0 ? -scrollY / maxScroll : 0;
    const thumbY = viewportY + 4 + ratio * (trackH - thumbH);
    scrollbarThumb
      .roundRect(trackX, thumbY, 5, thumbH, 2.5)
      .fill({ color: 0x0c69a8, alpha: 0.45 });
  };
  updateThumb();

  const applyScroll = (next, immediate = false) => {
    targetScrollY = Math.max(-maxScroll, Math.min(0, next));
    if (immediate) {
      scrollY = targetScrollY;
      container.y = viewportY + scrollY;
      updateThumb();
    }
  };

  container.eventMode = 'static';
  container.on('pointerdown', (e) => {
    dragging = true;
    velY = 0;
    lastY = e.global.y;
    lastMoveMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  });
  container.on('globalpointermove', (e) => {
    if (!dragging) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const dy = e.global.y - lastY;
    const dtMove = Math.max(0.008, (now - lastMoveMs) / 1000);
    lastY = e.global.y;
    lastMoveMs = now;
    velY = Math.max(-1800, Math.min(1800, dy / dtMove));
    applyScroll(targetScrollY + dy, true);
  });
  container.on('pointerup', () => {
    dragging = false;
  });
  container.on('pointerupoutside', () => {
    dragging = false;
  });

  const onWheel = (e) => {
    velY = 0;
    applyScroll(targetScrollY - e.deltaY * 0.65);
  };
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('wheel', onWheel, { passive: true });
  }

  return {
    scrollbarTrack,
    scrollbarThumb,
    getScrollY: () => scrollY,
    scrollTo: (next, immediate = false) => {
      velY = 0;
      applyScroll(next, immediate);
    },
    setContentHeight: (nextContentH, nextInitialScrollY = 0) => {
      contentH = nextContentH;
      maxScroll = Math.max(0, contentH - viewportH);
      velY = 0;
      drawTrack();
      applyScroll(nextInitialScrollY, true);
    },
    update(dt) {
      if (!dragging && Math.abs(velY) > 8) {
        const next = targetScrollY + velY * dt;
        const clamped = Math.max(-maxScroll, Math.min(0, next));
        targetScrollY = clamped;
        scrollY = clamped;
        container.y = viewportY + scrollY;
        if (clamped !== next) {
          velY = 0;
        } else {
          velY *= Math.pow(0.92, dt * 60);
        }
        updateThumb();
      } else if (Math.abs(targetScrollY - scrollY) > 0.25) {
        scrollY += (targetScrollY - scrollY) * Math.min(1, dt * 16);
        container.y = viewportY + scrollY;
        updateThumb();
      }
    },
    cleanup() {
      if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        window.removeEventListener('wheel', onWheel);
      }
    },
  };
}

function createAmbientClouds(width, height) {
  const layer = new Container();
  const clouds = [];
  for (let i = 0; i < 4; i++) {
    const cloud = new Graphics();
    cloud.ellipse(0, 0, 56 + i * 10, 18).fill({ color: 0xffffff, alpha: 0.28 });
    cloud.ellipse(-26, 4, 34, 14).fill({ color: 0xffffff, alpha: 0.24 });
    cloud.ellipse(28, 5, 30, 13).fill({ color: 0xffffff, alpha: 0.24 });
    cloud.position.set((i * 150) % (width + 80), 85 + i * 190);
    layer.addChild(cloud);
    clouds.push({ gfx: cloud, speed: 10 + i * 4, baseY: cloud.y, phase: i * 1.4 });
  }
  return {
    layer,
    update(dt, elapsed) {
      for (const c of clouds) {
        c.gfx.x += c.speed * dt;
        c.gfx.y = c.baseY + Math.sin(elapsed * 0.9 + c.phase) * 4;
        if (c.gfx.x > width + 90) {
          c.gfx.x = -90;
        }
      }
    },
  };
}

const MILESTONE_BADGES = {
  7: { icon: '?', bg: 0x4f46e5, border: 0xc7d2fe, fg: 0xfef08a },
  10: { icon: '❄', bg: 0x0284c7, border: 0xbae6fd, fg: 0xffffff },
  13: { icon: '🔑', bg: 0xb45309, border: 0xfde047, fg: 0xfef08a },
  16: { icon: '🔗', bg: 0x475569, border: 0xe2e8f0, fg: 0xffffff },
  19: { icon: '🐡', bg: 0xea580c, border: 0xfed7aa, fg: 0xffffff },
};

export class LevelProgressionMapScreen extends Container {
  constructor({ saveData, onSelectLevel, onBack, showStars, width = 540, height = 960 }) {
    super();
    this.elapsed = 0;
    this.scrollCtrl = null;
    this.nodeEntries = [];
    this.decoTrolley = null;
    this.decoTrolleyBaseY = 0;
    this.clouds = null;
    this.continueBtn = null;
    this.jumpCurrentBtn = null;
    this._mapTop = 136;
    this._initialScrollY = 0;
    this._activeTab = 'campaign';

    // Sky gradient backdrop
    const bg = new Graphics()
      .rect(0, 0, width, height)
      .fill(new FillGradient({
        type: 'linear',
        start: { x: 0, y: 0 },
        end: { x: 0, y: 1 },
        colorStops: [
          { offset: 0, color: 0x8ec5fc },
          { offset: 1, color: 0xdce9fa },
        ],
      }));
    this.addChild(bg);

    this.clouds = createAmbientClouds(width, height);
    this.addChild(this.clouds.layer);

    const topBar = createTopStatsBar({
      coins: saveData.coins,
      hearts: saveData.hearts,
      onBack,
    });
    this.addChild(topBar);

    const heading = new Text({
      text: 'World Map',
      style: new TextStyle({
        fontFamily: 'Boogaloo, system-ui, sans-serif',
        fontSize: 30,
        fontWeight: '400',
        fill: TOKENS.inverseSurface,
      }),
    });
    heading.anchor.set(0.5, 0);
    heading.position.set(width / 2, 58);
    this.addChild(heading);

    const allLevels = getAllLevels();
    const customList = loadCustomLevels();
    const hasCustomTab = customList.length > 0;
    const isAuthoredCampaign = Boolean(allLevels[0]?.isAuthored);
    const shouldShowStars = typeof showStars === 'boolean' ? showStars : !isAuthoredCampaign;

    const completedCount = allLevels.filter((_, i) => getLevelStatus(saveData, i).isCompleted).length;
    const totalStars = allLevels.length * 3;
    const earnedStars = allLevels.reduce((sum, lvl) => sum + (saveData.starsByLevel[lvl.id] || 0), 0);
    const statsLabel = shouldShowStars
      ? `✔ ${completedCount}/${allLevels.length} Levels   ★ ${earnedStars}/${totalStars}`
      : `✔ ${completedCount} / ${allLevels.length} Levels Cleared`;
    const statsPillW = shouldShowStars ? 246 : 216;
    const statsPill = new Graphics()
      .roundRect(width / 2 - statsPillW / 2, 92, statsPillW, 24, 12)
      .fill(TOKENS.inverseSurface)
      .stroke({ width: 1.5, color: TOKENS.goldCoin });
    const statsText = new Text({
      text: statsLabel,
      style: new TextStyle({
        fontFamily: '"Source Code Pro", monospace',
        fontSize: 11,
        fontWeight: '800',
        fill: TOKENS.goldCoin,
      }),
    });
    statsText.anchor.set(0.5);
    statsText.position.set(width / 2, 104);
    this.addChild(statsPill, statsText);

    const mapTop = hasCustomTab ? 156 : 126;
    this._mapTop = mapTop;
    const mapH = height - mapTop - 104;
    const mapPadX = 20;
    const mapW = width - mapPadX * 2;

    // Framed hint-cream map card (#FFF3D6 with #E6C98A 2px border + 4px bottom lip)
    const mapCardBevel = new Graphics().roundRect(mapPadX, mapTop + 4, mapW, mapH, 20).fill(0xe6c98a);
    const mapCardBg = new Graphics()
      .roundRect(mapPadX, mapTop, mapW, mapH, 20)
      .fill(0xfff3d6)
      .stroke({ width: 2, color: 0xe6c98a });
    this.addChild(mapCardBevel, mapCardBg);

    const mask = new Graphics().roundRect(mapPadX + 2, mapTop + 2, mapW - 4, mapH - 4, 18).fill(0xffffff);
    const mapContent = new Container();
    mapContent.position.set(0, mapTop);
    mapContent.mask = mask;
    this.addChild(mask, mapContent);

    const nodeSpacingY = 128;
    const decoGfx = new Graphics();
    const pathGfx = new Graphics();

    const currentIdx = clampLevelIndex(saveData.currentLevelIndex);
    const campaignEntries = allLevels
      .map((lvl, originalIdx) => ({ lvl, originalIdx }))
      .filter(({ lvl }) => !lvl.isCustom);
    const studioEntries = allLevels
      .map((lvl, originalIdx) => ({ lvl, originalIdx }))
      .filter(({ lvl }) => Boolean(lvl.isCustom));

    let activeItems = campaignEntries.length > 0 ? campaignEntries : allLevels.map((lvl, originalIdx) => ({ lvl, originalIdx }));
    let points = [];
    let contentH = mapH;

    const drawDecoAndPathRange = (startIdx, endIdx) => {
      decoGfx.clear();
      pathGfx.clear();
      if (points.length === 0) return;
      const firstDeco = Math.max(0, Math.floor((points[startIdx].y - 140) / 140));
      const lastDeco = Math.min(Math.ceil(contentH / 140) - 1, Math.ceil((points[endIdx].y + 140) / 140));
      for (let i = firstDeco; i <= lastDeco; i++) {
        decoGfx
          .ellipse(i % 2 === 0 ? 70 : width - 70, 90 + i * 140, 95, 36)
          .fill({ color: 0xfde68a, alpha: 0.55 });
        decoGfx
          .circle(i % 2 === 0 ? width - 54 : 54, 130 + i * 140, 14)
          .fill(0xb4a795);
      }
      const pathEnd = Math.min(points.length - 2, endIdx);
      for (let i = Math.max(0, startIdx); i <= pathEnd; i++) {
        const p1 = points[i];
        const p2 = points[i + 1];
        const midY = (p1.y + p2.y) * 0.5;
        pathGfx
          .moveTo(p1.x, p1.y)
          .bezierCurveTo(p1.x, midY, p2.x, midY, p2.x, p2.y)
          .stroke({ width: 16, color: 0xfde68a, cap: 'round' });
        const steps = 8;
        for (let s = 1; s < steps; s++) {
          const t = s / steps;
          const inv = 1 - t;
          const bx = inv * inv * inv * p1.x + 3 * inv * inv * t * p1.x + 3 * inv * t * t * p2.x + t * t * t * p2.x;
          const by = inv * inv * inv * p1.y + 3 * inv * inv * t * midY + 3 * inv * t * t * midY + t * t * t * p2.y;
          pathGfx.ellipse(bx, by, 7, 5).fill(0xe6c98a);
        }
      }
    };

    const buildNodeEntry = (viewIdx) => {
      const { lvl, originalIdx } = activeItems[viewIdx];
      const pt = points[viewIdx];
      const { isCompleted, isCurrent, isLocked, stars: starCount } = getLevelStatus(saveData, originalIdx);

      const node = new Container();
      node.position.set(pt.x, pt.y);

      let glow = null;
      if (isCurrent) {
        glow = new Graphics().circle(0, 0, 44).fill({ color: TOKENS.actionGreen, alpha: 0.25 });
        const curPill = new Graphics().roundRect(-34, -52, 68, 20, 10).fill(TOKENS.inverseSurface);
        const curLabel = new Text({
          text: 'CURRENT',
          style: new TextStyle({ fontFamily: '"Source Code Pro", monospace', fontSize: 10, fontWeight: '800', fill: 0xffffff }),
        });
        curLabel.anchor.set(0.5);
        curLabel.position.set(0, -42);
        node.addChild(glow, curPill, curLabel);
      }

      const fill = isCurrent ? TOKENS.actionGreen : isCompleted ? 0x38bdf8 : isLocked ? 0xcbd5e1 : 0xe0f2fe;
      const stroke = isCurrent ? TOKENS.actionGreenDeep : isCompleted ? 0x0284c7 : isLocked ? 0x94a3b8 : 0x38bdf8;

      const circle = new Graphics().circle(0, 3, 30).fill(stroke).circle(0, 0, 30).fill(fill).stroke({ width: 3, color: stroke });
      const label = new Text({
        text: isLocked ? '🔒' : `${lvl.id}`,
        style: new TextStyle({
          fontFamily: 'Boogaloo, system-ui, sans-serif',
          fontSize: isLocked ? 22 : 26,
          fontWeight: '400',
          fill: isLocked ? 0x475569 : isCurrent || isCompleted ? 0xffffff : 0x0c4a6e,
        }),
      });
      label.anchor.set(0.5);

      node.addChild(circle, label);

      if (lvl.isCustom) {
        const studioPill = new Graphics()
          .roundRect(-24, -40, 48, 16, 8)
          .fill(0xf59e0b)
          .stroke({ width: 1.5, color: 0x78350f });
        const studioTxt = new Text({
          text: 'STUDIO',
          style: new TextStyle({ fontFamily: '"Source Code Pro", monospace', fontSize: 8.5, fontWeight: '800', fill: 0xffffff }),
        });
        studioTxt.anchor.set(0.5);
        studioTxt.position.set(0, -32);
        node.addChild(studioPill, studioTxt);
      } else if (MILESTONE_BADGES[lvl.id]) {
        const mb = MILESTONE_BADGES[lvl.id];
        const mCircle = new Graphics()
          .circle(-24, -22, 11)
          .fill(mb.bg)
          .stroke({ width: 1.8, color: mb.border });
        const mTxt = new Text({
          text: mb.icon,
          style: new TextStyle({ fontFamily: 'system-ui, sans-serif', fontSize: 11.5, fontWeight: '900', fill: mb.fg }),
        });
        mTxt.anchor.set(0.5);
        mTxt.position.set(-24, -22);
        node.addChild(mCircle, mTxt);
      }

      if (isCompleted) {
        const checkBadge = new Graphics()
          .circle(22, -22, 10)
          .fill(TOKENS.actionGreen)
          .stroke({ width: 2, color: 0xffffff });
        const checkMark = new Text({
          text: '✓',
          style: new TextStyle({ fontFamily: 'system-ui, sans-serif', fontSize: 12, fontWeight: '900', fill: 0xffffff }),
        });
        checkMark.anchor.set(0.5);
        checkMark.position.set(22, -22);
        node.addChild(checkBadge, checkMark);

        if (shouldShowStars) {
          const earned = Math.max(1, Math.min(3, starCount || 3));
          const stars = new Text({
            text: `${'★'.repeat(earned)}${'☆'.repeat(3 - earned)}`,
            style: new TextStyle({ fontFamily: 'system-ui, sans-serif', fontSize: 14, fill: TOKENS.goldCoin }),
          });
          stars.anchor.set(0.5);
          stars.position.set(0, 38);
          node.addChild(stars);
        }
      }

      const nameY = isCompleted && shouldShowStars ? 56 : 42;
      const nameLabel = new Text({
        text: lvl.name,
        style: new TextStyle({
          fontFamily: 'system-ui, sans-serif',
          fontSize: 11,
          fontWeight: '800',
          fill: isLocked ? 0x475569 : 0x0f172a,
        }),
      });
      nameLabel.anchor.set(0.5);
      nameLabel.position.set(0, nameY);

      const pillW = Math.max(66, Math.min(132, lvl.name.length * 6.8 + 18));
      const namePill = new Graphics()
        .roundRect(-pillW / 2, nameY - 10, pillW, 20, 10)
        .fill({ color: 0xfff3d6, alpha: 0.94 })
        .stroke({ width: 1.2, color: isCurrent ? TOKENS.actionGreenDeep : 0xe6c98a });
      node.addChild(namePill, nameLabel);

      const entry = {
        idx: originalIdx,
        node,
        glow,
        isCurrent,
        baseX: pt.x,
        targetScale: 1,
        currentScale: 1,
        shakeTime: 0,
      };

      node.eventMode = 'static';
      if (!isLocked) {
        node.cursor = 'pointer';
        let downY = 0;
        let pressed = false;
        node.on('pointerover', () => {
          entry.targetScale = 1.08;
        });
        node.on('pointerout', () => {
          entry.targetScale = 1;
        });
        node.on('pointerdown', (e) => {
          pressed = true;
          downY = e.global.y;
          entry.targetScale = 0.93;
        });
        node.on('pointerup', (e) => {
          entry.targetScale = 1.04;
          if (!pressed) return;
          pressed = false;
          if (Math.abs(e.global.y - downY) < 10) {
            onSelectLevel(originalIdx);
          }
        });
        node.on('pointerupoutside', () => {
          pressed = false;
          entry.targetScale = 1;
        });
      } else {
        node.cursor = 'not-allowed';
        let downY = 0;
        node.on('pointerdown', (e) => {
          downY = e.global.y;
        });
        node.on('pointerup', (e) => {
          if (Math.abs(e.global.y - downY) < 10) {
            entry.shakeTime = 0.28;
          }
        });
      }

      mapContent.addChild(node);
      return entry;
    };

    this._virtualize = false;
    this._activeWindow = new Map();
    this._lastRangeKey = '';

    this.scrollCtrl = attachVerticalScroll(mapContent, mapTop, mapH, mapH, { initialScrollY: 0, trackX: width - 30 });
    this.addChild(this.scrollCtrl.scrollbarTrack, this.scrollCtrl.scrollbarThumb);

    this._syncWindow = () => {
      if (!this._virtualize || points.length === 0) return;
      const offsetY = mapTop - mapContent.y;
      const first = Math.max(0, Math.floor((offsetY - 120) / nodeSpacingY) - 3);
      const last = Math.min(activeItems.length - 1, Math.ceil((offsetY + mapH + 120) / nodeSpacingY) + 3);
      const key = `${this._activeTab}:${first}:${last}`;
      if (key === this._lastRangeKey) return;
      this._lastRangeKey = key;
      drawDecoAndPathRange(first, last);
      for (const [idx, entry] of this._activeWindow.entries()) {
        if (idx < first || idx > last) {
          mapContent.removeChild(entry.node);
          entry.node.destroy({ children: true });
          this._activeWindow.delete(idx);
        }
      }
      for (let idx = first; idx <= last; idx++) {
        if (!this._activeWindow.has(idx)) {
          this._activeWindow.set(idx, buildNodeEntry(idx));
        }
      }
      this.nodeEntries = Array.from(this._activeWindow.values());
    };

    const rebuildTabContent = (tabKey) => {
      this._activeTab = tabKey;
      const old = mapContent.removeChildren();
      for (const c of old) {
        if (c !== decoGfx && c !== pathGfx) c.destroy({ children: true });
      }
      this._activeWindow.clear();
      this._lastRangeKey = '';
      this.nodeEntries = [];
      this.decoTrolley = null;
      mapContent.addChild(decoGfx, pathGfx);

      activeItems = tabKey === 'studio'
        ? studioEntries
        : (campaignEntries.length > 0 ? campaignEntries : allLevels.map((lvl, originalIdx) => ({ lvl, originalIdx })));

      points = activeItems.map((_, idx) => ({
        x: width / 2 + Math.sin(idx * 1.15) * 115,
        y: 70 + idx * nodeSpacingY,
      }));
      contentH = points.length > 0 ? points[points.length - 1].y + 100 : mapH;

      const curViewIdx = activeItems.findIndex((item) => item.originalIdx === currentIdx);
      const curPt = curViewIdx >= 0 ? points[curViewIdx] : points[0];
      if (curPt && curViewIdx >= 0) {
        const decoTrolley = new HollowFloorTrolleyView('gold', 'upright');
        decoTrolley.scale.set(0.62);
        decoTrolley.position.set(curPt.x + 36, curPt.y - 26);
        this.decoTrolley = decoTrolley;
        this.decoTrolleyBaseY = curPt.y - 26;
        mapContent.addChild(decoTrolley);
      }

      const initScroll = curPt ? -(curPt.y - mapH * 0.45) : 0;
      this._initialScrollY = Math.max(-Math.max(0, contentH - mapH), Math.min(0, initScroll));
      this.scrollCtrl.setContentHeight(contentH, this._initialScrollY);

      this._virtualize = activeItems.length > 60;
      if (this._virtualize) {
        this._syncWindow();
      } else if (points.length > 0) {
        drawDecoAndPathRange(0, activeItems.length - 1);
        for (let idx = 0; idx < activeItems.length; idx++) {
          this.nodeEntries.push(buildNodeEntry(idx));
        }
      }
    };

    if (hasCustomTab) {
      const tabBar = new Container();
      tabBar.position.set(width / 2, 122);
      const tabSpecs = [
        { key: 'campaign', label: 'Campaign', x: -102, w: 152 },
        { key: 'studio', label: `My Studio Levels (${studioEntries.length})`, x: 74, w: 196 },
      ];
      const tabButtons = [];
      const syncTabVisuals = () => {
        for (const tb of tabButtons) {
          const active = tb.key === this._activeTab;
          tb.bg
            .clear()
            .roundRect(-tb.w / 2, 0, tb.w, 26, 13)
            .fill(active ? TOKENS.actionGreen : TOKENS.surfaceLowest)
            .stroke({ width: 1.5, color: active ? TOKENS.actionGreenDeep : TOKENS.tileBorder });
          tb.txt.style.fill = active ? 0xffffff : 0x334155;
        }
      };
      for (const spec of tabSpecs) {
        const btn = new Container();
        btn.position.set(spec.x, 0);
        btn.eventMode = 'static';
        btn.cursor = 'pointer';
        const bgGfx = new Graphics();
        const txt = new Text({
          text: spec.label,
          style: new TextStyle({ fontFamily: 'system-ui, sans-serif', fontSize: 11.5, fontWeight: '800', fill: 0xffffff }),
        });
        txt.anchor.set(0.5);
        txt.position.set(0, 13);
        btn.addChild(bgGfx, txt);
        btn.on('pointertap', () => {
          if (this._activeTab === spec.key) return;
          rebuildTabContent(spec.key);
          syncTabVisuals();
        });
        tabBar.addChild(btn);
        tabButtons.push({ key: spec.key, w: spec.w, bg: bgGfx, txt });
      }
      syncTabVisuals();
      this.addChild(tabBar);
    }

    // Floating "Jump to Current" pill inside bottom-right of map card
    const jumpBtn = new Container();
    jumpBtn.position.set(mapPadX + mapW - 92, mapTop + mapH - 24);
    jumpBtn.eventMode = 'static';
    jumpBtn.cursor = 'pointer';
    jumpBtn.visible = false;
    const jumpBg = new Graphics()
      .roundRect(-78, -14, 156, 28, 14)
      .fill(0x0c4a6e)
      .stroke({ width: 1.8, color: 0x38bdf8 });
    const jumpTxt = new Text({
      text: '📍 Jump to Current',
      style: new TextStyle({ fontFamily: 'system-ui, sans-serif', fontSize: 11, fontWeight: '800', fill: 0xffffff }),
    });
    jumpTxt.anchor.set(0.5);
    jumpBtn.addChild(jumpBg, jumpTxt);
    jumpBtn.on('pointertap', () => {
      if (this.scrollCtrl) {
        this.scrollCtrl.scrollTo(this._initialScrollY);
      }
    });
    this.jumpCurrentBtn = jumpBtn;
    this.addChild(jumpBtn);

    rebuildTabContent('campaign');

    const currentLvl = allLevels[currentIdx] || allLevels[0];
    const continueBtn = createBevelButton(
      `Continue Level ${currentLvl.id}`,
      280,
      54,
      TOKENS.actionGreen,
      TOKENS.actionGreenDeep,
      () => onSelectLevel(currentIdx),
      0xffffff,
      22,
    );
    continueBtn.pivot.set(140, 27);
    continueBtn.position.set(width / 2, height - 55);
    this.continueBtn = continueBtn;
    this.addChild(continueBtn);
  }

  update(dt) {
    this.elapsed += dt;
    const t = this.elapsed;

    if (this.clouds) {
      this.clouds.update(dt, t);
    }
    if (this.scrollCtrl) {
      this.scrollCtrl.update(dt);
      if (this.jumpCurrentBtn) {
        const dist = Math.abs(this.scrollCtrl.getScrollY() - this._initialScrollY);
        this.jumpCurrentBtn.visible = this._activeTab === 'campaign' && dist > 140;
      }
    }
    if (this._syncWindow) {
      this._syncWindow();
    }
    if (this.decoTrolley) {
      this.decoTrolley.y = this.decoTrolleyBaseY + Math.sin(t * 2.8) * 3;
    }
    if (this.continueBtn) {
      this.continueBtn.scale.set(1 + 0.02 * Math.sin(t * 3.2));
    }

    for (const entry of this.nodeEntries) {
      const idle = entry.isCurrent && entry.targetScale === 1 ? 1 + 0.04 * Math.sin(t * 3.5) : entry.targetScale;
      entry.currentScale += (idle - entry.currentScale) * Math.min(1, dt * 16);
      entry.node.scale.set(entry.currentScale);

      if (entry.glow) {
        entry.glow.alpha = 0.2 + 0.2 * Math.sin(t * 3.5);
        entry.glow.scale.set(1 + 0.06 * Math.sin(t * 3.5));
      }

      if (entry.shakeTime > 0) {
        entry.shakeTime = Math.max(0, entry.shakeTime - dt);
        const progress = entry.shakeTime / 0.28;
        entry.node.x = entry.baseX + Math.sin(progress * Math.PI * 6) * 7 * progress;
      } else {
        entry.node.x = entry.baseX;
      }
    }
  }

  destroy(options) {
    if (this.scrollCtrl) this.scrollCtrl.cleanup();
    super.destroy(options);
  }
}
