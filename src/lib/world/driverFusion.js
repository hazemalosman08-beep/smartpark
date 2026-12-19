import { dist, angleOf, projectOnSegment, pointInPolygon } from "../vision/geometry.js";
import { matchAisle, matchedFix, validFix } from "./mapMatching.js";

const blend = (p, q, w) => ({ x: p.x + w * (q.x - p.x), y: p.y + w * (q.y - p.y) });
const finite = (p) => Number.isFinite(p?.x) && Number.isFinite(p?.y);
const mean = (points) => points.reduce((p, q, i) => blend(p, q, 1 / (i + 1)), { x: 0, y: 0 });

// Absolute yaw about gravity works with both portrait and flat mounts, even
// when the device reverses the gravity sign. It cannot tell left from right.
export function turnRate(event) {
  const r = event.rotationRate,
    g = event.accelerationIncludingGravity;
  if (![r?.alpha, r?.beta, r?.gamma, g?.x, g?.y, g?.z].every(Number.isFinite)) return null;
  const norm = Math.hypot(g.x, g.y, g.z);
  if (norm < 7 || norm > 13) return null;
  const rate = Math.abs(r.beta * g.x + r.gamma * g.y + r.alpha * g.z) / norm;
  return rate > 130 ? null : rate;
}

// Never drive a prediction into a parking space. Route ends in front + centre.
// A turn needs evidence from a mounted phone. Re-anchor on observations only.
export function coast(anchor, route, now, unit, yaw) {
  const age = (now - anchor.timestamp) / 1000;
  if (
    !(age > 0 && age <= 3 && anchor.speed > 0.6 && anchor.speed < 9) ||
    !Number.isFinite(anchor.course) ||
    route.length < 4
  )
    return null;
  let left = Math.min(9, age * anchor.speed) / unit;
  let start,
    closest = 2 / unit;
  for (let i = 1; i < route.length - 2; i++) {
    const hit = projectOnSegment(anchor.point, route[i - 1], route[i]);
    if (hit.distance < closest) {
      start = { ...hit, i };
      closest = hit.distance;
    }
  }
  if (!start) return null;
  let p = start.point,
    heading = anchor.course;
  for (let i = start.i; i < route.length - 2; i++) {
    const q = route[i],
      length = dist(p, q);
    if (length < 1e-5) continue;
    const angle = angleOf(p, q);
    const turn = (Math.acos(Math.cos(angle - heading)) * 180) / Math.PI;
    if (turn > 120 || (turn > 35 && yaw < turn * 0.45)) break;
    yaw = Math.max(0, yaw - turn);
    heading = angle;
    if (left <= length) return { point: blend(p, q, left / length), heading };
    left -= length;
    p = q;
  }
  return null;
}

// One instance for each opt-in trip. The recommended bay is deliberately absent
// from the association and parking logic. All coordinates are in the lot plan.
export function createDriverFusion(lot, project) {
  const unit = lot.metersPerUnit || 1;
  const metres = (p, q) => dist(p, q) * unit;
  const stalls = new Map(lot.stalls.map((s) => [s.id, s]));
  let phone = [],
    gps,
    visual,
    pair,
    lastFrame = -Infinity,
    turned = [],
    motionTime;
  let lastMotion = -Infinity,
    lastFix = -Infinity,
    stoppedAt,
    parked;
  const tracks = new Map(),
    bays = new Map();
  // Recent, aligned moving observations estimate slow phone drift. Do not
  // learn from the final bay or feed corrected fixes back into the estimate.
  let offsets = [];
  function correct(p, at) {
    const recent = offsets.filter((v) => at - v.at < 22000);
    if (recent.length < 2) return p;
    const delta = mean(recent),
      w = Math.min(0.85, recent.length * 0.22);
    return { x: p.x - delta.x * w, y: p.y - delta.y * w };
  }
  function motion(rate, at) {
    if (!Number.isFinite(rate) || rate < 0 || rate > 130 || at <= motionTime) return;
    const dt = (at - motionTime) / 1000;
    motionTime = at;
    if (dt > 0 && dt <= 0.35 && rate > 5) turned.push({ at, degrees: rate * dt });
    turned = turned.filter((t) => at - t.at <= 3200);
  }
  function gpsFix(fix, now) {
    if (!fix || fix.timestamp <= lastFix) return false;
    if (!validFix(fix, 12, now) || now - fix.timestamp > 3000) {
      gps = null;
      stoppedAt = null;
      return false;
    }
    const { coords: c, timestamp } = fix;
    const point = project([c.longitude, c.latitude]);
    if (!finite(point)) return false;
    lastFix = timestamp;
    const speed = Number.isFinite(c.speed) && c.speed >= 0 ? c.speed : null;
    if (speed > 1.2) lastMotion = timestamp;
    if (speed === null || speed >= 0.65 || timestamp - (phone.at(-1)?.timestamp ?? 0) > 3000) {
      stoppedAt = null;
    }
    if (speed !== null && speed < 0.65) stoppedAt ??= timestamp;
    phone = phone.filter((f) => timestamp - f.timestamp <= 10000).slice(-59);
    phone.push({ point, timestamp, speed, accuracy: c.accuracy });
    const hit = matchedFix(fix, (ll) => correct(project(ll), timestamp), lot, gps, now);
    if (!hit) {
      gps = null;
      return false;
    }
    const course = Number.isFinite(c.heading) && speed > 1.2 ? hit.heading : null;
    gps = {
      ...hit,
      speed,
      course,
      source: offsets.length >= 2 && timestamp - offsets.at(-2).at < 22000 ? "fused" : "gps",
    };
    return true;
  }

  function associate(cars, at) {
    const ref = phone.reduce((a, b) => (!a || Math.abs(b.timestamp - at) < Math.abs(a.timestamp - at) ? b : a), null);
    const sync = ref && Math.abs(ref.timestamp - at) <= 800;
    const expected = sync && correct(ref.point, at);
    for (const [key, t] of tracks) if (at - t.at > 6500) tracks.delete(key);
    if (pair && !tracks.has(pair)) {
      pair = null;
      visual = null;
    }
    const ranks = [];
    for (const car of cars) {
      if (!car.key || !finite(car.point)) continue;
      const old = tracks.get(car.key);
      const dt = (at - old?.at) / 1000;
      const jump = old && metres(old.point, car.point) > 3 + 9 * dt;
      const d = sync ? metres(expected, car.point) : Infinity;
      const close = sync && d <= Math.min(7, ref.accuracy + 1.5);
      if (jump || (sync && !close)) {
        if (pair === car.key) {
          pair = null;
          visual = null;
        }
        tracks.delete(car.key);
        continue;
      }
      if (!close && pair !== car.key) continue;
      const t = {
        ...car,
        at,
        first: old?.first || car.point,
        start: old?.start ?? at,
        error: old ? old.error * 0.55 + d * 0.45 : d,
        previous: old?.point,
        count: (old?.count || 0) + 1,
        startPhone: old?.startPhone || expected,
      };
      if (!sync) t.error = old.error;
      tracks.set(car.key, t);
      if (close) ranks.push(t);
    }
    ranks.sort((a, b) => a.error - b.error);
    const best = ranks[0];
    if (
      !pair &&
      best &&
      !best.parked &&
      at - best.start >= 1400 &&
      metres(best.point, best.first) >= 3 &&
      at - lastMotion < 3200 &&
      best.error < 3.8 &&
      !(ranks[1]?.error - best.error < 2.5)
    ) {
      const expectedMove = {
        x: best.first.x + expected.x - best.startPhone.x,
        y: best.first.y + expected.y - best.startPhone.y,
      };
      const reliable = ref.accuracy <= 8 || (best.count >= 3 && best.error < 3 && ranks.length === 1);
      if (reliable && metres(expectedMove, best.point) < 4) pair = best.key;
    }
    const car = tracks.get(pair);
    if (!car || car.at !== at) return null;
    if (car.parked) {
      visual = null;
      return car;
    }
    if (sync && ref.speed > 1.5 && car.error < 3.5 && car.count >= 2 && Math.abs(ref.timestamp - at) < 350) {
      offsets = offsets.filter((o) => at - o.at < 22000).slice(-7);
      offsets.push({ at, x: ref.point.x - car.point.x, y: ref.point.y - car.point.y });
    }
    const course =
      car.previous && metres(car.previous, car.point) > 1 ? angleOf(car.previous, car.point) : gps?.course;
    const hit = matchAisle(lot, car.point, { accuracy: 2, heading: course, timestamp: at });
    if (hit) visual = { ...hit, course, speed: ref?.speed, source: "camera", track: pair };
    return car;
  }

  function frame({ at, spaces, cars = [] }, now) {
    if (!Number.isFinite(at) || at <= lastFrame || at > now + 500 || now - at > 4500) return;
    lastFrame = at;
    const car = associate(cars, at);
    // Independently require a stable occupied reading at the matched vehicle.
    const inside = car?.parked ? lot.stalls.filter((s) => pointInPolygon(car.point, s.poly)) : [];
    const spot = inside.length === 1 ? inside[0].id : null;
    const observed = new Map(spaces);
    for (const [id, b] of bays)
      if (observed.get(id) !== "o" && observed.get(id) !== "f" && at - b.at > 32000) bays.delete(id);
    for (const [id, status] of observed) {
      if (!stalls.has(id) || !["o", "f"].includes(status)) continue;
      const b = bays.get(id);
      const recent = at - b?.at <= 32000;
      const run = recent && b.status === status ? b.run + 1 : 1;
      const changedAt = status === "o" && recent ? (b.status === "f" ? (b.run >= 2 ? at : null) : b.changedAt) : null;
      bays.set(id, { status, at, changedAt, run });
    }
    if (spot && observed.get(spot) === "o") {
      const again = parked?.key === pair && parked.id === spot && at - parked.at <= 5500;
      parked = { id: spot, key: pair, at, start: again ? parked.start : at };
    } else if (car || at - parked?.at > 5500) parked = null;
  }

  function parking(now) {
    const last = phone.at(-1);
    if (
      !last ||
      now - last.timestamp > 2500 ||
      now - lastFrame > 4500 ||
      stoppedAt == null ||
      now - stoppedAt < 3500 ||
      stoppedAt - lastMotion > 12000
    )
      return null;
    const stopped = phone.filter((f) => f.timestamp >= stoppedAt && now - f.timestamp <= 7500);
    if (stopped.length < 3 || last.timestamp - stoppedAt < 3000) return null;
    const raw = mean(stopped.map((f) => f.point));
    const center = correct(raw, last.timestamp);
    if (stopped.some((f) => metres(f.point, raw) > 5)) return null;
    if (
      parked &&
      parked.key === pair &&
      parked.at === lastFrame &&
      parked.at - parked.start >= 1500 &&
      metres(stalls.get(parked.id).centroid, center) <= Math.min(6, last.accuracy + 2)
    ) {
      return { stall: stalls.get(parked.id), evidence: "track", key: parked.key };
    }
    // A fresh free-to-occupied change can suggest a space on ordinary feeds.
    // Require two observations and reject ambiguous changes beside the phone.
    if (last.accuracy > 8 || now - stoppedAt < 5500) return null;
    const nearby = [];
    for (const [id, b] of bays) {
      if (
        b.status !== "o" ||
        lastFrame - b.at > 5000 ||
        b.changedAt == null ||
        b.changedAt < stoppedAt - 2400 ||
        b.changedAt > stoppedAt + 25000 ||
        b.at - b.changedAt < 1500
      )
        continue;
      const stall = stalls.get(id),
        d = metres(stall.centroid, center);
      if (d <= 10) nearby.push({ stall, d });
    }
    nearby.sort((a, b) => a.d - b.d);
    if (nearby.length && bays.get(nearby[0].stall.id).at !== lastFrame) return null;
    if (!nearby.length || nearby[0].d > Math.min(3.5, last.accuracy + 1) || nearby[1]?.d - nearby[0].d < 1.8)
      return null;
    return { stall: nearby[0].stall, evidence: "change" };
  }

  function read(now, route = []) {
    const age = now - lastFix;
    let match = age <= 3000 ? gps : null;
    if (
      visual &&
      now - visual.timestamp <= 3000 &&
      age <= 4500 &&
      (!match ||
        visual.timestamp >= match.timestamp - 500 ||
        (match.speed < 0.65 && metres(match.point, visual.point) < 5))
    )
      match = visual;
    if (match && now - match.timestamp > 650) {
      const yaw = turned.filter((m) => m.at >= match.timestamp && m.at <= now).reduce((s, m) => s + m.degrees, 0);
      const predict = coast(match, route, now, unit, yaw);
      if (predict) {
        const hit = matchAisle(lot, predict.point, { heading: predict.heading, accuracy: 1, timestamp: now });
        if (hit && metres(hit.point, predict.point) < 1) match = { ...hit, source: "prediction", track: match.track };
      }
    }
    const candidate = parking(now);
    return { match, candidate, associated: pair && now - tracks.get(pair)?.at <= 3000 ? pair : null };
  }
  return { gpsFix, motion, frame, read };
}
