import test from "node:test";
import assert from "node:assert/strict";
import { colorBin, fingerprintFromPixels, similarity } from "../../src/lib/hybrid/appearance.js";
import { createTagRegistry } from "../../src/lib/hybrid/tags.js";
import { createOccupancyEngine } from "../../src/lib/hybrid/occupancyEngine.js";
import { carPixels, createPtzScheduler, moveTime, planViews } from "../../src/lib/hybrid/ptzScheduler.js";
import { classify, createParkDetector, spaceLikelihoods } from "../../src/lib/hybrid/phoneParking.js";
import { chooseSpace, createTrip } from "../../src/lib/hybrid/navigator.js";

const seeded = (seed = 1) => { let s = seed; return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296); };
const fp = (bin, size = [4.7, 1.85, 1.45]) => { const c = new Array(16).fill(0); c[bin] = 1; return { color: c, size, shape: null }; };
const row = (n, y = 0, zone = "A") => Array.from({ length: n }, (_, i) => ({ id: `${zone}${i + 1}`, x: i * 2.7, y, zone }));

test("appearance: colour bins and fingerprints from pixels", () => {
  assert.equal(colorBin(250, 250, 250), 15); // white
  assert.equal(colorBin(10, 10, 10), 12); // black
  assert.equal(colorBin(200, 20, 20), 0); // red
  const img = { width: 10, height: 10, data: new Uint8ClampedArray(400).fill(0) };
  for (let i = 0; i < 100; i += 1) { img.data[i * 4] = 200; img.data[i * 4 + 1] = 20; img.data[i * 4 + 2] = 20; img.data[i * 4 + 3] = 255; }
  const f = fingerprintFromPixels(img, { x: 0, y: 0, w: 10, h: 10 }, { step: 1 });
  assert.ok(f.color[0] > 0.99);
  assert.ok(similarity(fp(15), fp(15)) > 0.99);
  assert.ok(similarity(fp(15), fp(12)) < 0.01);
  assert.ok(similarity(fp(15), fp(15, [5.6, 2.05, 1.95])) < similarity(fp(15), fp(15, [4.8, 1.9, 1.5])));
});

test("tags: a sure exit deletes the tag; a lookalike exit is not guessed", () => {
  const reg = createTagRegistry({ rand: seeded(3) });
  const red = reg.enter({ at: 0, fingerprint: fp(0) });
  const w1 = reg.enter({ at: 5, fingerprint: fp(15) });
  reg.enter({ at: 6, fingerprint: fp(15) }); // identical-looking white car
  assert.match(red.id, /^T-[A-Z0-9]{5}$/);
  const out = reg.exit({ at: 100, fingerprint: fp(0) });
  assert.equal(out.sure, true);
  assert.equal(out.tag.id, red.id);
  assert.equal(out.tag.fingerprint, null);
  assert.equal(reg.get(red.id), null);
  const amb = reg.exit({ at: 120, fingerprint: fp(15) });
  assert.equal(amb.sure, false); // two white cars: no release on a coin toss
  assert.equal(amb.candidates.length, 2);
  assert.ok(reg.get(w1.id));
  assert.equal(reg.unmatchedExits().length, 1);
});

test("tags: PTZ links a parked car to its tag and notices a space change", () => {
  const reg = createTagRegistry({ rand: seeded(4) });
  const blue = reg.enter({ at: 0, fingerprint: fp(8) });
  reg.enter({ at: 1, fingerprint: fp(0) });
  const a = reg.observeParked({ at: 60, spaceId: "A1", fingerprint: fp(8) });
  assert.equal(a.tag.id, blue.id);
  assert.equal(reg.get(blue.id).confirmedSpace, "A1");
  const b = reg.observeParked({ at: 600, spaceId: "B7", fingerprint: fp(8) });
  assert.equal(b.tag.id, blue.id);
  assert.equal(b.moved, "A1");
});

test("engine: a never-seen space is never available; a camera look verifies it", () => {
  const e = createOccupancyEngine({ spaces: row(4), prior: 0.1 });
  assert.equal(e.stateOf("A1", 0), "unknown"); // p=0.1 but nobody has looked
  e.observe({ spaceId: "A1", occupied: false, at: 10, source: "ptz" });
  e.observe({ spaceId: "A1", occupied: false, at: 11, source: "ptz" });
  assert.equal(e.stateOf("A1", 12), "verified-available");
  // fades: verified -> likely -> unknown
  assert.equal(e.stateOf("A1", 400), "likely-available");
  assert.equal(e.stateOf("A1", 5000), "unknown");
});

test("engine: decay goes toward the lot's fill, conflicts ask for a look", () => {
  const e = createOccupancyEngine({ spaces: row(10), prior: 0.5, meanStaySec: 3600 });
  for (let i = 0; i < 30; i += 1) e.gateEntry({ at: i * 10 }); // busy: cars arriving
  e.observe({ spaceId: "A1", occupied: false, at: 300, source: "ptz" });
  const p1 = e.pNow("A1", 301), p2 = e.pNow("A1", 2000);
  assert.ok(p2 > p1, "a free space seen long ago is more likely taken by now");
  e.observe({ spaceId: "A2", occupied: true, at: 300, source: "ptz" });
  e.observe({ spaceId: "A2", occupied: true, at: 301, source: "ptz" });
  e.observe({ spaceId: "A2", occupied: false, at: 320, source: "driver" });
  assert.ok(e.events().some((x) => x.type === "conflict" && x.spaceId === "A2"));
  assert.ok(e.verifyRequests().has("A2"));
});

test("engine: a sure exit match requests verification and withholds the space", () => {
  const tags = createTagRegistry({ rand: seeded(5) });
  const e = createOccupancyEngine({ spaces: row(3), prior: 0.5, tags });
  const t = e.gateEntry({ at: 0, fingerprint: fp(4) });
  e.cameraReading({ spaceId: "A2", occupied: true, at: 100, fingerprint: fp(4) });
  e.cameraReading({ spaceId: "A2", occupied: true, at: 101, fingerprint: fp(4) });
  assert.equal(tags.get(t.id).confirmedSpace, "A2");
  e.gateExit({ at: 500, fingerprint: fp(4) });
  assert.equal(tags.get(t.id), null);
  assert.ok(e.pNow("A2", 500) < 0.5);
  assert.equal(e.stateOf("A2", 500), "unknown");
  assert.equal(e.space("A2", 500).locked, true);
  assert.ok(e.verifyRequests().has("A2"));
});

test("engine: count reconciliation asks for looks when gates and map disagree", () => {
  const e = createOccupancyEngine({ spaces: row(40), prior: 0.5 });
  for (const s of row(40)) e.observe({ spaceId: s.id, occupied: false, at: 0, source: "ptz" });
  e.setInside(0);
  for (let i = 0; i < 25; i += 1) e.gateEntry({ at: 10 + i });
  const r = e.reconcile(40);
  assert.equal(r.acted, true);
  assert.ok(e.verifyRequests().size > 0);
  assert.ok(e.events().some((x) => x.type === "reconcile"));
});

test("ptz: views at higher zoom for far spaces; move time adds settle and processing", () => {
  const cam = { id: "c1", x: 0, y: 0, h: 20 };
  const near = carPixels({ ...cam, res: { w: 3840 }, hfov1: 60 }, 20, 1);
  const far = carPixels({ ...cam, res: { w: 3840 }, hfov1: 60 }, 200, 1);
  assert.ok(near > far * 5);
  const spaces = [...row(30, 30, "A"), ...row(30, 250, "B")];
  const views = planViews(cam, spaces);
  const zoomOf = (id) => Math.min(...views.filter((v) => v.spaces.some((s) => s.id === id)).map((v) => v.zoom));
  assert.ok(zoomOf("B10") > zoomOf("A10"));
  const t = moveTime(cam, { pan: 0, tilt: 30, zoom: 1 }, { pan: 90, tilt: 30, zoom: 1 });
  assert.ok(t.total > t.travel + 1);
});

test("ptz: a driver's space is looked at first; two cameras split the work", () => {
  const spaces = [...row(20, 30, "A"), ...row(20, 60, "B")];
  const e = createOccupancyEngine({ spaces, prior: 0.5 });
  for (const s of spaces) e.observe({ spaceId: s.id, occupied: true, at: 0, source: "ptz" });
  e.request(["B15"], "driver1", 500);
  const sch = createPtzScheduler({ cameras: [{ id: "c1", x: -10, y: 45, h: 20 }, { id: "c2", x: 60, y: 45, h: 20 }], spaces, engine: e });
  const plans = sch.tick(100);
  assert.equal(plans.length, 2);
  assert.ok(plans.some((p) => p.view.spaces.some((s) => s.id === "B15")));
  const ids = plans.map((p) => new Set(p.view.spaces.map((s) => s.id)));
  const overlap = [...ids[0]].filter((x) => ids[1].has(x)).length;
  assert.ok(overlap < Math.min(ids[0].size, ids[1].size), "the second camera looks elsewhere");
});

test("ptz: a space ignored too long climbs to the top", () => {
  const spaces = [...row(10, 30, "A"), ...row(10, 30, "Z").map((s) => ({ ...s, x: s.x + 150 }))];
  const e = createOccupancyEngine({ spaces, prior: 0.5 });
  for (const s of spaces) e.observe({ spaceId: s.id, occupied: true, at: s.zone === "Z" ? 0 : 3000, source: "ptz" });
  e.request(["A3"], "d", 4000);
  const sch = createPtzScheduler({ cameras: [{ id: "c1", x: 75, y: 10, h: 20 }], spaces, engine: e });
  const p = sch.tick(3000)[0];
  assert.ok(p.view.spaces.some((s) => s.id.startsWith("Z")), "50 min old Z spaces beat a requested A space");
});

test("phone: drive -> walk gives a parked event; walking back and driving away gives left", () => {
  const ev = [];
  const d = createParkDetector({ onEvent: (x) => ev.push(x) });
  let t = 0;
  for (let i = 0; i < 20; i += 1) d.push({ t: t++, x: i * 5, y: 0, acc: 5, speed: 5, heading: 0 });
  for (let i = 0; i < 10; i += 1) d.push({ t: t++, x: 100, y: 0, acc: 5, speed: 0 });
  for (let i = 0; i < 40; i += 1) d.push({ t: t++, x: 100, y: i * 1.3, acc: 5, speed: 1.3, motion: 1.5 });
  assert.equal(ev[0]?.type, "parked");
  assert.ok(Math.abs(ev[0].at.x - 100) < 1);
  for (let i = 0; i < 20; i += 1) d.push({ t: t++, x: 100 + i * 6, y: 0, acc: 5, speed: 6, bt: true });
  assert.equal(ev[1]?.type, "left");
  assert.equal(classify({ speed: 0.2 }), "still");
});

test("phone: GPS spreads over spaces, and taken spaces are unlikely", () => {
  const spaces = row(10).map((s) => ({ ...s, angle: Math.PI / 2 }));
  const L = spaceLikelihoods(spaces, { at: { x: 8.1, y: 0 }, acc: 5, heading: 90 }, (id) => (id === "A4" ? 0.99 : 0.1));
  assert.ok(L.length > 3, "never a single space from GPS alone");
  assert.ok(L[0].prob < 0.5);
  assert.notEqual(L[0].spaceId, "A4");
});

test("navigator: verified space chosen and held; others skip it; zone guidance when nothing is confirmed", () => {
  const spaces = row(10);
  const e = createOccupancyEngine({ spaces, prior: 0.5 });
  for (const s of spaces) e.observe({ spaceId: s.id, occupied: s.id !== "A5" && s.id !== "A9", at: 0, source: "ptz" });
  for (const s of spaces) e.observe({ spaceId: s.id, occupied: s.id !== "A5" && s.id !== "A9", at: 1, source: "ptz" });
  const opts = { from: { x: 0, y: 0 }, destination: { x: 0, y: 5 } };
  const trip = createTrip(e, spaces, { ...opts, by: "u1" });
  const r = trip.start(2);
  assert.equal(r.kind, "space");
  assert.equal(r.space.id, "A5");
  const other = chooseSpace(e, spaces, { ...opts, now: 3, by: "u2" });
  assert.equal(other.space.id, "A9");
  // somebody else parks in A5: reroute
  e.observe({ spaceId: "A5", occupied: true, at: 5, source: "ptz" });
  const s2 = trip.step(6);
  assert.equal(s2.rerouted, true);
  assert.equal(s2.space.id, "A9");
  // nothing seen for a long time: no single space is promised
  const z = chooseSpace(e, spaces, { ...opts, now: 20000, by: "u3" });
  assert.notEqual(z.kind, "space");
});

test("live fusion: a fresh camera 'free' is good enough; an old one fades to unknown", async () => {
  const { createLiveFusion } = await import("../../src/lib/hybrid/liveFusion.js");
  const f = createLiveFusion();
  const spaces = [{ id: "s1", label: "A1" }, { id: "s2", label: "A2" }, { id: "s3", label: "B1" }];
  const t0 = 1_700_000_000_000;
  const r = f.update("feed-x", spaces, { reading: { at: t0, spaces: [["s1", "f"], ["s2", "o"], ["s3", "u"]] }, checkins: {}, now: t0 + 2000 });
  assert.equal(r.get("s1").state, "verified-available");
  assert.equal(r.get("s2").state, "verified-occupied");
  assert.equal(r.get("s3").state, "unknown");
  assert.equal(f.goodEnough("feed-x", "s1", 20, t0 + 2000), true);
  assert.equal(f.goodEnough("feed-x", "s3", 20, t0 + 2000), false);
  const later = f.update("feed-x", spaces, { checkins: { s1: { at: t0 + 60_000 } }, now: t0 + 61_000 });
  assert.notEqual(later.get("s1").state, "verified-available"); // a driver checked in there
  const old = f.update("feed-x", spaces, { now: t0 + 3 * 3600_000 });
  assert.equal(old.get("s2").state === "unknown" || old.get("s2").state === "likely-occupied", true);
});

// ---- active tracking ----
import { createVehicleTracker } from "../../src/lib/hybrid/vehicleTracker.js";

function trackSetup(mode = "multi") {
  const spaces = row(10, 20);
  const tags = createTagRegistry({ rand: seeded(5) });
  const engine = createOccupancyEngine({ spaces, prior: 0.5, tags });
  const sched = createPtzScheduler({ cameras: [{ id: "P1", x: 12, y: 0, h: 15, minCarPx: 30 }], spaces, engine, visibility: () => 0.9 });
  const tr = createVehicleTracker({ cams: sched.cams, spaces, engine, visibility: () => 0.9, rand: seeded(9), options: { mode } });
  return { spaces, tags, engine, sched, tr };
}

test("tracking: a car followed from the gate is tied to its space, then the camera is released", () => {
  const { spaces, engine, sched, tr } = trackSetup();
  const tag = engine.gateEntry({ at: 0, fingerprint: fp(0) });
  tr.arrival({ tagId: tag.id, at: 0, pos: { x: 0, y: 0 } });
  // drives to space A4 (x 8.1, y 20) in 10 s, then stays
  const path = (t) => (t <= 10 ? { x: 8.1 * (t / 10), y: 20 * (t / 10) } : { x: 8.1, y: 20 });
  let confirm = null;
  for (let t = 1; t <= 40 && !confirm; t += 1) for (const a of tr.step(t, () => ({ seen: true, pos: path(t) }))) if (a.type === "confirm") confirm = { a, t };
  assert.ok(confirm, "a confirming look is asked for");
  assert.equal(spaces[confirm.a.spaceIndex].id, "A4");
  const r = tr.confirmResult(confirm.a.task, confirm.a.spaceIndex, fp(0), confirm.t + 3);
  assert.ok(r.ok);
  assert.equal(engine.raw("A4").tagId, tag.id);
  assert.equal(engine.tags.get(tag.id).confirmedSpace, "A4");
  assert.equal(tr.tasks.size, 0);
  tr.step(confirm.t + 10, () => ({ seen: false }));
  assert.equal(sched.cams[0].tracking, false, "camera goes back to verification");
});

test("tracking: a lost car is queued, its likely spaces predicted, and found by a later look", () => {
  const { spaces, engine, tr } = trackSetup("lock");
  for (const s of spaces) engine.observe({ spaceId: s.id, occupied: s.id !== "A8" && s.id !== "A9", at: 0, source: "ptz" });
  const tag = engine.gateEntry({ at: 1, fingerprint: fp(4) });
  tr.arrival({ tagId: tag.id, at: 1, pos: { x: 0, y: 0 } });
  for (let t = 2; t <= 5; t += 1) tr.step(t, () => ({ seen: true, pos: { x: 3 * (t - 1), y: 2 * (t - 1) } }));
  for (let t = 6; t <= 14; t += 1) tr.step(t, () => ({ seen: false }));
  const task = tr.tasks.get(tag.id);
  assert.equal(task.state, "lost");
  const pred = tr.predict(task, 14).slice(0, 2).map((o) => spaces[o.i].id).sort();
  assert.deepEqual(pred, ["A8", "A9"], "the free spaces ahead are the likely ones");
  assert.ok(tr.extraWeights(14).size > 0, "the scheduler is asked to look there");
  // a regular look links the car in A9 to the tag: the task is closed as reacquired
  engine.cameraReading({ spaceId: "A9", occupied: true, at: 30, source: "ptz", fingerprint: fp(4) });
  tr.step(31, () => ({ seen: false }));
  assert.equal(tr.tasks.size, 0);
  assert.equal(tr.stats.reacquired, 1);
});

test("tracking: a confirming look that matches another followed car fixes the swapped identities", () => {
  const { engine, tr } = trackSetup();
  const a = engine.gateEntry({ at: 0, fingerprint: fp(0) }), b = engine.gateEntry({ at: 0, fingerprint: fp(8) });
  const ta = tr.arrival({ tagId: a.id, at: 0, pos: { x: 5, y: 10 } }), tb = tr.arrival({ tagId: b.id, at: 0, pos: { x: 6, y: 10 } });
  tr.step(1, (cam, t) => ({ seen: true, pos: t === ta ? { x: 5, y: 10 } : { x: 6, y: 10 } }));
  // the car followed as `a` is really b (blue): the look at its space sees blue
  const r = tr.confirmResult(ta, 3, fp(8), 2);
  assert.ok(r.ok && r.recovered);
  assert.equal(engine.raw("A4").tagId, b.id);
  assert.equal(tr.tasks.get(a.id), tb, "the other task now follows a's car");
});

test("ptz scheduler: periodic tour visits every view in turn; mixed alternates", () => {
  const spaces = row(30, 20);
  const engine = createOccupancyEngine({ spaces, prior: 0.5 });
  for (const policy of ["periodic", "mixed"]) {
    const s = createPtzScheduler({ cameras: [{ id: "P1", x: 40, y: 0, h: 15, minCarPx: 60 }], spaces, engine, visibility: () => 1, policy });
    const views = s.cams[0].views.length;
    assert.ok(views > 1);
    const seen = new Set();
    for (let t = 0; t < 400; t += 1) for (const p of s.tick(t)) seen.add(s.cams[0].views.indexOf(p.view));
    assert.equal(seen.size, views, `${policy}: every view gets looked at`);
  }
});
