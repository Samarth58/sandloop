import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {
  getAuthoredLevelByIndex0,
  getAuthoredLevelDescriptors,
  initAuthoredCampaign,
  LEVEL_CAPABILITY,
} from '../src/game/authoredCampaign.js';
import { createArrangedAuthoredSimulation, verifyTraySolvable } from '../src/game/trayArranger.js';

const runtimeData = JSON.parse(
  fs.readFileSync(new URL('../src/data/original/control-20261117.json', import.meta.url), 'utf8'),
);

initAuthoredCampaign(runtimeData);

test('Promoted campaign levels across early, mid, and late batches initialize cleanly and pass verifyTraySolvable', () => {
  const descriptors = getAuthoredLevelDescriptors();
  const playable = descriptors.filter((d) => d.capability.tier === LEVEL_CAPABILITY.PLAYABLE);
  assert.ok(playable.length >= 1500, `Expected >= 1500 playable levels, got ${playable.length}`);

  // Sample promoted levels across early (1..200), mid (201..900), and late (901..1740) batches,
  // including levels with mapped flags/types/mechanics (L5, L10, L15, L21, L31, L71, L81, L91, L161, L168, L181, L401, L900, L1500, L1740)
  const candidatePositions = [5, 10, 15, 21, 31, 61, 71, 81, 91, 101, 121, 161, 168, 181, 401, 600, 900, 1200, 1500, 1740];
  let verifiedCount = 0;

  for (const pos of candidatePositions) {
    const full = getAuthoredLevelByIndex0(pos - 1);
    if (full.capability.tier !== LEVEL_CAPABILITY.PLAYABLE) continue;

    const sim = createArrangedAuthoredSimulation(full, {
      allowZeroSuctionDefault: true,
      maxCollectPerSeatPerStep: 3,
      proportionalDrain: true,
      liveCellularMode: true,
      flipY: true,
    });

    assert.equal(sim.state, 'playing', `L${pos} should enter playing state`);
    assert.ok(sim.tray.some(Boolean), `L${pos} should have tray buckets`);

    const sandGrid = Array.from(sim.caGrid, (v) => (v === 0 ? null : sim._caPalette[v]));
    const trayGrid = sim.descriptor.bucketBoard.cells.map((cell, idx) => {
      const live = sim.tray.find((b) => b && b.cellIndex === idx);
      if (live) {
        return {
          type: 1,
          colorId: live.colorId,
          value: live.value,
          capacity: sim.capacities[idx] ?? 80,
          direction: 1,
        };
      }
      return cell;
    });

    const solveRes = verifyTraySolvable(sandGrid, trayGrid, sim.beltCapacity, {
      cols: sim.cols,
      rows: sim.rows,
    });
    assert.equal(solveRes.solvable, true, `L${pos} should pass verifyTraySolvable: ${solveRes.reason || ''}`);
    verifiedCount += 1;
  }

  assert.ok(verifiedCount >= 15, `Expected at least 15 promoted levels verified, got ${verifiedCount}`);
});
