/**
 * Campaign / funnel selection for authored levels.
 *
 * Exactly one funnel is the active campaign: Control-20261117, selected
 * because the shipped RemoteConfig snapshot (baked into the APK,
 * fetched 2026-11-27) sets `mainFunnelPath: "Control-20261117"` in
 * SandLoop.RemoteConfig.RemoteLevelsFunnelConfig. Other catalogs are
 * alternate A/B funnels and are never merged into the campaign.
 *
 * This module is data-source agnostic (no rendering, no fs/network):
 * callers pass a parsed extracted database or a normalized campaign.
 */
import { ACTIVE_FUNNEL_NAME, ACTIVE_CATALOG_ASSET } from './originalLevelSchema.js';
import { importFunnel } from './levelImporter.js';

export { ACTIVE_FUNNEL_NAME, ACTIVE_CATALOG_ASSET };

/** All funnels present in the extracted database, with position counts. */
export function listFunnels(db) {
  return ((db && db.catalogs) || []).map((c) => ({
    funnelName: c.funnelName,
    catalogAsset: c.catalogAsset,
    levelCount: c.count,
    isActive: c.funnelName === ACTIVE_FUNNEL_NAME,
  }));
}

/**
 * Build the campaign for a funnel (defaults to the active Control funnel).
 * @returns {{ funnelName, catalogAsset, levels, rejected, report, campaignValidation }}
 */
export function buildCampaign(db, funnelName = ACTIVE_FUNNEL_NAME) {
  return importFunnel(db, funnelName);
}

/** Wrap already-normalized runtime data (src/data/original/*.json) as a campaign. */
export function campaignFromRuntimeData(runtimeData) {
  if (!runtimeData || !Array.isArray(runtimeData.levels)) {
    throw new Error('Runtime campaign data must have a levels array');
  }
  return {
    funnelName: runtimeData.funnelName,
    catalogAsset: runtimeData.catalogAsset,
    levels: runtimeData.levels,
    rejected: runtimeData.rejected || [],
    report: runtimeData.report || null,
    campaignValidation: runtimeData.campaignValidation || null,
  };
}

/** 1-based campaign lookup. Returns null when out of range (never generates). */
export function getLevelAt(campaign, campaignIndex) {
  const level = (campaign.levels || []).find(
    (l) => l.provenance && l.provenance.campaignIndex === campaignIndex,
  );
  return level || null;
}

export function getCampaignLength(campaign) {
  return (campaign.levels || []).length;
}
