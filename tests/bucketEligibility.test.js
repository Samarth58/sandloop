import assert from 'node:assert/strict';
import test from 'node:test';
import { LEVELS } from '../src/game/levels.js';
import { HollowFloorTrolleyView, RailwayTrackView, TrackTrolleyCartView } from '../src/game/railwayView.js';
import { SandSimulation } from '../src/game/sandSim.js';

test('only topmost eligible buckets (row 0, upright) can enter the conveyor belt', () => {
  const sim = new SandSimulation(LEVELS[0]);
  assert.ok(sim.tray.length > sim.trayCols);

  // Row 0 buckets are eligible and upright; row > 0 buckets are ineligible and inverted
  for (let i = 0; i < sim.tray.length; i++) {
    const b = sim.tray[i];
    if (b.row === 0) {
      assert.equal(b.eligible, true);
      assert.equal(b.orientation, 'upright');
      assert.equal(sim.isBucketEligible(i), true);
    } else {
      assert.equal(b.eligible, false);
      assert.equal(b.orientation, 'inverted');
      assert.equal(sim.isBucketEligible(i), false);
    }
  }

  // Attempting to send an ineligible bucket (row > 0) must fail and preserve tray state
  const ineligibleIdx = sim.tray.findIndex((b) => b.row > 0);
  assert.ok(ineligibleIdx !== -1);
  const snapshotBefore = sim.tray.map((b) => ({ id: b.id, col: b.col, row: b.row, eligible: b.eligible }));
  assert.equal(sim.sendBucketToBelt(ineligibleIdx), false);
  assert.equal(sim.belt.length, 0);
  assert.deepEqual(
    sim.tray.map((b) => ({ id: b.id, col: b.col, row: b.row, eligible: b.eligible })),
    snapshotBefore,
  );
});

test('advancing a column promotes only the next bucket in that column and preserves order', () => {
  const sim = new SandSimulation(LEVELS[0]);
  const targetCol = 0;
  const colBucketsBefore = sim.tray.filter((b) => b.col === targetCol).sort((a, b) => a.row - b.row);
  assert.ok(colBucketsBefore.length >= 2);

  const topBucket = colBucketsBefore[0];
  const nextBucket = colBucketsBefore[1];
  const otherColTop = sim.tray.find((b) => b.col === 1 && b.row === 0);

  const topIdx = sim.tray.findIndex((b) => b.id === topBucket.id);
  assert.equal(sim.sendBucketToBelt(topIdx), true);
  assert.equal(sim.belt.length, 1);
  assert.equal(sim.belt[0].id, topBucket.id);

  // Next bucket in column 0 is now row 0, eligible, upright, with same id & colorId
  const promoted = sim.tray.find((b) => b.id === nextBucket.id);
  assert.ok(promoted);
  assert.equal(promoted.col, targetCol);
  assert.equal(promoted.row, 0);
  assert.equal(promoted.eligible, true);
  assert.equal(promoted.orientation, 'upright');
  assert.equal(promoted.colorId, nextBucket.colorId);

  // Other columns remain untouched
  const otherAfter = sim.tray.find((b) => b.id === otherColTop.id);
  assert.equal(otherAfter.col, 1);
  assert.equal(otherAfter.row, 0);
  assert.equal(otherAfter.eligible, true);
});

test('conveyor prevents duplicate instances and respects beltCapacity', () => {
  const sim = new SandSimulation(LEVELS[0]);
  for (let i = 0; i < sim.beltCapacity; i++) {
    assert.equal(sim.sendBucketToBelt(0), true);
  }
  assert.equal(sim.belt.length, sim.beltCapacity);
  // Cannot add beyond beltCapacity
  assert.equal(sim.sendBucketToBelt(0), false);
  assert.equal(sim.belt.length, sim.beltCapacity);

  // Unique IDs on belt
  const ids = new Set(sim.belt.map((b) => b.id));
  assert.equal(ids.size, sim.belt.length);
});

test('HollowFloorTrolleyView flip animation & TrackTrolleyCartView / RailwayTrackView APIs', () => {
  const bucketView = new HollowFloorTrolleyView('gold', 'inverted');
  assert.equal(bucketView.orientation, 'inverted');
  assert.equal(bucketView.visualOrientation, 'inverted');

  bucketView.setOrientation('upright', true);
  assert.equal(bucketView.orientation, 'upright');
  assert.equal(bucketView.visualOrientation, 'inverted');

  // Halfway through 0.24s flip, it switches visual orientation cleanly
  bucketView.update(0.14);
  assert.equal(bucketView.visualOrientation, 'upright');
  bucketView.update(0.15);
  assert.equal(bucketView._flipping, false);

  const belt = new RailwayTrackView(540);
  belt.updateBelt(1 / 30, 0.28);
  assert.ok(belt.slatOffset >= 0);

  const beltBucket = new TrackTrolleyCartView('red');
  beltBucket.setFill(0.5);
  assert.equal(beltBucket.fillText.text, '50%');
  beltBucket.updateStride(1 / 30, 162);
});
