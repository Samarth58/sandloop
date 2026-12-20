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

test('Phase 1 config seam: per-field evidence statuses, gates, and spacing throw-on-unknown', () => {
  assert.equal(AUTHORED_RUNTIME_CONFIG.conveyorSlotCount.value, 5);
  assert.equal(AUTHORED_RUNTIME_CONFIG.sandCollection.experimentalAllowZeroSuctionDefault.value, false);
  assert.equal(
    AUTHORED_RUNTIME_CONFIG.sandCollection.experimentalAllowZeroSuctionDefault.status,
    EVIDENCE_STATUS.INFERRED,
  );
  assert.equal(AUTHORED_RUNTIME_CONFIG.maxConveyorSlotCount.status, EVIDENCE_STATUS.INFERRED);
  assert.equal(AUTHORED_RUNTIME_CONFIG.defaultSpacingFallback.status, EVIDENCE_STATUS.UNKNOWN);

  // Per-field booster evidence classification: costs/unlocks/stocks Configuration verified; Magnet/Shuffle enabled=false Inferred.
  for (const b of ['magnet', 'shuffle']) {
    const cfg = AUTHORED_RUNTIME_CONFIG.boosters[b];
    assert.equal(cfg.unlockLevel.status, EVIDENCE_STATUS.CONFIGURATION_VERIFIED);
    assert.equal(cfg.initialStock.status, EVIDENCE_STATUS.CONFIGURATION_VERIFIED);
    assert.equal(cfg.coinCost.status, EVIDENCE_STATUS.CONFIGURATION_VERIFIED);
    assert.equal(cfg.enabled.value, false);
    assert.equal(cfg.enabled.status, EVIDENCE_STATUS.INFERRED);
  }
  assert.equal(AUTHORED_RUNTIME_CONFIG.boosters.clear.enabled.value, true);
  assert.equal(AUTHORED_RUNTIME_CONFIG.boosters.addSlot.enabled.value, true);

  // Verified spacing table 3..8; unknown slot counts must throw rather than returning null/NaN.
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

test('Phase 1 capability gate: all six previously omitted + coral/lid mechanic keys force partially_supported', () => {
  const basePlayable = runtimeData.levels.find((lv) => lv.provenance.campaignIndex === 1);
  assert.equal(assessLevelCapability(basePlayable).tier, LEVEL_CAPABILITY.PLAYABLE);

  for (const key of [
    'multiBucketData',
    'boxBlockerData',
    'laserData',
    'windmillData',
    'pillarData',
    'jellyBucketData',
    'coralData',
    'lidBucketData',
  ]) {
    assert.ok(UNIMPLEMENTED_MECHANIC_KEYS.includes(key), `missing ${key} in UNIMPLEMENTED_MECHANIC_KEYS`);
    const mutated = {
      ...basePlayable,
      mechanics: { ...basePlayable.mechanics, [key]: [{ dummy: true }] },
    };
    const cap = assessLevelCapability(mutated);
    assert.equal(cap.tier, LEVEL_CAPABILITY.PARTIALLY_SUPPORTED, `${key} must not be playable`);
    assert.equal(cap.gameplayEligible, false);
    assert.equal(cap.previewOnly, true);
    assert.ok(cap.unimplementedMechanicKeys.includes(key));
    // Must stay previewOnly even when experimentalAllowZeroSuctionDefault is enabled.
    const capExp = assessLevelCapability(mutated, { allowZeroSuctionDefault: true });
    assert.equal(capExp.gameplayEligible, false);
  }
});

test('AT-CAMP-01: representative levels across all 3 tiers + exhaustive 1,740 classification', () => {
  // Representative verified-core playable (L1)
  const l1 = getAuthoredLevelFull(1);
  assert.equal(l1.capability.tier, LEVEL_CAPABILITY.PLAYABLE);
  assert.equal(l1.capability.hasExplicitSuctionRows, true);
  assert.equal(l1.capability.gameplayEligible, true);
  assert.equal(l1.capability.previewOnly, false);

  // Representative zero-suction playable (L16) -> gated previewOnly by default
  const l16 = getAuthoredLevelFull(16);
  assert.equal(l16.capability.tier, LEVEL_CAPABILITY.PLAYABLE);
  assert.equal(l16.capability.requiresExperimentalSuctionDefault, true);
  assert.equal(l16.capability.gameplayEligible, false);
  assert.equal(l16.capability.previewOnly, true);

  // Representative partially_supported (L5 lock, L14 special cell, L181 multi, L241 laser, L401 jelly)
  for (const pos of [5, 14, 181, 241, 401]) {
    const lv = getAuthoredLevelFull(pos);
    assert.equal(lv.capability.tier, LEVEL_CAPABILITY.PARTIALLY_SUPPORTED, `L${pos}`);
    assert.equal(lv.capability.gameplayEligible, false);
    assert.equal(lv.capability.previewOnly, true);
  }

  // Representative unsupported orphan-colour levels (L29, L92)
  for (const pos of [29, 92]) {
    const lv = getAuthoredLevelFull(pos);
    assert.equal(lv.capability.tier, LEVEL_CAPABILITY.UNSUPPORTED, `L${pos}`);
    assert.equal(lv.capability.hasOrphanColors, true);
    assert.equal(lv.capability.gameplayEligible, false);
    assert.equal(lv.capability.previewOnly, true);
  }

  // Exhaustive classification across all 1,740 positions (each classified exactly once)
  const counts = { playable: 0, partially_supported: 0, unsupported: 0, eligibleDefault: 0, zeroSuctionPlayable: 0 };
  for (const d of descriptors) {
    assert.ok(Object.values(LEVEL_CAPABILITY).includes(d.capability.tier));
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
  assert.equal(counts.playable, 86);
  assert.equal(counts.partially_supported, 1592);
  assert.equal(counts.unsupported, 62);
  assert.equal(counts.eligibleDefault, 9);
  assert.equal(counts.zeroSuctionPlayable, 77);
});

test('Phase 1 capability gate: malformed/null descriptors tier as unsupported, never playable', () => {
  for (const bad of [null, undefined, {}, { cellData: [] }, { cellData: [{ type: 1, value: 0 }], chunks: [] }]) {
    const cap = assessLevelCapability(bad, { allowZeroSuctionDefault: true });
    assert.equal(cap.tier, LEVEL_CAPABILITY.UNSUPPORTED);
    assert.equal(cap.isMalformed, true);
    assert.equal(cap.gameplayEligible, false);
    assert.equal(cap.previewOnly, true);
  }
});

test('Regression: legacy-dev mode (levels.js & SandSimulation) does not consume AUTHORED_RUNTIME_CONFIG', () => {
  const levelsSrc = fs.readFileSync(path.join(root, 'src', 'game', 'levels.js'), 'utf8');
  const simSrc = fs.readFileSync(path.join(root, 'src', 'game', 'sandSim.js'), 'utf8');
  assert.ok(!levelsSrc.includes('AUTHORED_RUNTIME_CONFIG'));
  assert.ok(!simSrc.includes('AUTHORED_RUNTIME_CONFIG'));

  const legacyLevel = LEVELS[0];
  const sim = new SandSimulation(legacyLevel);
  assert.equal(sim.isAuthored, false);
  assert.equal(sim.state, 'playing');
  assert.equal(sim.beltCapacity, legacyLevel.beltCapacity || 5);
});

test('Defect fix: unknown scalar/object mechanic values force partially_supported, empty values do not', () => {
  const basePlayable = runtimeData.levels.find((lv) => lv.provenance.campaignIndex === 1);
  assert.equal(assessLevelCapability(basePlayable).tier, LEVEL_CAPABILITY.PLAYABLE);

  for (const val of [5, 'jelly', true, [1], { enabled: true }]) {
    const mutated = { ...basePlayable, mechanics: { ...basePlayable.mechanics, newMech: val } };
    const cap = assessLevelCapability(mutated, { allowZeroSuctionDefault: true });
    assert.equal(cap.tier, LEVEL_CAPABILITY.PARTIALLY_SUPPORTED, `newMech=${JSON.stringify(val)}`);
    assert.equal(cap.gameplayEligible, false);
    assert.equal(cap.previewOnly, true);
    assert.ok(cap.unimplementedMechanicKeys.includes('newMech'));
  }

  // Documented empty-value semantics: null/undefined/false/0/''/[] are not mechanics.
  for (const val of [null, undefined, false, 0, '', []]) {
    const mutated = { ...basePlayable, mechanics: { ...basePlayable.mechanics, newMech: val } };
    const cap = assessLevelCapability(mutated);
    assert.equal(cap.tier, LEVEL_CAPABILITY.PLAYABLE, `empty newMech=${JSON.stringify(val)}`);
    assert.ok(!cap.unimplementedMechanicKeys.includes('newMech'));
  }

  // Exemptions preserved: beltBucketData and brickWallData(empty walls) never demote.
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

test('Defect fix: malformed cells (null/undefined/primitive/no-type/invalid-type) are unsupported, never playable', () => {
  const basePlayable = runtimeData.levels.find((lv) => lv.provenance.campaignIndex === 1);
  const badCells = [
    null,
    undefined,
    42,
    'cell',
    true,
    [],
    {},
    { value: 0 },
    { type: undefined },
    { type: '1' },
    { type: -1 },
    { type: 1.5 },
    { type: NaN },
  ];
  for (const bad of badCells) {
    const mutated = { ...basePlayable, cellData: [bad, ...basePlayable.cellData.slice(1)] };
    const cap = assessLevelCapability(mutated, { allowZeroSuctionDefault: true });
    assert.equal(cap.tier, LEVEL_CAPABILITY.UNSUPPORTED, `bad cell ${JSON.stringify(bad)}`);
    assert.equal(cap.isMalformed, true);
    assert.equal(cap.hasMalformedCells, true);
    assert.equal(cap.gameplayEligible, false);
    assert.equal(cap.previewOnly, true);
  }

  // Valid authored empty cells (object with type 0) remain valid and playable.
  const withEmpty = {
    ...basePlayable,
    cellData: [{ type: 0, value: -1 }, ...basePlayable.cellData.slice(1)],
  };
  assert.equal(assessLevelCapability(withEmpty).tier, LEVEL_CAPABILITY.PLAYABLE);
});
