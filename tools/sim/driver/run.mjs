// Reproducible synthetic replay. No network, sensors or account required.
import { readFileSync, writeFileSync } from "node:fs";
import { createDriverFusion, turnRate } from "../../../src/lib/world/driverFusion.js";
import { matchedFix } from "../../../src/lib/world/mapMatching.js";
import { dist, projectOnSegment } from "../../../src/lib/vision/geometry.js";

const zones = JSON.parse(readFileSync(new URL("./orchard.json", import.meta.url)));
const baseSeed = Number(process.argv[2] || 47199);
const pi = Math.PI,
  rad = pi / 180,
  origin = 1700000000000;
const pt = (x, y) => ({ x, y });
const project = ([lon, lat]) => pt(lon * 111320, -lat * 110540);
const modes = process.argv.includes("--hold") ? ["Hold"] : ["PTZ", "Busy", "Degraded", "Continuous"];
function randomStream(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return (seed + 0.5) / 4294967296;
  };
}

// Work in the earlier campus study's local metres. Approximate a stall's
// facing side from parallel neighbours. Entry legs are synthetic, not a
// surveyed routing graph. All ten areas contribute every mapped centre.
function layout(z, index, random) {
  const [x, y, a, area] = z.positions[index],
    c = Math.cos(a),
    s = Math.sin(a);
  const local = (l, d) => pt(x + l * s + d * c, y - l * c + d * s);
  const peers = z.positions.flatMap(([u, v, b, g], i) => {
    if (g !== area || Math.abs(Math.cos(b - a)) < 0.965) return [];
    const l = (u - x) * s - (v - y) * c,
      d = (u - x) * c + (v - y) * s;
    return [
      {
        i,
        l,
        d,
        centroid: pt(u, v),
        id: String(i),
        poly: [
          [-1.29, -2.55],
          [1.29, -2.55],
          [1.29, 2.55],
          [-1.29, 2.55],
        ].map(([w, h]) => local(l + w, d + h)),
      },
    ];
  });
  const row = peers.filter((b) => Math.abs(b.d) < 1.2);
  const near = peers
    .filter((b) => Math.abs(b.l) < 4 && Math.abs(b.d) > 3)
    .sort((u, v) => Math.abs(u.d) - Math.abs(v.d))[0];
  const side = near ? Math.sign(near.d) * (Math.abs(near.d) < 9 ? -1 : 1) : 1;
  const aisle = side * 6.15;
  const first = Math.min(...row.map((b) => b.l)) - 6,
    last = Math.max(...row.map((b) => b.l)) + 6;
  const forward = random() < 0.5,
    start = forward ? first : last,
    end = forward ? last : first;
  const turn = local(start, aisle),
    approach = local(start, aisle + side * 28);
  const lot = {
    metersPerUnit: 1,
    stalls: peers.filter((b) => Math.abs(b.l) < 22 && Math.abs(b.d) < 19),
    lanes: [
      { id: "entry", points: [approach, local(start, aisle - side * 10)] },
      { id: "aisle", points: [turn, local(end, aisle)] },
      { id: "parallel", points: [local(start, aisle + side * 17), local(end, aisle + side * 17)] },
    ],
  };
  const neighbours = lot.stalls
    .filter((b) => b.i !== index)
    .sort((u, v) => dist(u.centroid, pt(x, y)) - dist(v.centroid, pt(x, y)));
  const choice = row.filter((b) => b.i !== index && Math.abs(b.l) < 12);
  const rec = choice.length && random() < 0.25 ? choice[Math.floor(random() * choice.length)].l : 0;
  return {
    name: z.areas[area],
    lot,
    local,
    start,
    aisle,
    rec,
    side,
    neighbours,
    route: [approach, turn, local(rec, aisle), local(rec, side * 2.55), local(rec, 0)],
  };
}

// Approximate 16:9 frustum and 48-pixel size gate. Two seconds per
// preset. Dwell through three more snapshots on motion or occupancy change.
function inView(head, p) {
  const [bearing, tilt, fov] = head.views[head.view];
  const a = (bearing - 90) * rad,
    b = tilt * rad,
    x = p.x - head.x,
    y = p.y - head.y,
    d = head.z - 1.2;
  const u = x * Math.cos(a) + y * Math.sin(a),
    v = y * Math.cos(a) - x * Math.sin(a);
  const depth = u * Math.cos(b) + d * Math.sin(b),
    h = d * Math.cos(b) - u * Math.sin(b);
  const scale = Math.tan((fov * rad) / 2);
  return (
    depth > 0 &&
    Math.abs(v) + 1 < depth * scale &&
    Math.abs(h) + 0.75 < (depth * scale * 9) / 16 &&
    (1.75 * 1920) / scale / Math.hypot(x, y, d) >= 48
  );
}
function trip(z, index, mode, seed) {
  const rng = randomStream(seed);
  const normal = () => Math.sqrt(-2 * Math.log(rng())) * Math.cos(2 * pi * rng());
  const noisy = (p, sd) => pt(p.x + sd * normal(), p.y + sd * normal());
  const bad = mode === "Degraded",
    busy = mode === "Busy",
    continuous = mode === "Continuous";
  const { name, lot, local, start, aisle, rec, side, neighbours, route } = layout(z, index, rng);
  const heads = Object.values(z.heads).map((h) => ({ ...h, view: Math.floor(rng() * h.views.length), wait: 0 }));
  if (bad) heads.splice(Math.floor(rng() * heads.length), 1);
  const gpsBias = noisy(pt(0, 0), bad ? 3.6 : busy ? 2.35 : 1.45),
    speed = 2.3 + 1.95 * rng();
  const pause = rng() < (busy ? 0.55 : 0.24) ? 6 : 0,
    corner = 28 / speed + pause,
    turnIn = corner + Math.abs(start) / speed,
    finish = turnIn + 5;
  const conflict = rng() < (bad || busy ? 0.72 : 0.34);
  const extra = neighbours[Math.floor(rng() * Math.min(4, neighbours.length))];
  const otherStop = finish - 5 + rng() * 11;
  const previous = new Map(),
    links = new Map(),
    truth = new Map();
  let serial = 0;
  const states = lot.stalls.map((b) => ({ b, occupied: rng() < 0.82 }));
  const at = (t) => {
    const t1 = Math.max(0, t - (t < 3 ? 0 : Math.min(pause, t - 3)));
    if (t < corner) return local(start, aisle + side * (28 - Math.min(28, t1 * speed)));
    if (t < turnIn) return local(start * (1 - (t - corner) / (turnIn - corner)), aisle);
    return local(0, aisle * (1 - Math.min(1, (t - turnIn) / 5)));
  };
  const movingAt = (t) => dist(at(t + 0.05), at(t)) / 0.05;
  const userAt = (t) => (t < finish ? at(t) : local(0, 0));
  const rivalAt = (t) => {
    if (!conflict || !extra) return null;
    if (t < otherStop - 5) return at(Math.max(0, t - 2.2));
    const p = at(Math.max(0, otherStop - 7.2)),
      q = extra.centroid,
      u = Math.min(1, (t - otherStop + 5) / 5);
    return pt(p.x + (q.x - p.x) * u, p.y + (q.y - p.y) * u);
  };
  const variants = ["GPS", "Occupancy", "Paired", "All four"].map((label) => ({
    label,
    tracker: label === "GPS" ? null : createDriverFusion(lot, project),
    count: 0,
    same: 0,
    good: 0,
    errors: [],
    predicted: 0,
    wrongCar: false,
    linked: false,
    wrongFollow: false,
  }));
  let lastGps,
    lastGpsTime,
    baseline,
    fixMiss = false,
    frame = null;
  const offset = Math.floor(rng() * 4);
  const alwaysBlind = rng() < (bad ? 0.18 : 0.04);
  const speedMissing = rng() < (bad ? 0.1 : 0.025);
  for (let tick = 0; tick <= 2 * (finish + 30); tick++) {
    const t = tick / 2,
      now = origin + 500 * tick,
      here = userAt(t);
    // Mounted phone at 20 Hz. Turn measured about gravity with angular noise.
    for (let j = 0; j < 10; j++) {
      const seconds = t - (9 - j) * 0.05;
      const turn = [corner, turnIn].some((c) => Math.abs(c - seconds) < 1);
      const rate = turnRate({
        rotationRate: { alpha: 0, beta: 0, gamma: (turn ? 45 : 0) + normal() * (bad ? 6 : 1.5) },
        accelerationIncludingGravity: { x: 0, y: 9.81, z: 0 },
      });
      variants[3].tracker.motion(rate, now - (9 - j) * 50);
    }
    if (tick % 2 === 0) {
      fixMiss = rng() < (fixMiss ? (bad ? 0.54 : 0.23) : bad ? 0.17 : 0.045);
      if (!fixMiss) {
        const raw = noisy(pt(here.x + gpsBias.x, here.y + gpsBias.y), bad ? 2.65 : busy ? 1.85 : 1.15);
        const v = movingAt(t),
          next = at(t + 0.05);
        const fix = {
          timestamp: now,
          coords: {
            longitude: raw.x / 111320,
            latitude: -raw.y / 110540,
            accuracy: rng() < (bad ? 0.1 : 0.01) ? 21 : bad ? 11.5 : busy ? 7.9 : 5.5,
            speed: speedMissing ? null : Math.max(0, v + normal() * (bad ? 0.32 : 0.13)),
            heading:
              (Math.atan2(next.y - here.y, next.x - here.x) / rad + 90 + normal() * (bad ? 19 : 7) + 360) % 360,
          },
        };
        baseline = matchedFix(fix, project, lot, lastGps, now);
        if (baseline) {
          lastGps = baseline;
          lastGpsTime = now;
        }
        for (const v of variants) v.tracker?.gpsFix(fix, now);
      }
    }
    if (now - lastGpsTime > 10000) baseline = null;

    if ((tick + offset) % 4 === 0) {
      const drivers = [
        { p: here, id: "a", stop: finish },
        { p: rivalAt(t), id: "b", stop: otherStop },
      ].filter((d) => d.p);
      const spaces = [],
        cars = [],
        hold = new Set();
      function see(p, trigger) {
        if (continuous) return true;
        const visible = heads.filter((h) => inView(h, p));
        if (trigger) for (const h of visible) hold.add(h);
        return visible.length > 0;
      }
      for (const { b, occupied } of states) {
        const full = b.i === index ? t >= finish : conflict && b === extra ? t >= otherStop : occupied;
        const observed = rng() < (bad ? 0.035 : 0.006) ? !full : full;
        if (
          !see(b.centroid, previous.has(b.id) && previous.get(b.id) !== observed) ||
          (alwaysBlind && b.i === index) ||
          rng() < (bad ? 0.24 : busy ? 0.14 : 0.05)
        )
          continue;
        previous.set(b.id, observed);
        spaces.push([b.id, observed ? "o" : "f"]);
      }
      for (const { p, id, stop } of drivers) {
        // Separate synthetic inbound gate track. No identity handoff to PTZ.
        const gate = t < 5 && dist(p, route[0]) < 14;
        if (!gate && !see(p, t < stop)) continue;
        // Identity is local to a single view, and breaks on every handoff.
        const head = gate || continuous ? null : heads.find((h) => inView(h, p));
        const channel = gate ? "gate" : continuous ? "fixed" : heads.indexOf(head) + "-" + head.view;
        if ((alwaysBlind && !gate) || rng() < (bad ? 0.24 : busy ? 0.14 : 0.05)) continue;
        const old = links.get(id);
        if (!old || old.channel !== channel || t - old.t > 2.5 || rng() < (bad ? 0.12 : busy ? 0.08 : 0.02)) {
          if (t >= stop) continue;
          links.set(id, { key: "k" + ++serial, channel, t });
        }
        const link = links.get(id);
        link.t = t;
        truth.set(link.key, id);
        cars.push({ key: link.key, point: noisy(p, bad ? 0.87 : busy ? 0.61 : 0.37), parked: t >= stop + 2 });
      }
      for (const h of heads) {
        // Sensitivity check only. Doubling dwell can lose coverage elsewhere.
        if (h.wait === 0 && hold.has(h)) h.wait = mode === "Hold" ? 6 : 3;
        else if (h.wait > 1) h.wait--;
        else {
          h.view = (h.view + 1) % h.views.length;
          h.wait = 0;
        }
      }
      frame = { at: now, spaces, cars };
    }
    // A staff snapshot reaches the phone 1–1.5 seconds later.
    if (frame && now - frame.at >= (bad ? 1500 : 1000)) {
      for (const v of variants) v.tracker?.frame(v.label === "Occupancy" ? { ...frame, cars: [] } : frame, now);
      frame = null;
    }
    for (const v of variants) {
      const { match, candidate, associated } = v.tracker?.read(now, route) || { match: baseline };
      if (associated) {
        v.linked = true;
        if (truth.get(associated) !== "a") v.wrongCar = true;
      }
      if (match?.track && truth.get(match.track) !== "a") v.wrongFollow = true;
      if (t < turnIn && movingAt(t) > 0.5) {
        v.count++;
        if (match) {
          const e = dist(here, match.point);
          v.errors.push(e);
          if (match.source === "prediction") v.predicted++;
          const lane = lot.lanes[t < corner ? 0 : 1];
          const onLane = projectOnSegment(match.point, ...lane.points).distance < 1.5;
          if (onLane) v.same++;
          if (onLane && e <= 5) v.good++;
        }
      }
      if (candidate && !v.offer) {
        v.offer = {
          correct: candidate.stall.id === String(index) && t >= finish,
          id: candidate.stall.id,
          evidence: candidate.evidence,
          delay: t - finish,
        };
      }
    }
  }
  return variants.map((v) => ({ ...v, tracker: undefined, name, index, mode, diverted: rec !== 0 }));
}
const pct = (a, b) => (b ? +((100 * a) / b).toFixed(2) : null);
const quant = (a, p) => (a.length ? +a.sort((x, y) => x - y)[Math.ceil(a.length * p) - 1].toFixed(2) : null);
function summarize(trips) {
  const n = trips.length,
    sum = (k) => trips.reduce((s, t) => s + t[k], 0),
    times = sum("count");
  const issued = trips.filter((t) => t.offer),
    right = issued.filter((t) => t.offer.correct);
  const errors = trips.flatMap((t) => t.errors),
    delay = right.map((t) => t.offer.delay);
  return {
    trips: n,
    movingSamples: times,
    coverage: pct(errors.length, times),
    aisle: pct(sum("same"), times),
    aisleAnd5m: pct(sum("good"), times),
    medianM: quant(errors, 0.5),
    p95M: quant(errors, 0.95),
    predicted: sum("predicted"),
    linked: sum("linked"),
    wrongAssociation: sum("wrongCar"),
    wrongFollow: sum("wrongFollow"),
    correct: right.length,
    wrong: issued.length - right.length,
    unresolved: n - issued.length,
    successful: right.filter((t) => t.good >= t.count * 0.9 && !t.wrongCar).length,
    endToEnd: pct(right.filter((t) => t.good >= t.count * 0.9 && !t.wrongCar).length, n),
    exact: pct(right.length, n),
    precision: pct(right.length, issued.length),
    direct: issued.filter((t) => t.offer.evidence === "track").length,
    directCorrect: right.filter((t) => t.offer.evidence === "track").length,
    medianDelayS: quant(delay, 0.5),
    p95DelayS: quant(delay, 0.95),
  };
}
const summary = { seed: baseSeed, results: [], byArea: [], diverted: [] };
const details = [];
for (const mode of modes) {
  const rows = zones.flatMap((z, zone) =>
    z.positions.flatMap((_, i) => trip(z, i, mode, baseSeed + zone * 200001 + i * 571)),
  );
  for (const label of ["GPS", "Occupancy", "Paired", "All four"]) {
    const trips = rows.filter((v) => v.label === label);
    summary.results.push({ mode, label, ...summarize(trips) });
    if (label !== "All four") continue;
    summary.diverted.push({ mode, ...summarize(trips.filter((v) => v.diverted)) });
    for (const name of zones.flatMap((z) => z.areas))
      summary.byArea.push({ mode, name, ...summarize(trips.filter((v) => v.name === name)) });
    for (const r of trips)
      details.push(
        [
          mode,
          r.name,
          r.index,
          r.diverted,
          r.count,
          r.same,
          r.good,
          r.linked,
          r.wrongCar,
          r.wrongFollow,
          r.offer?.id,
          r.offer?.correct,
          r.offer?.evidence,
          r.offer?.delay.toFixed(2),
        ].join(","),
      );
  }
}
console.table(
  summary.results.map(
    ({
      mode,
      label,
      aisle,
      aisleAnd5m,
      medianM,
      p95M,
      correct,
      wrong,
      unresolved,
      exact,
      precision,
      direct,
      wrongFollow,
    }) => ({
      mode,
      label,
      aisle,
      aisleAnd5m,
      medianM,
      p95M,
      correct,
      wrong,
      unresolved,
      exact,
      precision,
      direct,
      wrongFollow,
    }),
  ),
);
if (process.argv[3]) {
  writeFileSync(process.argv[3] + ".json", JSON.stringify(summary, null, 2) + "\n");
  writeFileSync(
    process.argv[3] + ".csv",
    "mode,area,zoneSpaceIndex,diverted,movingSamples,onAisle,onAisleWithin5m,linked,wrongAssociation,wrongFollow,suggestedZoneIndex,correct,evidence,secondsAfterParking\n" +
      details.join("\n") +
      "\n",
  );
}
