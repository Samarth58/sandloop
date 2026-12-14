import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/game/levels.js';
import { SandSimulation } from '../src/game/sandSim.js';
import { validateLevel } from '../src/studio/levelValidator.js';

test('solvability: all 20 built-in levels pass validateLevel', () => {
  for (const lvl of LEVELS) {
    const res = validateLevel(lvl, { maxSimSteps: 12000 });
    assert.equal(res.valid, true, `Level ${lvl.id} (${lvl.name}) invalid: ${res.errors.join('; ')}`);
    assert.equal(res.playable, true, `Level ${lvl.id} (${lvl.name}) failed: ${res.errors.join('; ')}`);
    assert.equal(res.stats.drainedTotal, res.stats.totalGrains);
  }
});

test('tray ordering keeps bottom-row colors within the 8-slot visible tray window', () => {
  for (const id of [4, 16, 18, 19, 20]) {
    const lvl = LEVELS.find((l) => l.id === id);
    const sim = new SandSimulation(lvl);
    const bottomColors = new Set();
    for (let x = 0; x < sim.cols; x++) {
      const c = sim.grid[sim.idx(x, sim.rows - 1)];
      if (c) bottomColors.add(c);
    }
    const visibleTop8 = new Set(sim.tray.slice(0, 8).map((b) => b.colorId));
    const hasMatchInTop8 = [...bottomColors].some((c) => visibleTop8.has(c));
    assert.equal(
      hasMatchInTop8,
      true,
      `Level ${id} (${lvl.name}) buried all bottom colors past visible top 8 tray slots`,
    );
  }
});

test('full belt with no matching bottom-row color accurately detects loss without softlock', () => {
  const sim = new SandSimulation({
    id: 100,
    name: 'Full Belt Loss',
    cols: 16,
    rows: 16,
    beltCapacity: 5,
    bucketCapacity: 100,
    palette: ['sky', 'gold'],
    customGrid: new Array(256).fill('sky'),
    trolleyPlan: [
      { id: 'g1', colorId: 'gold', capacity: 100, startPos: 0.1 },
      { id: 'g2', colorId: 'gold', capacity: 100, startPos: 0.3 },
      { id: 'g3', colorId: 'gold', capacity: 100, startPos: 0.5 },
      { id: 'g4', colorId: 'gold', capacity: 100, startPos: 0.7 },
      { id: 'g5', colorId: 'gold', capacity: 100, startPos: 0.9 },
    ],
  });

  sim.step(1 / 30, 1);
  assert.equal(sim.state, 'lost');
});

test('beltCapacity 6 maintains non-overlapping trolley spacing and tray replenishment', () => {
  const lvl19 = LEVELS.find((l) => l.id === 19);
  const sim = new SandSimulation(lvl19);
  const initialTrayLen = sim.tray.length;
  assert.ok(initialTrayLen > 8);

  for (let i = 0; i < 6; i++) {
    assert.equal(sim.sendBucketToBelt(0), true);
  }
  assert.equal(sim.belt.length, 6);
  assert.equal(sim.tray.length, initialTrayLen - 6);

  sim.step(1 / 30, 1);
  const sorted = [...sim.belt].sort((a, b) => a.pos - b.pos);
  for (let i = 1; i < sorted.length; i++) {
    assert.ok(sorted[i].pos - sorted[i - 1].pos >= 0.149, 'Trolleys overlapped on 6-slot belt');
  }
});
