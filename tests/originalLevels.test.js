import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ACTIVE_FUNNEL_NAME, MECHANIC_FIELDS, exportNormalizedLevel, UNKNOWN_RUNTIME_PARAMETERS } from '../src/data/originalLevelSchema.js';
import { validateAuthoredLevel, validateCampaign } from '../src/data/levelValidator.js';
import { importFunnel, loadAuthoredLevel, normalizeAuthoredLevel } from '../src/data/levelImporter.js';
import { buildCampaign, campaignFromRuntimeData, getLevelAt, listFunnels } from '../src/data/campaignRegistry.js';
import { authoredLevelToLegacyInput } from '../src/data/authoredToLegacyLevelAdapter.js';
import { SandSimulation } from '../src/game/sandSim.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceDb = JSON.parse(fs.readFileSync(path.join(root, 'reverse-engineering', 'level_database.json'), 'utf8'));
const runtimeData = JSON.parse(fs.readFileSync(path.join(root, 'src', 'data', 'original', 'control-20261117.json'), 'utf8'));
const campaign = buildCampaign(sourceDb, ACTIVE_FUNNEL_NAME);

test('active funnel is Control-20261117 (RemoteConfig mainFunnelPath)', () => {
  assert.equal(ACTIVE_FUNNEL_NAME, 'Control-20261117');
  assert.equal(runtimeData.funnelName, 'Control-20261117');
  const funnels = listFunnels(sourceDb);
  assert.equal(funnels.filter((f) => f.isActive).length, 1);
  assert.equal(funnels.find((f) => f.isActive).levelCount, 1740);
});

test('campaign has 1740 ordered positions, none skipped, none merged from other funnels', () => {
  assert.equal(campaign.levels.length, 1740);
  assert.equal(campaign.report.rejectedLevels, 0);
  assert.deepEqual(campaign.report.missingIndices, []);
  assert.equal(campaign.campaignValidation.valid, true);
  campaign.levels.forEach((level, i) => {
    assert.equal(level.provenance.campaignIndex, i + 1);
    assert.equal(level.provenance.funnelName, 'Control-20261117');
  });
});

test('level ordering matches the chosen Control funnel exactly (guid sequence)', () => {
  const expected = [];
  for (const source of sourceDb.levels) {
    for (const a of source.appearances || []) {
      if (a.catalog === 'Assets/Levels/Catalogs/Control-20261117.asset') {
        expected.push({ index: a.index, guid: source.guid, name: source.name });
      }
    }
  }
  expected.sort((x, y) => x.index - y.index);
  assert.equal(expected.length, 1740);
  campaign.levels.forEach((level, i) => {
    assert.equal(level.guid, expected[i].guid, `guid mismatch at position ${i + 1}`);
    assert.equal(level.name, expected[i].name, `name mismatch at position ${i + 1}`);
  });
  // Runtime file order agrees with live importer order.
  assert.deepEqual(runtimeData.levels.map((l) => l.guid), campaign.levels.map((l) => l.guid));
});

test('repeated GUIDs keep every funnel position (no silent dedupe)', () => {
  assert.equal(campaign.report.uniqueGuids, 1545);
  assert.equal(campaign.report.repeatedGuidCount, 191);
  assert.equal(campaign.levels.length, 1740);
  const firstRepeat = campaign.report.repeatedGuids[0];
  const [p1, p2] = firstRepeat.positions;
  const a = getLevelAt(campaign, p1);
  const b = getLevelAt(campaign, p2);
  assert.equal(a.guid, firstRepeat.guid);
  assert.equal(b.guid, firstRepeat.guid);
  assert.deepEqual(a.chunks, b.chunks);
});

test('every imported level has exactly 1024 valid sand grains', () => {
  for (const level of campaign.levels) {
    assert.equal(level.chunks.length, 1024, `${level.name} chunks length`);
    assert.equal(level.chunkGrid.x * level.chunkGrid.y, 1024);
    for (const v of level.chunks) {
      assert.ok(Number.isInteger(v) && v >= 0 && v < level.colors.length,
        `${level.name} invalid colour index ${v}`);
    }
  }
});

test('colour frequencies match sand representation and total 1024', () => {
  for (const level of campaign.levels) {
    const freq = new Array(level.colors.length).fill(0);
    for (const v of level.chunks) freq[v] += 1;
    level.colors.forEach((entry, i) => assert.equal(entry.Value, freq[i], `${level.name} colour ${i}`));
    assert.equal(level.colors.reduce((s, c) => s + c.Value, 0), 1024, `${level.name} total`);
    assert.equal(validateAuthoredLevel(level).valid, true, `${level.name} must validate`);
  }
});

test('bucket-board dimensions match cell-data length; bucket colours valid', () => {
  for (const level of campaign.levels) {
    assert.equal(level.cellData.length, level.gridSize.x * level.gridSize.y, `${level.name} board size`);
    for (const cell of level.cellData) {
      assert.ok(Number.isInteger(cell.type));
      assert.ok('value' in cell && 'direction' in cell);
      if (cell.type === 1) {
        assert.ok(cell.value >= 0 && cell.value < level.colors.length, `${level.name} bucket colour`);
      }
    }
  }
});

test('no invented capacity/limit fields anywhere in normalized levels', () => {
  const forbidden = ['beltCapacity', 'bucketCapacity', 'conveyorCapacity', 'timeLimit', 'moveLimit'];
  const scan = (value, where) => {
    if (Array.isArray(value)) value.forEach((v, i) => scan(v, `${where}[${i}]`));
    else if (value && typeof value === 'object') {
      for (const key of Object.keys(value)) {
        assert.ok(!forbidden.includes(key), `forbidden key ${key} at ${where}`);
        scan(value[key], `${where}.${key}`);
      }
    }
  };
  for (const level of campaign.levels) scan(level, level.name);
});

test('mechanic data survives import -> export verbatim (incl. elevator level)', () => {
  const level = campaign.levels.find((l) => l.mechanics.elevatorData.length > 0);
  assert.ok(level, 'expected at least one elevator level');
  const exported = exportNormalizedLevel(level);
  for (const field of MECHANIC_FIELDS) {
    assert.deepEqual(exported[field], level.mechanics[field], `${field} must round-trip`);
  }
});

test('unknown fields survive import and export (synthetic extension)', () => {
  const source = structuredClone(sourceDb.levels.find((l) => l.name === 'SL_0001'));
  source.appearances = [{ catalog: 'Assets/Levels/Catalogs/Control-20261117.asset', index: 1 }];
  source.someFutureField = { nested: [1, 2, { keep: 'me' }] };
  source.obstacles.elevatorData = [{ pivot: { x: 1, y: 0 }, futureKey: 'preserved' }];
  const normalized = normalizeAuthoredLevel(source, {
    funnelName: 'Control-20261117',
    catalogAsset: 'Assets/Levels/Catalogs/Control-20261117.asset',
    campaignIndex: 1,
  });
  assert.deepEqual(normalized.extensions.someFutureField, { nested: [1, 2, { keep: 'me' }] });
  const exported = exportNormalizedLevel(normalized);
  assert.deepEqual(exported.someFutureField, { nested: [1, 2, { keep: 'me' }] });
  assert.deepEqual(exported.elevatorData, [{ pivot: { x: 1, y: 0 }, futureKey: 'preserved' }]);
});

test('importer does not mutate the extracted source database', () => {
  const db = JSON.parse(JSON.stringify(sourceDb));
  const before = JSON.stringify(db.levels.find((l) => l.name === 'SL_0091'));
  importFunnel(db, 'Control-20261117');
  const after = JSON.stringify(db.levels.find((l) => l.name === 'SL_0091'));
  assert.equal(after, before);
});

test('corrupt levels are rejected loudly, never silently skipped', () => {
  const db = structuredClone(sourceDb);
  const victim = db.levels.find((l) => l.appearances.some((a) => a.catalog.includes('20261117')));
  victim.chunks = victim.chunks.slice(0, 100); // break the 1024-grain invariant
  const result = importFunnel(db, 'Control-20261117');
  assert.ok(result.rejected.length >= 1);
  assert.ok(result.rejected[0].errors.some((e) => e.code === 'INVALID_SAND_GRAIN_COUNT'));
  assert.ok(result.report.missingIndices.length >= 1);
  assert.equal(result.campaignValidation.valid, false);
});

test('validator rejects invented capacity fields and bad colour indices', () => {
  const level = structuredClone(campaign.levels[0]);
  level.beltCapacity = 5;
  assert.ok(validateAuthoredLevel(level).errors.some((e) => e.code === 'INVENTED_CAPACITY_FIELD_PRESENT'));
  const level2 = structuredClone(campaign.levels[0]);
  level2.chunks[0] = 99;
  assert.ok(validateAuthoredLevel(level2).errors.some((e) => e.code === 'INVALID_SAND_COLOR_INDEX'));
  const level3 = structuredClone(campaign.levels[0]);
  level3.cellData.pop();
  assert.ok(validateAuthoredLevel(level3).errors.some((e) => e.code === 'CELL_DATA_LENGTH_MISMATCH'));
});

test('loading an authored level does not invoke procedural generation', () => {
  const level = loadAuthoredLevel(sourceDb, 'Control-20261117', 1);
  const source = sourceDb.levels.find((l) => l.guid === level.guid);
  assert.deepEqual(level.chunks, source.chunks);
  assert.deepEqual(level.cellData, source.cellData);
  // Structural guard: data-layer modules must not import the legacy
  // procedural level list or the simulation's pattern generator.
  for (const file of ['levelImporter.js', 'campaignRegistry.js', 'originalLevelSchema.js', 'levelValidator.js']) {
    const text = fs.readFileSync(path.join(root, 'src', 'data', file), 'utf8');
    assert.ok(!text.includes('game/levels.js'), `${file} must not import legacy LEVELS`);
    assert.ok(!text.includes('sandSim'), `${file} must not depend on the sim/generator`);
  }
});

test('runtime campaign wrapper loads generated data without regeneration', () => {
  const wrapped = campaignFromRuntimeData(runtimeData);
  assert.equal(wrapped.levels.length, 1740);
  assert.equal(getLevelAt(wrapped, 1).name, 'SL_0001');
  assert.equal(getLevelAt(wrapped, 99999), null);
});

test('unknown runtime parameters are explicit and valueless', () => {
  for (const [name, param] of Object.entries(UNKNOWN_RUNTIME_PARAMETERS)) {
    assert.equal(param.status, 'unknown', name);
    assert.equal(param.value, null, name);
    assert.ok(param.evidence.length > 0, name);
  }
});

test('existing SandSimulation loads an authored level only with explicit Unknown runtime params', () => {
  const level = loadAuthoredLevel(sourceDb, 'Control-20261117', 1);
  // No invented defaults: adapter must refuse until caller acknowledges unknowns.
  assert.throws(() => authoredLevelToLegacyInput(level, {}), /is unknown/);
  assert.throws(() => authoredLevelToLegacyInput(level, { conveyorSlotCount: 4 }), /is unknown/);

  const legacy = authoredLevelToLegacyInput(level, {
    conveyorSlotCount: 4, // TEST-ONLY placeholder (original value Unknown)
    bucketCapacity: 200, // TEST-ONLY placeholder (original value Unknown)
  });
  const sim = new SandSimulation(legacy);
  assert.equal(sim.totalGrains, 1024);
  assert.equal(sim.grid.length, 1024);
  assert.deepEqual(sim.grid, legacy.customGrid);
});

test('validateCampaign detects gaps and duplicate positions', () => {
  const broken = [structuredClone(campaign.levels[0]), structuredClone(campaign.levels[0])];
  broken[1].provenance.campaignIndex = 3;
  const result = validateCampaign(broken);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((e) => e.code === 'CAMPAIGN_INDEX_GAP'));
  const dup = [structuredClone(campaign.levels[0]), structuredClone(campaign.levels[0])];
  assert.ok(validateCampaign(dup).errors.some((e) => e.code === 'DUPLICATE_CAMPAIGN_INDEX'));
});
