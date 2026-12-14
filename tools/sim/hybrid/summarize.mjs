// Mean and 95% confidence interval (t distribution over seeds) per group.
//   node tools/sim/hybrid/summarize.mjs <plan> [--json]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const T95 = { 1: 12.71, 2: 4.3, 3: 3.18, 4: 2.78, 5: 2.57, 6: 2.45, 7: 2.36, 8: 2.31, 9: 2.26, 10: 2.23 };
export function ci(values) {
  const v = values.filter((x) => x != null && Number.isFinite(x));
  if (!v.length) return null;
  const n = v.length, m = v.reduce((a, b) => a + b, 0) / n;
  if (n < 2) return { mean: m, lo: m, hi: m, n };
  const sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1));
  const h = (T95[n - 1] || 1.96) * sd / Math.sqrt(n);
  return { mean: m, lo: m - h, hi: m + h, n };
}
const METRICS = {
  accuracy: (r) => r.occupancy.accuracy, occupiedCorrect: (r) => r.occupancy.occupiedCorrect, availableCorrect: (r) => r.occupancy.availableCorrect,
  unknownShare: (r) => r.occupancy.unknownShare, falseAvailable: (r) => r.occupancy.falseAvailable, falseOccupied: (r) => r.occupancy.falseOccupied, verifiedShare: (r) => r.occupancy.verifiedShare,
  guidedShare: (r) => r.navigation.guidedShare, lateGuidedShare: (r) => r.navigation.lateGuidedShare, anyAvailableOnArrival: (r) => r.navigation.anySpaceAvailableOnArrival, availableOnArrival: (r) => r.navigation.availableOnArrival, directedToOccupied: (r) => r.navigation.directedToOccupied,
  zoneGuidance: (r) => r.navigation.zoneGuidance, searchApp: (r) => r.navigation.searchApp, searchOther: (r) => r.navigation.searchOther, walkApp: (r) => r.navigation.walkApp, walkOther: (r) => r.navigation.walkOther, turnedAway: (r) => r.navigation.turnedAway,
  latencyMean: (r) => r.latency.mean, latencyP95: (r) => r.latency.p95, under5s: (r) => r.latency.under5s, detected: (r) => r.latency.detected,
  exitSure: (r) => r.reid?.sureShare, exitCorrect: (r) => r.reid?.sureCorrect, wrongRelease: (r) => r.reid?.wrongRelease, linkCorrect: (r) => r.reid?.linkCorrect, movesSeen: (r) => r.reid?.movesSeen,
  ptz: (r) => r.cameras.ptz, fixed: (r) => r.cameras.fixed, newPoles: (r) => r.cost.newPoles, capex: (r) => r.cost.capex, tco: (r) => r.cost.tco,
  fill: (r) => r.occupancy.meanFill, sec: (r) => r.sec,
};
export function summarize(plan) {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const rows = fs.readFileSync(path.join(here, "results", `${plan}.jsonl`), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
  const groups = new Map();
  for (const r of rows) { const k = JSON.stringify(r.tags); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
  return [...groups.entries()].map(([k, rs]) => ({ tags: JSON.parse(k), n: rs.length, ...Object.fromEntries(Object.entries(METRICS).map(([m, f]) => [m, ci(rs.map((r) => { try { return f(r); } catch { return null; } }))])) }));
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const s = summarize(process.argv[2]);
  if (process.argv.includes("--json")) console.log(JSON.stringify(s, null, 1));
  else {
    const f = (c, pct = true) => (c ? (pct ? `${(c.mean * 100).toFixed(1)}±${(((c.hi - c.lo) / 2) * 100).toFixed(1)}` : `${c.mean.toFixed(0)}`) : "-");
    for (const g of s) console.log(Object.values(g.tags).join(" "), `| acc ${f(g.accuracy)} occ ${f(g.occupiedCorrect)} avail ${f(g.availableCorrect)} unk ${f(g.unknownShare)} falseAvail ${f(g.falseAvailable)} | guided ${f(g.guidedShare)} okOnArrival ${f(g.availableOnArrival)} toOccupied ${f(g.directedToOccupied)} | search app ${f(g.searchApp, false)}s other ${f(g.searchOther, false)}s | exitCorrect ${f(g.exitCorrect)} link ${f(g.linkCorrect)} | cams ptz ${f(g.ptz, false)} fixed ${f(g.fixed, false)} poles ${f(g.newPoles, false)} tco ${f(g.tco, false)}`);
  }
}
