import { COLORS, COLOR_LIST } from '../game/colors.js';
import {
  exportLevelJSON,
  importLevelJSON,
  publishCustomLevel,
  saveStudioDraft,
} from '../game/levelRegistry.js';
import { SandSimulation } from '../game/sandSim.js';
import { StudioEditorState } from './editorState.js';
import { analyzeImagePixels, computeCropRect, validateImageFile } from './imageAnalyzer.js';
import { generateDualLevels } from './levelGenerator.js';
import { validateLevel } from './levelValidator.js';

function hexCss(hex) {
  return `#${hex.toString(16).padStart(6, '0')}`;
}

function bootStudio() {
  const root = document.getElementById('studio-root');
  if (!root) return;

  let originalImage = null;
  let originalDataUrl = '';
  let generatedPair = null; // { faithful, optimized }
  let activeVariant = 'optimized';
  let activeColor = 'gold';
  let brushRadius = 2;
  let overlayAlpha = 0.25;
  let previewSim = null;
  let previewRunning = false;
  let previewTimer = null;

  const editor = new StudioEditorState(null);

  root.innerHTML = `
    <div class="studio-shell">
      <header class="studio-topbar">
        <div class="studio-title">
          <span>Sand Loop Studio</span>
          <span style="font-size:12px;color:#94a3b8;font-weight:600;">Image-to-Level Generator</span>
        </div>
        <div class="studio-actions">
          <button class="btn" id="btn-undo" disabled>Undo</button>
          <button class="btn" id="btn-redo" disabled>Redo</button>
          <button class="btn" id="btn-save-draft" disabled>Save Draft</button>
          <button class="btn" id="btn-export" disabled>Export JSON</button>
          <label class="btn" style="display:inline-flex;align-items:center;">
            Import JSON
            <input type="file" id="input-import-json" accept=".json,application/json" hidden />
          </label>
          <button class="btn btn-amber" id="btn-validate" disabled>Validate & Playtest</button>
          <button class="btn btn-green" id="btn-publish" disabled>Publish to Game</button>
          <a class="btn btn-primary" href="/" style="text-decoration:none;">Open Game</a>
        </div>
      </header>

      <main class="studio-main">
        <section class="panel">
          <h2>1. Image Import & Crop</h2>
          <div class="field">
            <label for="input-image">Upload PNG / JPG / JPEG / WebP</label>
            <input type="file" id="input-image" accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp" />
          </div>
          <div class="preview-box" id="image-preview">
            <span style="color:#64748b;font-size:12px;">No reference image loaded</span>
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
          <button class="btn btn-primary" id="btn-generate" disabled>Analyze & Generate 2 Versions</button>
          <div id="analysis-summary" class="status-box" style="display:none;"></div>
        </section>

        <section class="panel canvas-stage">
          <div class="tabs" style="width:100%;max-width:420px;">
            <button class="tab-btn" id="tab-faithful">Faithful Recreation</button>
            <button class="tab-btn active" id="tab-optimized">Gameplay Optimized</button>
          </div>

          <div class="editor-canvas-wrap">
            <canvas id="editor-canvas" width="392" height="392"></canvas>
          </div>

          <div class="row" style="width:100%;max-width:420px;justify-content:space-between;">
            <div class="palette-bar" id="palette-bar"></div>
            <div class="row">
              <label style="font-size:12px;color:#94a3b8;">Brush
                <select id="brush-size" style="background:#0f172a;color:#f8fafc;border:1px solid #334155;border-radius:6px;padding:3px;">
                  <option value="1">1px</option>
                  <option value="2" selected>3px</option>
                  <option value="3">5px</option>
                </select>
              </label>
              <label style="font-size:12px;color:#94a3b8;">Overlay
                <input type="range" id="overlay-alpha" min="0" max="0.8" step="0.05" value="0.25" style="width:70px;" />
              </label>
            </div>
          </div>

          <div class="row">
            <button class="btn" id="btn-preview-toggle" disabled>▶ Live Simulation Preview</button>
            <button class="btn" id="btn-preview-reset" disabled>Reset Preview</button>
          </div>
        </section>

        <section class="panel">
          <h2>3. Properties & Trolleys</h2>
          <div class="field">
            <label for="prop-name">Level Name</label>
            <input type="text" id="prop-name" placeholder="Select or generate a level" />
          </div>
          <div class="row">
            <div class="field" style="flex:1;">
              <label for="prop-belt">Belt Capacity</label>
              <input type="number" id="prop-belt" min="1" max="8" value="5" />
            </div>
            <div class="field" style="flex:1;">
              <label for="prop-bucket">Bucket Capacity</label>
              <input type="number" id="prop-bucket" min="50" max="2000" step="20" value="520" />
            </div>
          </div>

          <div class="row" style="justify-content:space-between;">
            <span style="font-size:12px;color:#94a3b8;font-weight:700;">Trolley Queue & Start Positions</span>
            <button class="btn" id="btn-regen-trolleys" disabled>Auto-Plan Trolleys</button>
          </div>
          <div class="trolley-list" id="trolley-list"></div>

          <h2>4. Validation & Publish</h2>
          <div id="validation-box" class="status-box">Generate or import a level to validate.</div>
        </section>
      </main>
    </div>
  `;

  const el = (id) => document.getElementById(id);
  const canvas = el('editor-canvas');
  const ctx = canvas.getContext('2d');

  // Build color palette swatches
  const paletteBar = el('palette-bar');
  COLOR_LIST.forEach((c) => {
    const sw = document.createElement('button');
    sw.className = `swatch ${c.id === activeColor ? 'active' : ''}`;
    sw.style.background = hexCss(c.hex);
    sw.title = c.name;
    sw.addEventListener('click', () => {
      activeColor = c.id;
      paletteBar.querySelectorAll('.swatch').forEach((node) => node.classList.remove('active'));
      sw.classList.add('active');
    });
    paletteBar.appendChild(sw);
  });

  function renderCanvas() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const activeSim = previewSim;
    const lvl = editor.level;

    if (!lvl) {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#64748b';
      ctx.font = '14px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('Upload an image and click Generate', canvas.width / 2, canvas.height / 2);
      return;
    }

    const grid = activeSim ? activeSim.grid : lvl.customGrid;
    const cols = lvl.cols;
    const rows = lvl.rows;
    const cw = canvas.width / cols;
    const ch = canvas.height / rows;

    ctx.fillStyle = '#262932';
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

    if (originalImage && overlayAlpha > 0 && !activeSim) {
      const crop = computeCropRect(originalImage.width, originalImage.height, {
        aspect: el('crop-aspect').value,
        zoom: Number(el('crop-zoom').value),
      });
      ctx.save();
      ctx.globalAlpha = overlayAlpha;
      ctx.drawImage(originalImage, crop.x, crop.y, crop.width, crop.height, 0, 0, canvas.width, canvas.height);
      ctx.restore();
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
    el('btn-preview-toggle').disabled = !hasLevel;
    el('btn-preview-reset').disabled = !hasLevel;
    el('btn-regen-trolleys').disabled = !hasLevel;

    el('tab-faithful').classList.toggle('active', activeVariant === 'faithful');
    el('tab-optimized').classList.toggle('active', activeVariant === 'optimized');

    if (lvl) {
      el('prop-name').value = lvl.name || '';
      el('prop-belt').value = lvl.beltCapacity || 5;
      el('prop-bucket').value = lvl.bucketCapacity || 520;
    }

    const listEl = el('trolley-list');
    listEl.innerHTML = '';
    if (lvl && Array.isArray(lvl.trolleyPlan)) {
      lvl.trolleyPlan.forEach((t, idx) => {
        const row = document.createElement('div');
        row.className = 'trolley-item';
        const c = COLORS[t.colorId] || COLORS.gold;
        row.innerHTML = `
          <span style="display:inline-flex;align-items:center;gap:6px;">
            <span style="width:12px;height:12px;border-radius:50%;background:${hexCss(c.hex)};display:inline-block;"></span>
            #${idx + 1} ${c.name}
          </span>
          <span class="row">
            <input type="number" min="0" max="1" step="0.05" placeholder="tray" value="${typeof t.startPos === 'number' ? t.startPos : ''}" style="width:54px;background:#1e293b;color:#f8fafc;border:1px solid #334155;border-radius:4px;padding:2px 4px;font-size:11px;" title="Start pos on belt (0..1) or empty for tray" />
            <button class="btn" data-act="up" style="padding:2px 6px;">↑</button>
            <button class="btn" data-act="down" style="padding:2px 6px;">↓</button>
            <button class="btn" data-act="del" style="padding:2px 6px;">✕</button>
          </span>
        `;
        const posInput = row.querySelector('input');
        posInput.addEventListener('change', () => {
          const val = posInput.value.trim();
          editor.setTrolleyStartPos(idx, val === '' ? null : Number(val));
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

    renderCanvas();
  }

  function stopPreview() {
    previewRunning = false;
    if (previewTimer) {
      clearInterval(previewTimer);
      previewTimer = null;
    }
    el('btn-preview-toggle').textContent = '▶ Live Simulation Preview';
  }

  function selectVariant(variant) {
    if (!generatedPair || !generatedPair[variant]) return;
    stopPreview();
    previewSim = null;
    if (editor.level) {
      generatedPair[activeVariant] = structuredClone(editor.level);
    }
    activeVariant = variant;
    editor.loadLevel(generatedPair[variant]);
    syncUI();
  }

  el('tab-faithful').addEventListener('click', () => selectVariant('faithful'));
  el('tab-optimized').addEventListener('click', () => selectVariant('optimized'));

  // Image Upload
  el('input-image').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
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
        el('image-preview').innerHTML = `<img src="${originalDataUrl}" alt="Reference" />`;
        el('btn-generate').disabled = false;
        el('validation-box').className = 'status-box status-ok';
        el('validation-box').textContent = `Loaded ${file.name} (${img.width}x${img.height}px). Ready to analyze & generate.`;
        renderCanvas();
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });

  el('crop-zoom').addEventListener('input', (e) => {
    el('crop-zoom-val').textContent = `${Number(e.target.value).toFixed(1)}x`;
    renderCanvas();
  });
  el('crop-aspect').addEventListener('change', renderCanvas);
  el('overlay-alpha').addEventListener('input', (e) => {
    overlayAlpha = Number(e.target.value);
    renderCanvas();
  });
  el('brush-size').addEventListener('change', (e) => {
    brushRadius = Number(e.target.value);
  });

  // Analyze & Generate
  el('btn-generate').addEventListener('click', () => {
    if (!originalImage) return;
    stopPreview();
    previewSim = null;

    const off = document.createElement('canvas');
    off.width = originalImage.width;
    off.height = originalImage.height;
    const offCtx = off.getContext('2d');
    offCtx.drawImage(originalImage, 0, 0);
    const imgData = offCtx.getImageData(0, 0, off.width, off.height);

    const gridSize = Number(el('gen-grid-size').value);
    const maxColors = Number(el('gen-max-colors').value);
    const crop = computeCropRect(off.width, off.height, {
      aspect: el('crop-aspect').value,
      zoom: Number(el('crop-zoom').value),
    });

    const analysis = analyzeImagePixels(imgData.data, off.width, off.height, {
      cols: gridSize,
      rows: gridSize,
      crop,
      maxColors,
    });

    generatedPair = generateDualLevels(analysis, {
      baseName: 'Studio Image',
      referenceMeta: { width: off.width, height: off.height, crop },
    });

    activeVariant = 'optimized';
    editor.loadLevel(generatedPair.optimized);

    const summary = el('analysis-summary');
    summary.style.display = 'block';
    summary.textContent = `Regions: ${analysis.regionCount} • Colors: ${analysis.palette.join(', ')} • Bottom: ${analysis.bottomColors.join(', ')}`;
    syncUI();
  });

  // Canvas Painting
  let painting = false;
  function paintAtEvent(e) {
    if (!editor.level || previewSim) return;
    const rect = canvas.getBoundingClientRect();
    const gx = Math.floor(((e.clientX - rect.left) / rect.width) * editor.level.cols);
    const gy = Math.floor(((e.clientY - rect.top) / rect.height) * editor.level.rows);
    if (editor.paintBrush(gx, gy, activeColor, brushRadius, !painting)) {
      renderCanvas();
    }
  }
  canvas.addEventListener('pointerdown', (e) => {
    paintAtEvent(e);
    painting = true;
    syncUI();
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

  // Undo / Redo / Properties / Trolleys
  el('btn-undo').addEventListener('click', () => {
    if (editor.undo()) syncUI();
  });
  el('btn-redo').addEventListener('click', () => {
    if (editor.redo()) syncUI();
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
  el('btn-regen-trolleys').addEventListener('click', () => {
    editor.regenerateTrolleyPlan(activeVariant);
    syncUI();
  });

  // Live Simulation Preview using real SandSimulation
  el('btn-preview-toggle').addEventListener('click', () => {
    if (!editor.level) return;
    if (previewRunning) {
      stopPreview();
      return;
    }
    if (!previewSim) {
      previewSim = new SandSimulation(editor.level);
    }
    previewRunning = true;
    el('btn-preview-toggle').textContent = '⏸ Pause Preview';
    previewTimer = setInterval(() => {
      if (!previewSim || previewSim.state !== 'playing') {
        stopPreview();
        el('validation-box').className = `status-box ${previewSim?.state === 'won' ? 'status-ok' : 'status-err'}`;
        el('validation-box').textContent = `Preview finished: ${previewSim?.state} (${previewSim?.drainedTotal}/${previewSim?.totalGrains} grains)`;
        return;
      }
      if (previewSim.belt.length < previewSim.beltCapacity && previewSim.tray.length > 0) {
        previewSim.sendBucketToBelt(0);
      }
      previewSim.step(1 / 30, 2);
      renderCanvas();
    }, 33);
  });

  el('btn-preview-reset').addEventListener('click', () => {
    stopPreview();
    previewSim = null;
    renderCanvas();
  });

  // Validate / Draft / Export / Import / Publish
  el('btn-validate').addEventListener('click', () => {
    if (!editor.level) return;
    const res = validateLevel(editor.level);
    const box = el('validation-box');
    if (res.playable) {
      box.className = 'status-box status-ok';
      box.textContent = `PASS — Playable in ${res.stats.steps} steps (${res.stats.drainedTotal}/${res.stats.totalGrains} grains).`;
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

  el('input-import-json').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = importLevelJSON(String(reader.result));
        stopPreview();
        previewSim = null;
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

  el('btn-publish').addEventListener('click', () => {
    if (!editor.level) return;
    const res = validateLevel(editor.level);
    if (!res.playable) {
      el('validation-box').className = 'status-box status-err';
      el('validation-box').textContent = `Cannot publish unplayable level: ${res.errors.join(' | ')}`;
      return;
    }
    const published = publishCustomLevel(editor.level);
    el('validation-box').className = 'status-box status-ok';
    el('validation-box').textContent = `Published "${published.name}" as Level ${published.id}! Open Game to play it on the Sand Mine Map.`;
  });

  syncUI();
}

bootStudio();
