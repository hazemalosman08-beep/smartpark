import test from "node:test";
import assert from "node:assert/strict";
import { overviewRows, overviewTotals } from "../../src/lib/staffOverview.js";
import { readingFrom } from "../../src/lib/campusFeeds.js";

const stalls = (n) => Array.from({ length: n }, (_, i) => ({ id: `A${i + 1}`, poly: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }] }));
const NOW = 1_800_000_000_000;

test("camera lot: its live reading counts; a silent camera is a problem", () => {
  const cal = { stalls: stalls(4), entrance: { x: 1, y: 1 } };
  const statuses = new Map([["A1", { status: "free" }], ["A2", { status: "occupied" }], ["A3", { status: "free" }]]);
  const fresh = { id: "cam", lotName: "North", camera: {}, calibration: cal, reading: readingFrom(cal, statuses, NOW - 60000) };
  const [r] = overviewRows([fresh], {}, NOW);
  assert.deepEqual([r.free, r.taken, r.unknown, r.problems.length], [2, 1, 1, 0]);
  const [old] = overviewRows([{ ...fresh, reading: readingFrom(cal, statuses, NOW - 3 * 3600000) }], {}, NOW);
  assert.match(old.problems[0], /Camera silent for 3 h/);
});

test("demo cars never count; check-ins do", () => {
  const cal = { stalls: stalls(3), entrance: { x: 1, y: 1 } };
  const demo = { id: "d", handBuilt: true, demo: true, calibration: cal, reading: readingFrom(cal, new Map([["A1", { status: "occupied" }], ["A2", { status: "occupied" }]])) };
  const [r] = overviewRows([demo], { d: { A3: { at: NOW } } }, NOW);
  assert.deepEqual([r.taken, r.free, r.checkedIn], [1, 0, 1]);
  assert.ok(r.problems.some((p) => /demo/.test(p)));
});

test("photo lot not lined up, estimated lot, missing entrance: listed first, totals add up", () => {
  const photo = { id: "p", handBuilt: true, calibration: { stalls: stalls(5), imageRights: { source: "own" } } };
  const est = { id: "e", estimated: true, calibration: { stalls: stalls(10) } };
  const ok = { id: "c", camera: {}, lotName: "Zed", calibration: { stalls: stalls(2), entrance: { x: 0, y: 0 } }, reading: readingFrom({ stalls: stalls(2) }, new Map(), NOW) };
  const rows = overviewRows([ok, est, photo], {}, NOW);
  assert.equal(rows[0].feedId, "p"); // two problems: not lined up, no entrance
  assert.ok(rows[0].problems.some((p) => /lined up/.test(p)) && rows[0].problems.some((p) => /entrance/.test(p)));
  assert.equal(rows[0].source.key, "photo");
  assert.equal(rows.find((r) => r.feedId === "e").problems.length, 1); // estimated: no entrance complaint
  const t = overviewTotals(rows);
  assert.deepEqual([t.lots, t.spaces, t.needWork], [3, 17, 2]);
  assert.deepEqual(t.bySource, { photo: 1, estimated: 1, camera: 1 });
});

test("busy times: arrivals by hour in local time, busiest per lot", async () => {
  const { busyTimes } = await import("../../src/lib/staffOverview.js");
  const H = 3600_000;
  // 2026-03-02 (a Monday) 14:00 UTC = 9am in New York (UTC-5).
  const mon14 = Date.UTC(2026, 2, 2, 14) / H;
  const now = (mon14 + 24 * 6 + 5) * H; // 6 days later (7 days of data)
  const b = busyTimes({ "feed-a": { [mon14]: 5, [mon14 + 24]: 2, [mon14 + 1]: 1 }, "feed-b": {} }, now, -300);
  assert.equal(b.total, 8);
  assert.equal(b.days, 7);
  assert.equal(b.byHour[9], 7 / 7);
  assert.equal(b.byHour[10], 1 / 7);
  assert.equal(b.perLot["feed-a"].busiest, "Mon 9am–10am");
  assert.equal(b.perLot["feed-b"].busiest, null);
});
