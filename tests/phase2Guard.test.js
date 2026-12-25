import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  AUTHORED_RUNTIME_CONFIG,
  EVIDENCE_STATUS,
  getReviveCost,
  getSpacingForSlotCount,
  getWinRewardCoins,
} from '../src/game/runtimeConfig.js';
import {
  LEVEL_CAPABILITY,
  UNIMPLEMENTED_MECHANIC_KEYS,
  assessLevelCapability,
  getAuthoredLevelDescriptors,
  getAuthoredLevelFull,
  initAuthoredCampaign,
} from '../src/game/authoredCampaign.js';
import { LEVELS } from '../src/game/levels.js';
import { SandSimulation } from '../src/game/sandSim.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const runtimeData = JSON.parse(
  fs.readFileSync(path.join(root, 'src', 'data', 'original', 'control-20261117.json'), 'utf8'),
);
initAuthoredCampaign(runtimeData);
const descriptors = getAuthoredLevelDescriptors();

test('M0 guard: classification counts 1,582/96/62 + eligible + zero-suction', () => {
  const counts = { playable: 0, partially_supported: 0, unsupported: 0, eligibleDefault: 0, zeroSuctionPlayable: 0 };
  for (const d of descriptors) {
    assert.ok(Object.values(LEVEL_CAPABILITY).includes(d.capability.tier), `unknown tier ${d.capability.tier}`);
    counts[d.capability.tier] += 1;
    if (d.capability.gameplayEligible) {
      counts.eligibleDefault += 1;
      assert.equal(d.capability.tier, LEVEL_CAPABILITY.PLAYABLE);
      assert.equal(d.capability.hasExplicitSuctionRows, true);
    } else {
      assert.equal(d.capability.previewOnly, true);
    }
    if (d.capability.tier === LEVEL_CAPABILITY.PLAYABLE && !d.capability.hasExplicitSuctionRows) {
      counts.zeroSuctionPlayable += 1;
    }
  }
  assert.equal(counts.playable + counts.partially_supported + counts.unsupported, 1740);
  assert.equal(counts.playable, 1582);
  assert.equal(counts.partially_supported, 96);
  assert.equal(counts.unsupported, 62);
  assert.equal(counts.eligibleDefault, 164);
  assert.equal(counts.zeroSuctionPlayable, 1418);
});

test('M0 guard: mechanic exemptions preserve playable tier', () => {
  const basePlayable = runtimeData.levels.find((lv) => lv.provenance.campaignIndex === 1);
  assert.equal(assessLevelCapability(basePlayable).tier, LEVEL_CAPABILITY.PLAYABLE);

  // Non-empty unknown keys → partially_supported
  for (const val of [5, 'jelly', true, [1], { enabled: true }]) {
    const mutated = { ...basePlayable, mechanics: { ...basePlayable.mechanics, newMech: val } };
    const cap = assessLevelCapability(mutated);
    assert.equal(cap.tier, LEVEL_CAPABILITY.PARTIALLY_SUPPORTED, `newMech=${JSON.stringify(val)}`);
    assert.equal(cap.gameplayEligible, false);
    assert.equal(cap.previewOnly, true);
    assert.ok(cap.unimplementedMechanicKeys.includes('newMech'));
  }

  // Empty values → PLAYABLE, not flagged
  for (const val of [null, undefined, false, 0, '', []]) {
    const mutated = { ...basePlayable, mechanics: { ...basePlayable.mechanics, newMech: val } };
    const cap = assessLevelCapability(mutated);
    assert.equal(cap.tier, LEVEL_CAPABILITY.PLAYABLE, `empty newMech=${JSON.stringify(val)}`);
    assert.ok(!cap.unimplementedMechanicKeys.includes('newMech'));
  }

  // Exemptions preserved
  const exempt = {
    ...basePlayable,
    mechanics: {
      ...basePlayable.mechanics,
      beltBucketData: [{ slot: 0, colorValue: 0 }],
      brickWallData: { walls: [] },
    },
  };
  assert.equal(assessLevelCapability(exempt).tier, LEVEL_CAPABILITY.PLAYABLE);
});

test('M0 guard: malformed cells force unsupported tier, never playable', () => {
  const basePlayable = runtimeData.levels.find((lv) => lv.provenance.campaignIndex === 1);
  const badCells = [
    null, undefined, 42, 'cell', true, [], {},
    { value: 0 }, { type: undefined }, { type: '1' }, { type: -1 }, { type: 1.5 }, { type: NaN },
  ];
  for (const bad of badCells) {
    const mutated = { ...basePlayable, cellData: [bad, ...basePlayable.cellData.slice(1)] };
    const cap = assessLevelCapability(mutated);
    assert.equal(cap.tier, LEVEL_CAPABILITY.UNSUPPORTED, `bad cell ${JSON.stringify(bad)}`);
    assert.equal(cap.isMalformed, true);
    assert.equal(cap.hasMalformedCells, true);
    assert.equal(cap.gameplayEligible, false);
    assert.equal(cap.previewOnly, true);
  }

  // Valid authored empty cells (type 0 object) remain playable
  const withEmpty = {
    ...basePlayable,
    cellData: [{ type: 0, value: -1 }, ...basePlayable.cellData.slice(1)],
  };
  assert.equal(assessLevelCapability(withEmpty).tier, LEVEL_CAPABILITY.PLAYABLE);
});

test('M0 guard: legacy-dev mode (levels.js & SandSimulation) does not consume AUTHORED_RUNTIME_CONFIG', () => {
  const levelsSrc = fs.readFileSync(path.join(root, 'src', 'game', 'levels.js'), 'utf8');
  const simSrc = fs.readFileSync(path.join(root, 'src', 'game', 'sandSim.js'), 'utf8');
  assert.ok(!levelsSrc.includes('AUTHORED_RUNTIME_CONFIG'), 'levels.js must not reference AUTHORED_RUNTIME_CONFIG');
  assert.ok(!simSrc.includes('AUTHORED_RUNTIME_CONFIG'), 'sandSim.js must not reference AUTHORED_RUNTIME_CONFIG');

  const legacyLevel = LEVELS[0];
  const sim = new SandSimulation(legacyLevel);
  assert.equal(sim.isAuthored, false);
  assert.equal(sim.state, 'playing');
  assert.equal(sim.beltCapacity, legacyLevel.beltCapacity || 5);
});

test('M0 guard: AUTHORED_RUNTIME_CONFIG evidence statuses and spacing', () => {
  assert.equal(AUTHORED_RUNTIME_CONFIG.conveyorSlotCount.value, 5);
  assert.equal(AUTHORED_RUNTIME_CONFIG.sandCollection.experimentalAllowZeroSuctionDefault.value, false);
  assert.equal(AUTHORED_RUNTIME_CONFIG.sandCollection.experimentalAllowZeroSuctionDefault.status, EVIDENCE_STATUS.INFERRED);
  assert.equal(AUTHORED_RUNTIME_CONFIG.maxConveyorSlotCount.status, EVIDENCE_STATUS.INFERRED);
  assert.equal(AUTHORED_RUNTIME_CONFIG.defaultSpacingFallback.status, EVIDENCE_STATUS.UNKNOWN);
  assert.deepEqual(
    [3, 4, 5, 6, 7, 8].map((n) => getSpacingForSlotCount(n)),
    [1.0, 1.0, 0.9, 0.75, 0.64, 0.64],
  );
  assert.throws(() => getSpacingForSlotCount(2), /Unknown/i);
  assert.throws(() => getSpacingForSlotCount(9), /Unknown/i);
  assert.deepEqual([0, 1, 2, 3].map((n) => getReviveCost(n)), [900, 1900, 2900, 2900]);
  assert.equal(getWinRewardCoins(0), 25);
  assert.equal(getWinRewardCoins(1), 50);
  assert.equal(getWinRewardCoins(2), 75);
  assert.equal(getWinRewardCoins(2, { withAd: true }), 150);
});
