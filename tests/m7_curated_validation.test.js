import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  LEVEL_CAPABILITY,
  assessLevelCapability,
  getAuthoredLevelByIndex0,
  getAuthoredLevelDescriptors,
  initAuthoredCampaign,
} from '../src/game/authoredCampaign.js';
import { AuthoredSandSimulation } from '../src/game/authoredSandSim.js';
import { AUTHORED_RUNTIME_CONFIG } from '../src/game/runtimeConfig.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const runtimePath = path.join(root, 'src', 'data', 'original', 'control-20261117.json');
const sourceDbPath = path.join(root, 'reverse-engineering', 'level_database.json');
const curatedPath = path.join(root, 'reverse-engineering', 'M4_CURATED_80_LEVELS.md');

const runtimeData = JSON.parse(fs.readFileSync(runtimePath, 'utf8'));
const sourceDb = JSON.parse(fs.readFileSync(sourceDbPath, 'utf8'));
const curatedMarkdown = fs.readFileSync(curatedPath, 'utf8');
initAuthoredCampaign(runtimeData);
const descriptors = getAuthoredLevelDescriptors();

const EXPLICIT_SUCTION_PLAYABLE = [1, 2, 3, 4, 9, 13, 251, 860, 1651];
const EXPECTED_COUNTS = Object.freeze({
  total: 1740,
  playable: 1582,
  explicitSuctionPlayable: 164,
  zeroSuctionPlayable: 1418,
  partiallySupported: 96,
  unsupported: 62,
});
const CURATED_TIER_COUNTS = Object.freeze({
  [LEVEL_CAPABILITY.PLAYABLE]: 9,
  [LEVEL_CAPABILITY.PARTIALLY_SUPPORTED]: 66,
  [LEVEL_CAPABILITY.UNSUPPORTED]: 5,
});
const CURATED_ROW_PATTERN =
  /^\|\s*(\d+)\s*\|\s*L(\d+)\s*\|\s*`([^`]+)`\s*\(`([^`]+)`\)\s*\|\s*`([^`]+)`\s*\|/;

function parseCuratedRows() {
  return curatedMarkdown
    .split(/\r?\n/)
    .map((line) => line.match(CURATED_ROW_PATTERN))
    .filter(Boolean)
    .map((match) => ({
      row: Number(match[1]),
      originalLevelLabel: Number(match[2]),
      name: match[3],
      guidPrefix: match[4],
      tier: match[5],
    }));
}

function countBoardGrainsByColor(sim) {
  const counts = {};
  for (let y = 0; y < sim.rows; y += 1) {
    for (let x = 0; x < sim.cols; x += 1) {
      const cell = sim.board[y]?.[x];
      if (cell && cell.hasGrain) {
        counts[cell.colourId] = (counts[cell.colourId] || 0) + 1;
      }
    }
  }
  return counts;
}

function assertConservationOverTicks(sim, label, tickCount = 200) {
  let previousCounts = countBoardGrainsByColor(sim);
  const initialByColor = { ...previousCounts };
  const initialTotal = Object.values(initialByColor).reduce((sum, n) => sum + n, 0);
  assert.equal(initialTotal, 1024, `${label}: board must begin with 1024 grains`);
  assert.equal(sim.totalGrains, 1024, `${label}: totalGrains must be 1024`);
  assert.equal(sim.remainingGrains, 1024, `${label}: remainingGrains must start at 1024`);
  assert.equal(sim.drainedTotal, 0, `${label}: drainedTotal must start at 0`);
  assert.equal(sim.state, 'playing', `${label}: simulation must initialize in playing state`);

  const collectedByColor = Object.fromEntries(Object.keys(initialByColor).map((key) => [key, 0]));

  for (let tick = 1; tick <= tickCount; tick += 1) {
    sim.step(16);
    const after = countBoardGrainsByColor(sim);

    for (const color of Object.keys(initialByColor)) {
      const removed = (previousCounts[color] || 0) - (after[color] || 0);
      if (removed > 0) collectedByColor[color] += removed;
      assert.equal(
        (after[color] || 0) + collectedByColor[color],
        initialByColor[color],
        `${label}: per-colour conservation failed for ${color} at tick ${tick}`,
      );
    }
    for (const color of Object.keys(after)) {
      assert.ok(
        Object.prototype.hasOwnProperty.call(initialByColor, color),
        `${label}: unexpected colour ${color} appeared at tick ${tick}`,
      );
    }

    const remainingOnBoard = Object.values(after).reduce((sum, n) => sum + n, 0);
    const collectedTotal = Object.values(collectedByColor).reduce((sum, n) => sum + n, 0);
    assert.equal(
      remainingOnBoard,
      sim.remainingGrains,
      `${label}: board grain count must match remainingGrains at tick ${tick}`,
    );
    assert.equal(
      collectedTotal,
      sim.drainedTotal,
      `${label}: tracked per-colour collection must match drainedTotal at tick ${tick}`,
    );
    assert.equal(
      sim.remainingGrains + sim.drainedTotal,
      1024,
      `${label}: remainingGrains + drainedTotal must stay 1024 at tick ${tick}`,
    );
    assert.ok(sim.remainingGrains >= 0, `${label}: remainingGrains went negative at tick ${tick}`);
    assert.ok(sim.drainedTotal <= 1024, `${label}: drainedTotal exceeded 1024 at tick ${tick}`);
    previousCounts = after;
  }
}

test('M7-CUR setup: runtime campaign and curated metadata parse independently to expected counts', () => {
  assert.equal(runtimeData.funnelName, 'Control-20261117');
  assert.equal(runtimeData.levels.length, EXPECTED_COUNTS.total);
  assert.equal(sourceDb.levels.length >= 1740, true, 'source database must contain the campaign levels');

  const activeCatalog = sourceDb.catalogs.find((catalog) => catalog.funnelName === 'Control-20261117');
  assert.ok(activeCatalog, 'active Control-20261117 catalog must exist in source database');
  assert.equal(activeCatalog.count, EXPECTED_COUNTS.total);
  assert.equal(
    runtimeData.levels[0].guid,
    '70f117f413224612ba84570c469c1951',
    'runtime campaign must begin at the known first Control-20261117 GUID',
  );

  const rows = parseCuratedRows();
  assert.equal(rows.length, 80, 'M4_CURATED_80_LEVELS.md must parse to exactly 80 rows');
  assert.deepEqual(rows.map((r) => r.row), Array.from({ length: 80 }, (_, i) => i + 1));
  assert.equal(new Set(rows.map((r) => r.name)).size, 80, 'curated source names must be unique');
  assert.equal(new Set(rows.map((r) => r.guidPrefix)).size, 80, 'curated GUID prefixes must be unique');

  const runtimeByName = new Map(runtimeData.levels.map((level) => [level.name, level]));
  for (const row of rows) {
    assert.match(row.guidPrefix, /^[0-9a-f]{8}$/, `row ${row.row} must carry an 8-hex GUID prefix`);
    assert.ok(Number.isInteger(row.originalLevelLabel) && row.originalLevelLabel > 0);
    const runtimeLevel = runtimeByName.get(row.name);
    assert.ok(runtimeLevel, `curated row ${row.row} source name ${row.name} must exist in runtime campaign`);
    assert.ok(
      runtimeLevel.guid.startsWith(row.guidPrefix),
      `curated row ${row.row} GUID prefix must match runtime GUID for ${row.name}`,
    );
  }
});

test('AT-M7-CUR-01: explicit-suction playable levels conserve 1,024 grains and per-colour totals across 200 ticks', () => {
  const derivedExplicit = descriptors
    .filter((d) => d.capability.tier === LEVEL_CAPABILITY.PLAYABLE && d.capability.hasExplicitSuctionRows)
    .map((d) => d.campaignIndex);

  assert.equal(derivedExplicit.length, EXPECTED_COUNTS.explicitSuctionPlayable);
  for (const idx of EXPLICIT_SUCTION_PLAYABLE) {
    assert.ok(derivedExplicit.includes(idx), `L${idx} must remain in explicit-suction playable set`);
  }

  const sampleExplicit = [...new Set([...EXPLICIT_SUCTION_PLAYABLE, ...derivedExplicit.filter((_, i) => i % 10 === 0)])];
  for (const campaignIndex of sampleExplicit) {
    const descriptor = getAuthoredLevelByIndex0(campaignIndex - 1);
    const capability = descriptor.capability;
    assert.equal(capability.tier, LEVEL_CAPABILITY.PLAYABLE, `L${campaignIndex} tier`);
    assert.equal(capability.hasExplicitSuctionRows, true, `L${campaignIndex} explicit suction rows`);
    assert.ok(capability.suctionRowCount > 0, `L${campaignIndex} suctionRowCount`);
    assert.equal(capability.gameplayEligible, true, `L${campaignIndex} default gameplay eligibility`);

    const sim = new AuthoredSandSimulation(descriptor, {
      allowZeroSuctionDefault: capability.gameplayEligible,
    });
    assertConservationOverTicks(sim, `AT-M7-CUR-01 L${campaignIndex}`);
  }
});

test('AT-M7-CUR-02: all 1,418 zero-suction playable levels pass gating and sampled levels conserve 1,024 grains across 200 ticks', () => {
  const derivedZeroSuction = descriptors
    .filter(
      (d) =>
        d.capability.tier === LEVEL_CAPABILITY.PLAYABLE &&
        !d.capability.hasExplicitSuctionRows,
    )
    .map((d) => d.campaignIndex);

  assert.equal(
    derivedZeroSuction.length,
    EXPECTED_COUNTS.zeroSuctionPlayable,
    'zero-suction playable count must equal 1,418',
  );
  assert.equal(
    derivedZeroSuction.some((idx) => EXPLICIT_SUCTION_PLAYABLE.includes(idx)),
    false,
    'zero-suction and explicit-suction playable sets must be disjoint',
  );

  const curatedPlayable = parseCuratedRows().filter((row) => row.tier === LEVEL_CAPABILITY.PLAYABLE);
  assert.equal(curatedPlayable.length, CURATED_TIER_COUNTS[LEVEL_CAPABILITY.PLAYABLE]);
  const runtimeByName = new Map(descriptors.map((d) => [d.name, d]));
  for (const row of curatedPlayable) {
    const descriptor = runtimeByName.get(row.name);
    assert.ok(descriptor, `curated playable row ${row.row} must resolve to a runtime level`);
    assert.equal(
      derivedZeroSuction.includes(descriptor.campaignIndex) ||
        EXPLICIT_SUCTION_PLAYABLE.includes(descriptor.campaignIndex),
      true,
      `curated playable row ${row.row} (${row.name}) must be in the playable campaign set`,
    );
  }

  // Default gating is checked across all 1,418 zero-suction playable levels.
  for (const campaignIndex of derivedZeroSuction) {
    const descriptor = getAuthoredLevelByIndex0(campaignIndex - 1);
    const capability = descriptor.capability;
    assert.equal(capability.tier, LEVEL_CAPABILITY.PLAYABLE, `L${campaignIndex} tier`);
    assert.equal(capability.hasExplicitSuctionRows, false, `L${campaignIndex} must have zero suction rows`);
    assert.equal(capability.suctionRowCount, 0, `L${campaignIndex} suctionRowCount`);
    assert.equal(
      capability.requiresExperimentalSuctionDefault,
      true,
      `L${campaignIndex} must require the experimental default`,
    );
    assert.equal(capability.gameplayEligible, false, `L${campaignIndex} must be preview-gated by default`);
    assert.equal(AUTHORED_RUNTIME_CONFIG.sandCollection.experimentalAllowZeroSuctionDefault.value, false);
  }

  // Exercise 200-tick conservation across a representative stride sample of zero-suction playable levels.
  const sampledZeroSuction = derivedZeroSuction.filter((_, i) => i % 20 === 0);
  for (const campaignIndex of sampledZeroSuction) {
    const descriptor = getAuthoredLevelByIndex0(campaignIndex - 1);
    const sim = new AuthoredSandSimulation(descriptor, { allowZeroSuctionDefault: true });
    assertConservationOverTicks(sim, `AT-M7-CUR-02 L${campaignIndex}`);
  }
});

test('AT-M7-CUR-03: all remaining 158 partially-supported and unsupported levels stay authored-preview with zero exceptions and zero drain over 60 ticks', () => {
  const partialDescriptors = descriptors.filter(
    (d) => d.capability.tier === LEVEL_CAPABILITY.PARTIALLY_SUPPORTED,
  );
  const unsupportedDescriptors = descriptors.filter(
    (d) => d.capability.tier === LEVEL_CAPABILITY.UNSUPPORTED,
  );

  assert.equal(partialDescriptors.length, EXPECTED_COUNTS.partiallySupported);
  assert.equal(unsupportedDescriptors.length, EXPECTED_COUNTS.unsupported);
  assert.equal(partialDescriptors.length + unsupportedDescriptors.length, 158);

  const rows = parseCuratedRows();
  const runtimeByName = new Map(descriptors.map((d) => [d.name, d]));
  for (const row of rows) {
    const descriptor = runtimeByName.get(row.name);
    assert.ok(descriptor, `curated row ${row.row} must resolve to runtime`);
    if (row.tier === LEVEL_CAPABILITY.UNSUPPORTED) {
      assert.equal(descriptor.capability.tier, LEVEL_CAPABILITY.UNSUPPORTED);
    }
  }

  const runtimeLevelsByIndex = new Map(runtimeData.levels.map((level) => [level.provenance.campaignIndex, level]));
  let checked = 0;
  for (const descriptor of [...partialDescriptors, ...unsupportedDescriptors]) {
    const campaignIndex = descriptor.campaignIndex;
    const level = runtimeLevelsByIndex.get(campaignIndex);
    assert.ok(level, `runtime level ${campaignIndex} must exist`);
    assert.equal(assessLevelCapability(level).tier, descriptor.capability.tier);

    const full = getAuthoredLevelByIndex0(campaignIndex - 1);
    const sim = new AuthoredSandSimulation(full, {
      allowZeroSuctionDefault: Boolean(full.capability.gameplayEligible),
    });
    const label = `AT-M7-CUR-03 L${campaignIndex} (${descriptor.capability.tier})`;

    assert.equal(sim.state, 'authored-preview', `${label}: must initialize in authored-preview`);
    assert.equal(sim.remainingGrains, 1024, `${label}: preview must begin with 1,024 grains`);
    assert.equal(sim.drainedTotal, 0, `${label}: preview drain total must begin at 0`);
    assert.doesNotThrow(() => {
      for (let tick = 0; tick < 60; tick += 1) sim.step(16);
    }, `${label}: 60 preview steps must not throw`);
    assert.equal(sim.state, 'authored-preview', `${label}: preview must remain authored-preview`);
    assert.equal(sim.drainedTotal, 0, `${label}: preview must never drain grains`);
    assert.equal(sim.remainingGrains, 1024, `${label}: preview must preserve all grains`);
    assert.equal(sim.remainingGrains + sim.drainedTotal, 1024, `${label}: preview conservation`);
    checked += 1;
  }
  assert.equal(checked, 158, 'every partial and unsupported level must be exercised');
});
