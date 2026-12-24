import { COLORS, COLOR_LIST } from '../game/colors.js';
import {
  exportLevelJSON,
  importLevelJSON,
  publishCustomLevel,
  saveStudioDraft,
} from '../game/levelRegistry.js';
import { TRAY_COLS, TRAY_ROWS, computeTrayEligibility, verifyTraySolvable } from '../game/trayArranger.js';
import { StudioEditorState } from './editorState.js';
import { analyzeImagePixels, computeCropRect, validateImageFile } from './imageAnalyzer.js';
import { generateLevel } from './levelGenerator.js';
import { validateLevel } from './levelValidator.js';

function hexCss(hex) {
  return `#${hex.toString(16).padStart(6, '0')}`;
}

const TIER_LEVEL_NUMBERS = {
  1: 1,
  2: 3,
  3: 6,
  4: 10,
  5: 15,
};

const ICONS = {
  play: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><polygon points="4,2 13,8 4,14"/></svg>',
  pause: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><line x1="5" y1="3" x2="5" y2="13"/><line x1="11" y1="3" x2="11" y2="13"/></svg>',
  up: '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3,10 8,5 13,10"/></svg>',
  down: '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3,6 8,11 13,6"/></svg>',
  close: '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><line x1="4" y1="4" x2="12" y2="12"/><line x1="12" y1="4" x2="4" y2="12"/></svg>',
  eraser: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 2.5 13.5 6.5 7 13H3.5L2 11.5z"/><line x1="6" y1="6" x2="10" y2="10"/></svg>',
  plus: '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><line x1="8" y1="3" x2="8" y2="13"/><line x1="3" y1="8" x2="13" y2="8"/></svg>',
  lock: '<svg width="10" height="10" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="1.5"/><path d="M5 7V5a3 3 0 0 1 6 0v2"/></svg>',
  blocker: '<svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="3,4 7,2 13,4 14,10 10,14 4,13 2,9"/></svg>',
};

function bootStudio() {
  const root = document.getElementById('studio-root');
  if (!root) return;

  let originalImage = null;
  let originalDataUrl = '';
  let activeColor = 'gold';
  let brushRadius = 2;
  let overlayAlpha = 0.25;
  let selectedTier = 1;
  let selectedTrayIndex = null;
  let blockerPlacementMode = false;
  let mysteryPlacementMode = false;
  let icePlacementMode = false;
  let keyPlacementMode = false;
  let linkSelectionMode = false;
  let tunnelPlacementMode = false;
  let pictureLockMode = false;
  let previewFrameReady = false;
  let pendingPreviewLevel = null;
  let skipPreviewPush = false;

  const editor = new StudioEditorState(null);

  root.innerHTML = `
    <div class="studio-shell">
      <header class="studio-topbar">
        <div class="studio-title">
          <h1>Sand Loop Studio</h1>
          <span class="studio-subtitle">Image-to-Level Generator</span>
        </div>
        <div class="studio-actions">
          <button class="btn" id="btn-undo" type="button" disabled>Undo</button>
          <button class="btn" id="btn-redo" type="button" disabled>Redo</button>
          <button class="btn" id="btn-save-draft" type="button" disabled>Save Draft</button>
          <button class="btn" id="btn-export" type="button" disabled>Export JSON</button>
          <button class="btn" id="btn-import-json" type="button">Import JSON</button>
          <input type="file" id="input-import-json" accept=".json,application/json" hidden />
          <button class="btn btn-amber" id="btn-validate" type="button" disabled>Validate &amp; Playtest</button>
          <button class="btn btn-green" id="btn-publish" type="button" disabled>Publish to Game</button>
          <a class="btn btn-primary" href="/index.html">Open Game</a>
        </div>
      </header>

      <main class="studio-main">
        <section class="panel canvas-stage" aria-label="Level canvas editor and playable preview">
          <div class="stage-split">
            <div class="stage-editor-col">
              <div class="editor-canvas-wrap">
                <canvas id="editor-canvas" width="392" height="392" title="Click/drag to paint; Alt+Click to pick color"></canvas>
              </div>

              <div class="row toolbar-row">
                <div class="palette-bar" id="palette-bar" role="group" aria-label="Sand color palette and eraser"></div>
                <div class="row">
                  <label class="inline-control" for="brush-size">Brush
                    <select id="brush-size">
                      <option value="1">1px</option>
                      <option value="2" selected>3px</option>
                      <option value="3">5px</option>
                    </select>
                  </label>
                  <label class="inline-control" for="overlay-alpha">Overlay
                    <input type="range" id="overlay-alpha" min="0" max="0.8" step="0.05" value="0.25" />
                  </label>
                  <button class="btn btn-sm" id="btn-picture-lock-mode" type="button" aria-pressed="false" disabled title="Click canvas to place or clear a 16x16 Picture Lock">Picture Lock</button>
                </div>
              </div>
            </div>

            <div class="stage-preview-col" aria-label="Interactive playable game preview">
              <div class="row preview-header">
                <span class="bucket-heading">Playable Preview</span>
                <span class="preview-sync-badge" id="preview-sync-status">Waiting for level</span>
                <button class="btn btn-sm" id="btn-restart-playtest" type="button" disabled>Restart Playtest</button>
              </div>
              <div class="preview-phone-frame">
                <iframe
                  id="studio-preview-iframe"
                  src="/index.html?studioPreview=1"
                  title="Sand Loop Interactive Playtest Preview"
                  loading="eager"
                ></iframe>
              </div>
            </div>
          </div>
        </section>

        <div class="studio-sidebar">
          <section class="panel panel-import" aria-label="Image import and analysis">
            <h2>Image Import &amp; Crop</h2>
            <div class="dropzone" id="image-dropzone" role="button" tabindex="0" aria-label="Upload PNG, JPG, JPEG, or WebP image">
              <input type="file" id="input-image" accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp" hidden />
              <div class="dropzone-content" id="image-preview">
                <span class="dropzone-title">Drop PNG, JPG, or WebP here</span>
                <span class="dropzone-hint">or click to browse</span>
              </div>
            </div>
            <div class="row">
              <div class="field" style="flex:1;">
                <label for="crop-aspect">Aspect</label>
                <select id="crop-aspect">
                  <option value="1:1">1:1 Square</option>
                  <option value="4:3">4:3 Landscape</option>
                  <option value="3:4">3:4 Portrait</option>
                  <option value="original">Original</option>
                </select>
              </div>
              <div class="field" style="flex:1;">
                <label for="crop-zoom">Zoom (<span id="crop-zoom-val">1.0x</span>)</label>
                <input type="range" id="crop-zoom" min="1" max="3" step="0.1" value="1" />
              </div>
            </div>
            <div class="row">
              <div class="field" style="flex:1;">
                <label for="crop-pan-x">Pan X (<span id="crop-pan-x-val">0.00</span>)</label>
                <input type="range" id="crop-pan-x" min="-1" max="1" step="0.05" value="0" />
              </div>
              <div class="field" style="flex:1;">
                <label for="crop-pan-y">Pan Y (<span id="crop-pan-y-val">0.00</span>)</label>
                <input type="range" id="crop-pan-y" min="-1" max="1" step="0.05" value="0" />
              </div>
            </div>
            <div class="row">
              <div class="field" style="flex:1;">
                <label for="gen-grid-size">Grid Size</label>
                <select id="gen-grid-size">
                  <option value="56">56 x 56</option>
                  <option value="64" selected>64 x 64</option>
                  <option value="72">72 x 72</option>
                </select>
              </div>
              <div class="field" style="flex:1;">
                <label for="gen-max-colors">Max Colors</label>
                <select id="gen-max-colors">
                  <option value="3">3 Colors</option>
                  <option value="4">4 Colors</option>
                  <option value="5" selected>5 Colors</option>
                  <option value="6">6 Colors</option>
                </select>
              </div>
            </div>
            <div class="field">
              <label for="gen-transparent-bg">Transparent BG</label>
              <select id="gen-transparent-bg">
                <option value="auto" selected>Auto-Contrast</option>
                <option value="empty">Empty (Silhouette)</option>
                ${COLOR_LIST.map((c) => `<option value="${c.id}">${c.name}</option>`).join('')}
              </select>
            </div>
            <button class="btn btn-primary" id="btn-generate" type="button" disabled>Analyze &amp; Generate Level</button>
            <div id="analysis-summary" class="status-box" hidden></div>
          </section>

          <section class="panel panel-props" aria-label="Level properties and validation">
            <h2>Properties &amp; Buckets</h2>
            <div class="field">
              <label for="prop-name">Level Name</label>
              <input type="text" id="prop-name" placeholder="Select or generate a level" disabled />
            </div>
            <div class="row">
              <div class="field" style="flex:1;">
                <label for="prop-belt">Belt Capacity</label>
                <input type="number" id="prop-belt" min="1" max="8" value="5" disabled />
              </div>
              <div class="field" style="flex:1;">
                <label for="prop-bucket">Bucket Capacity</label>
                <input type="number" id="prop-bucket" min="50" max="2000" step="20" value="520" disabled />
              </div>
            </div>
            <label class="inline-control" for="prop-puffer" style="margin-bottom: 8px;">
              <input type="checkbox" id="prop-puffer" disabled /> Puffer Fish Hazard
            </label>

            <div class="row bucket-header">
              <span class="bucket-heading">Bucket Queue</span>
              <button class="btn" id="btn-regen-buckets" type="button" disabled>Auto-Plan Buckets</button>
            </div>
            <div class="row add-bucket-row">
              <select id="add-bucket-color" class="add-bucket-select" aria-label="Bucket color to add" disabled></select>
              <button class="btn" id="btn-add-bucket" type="button" disabled>${ICONS.plus} Add Bucket</button>
            </div>
            <div class="bucket-list" id="bucket-list"></div>

            <hr class="section-divider" />
            <div class="row bucket-header">
              <span class="bucket-heading">5&times;4 Tray Layout Editor</span>
              <span id="tray-solvability-badge" class="tray-badge" hidden></span>
            </div>
            <div class="row tray-toolbar">
              <label class="inline-control" for="tier-select">Tier
                <select id="tier-select" disabled>
                  <option value="1" selected>Tier 1</option>
                  <option value="2">Tier 2</option>
                  <option value="3">Tier 3</option>
                  <option value="4">Tier 4</option>
                  <option value="5">Tier 5</option>
                </select>
              </label>
              <button class="btn btn-sm" id="btn-blocker-mode" type="button" aria-pressed="false" disabled title="Click cells to place or clear stone blockers (or Right-Click any cell)">Place Blocker</button>
              <button class="btn btn-sm" id="btn-mystery-mode" type="button" aria-pressed="false" disabled title="Click a bucket cell then toggle Mystery (?), or enable mode to click cells">Mystery (?)</button>
              <button class="btn btn-sm" id="btn-ice-mode" type="button" aria-pressed="false" disabled title="Click a bucket cell then cycle Ice (0→1→2→0), or enable mode to click cells">Ice (❄)</button>
              <button class="btn btn-sm" id="btn-key-mode" type="button" aria-pressed="false" disabled title="Click a bucket cell then toggle Key (🔑), or enable mode to click cells">Key (🔑)</button>
              <button class="btn btn-sm" id="btn-link-mode" type="button" aria-pressed="false" disabled title="Select a bucket cell, click Link Pair (🔗), then click an adjacent bucket cell">Link Pair (🔗)</button>
              <button class="btn btn-sm" id="btn-tunnel-mode" type="button" aria-pressed="false" disabled title="Click cells to place or rotate a Tunnel dispenser (down→right→left→up→clear)">Tunnel (🚇)</button>
              <button class="btn btn-sm" id="btn-reset-tray" type="button" disabled title="Regenerate tray layout from selected Difficulty Tier">Reset Auto-Arrange</button>
            </div>
            <div class="tray-preview-grid" id="tray-preview-grid" aria-label="5 by 4 tray layout editor"></div>
            <p class="tray-hint">Click two cells to swap. Right-click or toggle Place Blocker for stone blockers.</p>

            <hr class="section-divider" />
            <h2>Validation &amp; Publish</h2>
            <div id="validation-box" class="status-box" aria-live="polite">Generate or import a level to validate.</div>
          </section>
        </div>
      </main>
    </div>
  `;

  const el = (id) => document.getElementById(id);
  const canvas = el('editor-canvas');
  const ctx = canvas.getContext('2d');

  // Build color palette swatches + eraser with ARIA state
  const paletteBar = el('palette-bar');
  const addBucketSelect = el('add-bucket-color');

  function setActiveBrushColor(colorId) {
    activeColor = colorId;
    paletteBar.querySelectorAll('.swatch').forEach((node) => {
      const isSelected = node.dataset.colorId === (colorId === null ? '__eraser__' : colorId);
      node.classList.toggle('active', isSelected);
      node.setAttribute('aria-pressed', String(isSelected));
    });
  }

  COLOR_LIST.forEach((c) => {
    const sw = document.createElement('button');
    sw.type = 'button';
    sw.dataset.colorId = c.id;
    sw.className = `swatch ${c.id === activeColor ? 'active' : ''}`;
    sw.style.background = hexCss(c.hex);
    sw.title = `${c.name} sand brush (Alt+Click canvas to pick)`;
    sw.setAttribute('aria-label', `${c.name} sand brush`);
    sw.setAttribute('aria-pressed', String(c.id === activeColor));
    sw.addEventListener('click', () => setActiveBrushColor(c.id));
    paletteBar.appendChild(sw);

    const opt = document.createElement('option');
    opt.value = c.id;
    opt.textContent = c.name;
    addBucketSelect.appendChild(opt);
  });

  const eraserBtn = document.createElement('button');
  eraserBtn.type = 'button';
  eraserBtn.id = 'btn-eraser';
  eraserBtn.dataset.colorId = '__eraser__';
  eraserBtn.className = 'swatch swatch-eraser';
  eraserBtn.innerHTML = ICONS.eraser;
  eraserBtn.title = 'Eraser (clear sand cell)';
  eraserBtn.setAttribute('aria-label', 'Eraser');
  eraserBtn.setAttribute('aria-pressed', 'false');
  eraserBtn.addEventListener('click', () => setActiveBrushColor(null));
  paletteBar.appendChild(eraserBtn);

  function getCropOptions() {
    return {
      aspect: el('crop-aspect').value,
      zoom: Number(el('crop-zoom').value),
      offsetX: Number(el('crop-pan-x').value),
      offsetY: Number(el('crop-pan-y').value),
    };
  }

  function updateCropPreviewOverlay() {
    const frame = el('crop-frame');
    if (!frame || !originalImage) return;
    const crop = computeCropRect(originalImage.width, originalImage.height, getCropOptions());
    frame.style.left = `${(crop.x / originalImage.width) * 100}%`;
    frame.style.top = `${(crop.y / originalImage.height) * 100}%`;
    frame.style.width = `${(crop.width / originalImage.width) * 100}%`;
    frame.style.height = `${(crop.height / originalImage.height) * 100}%`;
  }

  function renderTrayPreview() {
    const trayEl = el('tray-preview-grid');
    const badgeEl = el('tray-solvability-badge');
    trayEl.innerHTML = '';
    const lvl = editor.level;

    if (!lvl) {
      badgeEl.hidden = true;
      for (let i = 0; i < TRAY_COLS * TRAY_ROWS; i++) {
        const cell = document.createElement('div');
        cell.className = 'tray-cell tray-cell-empty';
        trayEl.appendChild(cell);
      }
      return;
    }

    const levelNumber = TIER_LEVEL_NUMBERS[selectedTier] || 1;
    const arrangement = editor.ensureTrayArrangement(levelNumber);
    const grid = arrangement?.trayGrid || [];
    const eligibleSet = computeTrayEligibility(grid, TRAY_COLS, TRAY_ROWS);
    const preSeededColors = Array.isArray(arrangement?.beltBucketData)
      ? arrangement.beltBucketData.map((b) => b.colorId)
      : [];
    const solveRes = verifyTraySolvable(lvl.customGrid, grid, lvl.beltCapacity || 5, {
      cols: lvl.cols,
      rows: lvl.rows,
      preSeededColors,
    });

    badgeEl.hidden = false;
    if (solveRes.solvable) {
      badgeEl.className = 'tray-badge tray-badge-ok';
      badgeEl.textContent = 'Solvable';
    } else {
      badgeEl.className = 'tray-badge tray-badge-warn';
      badgeEl.textContent = 'Warning: Belt Jam Risk';
    }

    for (let i = 0; i < TRAY_COLS * TRAY_ROWS; i++) {
      const cellData = grid[i] || { type: 0 };
      const cell = document.createElement('button');
      cell.type = 'button';
      const isSelected = selectedTrayIndex === i;

      if (cellData.type === 'tunnel' || cellData.type === 3) {
        const dir = cellData.dir || 'down';
        const qCount = Array.isArray(cellData.queue) ? cellData.queue.length : 0;
        const dirArrows = { down: '⬇', right: '➡', left: '⬅', up: '⬆' };
        cell.className = `tray-cell tray-cell-tunnel${isSelected ? ' selected' : ''}`;
        cell.innerHTML = `<span class="tray-cell-tunnel-dir">${dirArrows[dir] || '⬇'}</span><span class="tray-cell-tunnel-count">${qCount}</span>`;
        cell.title = `Tunnel Dispenser (${dir}, ${qCount} queued) — Click in Tunnel mode to rotate or clear`;
        cell.setAttribute('aria-label', `Tray cell ${i + 1}: Tunnel ${dir}, ${qCount} queued`);
      } else if (cellData.type === 2) {
        cell.className = `tray-cell tray-cell-blocker${isSelected ? ' selected' : ''}`;
        cell.innerHTML = `<span class="tray-cell-icon">${ICONS.blocker}</span>`;
        cell.title = 'Stone Blocker (type: 2) — Right-click or use Place Blocker to clear';
        cell.setAttribute('aria-label', `Tray cell ${i + 1}: Stone blocker`);
      } else if (cellData.type === 1 && COLORS[cellData.colorId]) {
        const isEligible = eligibleSet.has(i);
        const isMystery = Boolean(cellData.mystery);
        const iceLayers = Math.max(0, Math.min(2, Math.floor(Number(cellData.iceLayers) || 0)));
        const hasKey = Boolean(cellData.hasKey);
        const linkId = cellData.linkId ? String(cellData.linkId) : null;
        cell.className = `tray-cell tray-cell-bucket ${isEligible ? 'eligible open' : 'sealed'}${isMystery ? ' mystery' : ''}${iceLayers > 0 ? ` ice ice-${iceLayers}` : ''}${hasKey ? ' has-key' : ''}${linkId ? ' linked' : ''}${isSelected ? ' selected' : ''}`;
        cell.style.background = hexCss(COLORS[cellData.colorId].hex);
        cell.innerHTML = `${isMystery ? '<span class="tray-cell-mystery">?</span>' : ''}${iceLayers > 0 ? `<span class="tray-cell-ice">❄${iceLayers}</span>` : ''}${hasKey ? '<span class="tray-cell-key">🔑</span>' : ''}${linkId ? '<span class="tray-cell-link">🔗</span>' : ''}${!isEligible ? `<span class="tray-cell-lock">${ICONS.lock}</span>` : ''}`;
        cell.title = `${COLORS[cellData.colorId].name} bucket (${isEligible ? 'Open' : 'Closed / Sealed'}${isMystery ? ', Mystery ?' : ''}${iceLayers > 0 ? `, Ice ${iceLayers}` : ''}${hasKey ? ', Key 🔑' : ''}${linkId ? `, Linked ${linkId}` : ''})`;
        cell.setAttribute(
          'aria-label',
          `Tray cell ${i + 1}: ${COLORS[cellData.colorId].name} bucket (${isEligible ? 'Open' : 'Closed'}${isMystery ? ', Mystery' : ''}${iceLayers > 0 ? `, Ice ${iceLayers}` : ''}${hasKey ? ', Key' : ''}${linkId ? ', Linked' : ''})`,
        );
      } else {
        cell.className = `tray-cell tray-cell-empty${isSelected ? ' selected' : ''}`;
        cell.title = 'Empty slot (click to swap or right-click to place blocker)';
        cell.setAttribute('aria-label', `Tray cell ${i + 1}: Empty`);
      }

      cell.addEventListener('click', () => {
        if (blockerPlacementMode) {
          editor.toggleTrayBlocker(i, levelNumber);
          selectedTrayIndex = null;
          syncUI();
          return;
        }
        if (tunnelPlacementMode) {
          editor.toggleTrayTunnel(i, levelNumber);
          selectedTrayIndex = null;
          syncUI();
          return;
        }
        if (mysteryPlacementMode) {
          editor.toggleTrayMystery(i, levelNumber);
          selectedTrayIndex = null;
          syncUI();
          return;
        }
        if (icePlacementMode) {
          editor.cycleTrayIce(i, levelNumber);
          selectedTrayIndex = null;
          syncUI();
          return;
        }
        if (keyPlacementMode) {
          editor.toggleTrayKey(i, levelNumber);
          selectedTrayIndex = null;
          syncUI();
          return;
        }
        if (linkSelectionMode) {
          if (selectedTrayIndex === null) {
            selectedTrayIndex = i;
            renderTrayPreview();
          } else if (selectedTrayIndex === i) {
            selectedTrayIndex = null;
            renderTrayPreview();
          } else {
            editor.linkTrayPair(selectedTrayIndex, i, levelNumber);
            selectedTrayIndex = null;
            linkSelectionMode = false;
            syncUI();
          }
          return;
        }
        if (selectedTrayIndex === null) {
          selectedTrayIndex = i;
          renderTrayPreview();
        } else if (selectedTrayIndex === i) {
          selectedTrayIndex = null;
          renderTrayPreview();
        } else {
          editor.swapTrayCells(selectedTrayIndex, i, levelNumber);
          selectedTrayIndex = null;
          syncUI();
        }
      });

      cell.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        editor.toggleTrayBlocker(i, levelNumber);
        selectedTrayIndex = null;
        syncUI();
      });

      trayEl.appendChild(cell);
    }
  }

  function renderCanvas() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const lvl = editor.level;

    if (!lvl) {
      ctx.fillStyle = '#111114';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#a1a1aa';
      ctx.font = '600 14px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Upload an image and click Generate', canvas.width / 2, canvas.height / 2);
      return;
    }

    const grid = lvl.customGrid;
    const cols = lvl.cols;
    const rows = lvl.rows;
    const cw = canvas.width / cols;
    const ch = canvas.height / rows;

    ctx.fillStyle = '#1a1a1f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (Array.isArray(grid)) {
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const cid = grid[y * cols + x];
          if (!cid || !COLORS[cid]) continue;
          ctx.fillStyle = hexCss(COLORS[cid].hex);
          ctx.fillRect(x * cw, y * ch, Math.ceil(cw), Math.ceil(ch));
        }
      }
    }

    if (originalImage && overlayAlpha > 0) {
      const crop = computeCropRect(originalImage.width, originalImage.height, getCropOptions());
      ctx.save();
      ctx.globalAlpha = overlayAlpha;
      ctx.drawImage(originalImage, crop.x, crop.y, crop.width, crop.height, 0, 0, canvas.width, canvas.height);
      ctx.restore();
    }

    if (Array.isArray(lvl.pictureLocks)) {
      for (const lock of lvl.pictureLocks) {
        if (!lock || lock.unlocked) continue;
        const rx = lock.x * cw;
        const ry = lock.y * ch;
        const rw = lock.width * cw;
        const rh = lock.height * ch;
        ctx.save();
        ctx.fillStyle = 'rgba(148, 163, 184, 0.38)';
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 2;
        ctx.strokeRect(rx + 1, ry + 1, Math.max(1, rw - 2), Math.max(1, rh - 2));
        ctx.beginPath();
        ctx.moveTo(rx + 2, ry + 2);
        ctx.lineTo(rx + rw - 2, ry + rh - 2);
        ctx.moveTo(rx + rw - 2, ry + 2);
        ctx.lineTo(rx + 2, ry + rh - 2);
        ctx.strokeStyle = 'rgba(203, 213, 225, 0.75)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  function syncUI() {
    const lvl = editor.level;
    const hasLevel = Boolean(lvl);

    el('btn-undo').disabled = !editor.canUndo();
    el('btn-redo').disabled = !editor.canRedo();
    el('btn-save-draft').disabled = !hasLevel;
    el('btn-export').disabled = !hasLevel;
    el('btn-validate').disabled = !hasLevel;
    el('btn-publish').disabled = !hasLevel;
    el('btn-restart-playtest').disabled = !hasLevel;
    el('btn-regen-buckets').disabled = !hasLevel;
    el('btn-add-bucket').disabled = !hasLevel;
    el('add-bucket-color').disabled = !hasLevel;
    el('prop-name').disabled = !hasLevel;
    el('prop-belt').disabled = !hasLevel;
    el('prop-bucket').disabled = !hasLevel;
    el('prop-puffer').disabled = !hasLevel;
    el('tier-select').disabled = !hasLevel;
    el('btn-blocker-mode').disabled = !hasLevel;
    el('btn-mystery-mode').disabled = !hasLevel;
    el('btn-ice-mode').disabled = !hasLevel;
    el('btn-key-mode').disabled = !hasLevel;
    el('btn-link-mode').disabled = !hasLevel;
    el('btn-tunnel-mode').disabled = !hasLevel;
    el('btn-picture-lock-mode').disabled = !hasLevel;
    el('btn-reset-tray').disabled = !hasLevel;
    el('btn-blocker-mode').classList.toggle('active', blockerPlacementMode);
    el('btn-blocker-mode').setAttribute('aria-pressed', String(blockerPlacementMode));
    el('btn-mystery-mode').classList.toggle('active', mysteryPlacementMode);
    el('btn-mystery-mode').setAttribute('aria-pressed', String(mysteryPlacementMode));
    el('btn-ice-mode').classList.toggle('active', icePlacementMode);
    el('btn-ice-mode').setAttribute('aria-pressed', String(icePlacementMode));
    el('btn-key-mode').classList.toggle('active', keyPlacementMode);
    el('btn-key-mode').setAttribute('aria-pressed', String(keyPlacementMode));
    el('btn-link-mode').classList.toggle('active', linkSelectionMode);
    el('btn-link-mode').setAttribute('aria-pressed', String(linkSelectionMode));
    el('btn-tunnel-mode').classList.toggle('active', tunnelPlacementMode);
    el('btn-tunnel-mode').setAttribute('aria-pressed', String(tunnelPlacementMode));
    el('btn-picture-lock-mode').classList.toggle('active', pictureLockMode);
    el('btn-picture-lock-mode').setAttribute('aria-pressed', String(pictureLockMode));

    if (lvl) {
      el('prop-name').value = lvl.name || '';
      el('prop-belt').value = lvl.beltCapacity || 5;
      el('prop-bucket').value = lvl.bucketCapacity || 520;
      el('prop-puffer').checked = Boolean(lvl.pufferFish);
    } else {
      el('prop-name').value = '';
      el('prop-puffer').checked = false;
    }

    const listEl = el('bucket-list');
    listEl.innerHTML = '';
    if (lvl && Array.isArray(lvl.trolleyPlan)) {
      lvl.trolleyPlan.forEach((t, idx) => {
        const row = document.createElement('div');
        row.className = 'bucket-item';
        const c = COLORS[t.colorId] || COLORS.gold;
        const cap = Number.isFinite(t.capacity) ? t.capacity : lvl.bucketCapacity || 520;
        row.innerHTML = `
          <span class="bucket-label">
            <span class="bucket-dot" style="background:${hexCss(c.hex)};"></span>
            <span class="bucket-idx">#${idx + 1}</span>
            <select class="bucket-color-select" data-act="color" aria-label="Bucket ${idx + 1} color">
              ${COLOR_LIST.map((col) => `<option value="${col.id}" ${col.id === t.colorId ? 'selected' : ''}>${col.name}</option>`).join('')}
            </select>
          </span>
          <span class="row">
            <input class="bucket-cap-input" type="number" data-act="cap" min="50" max="2000" step="20" value="${cap}" aria-label="Bucket ${idx + 1} grain capacity" />
            <button class="btn btn-icon" type="button" data-act="up" aria-label="Move bucket ${idx + 1} up">${ICONS.up}</button>
            <button class="btn btn-icon" type="button" data-act="down" aria-label="Move bucket ${idx + 1} down">${ICONS.down}</button>
            <button class="btn btn-icon" type="button" data-act="del" aria-label="Remove bucket ${idx + 1}">${ICONS.close}</button>
          </span>
        `;
        row.querySelector('[data-act="color"]').addEventListener('change', (e) => {
          editor.updateTrolley(idx, { colorId: e.target.value });
          syncUI();
        });
        row.querySelector('[data-act="cap"]').addEventListener('change', (e) => {
          editor.updateTrolley(idx, { capacity: Number(e.target.value) });
          syncUI();
        });
        row.querySelector('[data-act="up"]').addEventListener('click', () => {
          editor.moveTrolley(idx, -1);
          syncUI();
        });
        row.querySelector('[data-act="down"]').addEventListener('click', () => {
          editor.moveTrolley(idx, 1);
          syncUI();
        });
        row.querySelector('[data-act="del"]').addEventListener('click', () => {
          editor.removeTrolley(idx);
          syncUI();
        });
        listEl.appendChild(row);
      });
    }

    renderTrayPreview();
    renderCanvas();
    if (!skipPreviewPush) {
      pushLevelToPreview();
    }
  }

  function pushLevelToPreview() {
    const iframe = el('studio-preview-iframe');
    const syncBadge = el('preview-sync-status');
    if (!editor.level) {
      if (syncBadge) {
        syncBadge.textContent = 'Waiting for level';
        syncBadge.classList.remove('synced');
      }
      return;
    }
    editor.ensureTrayArrangement(TIER_LEVEL_NUMBERS[selectedTier] || 1);
    const payload = {
      type: 'STUDIO_LOAD_PREVIEW_LEVEL',
      level: structuredClone(editor.level),
    };
    if (!iframe || !iframe.contentWindow || !previewFrameReady) {
      pendingPreviewLevel = payload;
      if (syncBadge) {
        syncBadge.textContent = 'Sync queued...';
        syncBadge.classList.remove('synced');
      }
      return;
    }
    pendingPreviewLevel = null;
    iframe.contentWindow.postMessage(payload, '*');
    if (syncBadge) {
      syncBadge.textContent = 'Sync Latest Edits';
      syncBadge.classList.add('synced');
    }
  }

  const previewIframe = el('studio-preview-iframe');
  if (previewIframe) {
    previewIframe.addEventListener('load', () => {
      previewFrameReady = true;
      if (pendingPreviewLevel || editor.level) {
        pushLevelToPreview();
      }
    });
  }
  window.addEventListener('message', (event) => {
    if (event?.data?.type === 'STUDIO_PREVIEW_READY') {
      previewFrameReady = true;
      if (pendingPreviewLevel || editor.level) {
        pushLevelToPreview();
      }
    }
  });

  // Image Upload (Dropzone + Click + Keyboard)
  const dropzone = el('image-dropzone');
  const fileInput = el('input-image');

  function handleImageFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const check = validateImageFile({
          name: file.name,
          type: file.type,
          size: file.size,
          width: img.width,
          height: img.height,
        });
        if (!check.valid) {
          el('validation-box').className = 'status-box status-err';
          el('validation-box').textContent = check.errors.join(' ');
          return;
        }
        originalImage = img;
        originalDataUrl = String(reader.result);
        el('image-preview').innerHTML = `
          <div class="crop-preview-wrap">
            <img src="${originalDataUrl}" alt="Reference" />
            <div class="crop-frame" id="crop-frame"></div>
          </div>
          <span class="dropzone-replace">Click or drop to replace</span>
        `;
        updateCropPreviewOverlay();
        el('btn-generate').disabled = false;
        el('validation-box').className = 'status-box status-ok';
        el('validation-box').textContent = `Loaded ${file.name} (${img.width}x${img.height}px). Ready to analyze & generate.`;
        renderCanvas();
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }

  dropzone.addEventListener('click', () => fileInput.click());
  dropzone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fileInput.click();
    }
  });
  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('dragover');
  });
  dropzone.addEventListener('dragleave', () => {
    dropzone.classList.remove('dragover');
  });
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    const file = e.dataTransfer?.files?.[0];
    handleImageFile(file);
  });
  fileInput.addEventListener('change', (e) => {
    handleImageFile(e.target.files?.[0]);
  });

  el('crop-zoom').addEventListener('input', (e) => {
    el('crop-zoom-val').textContent = `${Number(e.target.value).toFixed(1)}x`;
    updateCropPreviewOverlay();
    renderCanvas();
  });
  el('crop-pan-x').addEventListener('input', (e) => {
    el('crop-pan-x-val').textContent = Number(e.target.value).toFixed(2);
    updateCropPreviewOverlay();
    renderCanvas();
  });
  el('crop-pan-y').addEventListener('input', (e) => {
    el('crop-pan-y-val').textContent = Number(e.target.value).toFixed(2);
    updateCropPreviewOverlay();
    renderCanvas();
  });
  el('crop-aspect').addEventListener('change', () => {
    updateCropPreviewOverlay();
    renderCanvas();
  });
  el('overlay-alpha').addEventListener('input', (e) => {
    overlayAlpha = Number(e.target.value);
    renderCanvas();
  });
  el('brush-size').addEventListener('change', (e) => {
    brushRadius = Number(e.target.value);
  });
  el('tier-select').addEventListener('change', (e) => {
    selectedTier = Number(e.target.value) || 1;
    selectedTrayIndex = null;
    if (editor.level && !editor.level.trayArrangement?.isManual) {
      editor.resetTrayArrangement(TIER_LEVEL_NUMBERS[selectedTier] || 1);
      syncUI();
    } else {
      renderTrayPreview();
    }
  });
  el('btn-blocker-mode').addEventListener('click', () => {
    blockerPlacementMode = !blockerPlacementMode;
    if (blockerPlacementMode) {
      mysteryPlacementMode = false;
      icePlacementMode = false;
      keyPlacementMode = false;
    }
    selectedTrayIndex = null;
    syncUI();
  });
  el('btn-mystery-mode').addEventListener('click', () => {
    const levelNumber = TIER_LEVEL_NUMBERS[selectedTier] || 1;
    if (selectedTrayIndex !== null) {
      if (editor.toggleTrayMystery(selectedTrayIndex, levelNumber)) {
        syncUI();
        return;
      }
    }
    mysteryPlacementMode = !mysteryPlacementMode;
    if (mysteryPlacementMode) {
      blockerPlacementMode = false;
      icePlacementMode = false;
      keyPlacementMode = false;
    }
    selectedTrayIndex = null;
    syncUI();
  });
  el('btn-ice-mode').addEventListener('click', () => {
    const levelNumber = TIER_LEVEL_NUMBERS[selectedTier] || 1;
    if (selectedTrayIndex !== null) {
      if (editor.cycleTrayIce(selectedTrayIndex, levelNumber)) {
        syncUI();
        return;
      }
    }
    icePlacementMode = !icePlacementMode;
    if (icePlacementMode) {
      blockerPlacementMode = false;
      mysteryPlacementMode = false;
      keyPlacementMode = false;
    }
    selectedTrayIndex = null;
    syncUI();
  });
  el('btn-key-mode').addEventListener('click', () => {
    const levelNumber = TIER_LEVEL_NUMBERS[selectedTier] || 1;
    if (selectedTrayIndex !== null) {
      if (editor.toggleTrayKey(selectedTrayIndex, levelNumber)) {
        syncUI();
        return;
      }
    }
    keyPlacementMode = !keyPlacementMode;
    if (keyPlacementMode) {
      blockerPlacementMode = false;
      mysteryPlacementMode = false;
      icePlacementMode = false;
      linkSelectionMode = false;
    }
    selectedTrayIndex = null;
    syncUI();
  });
  el('btn-link-mode').addEventListener('click', () => {
    linkSelectionMode = !linkSelectionMode;
    if (linkSelectionMode) {
      blockerPlacementMode = false;
      mysteryPlacementMode = false;
      icePlacementMode = false;
      keyPlacementMode = false;
      tunnelPlacementMode = false;
    }
    syncUI();
  });
  el('btn-tunnel-mode').addEventListener('click', () => {
    tunnelPlacementMode = !tunnelPlacementMode;
    if (tunnelPlacementMode) {
      blockerPlacementMode = false;
      mysteryPlacementMode = false;
      icePlacementMode = false;
      keyPlacementMode = false;
      linkSelectionMode = false;
    }
    selectedTrayIndex = null;
    syncUI();
  });
  el('btn-picture-lock-mode').addEventListener('click', () => {
    pictureLockMode = !pictureLockMode;
    syncUI();
  });
  el('btn-reset-tray').addEventListener('click', () => {
    if (!editor.level) return;
    selectedTrayIndex = null;
    editor.resetTrayArrangement(TIER_LEVEL_NUMBERS[selectedTier] || 1);
    syncUI();
  });

  // Analyze & Generate
  el('btn-generate').addEventListener('click', () => {
    if (!originalImage) return;
    selectedTrayIndex = null;

    const off = document.createElement('canvas');
    off.width = originalImage.width;
    off.height = originalImage.height;
    const offCtx = off.getContext('2d');
    offCtx.drawImage(originalImage, 0, 0);
    const imgData = offCtx.getImageData(0, 0, off.width, off.height);

    const gridSize = Number(el('gen-grid-size').value);
    const maxColors = Number(el('gen-max-colors').value);
    const transparentBg = el('gen-transparent-bg').value;
    const crop = computeCropRect(off.width, off.height, getCropOptions());

    const analysis = analyzeImagePixels(imgData.data, off.width, off.height, {
      cols: gridSize,
      rows: gridSize,
      crop,
      maxColors,
      transparentBg,
    });

    const level = generateLevel(analysis, {
      baseName: 'Studio Image',
      referenceMeta: { width: off.width, height: off.height, crop },
      levelNumber: TIER_LEVEL_NUMBERS[selectedTier] || 1,
    });

    editor.loadLevel(level);

    const summary = el('analysis-summary');
    summary.hidden = false;
    summary.innerHTML = `
      <div class="analysis-stats">
        <span class="stat-chip">Regions: ${analysis.regionCount}</span>
        <span class="stat-chip">Palette: ${analysis.palette.join(', ')}</span>
        <span class="stat-chip">Bottom: ${analysis.bottomColors.join(', ')}</span>
      </div>
    `;
    syncUI();
  });

  // Canvas Painting & Alt+Click Eyedropper
  let painting = false;
  function getGridCoords(e) {
    const rect = canvas.getBoundingClientRect();
    const gx = Math.floor(((e.clientX - rect.left) / rect.width) * editor.level.cols);
    const gy = Math.floor(((e.clientY - rect.top) / rect.height) * editor.level.rows);
    return { gx, gy };
  }
  function paintAtEvent(e) {
    if (!editor.level) return;
    const { gx, gy } = getGridCoords(e);
    if (editor.paintBrush(gx, gy, activeColor, brushRadius, !painting)) {
      renderCanvas();
    }
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (!editor.level) return;
    if (pictureLockMode) {
      const { gx, gy } = getGridCoords(e);
      editor.togglePictureLockAt(gx, gy, 16, 16);
      syncUI();
      return;
    }
    if (e.altKey) {
      const { gx, gy } = getGridCoords(e);
      if (gx >= 0 && gx < editor.level.cols && gy >= 0 && gy < editor.level.rows) {
        const picked = editor.level.customGrid[gy * editor.level.cols + gx] ?? null;
        setActiveBrushColor(picked && COLORS[picked] ? picked : null);
      }
      return;
    }
    paintAtEvent(e);
    painting = true;
    skipPreviewPush = true;
    syncUI();
    skipPreviewPush = false;
  });
  window.addEventListener('pointermove', (e) => {
    if (painting) paintAtEvent(e);
  });
  window.addEventListener('pointerup', () => {
    if (painting) {
      painting = false;
      syncUI();
    }
  });

  // Undo / Redo / Properties / Buckets
  el('btn-undo').addEventListener('click', () => {
    if (editor.undo()) {
      selectedTrayIndex = null;
      syncUI();
    }
  });
  el('btn-redo').addEventListener('click', () => {
    if (editor.redo()) {
      selectedTrayIndex = null;
      syncUI();
    }
  });
  el('prop-name').addEventListener('change', (e) => {
    editor.updateProperties({ name: e.target.value });
    syncUI();
  });
  el('prop-belt').addEventListener('change', (e) => {
    editor.updateProperties({ beltCapacity: Number(e.target.value) });
    syncUI();
  });
  el('prop-bucket').addEventListener('change', (e) => {
    editor.updateProperties({ bucketCapacity: Number(e.target.value) });
    syncUI();
  });
  el('prop-puffer').addEventListener('change', (e) => {
    editor.updateProperties({ pufferFish: Boolean(e.target.checked) });
    syncUI();
  });
  el('btn-regen-buckets').addEventListener('click', () => {
    editor.regenerateTrolleyPlan('optimized');
    syncUI();
  });
  el('btn-add-bucket').addEventListener('click', () => {
    const colorId = el('add-bucket-color').value;
    if (!colorId) return;
    const res = editor.addTrolley(colorId, null);
    if (res && res.added === false && res.reason === 'tray_full') {
      el('validation-box').className = 'status-box status-err';
      el('validation-box').textContent = '5×4 Tray is full (20 slots max). Remove a bucket or stone blocker first.';
      return;
    }
    syncUI();
  });

  el('btn-restart-playtest').addEventListener('click', () => {
    pushLevelToPreview();
  });

  // Validate / Draft / Export / Import / Publish
  el('btn-validate').addEventListener('click', () => {
    if (!editor.level) return;
    const res = validateLevel(editor.level);
    const box = el('validation-box');
    if (res.playable) {
      const warnText = res.warnings?.length ? ` — ${res.warnings.join(' | ')}` : '';
      box.className = `status-box ${res.warnings?.length ? 'status-warn' : 'status-ok'}`;
      box.textContent = `PASS — Playable in ${res.stats.steps} steps (${res.stats.drainedTotal}/${res.stats.totalGrains} grains).${warnText}`;
    } else {
      box.className = 'status-box status-err';
      box.textContent = `FAIL — ${res.errors.join(' | ')}`;
    }
  });

  el('btn-save-draft').addEventListener('click', () => {
    if (!editor.level) return;
    const saved = saveStudioDraft(editor.level);
    editor.level.draftId = saved.draftId;
    el('validation-box').className = 'status-box status-ok';
    el('validation-box').textContent = `Saved draft "${saved.name}".`;
  });

  el('btn-export').addEventListener('click', () => {
    if (!editor.level) return;
    const json = exportLevelJSON(editor.level);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(editor.level.name || 'sandloop-level').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  el('btn-import-json').addEventListener('click', () => {
    el('input-import-json').click();
  });

  el('input-import-json').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = importLevelJSON(String(reader.result));
        selectedTrayIndex = null;
        editor.loadLevel(imported);
        syncUI();
        el('validation-box').className = 'status-box status-ok';
        el('validation-box').textContent = `Imported "${imported.name}".`;
      } catch (err) {
        el('validation-box').className = 'status-box status-err';
        el('validation-box').textContent = `Import error: ${err.message}`;
      }
    };
    reader.readAsText(file);
  });

  el('btn-publish').addEventListener('click', async () => {
    if (!editor.level) return;
    const res = validateLevel(editor.level);
    if (!res.playable) {
      el('validation-box').className = 'status-box status-err';
      el('validation-box').textContent = `Cannot publish unplayable level: ${res.errors.join(' | ')}`;
      return;
    }
    editor.ensureTrayArrangement(TIER_LEVEL_NUMBERS[selectedTier] || 1);
    const published = publishCustomLevel(editor.level);
    const openGameLink = document.querySelector('a[href^="/index.html"]');
    if (openGameLink) {
      openGameLink.setAttribute('href', `/index.html?customLevel=${published.id}`);
    }
    el('validation-box').className = 'status-box status-ok';
    el('validation-box').textContent = `Published "${published.name}" as Level ${published.id}! Open Game to play it on the Sand Mine Map.`;
    try {
      const res = await fetch('/__studio/publish-level', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editor.level),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.ok) {
          el('validation-box').textContent = `Published "${published.name}" directly to src/game/levels.js as Level ${data.id}!`;
        }
      }
    } catch {
      // Production / Vercel build has no dev write endpoint; localStorage publish already succeeded.
    }
  });

  syncUI();
}

bootStudio();
