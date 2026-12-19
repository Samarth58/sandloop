#!/usr/bin/env node
/**
 * Build normalized runtime campaign data from the untouched extracted
 * database (reverse-engineering/level_database.json).
 *
 * Output: src/data/original/control-20261117.json
 * The extracted evidence file is only read, never written.
 *
 * Usage: node scripts/build-original-campaign.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildCampaign, ACTIVE_FUNNEL_NAME } from '../src/data/campaignRegistry.js';
import { SCHEMA_VERSION } from '../src/data/originalLevelSchema.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourcePath = path.join(root, 'reverse-engineering', 'level_database.json');
const outPath = path.join(root, 'src', 'data', 'original', 'control-20261117.json');

const db = JSON.parse(fs.readFileSync(sourcePath, 'utf8'));
const campaign = buildCampaign(db, ACTIVE_FUNNEL_NAME);

const payload = {
  schemaVersion: SCHEMA_VERSION,
  funnelName: campaign.funnelName,
  catalogAsset: campaign.catalogAsset,
  generatedFrom: 'reverse-engineering/level_database.json',
  generatedBy: 'scripts/build-original-campaign.mjs',
  report: campaign.report,
  campaignValidation: {
    valid: campaign.campaignValidation.valid,
    errors: campaign.campaignValidation.errors,
    stats: {
      entries: campaign.campaignValidation.stats.entries,
      uniqueGuids: campaign.campaignValidation.stats.uniqueGuids,
      repeatedGuidCount: campaign.campaignValidation.stats.repeatedGuidCount,
      missingIndices: campaign.campaignValidation.stats.missingIndices,
    },
  },
  rejected: campaign.rejected,
  levels: campaign.levels,
};

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(payload));
const size = fs.statSync(outPath).size;
console.log(`funnel=${campaign.funnelName}`);
console.log(`positions=${campaign.report.funnelPositions} imported=${campaign.report.importedLevels} rejected=${campaign.report.rejectedLevels}`);
console.log(`uniqueGuids=${campaign.report.uniqueGuids} repeatedGuids=${campaign.report.repeatedGuidCount} missingIndices=${campaign.report.missingIndices.length}`);
console.log(`campaignValid=${campaign.campaignValidation.valid}`);
console.log(`wrote ${path.relative(root, outPath)} (${size} bytes)`);
if (campaign.rejected.length > 0 || !campaign.campaignValidation.valid) {
  process.exitCode = 1;
}
