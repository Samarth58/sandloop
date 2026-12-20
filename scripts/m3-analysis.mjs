// M3 static analysis over M1 runtime data. Read-only; writes
// reverse-engineering/m3/analysis_output.json + prints a summary.
import fs from 'node:fs';
import path from 'node:path';

const data = JSON.parse(fs.readFileSync('src/data/original/control-20261117.json', 'utf8'));
const levels = data.levels;
const out = { capacity: {}, eligibility: {}, suction: {}, representative: {} };

// ---------- Bucket capacity hypotheses ----------
// H_global(K, bucketDef): for every level+color with grains G>0 and buckets B>0,
// B == ceil(G/K) ?  Compute best K per bucket definition and match rate.
function bucketCounts(level, def) {
  const counts = {};
  for (const c of level.cellData) {
    const isBucket =
      def === 'type1' ? c.type === 1 :
      def === 'value>=0' ? c.value >= 0 :
      def === 'type1+type2value' ? (c.type === 1 || (c.type === 2 && c.value >= 0)) :
      def === 'allvalue' ? c.value >= 0 : false;
    if (isBucket && c.value >= 0) counts[c.value] = (counts[c.value] || 0) + 1;
  }
  return counts;
}
function testGlobalK(def) {
  let best = { K: null, match: -1, total: 0 };
  for (let K = 5; K <= 500; K += 5) {
    let match = 0, total = 0;
    for (const lv of levels) {
      const bc = bucketCounts(lv, def);
      lv.colors.forEach((col, ci) => {
        if (col.Value === 0) return;
        const B = bc[ci] || 0;
        if (B === 0) { total++; return; }
        total++;
        if (Math.ceil(col.Value / K) === B) match++;
      });
    }
    if (match / total > best.match) best = { K, match: match / total, total };
  }
  return best;
}
for (const def of ['type1', 'value>=0', 'type1+type2value']) {
  out.capacity[def] = testGlobalK(def);
}
// Per-color grains-per-bucket distribution (type1 def)
const ratios = [];
let zeroBucketColors = 0, totalColorSlots = 0;
for (const lv of levels) {
  const bc = bucketCounts(lv, 'type1');
  lv.colors.forEach((col, ci) => {
    totalColorSlots++;
    const B = bc[ci] || 0;
    if (B === 0 && col.Value > 0) zeroBucketColors++;
    if (B > 0) ratios.push(col.Value / B);
  });
}
ratios.sort((a, b) => a - b);
const pct = (p) => ratios[Math.floor(ratios.length * p)];
out.capacity.type1_ratio = {
  min: ratios[0], p10: pct(0.1), p25: pct(0.25), median: pct(0.5),
  p75: pct(0.75), p90: pct(0.9), max: ratios[ratios.length - 1],
  zeroBucketColors, totalColorSlots,
};
// Exact-fit check: is B always >=1 when G>0 (type1 def) except zeroBucketColors?
// Also: B vs ceil(G/median) etc reported via best K above.

// ---------- Eligibility topology ----------
// direction x (row from top, row from bottom, col) for type1 cells; type x flag x row.
const dirByRowFromTop = {}, dirByRowFromBottom = {}, typeByRow = {};
let dirCounts = {}, typeCounts = {};
for (const lv of levels) {
  const W = lv.gridSize.x, H = lv.gridSize.y;
  lv.cellData.forEach((c, i) => {
    const x = i % W, y = Math.floor(i / W);
    dirCounts[c.direction] = (dirCounts[c.direction] || 0) + 1;
    typeCounts[c.type] = (typeCounts[c.type] || 0) + 1;
    if (c.type === 1) {
      const a = dirByRowFromTop[y] || (dirByRowFromTop[y] = {});
      a[c.direction] = (a[c.direction] || 0) + 1;
      const b = dirByRowFromBottom[H - 1 - y] || (dirByRowFromBottom[H - 1 - y] = {});
      b[c.direction] = (b[c.direction] || 0) + 1;
    }
    const t = typeByRow[y] || (typeByRow[y] = {});
    t[c.type] = (t[c.type] || 0) + 1;
  });
}
out.eligibility = { dirCounts, typeCounts, dirByRowFromTop, dirByRowFromBottom, typeByRow };

// Flags by type & first appearance
const flagFirst = {};
for (const flag of ['isLock', 'isSticky', 'isDouble', 'isSwitch', 'isMix']) {
  const lv = levels.find((l) => l.cellData.some((c) => c[flag]));
  flagFirst[flag] = lv ? lv.provenance.campaignIndex : null;
}
const typeFirst = {};
for (const t of [...new Set(levels.flatMap((l) => l.cellData.map((c) => c.type)))].sort((a, b) => a - b)) {
  const lv = levels.find((l) => l.cellData.some((c) => c.type === t));
  typeFirst[t] = lv ? { pos: lv.provenance.campaignIndex, name: lv.name } : null;
}
out.eligibility.flagFirst = flagFirst;
out.eligibility.typeFirst = typeFirst;

// Direction vs value/color and vs neighbour-above presence (type1)
let dirVsAbove = {};
for (const lv of levels) {
  const W = lv.gridSize.x;
  lv.cellData.forEach((c, i) => {
    if (c.type !== 1) return;
    const above = i >= W ? lv.cellData[i - W] : null;
    const key = above === null ? 'top-row' : above.type === 1 ? 'above-type1' : above.type === 0 ? 'above-empty' : 'above-other';
    const d = dirVsAbove[key] || (dirVsAbove[key] = {});
    d[c.direction] = (d[c.direction] || 0) + 1;
  });
}
out.eligibility.dirVsAbove = dirVsAbove;

// ---------- Suction / steps ----------
const suctionDist = {}, checkDist = {}, joint = {};
let suctionEqualsCheck = 0, suctionNonzero = 0;
for (const lv of levels) {
  suctionDist[lv.suctionRowCount] = (suctionDist[lv.suctionRowCount] || 0) + 1;
  checkDist[lv.checkRowCount] = (checkDist[lv.checkRowCount] || 0) + 1;
  const j = `${lv.suctionRowCount}/${lv.checkRowCount}`;
  joint[j] = (joint[j] || 0) + 1;
  if (lv.suctionRowCount === lv.checkRowCount) suctionEqualsCheck++;
  if (lv.suctionRowCount > 0) suctionNonzero++;
}
const firstSuction = levels.filter((l) => l.suctionRowCount > 0).slice(0, 8)
  .map((l) => ({ pos: l.provenance.campaignIndex, name: l.name, suction: l.suctionRowCount, check: l.checkRowCount, tutorialType: l.tutorialType }));
const stepDist = {}, diagDist = {};
for (const lv of levels) {
  stepDist[lv.straightMoveStep] = (stepDist[lv.straightMoveStep] || 0) + 1;
  diagDist[lv.diagonallyMoveStep] = (diagDist[lv.diagonallyMoveStep] || 0) + 1;
}
out.suction = { suctionDist, checkDist, jointTop: Object.entries(joint).sort((a, b) => b[1] - a[1]).slice(0, 12), suctionEqualsCheck, suctionNonzero, firstSuction, stepDist, diagDist };

// ---------- Representative levels ----------
const REP = [1, 2, 4, 5, 6, 8, 10, 11, 15, 16, 17, 20, 21, 30, 31, 41, 51, 61, 71, 81, 91, 101, 111, 121, 141, 151, 161, 181, 201, 221, 241, 301, 311, 351, 401, 411, 511, 1501, 1521];
for (const pos of REP) {
  const lv = levels.find((l) => l.provenance.campaignIndex === pos);
  if (!lv) continue;
  const bc1 = bucketCounts(lv, 'type1');
  const mechanicsPresent = Object.fromEntries(
    Object.entries(lv.mechanics).filter(([k, v]) => (Array.isArray(v) ? v.length > 0 : v && (v.walls?.length > 0))).map(([k, v]) => [k, Array.isArray(v) ? v.length : v.walls.length]),
  );
  const typesPresent = {};
  const flagsPresent = {};
  const dirsPresent = {};
  for (const c of lv.cellData) {
    typesPresent[c.type] = (typesPresent[c.type] || 0) + 1;
    dirsPresent[c.direction] = (dirsPresent[c.direction] || 0) + 1;
    for (const f of ['isLock', 'isSticky', 'isDouble', 'isSwitch', 'isMix']) if (c[f]) flagsPresent[f] = (flagsPresent[f] || 0) + 1;
  }
  out.representative[pos] = {
    name: lv.name, guid: lv.guid, difficulty: lv.levelDifficulty,
    tutorialType: lv.tutorialType, tutorialText: lv.tutorialText,
    suctionRowCount: lv.suctionRowCount, checkRowCount: lv.checkRowCount,
    straightMoveStep: lv.straightMoveStep, diagonallyMoveStep: lv.diagonallyMoveStep,
    board: `${lv.gridSize.x}x${lv.gridSize.y}`,
    colors: lv.colors.map((c) => c.Value),
    type1BucketsPerColor: bc1,
    typesPresent, dirsPresent, flagsPresent,
    mechanicsPresent,
  };
}

fs.mkdirSync('reverse-engineering/m3', { recursive: true });
fs.writeFileSync('reverse-engineering/m3/analysis_output.json', JSON.stringify(out, null, 2));
console.log(JSON.stringify({
  capacity: out.capacity,
  eligibility: { dirCounts: out.eligibility.dirCounts, flagFirst: out.eligibility.flagFirst, typeFirst: out.eligibility.typeFirst },
  suction: { suctionNonzero: out.suction.suctionNonzero, suctionEqualsCheck: out.suction.suctionEqualsCheck, firstSuction: out.suction.firstSuction, stepDist: out.suction.stepDist, diagDist: out.suction.diagDist },
}, null, 2));
