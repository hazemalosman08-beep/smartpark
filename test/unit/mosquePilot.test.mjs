import test from "node:test";
import assert from "node:assert/strict";
import { startSession, userKey } from "../../netlify/shared/staffAuth.mjs";
import { handle, STAFF_TTL, EXIT_TTL, VISIT_TTL, usualStatus } from "../../netlify/functions/mosque.mjs";
import {
  readBoard,
  checkedPosition,
  parkingWatch,
  sectionAt,
  toGeo,
  toLocal,
  zones,
} from "../../src/lib/mosquePilot.js";
import { parkHere, getParked, clearParked } from "../../src/lib/parkedCar.js";

const now = Date.parse("2026-03-20T17:05Z");
const week = 7 * 86400000;
const visit = "b".repeat(48);
function store() {
  const rows = new Map();
  return {
    rows,
    async get(k) {
      return structuredClone(rows.get(k));
    },
    async setJSON(k, v) {
      rows.set(k, structuredClone(v));
    },
    async delete(k) {
      rows.delete(k);
    },
    async list({ prefix }) {
      return { blobs: [...rows.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })) };
    },
  };
}
async function setup() {
  const data = store(),
    auth = store(),
    user = { role: "staff", email: "test@example.test", name: "Test", ver: 1 };
  const key = await userKey(user.email);
  await auth.setJSON(key, user);
  const token = await startSession(auth, user, now);
  const send = (method, body, at = now, signed = false, headers = {}) =>
    handle(
      new Request("https://test.example/mosque", {
        method,
        body: JSON.stringify(body),
        headers: {
          "content-type": "application/json",
          ...headers,
          ...(signed ? { authorization: "Bearer " + token } : {}),
        },
      }),
      data,
      auth,
      at,
    );
  const read = async (at = now) => (await send("GET", undefined, at)).json();
  const staff = (area, status, at = now) => send("PUT", { area, status }, at, true);
  return { send, read, staff, data, revoke: () => auth.delete(key) };
}

test("pilot only accepts staff status updates from an active session", async () => {
  const { send, staff, revoke } = await setup();
  assert.equal((await send("PUT", { area: "east", status: "full" })).status, 401);
  assert.equal((await staff("east", "free")).status, 400);
  assert.equal((await staff("bogus", "available")).status, 400);
  assert.equal((await staff("east", "full")).status, 200);
  await revoke();
  assert.equal((await staff("east", null)).status, 401);
});
test("pilot separates areas, expires reports, honors clear and never routes into two full lots", async () => {
  const { staff, read } = await setup();
  const board = async (at) => readBoard({ ...(await read(at)), received: 0 }, 0);
  assert.equal((await board(now)).areas[0].status, undefined);
  await staff("front", "filling");
  await staff("east", "available");
  assert.equal((await board(now)).best.id, "east");
  await staff("east", "full");
  assert.equal((await board(now)).best.id, "front");
  await staff("front", "full");
  assert.equal((await board(now)).best, undefined);
  await staff("front", null);
  assert.equal((await board(now)).best.id, "front");
  assert.equal((await board(now + STAFF_TTL)).areas[1].status, undefined);
});
test("pilot clock skew and a suspended tab cannot extend a status", async () => {
  const { staff, read } = await setup();
  await staff("front", "available");
  const snapshot = { ...(await read(now + STAFF_TTL - 2000)), received: 100 };
  assert.equal(readBoard(snapshot, 110).best.status, "available");
  assert.equal(readBoard(snapshot, 2100).best.status, undefined);
  assert.equal(readBoard(snapshot, 65100).fresh, false);
  assert.equal(readBoard(snapshot, 99).fresh, false);
  assert.equal(readBoard(null, 100).fresh, false);
});
test("pilot staff history requires three different comparable dates across local DST", () => {
  const rows = [1, 2, 3].map((n) => ({ at: now - n * week + (n >= 2 ? 3600000 : 0), status: "full" }));
  assert.deepEqual(usualStatus(rows, now), { days: 3, status: "full" });
  assert.equal(usualStatus([rows[0], rows[0], rows[1]], now), null);
  assert.equal(usualStatus(rows, now + 3600000), null);
  assert.equal(usualStatus(rows, now + 86400000), null);
  assert.equal(
    usualStatus(
      rows.map((r, i) => ({ ...r, status: ["full", "available", "filling"][i] })),
      now,
    ),
    null,
  );
});
test("pilot guest check-ins are opt-in aggregate signals and never authorize a vacancy", async () => {
  const { send, read, staff, data } = await setup();
  const post = () => send("POST", { visit, area: "east", lat: 42, note: "personal" });
  await post();
  await post();
  await send("POST", { visit: "c".repeat(48), area: "east" });
  let snap = await read();
  assert.equal(snap.sections.east.parked, 2);
  assert.equal(snap.sections.east.report, null);
  assert.ok(!JSON.stringify(snap).includes(visit));
  assert.ok(!JSON.stringify([...data.rows]).includes("personal"));
  assert.ok(!JSON.stringify([...data.rows]).includes(visit));
  await staff("east", "full");
  await send("DELETE", { visit, departed: true });
  snap = await read();
  assert.equal(snap.sections.east.parked, 1);
  assert.equal(snap.sections.east.leftUntil, now + EXIT_TTL);
  assert.equal(readBoard({ ...snap, received: 0 }, 0).best.id, "front");
  assert.equal((await read(now + EXIT_TTL)).sections.east.leftUntil, 0);
  snap = await read(now + VISIT_TTL);
  assert.equal(snap.sections.east.parked, 0);
  assert.equal(snap.sections.east.leftUntil, 0);
});
test("pilot no false departures on retraction or someone else's checkout", async () => {
  const { send, read } = await setup();
  await send("POST", { visit, area: "front" });
  await send("DELETE", { visit: "0".repeat(48), departed: true });
  assert.equal((await read()).sections.front.parked, 1);
  await send("DELETE", { visit, departed: false });
  assert.equal((await read()).sections.front.leftUntil, 0);
  assert.equal((await read()).sections.front.parked, 0);
});
test("pilot rejects unknown zones, invalid receipts, and throttles the network burst", async () => {
  const { send } = await setup();
  assert.equal((await send("POST", { visit: "x", area: "east" })).status, 400);
  assert.equal((await send("POST", { visit, area: "unknown" })).status, 400);
  for (let i = 0; i < 61; i++) {
    const r = await send("POST", { visit: i.toString(16).padStart(48, "0"), area: "east" }, now, false, {
      "x-nf-client-connection-ip": "192.0.2.10",
    });
    assert.equal(r.status, i === 60 ? 429 : 200);
  }
});
test("pilot correctly projects both zones and distinct entrances, excluding mosque and road", () => {
  for (const [x, y, name] of [
    [20, -35, "front"],
    [151, -22, "east"],
    [0, 0, undefined],
    [7, 121, undefined],
  ]) {
    const p = toGeo([x, y]),
      [a, b] = toLocal(p);
    assert.ok(Math.hypot(x - a, y - b) < 0.001);
    assert.equal(sectionAt(p)?.id, name);
  }
  assert.ok(zones[0].gate.path[0][0] < zones[1].gate.path[0][0]);
});
function fix(sec, speed, x = 25, y = -39, accuracy = 4) {
  const [longitude, latitude] = toGeo([x, y]);
  return { timestamp: now + sec * 1000, coords: { longitude, latitude, accuracy, speed } };
}
test("pilot GPS rejects stale and coarse readings, stores a stop only after driving then walking", () => {
  assert.equal(checkedPosition(fix(0, 0), now + 14000), null);
  assert.equal(checkedPosition(fix(0, 0, 25, -38, 40), now), null);
  const watch = parkingWatch();
  const step = (s, speed, x) => watch(fix(s, speed, x), now + s * 1000);
  assert.equal(step(0, 5, 10), null);
  assert.equal(step(5, 0, 25), null);
  assert.equal(step(15, 0, 26), null);
  assert.equal(step(25, 0, 26), null);
  assert.equal(step(33, 1, 33), null);
  assert.deepEqual(step(39, 1, 40).point, toGeo([25, -39]));
  assert.equal(step(40, 1, 42), null);
});
test("pilot ignores walkers, stoplights, missing speed and gaps in GPS", () => {
  for (const path of [
    [
      [0, 1],
      [5, 0],
      [20, 0],
      [30, 0],
      [44, 1, 43],
    ],
    [
      [0, 5],
      [5, 0],
      [15, 0],
      [20, 4],
      [31, 1, 43],
    ],
    [
      [0, 5],
      [5, 0],
      [15, 0],
      [25, 0],
      [40, null, 43],
    ],
    [
      [0, 5],
      [5, 0],
      [15, 0],
      [25, 0],
      [60, 1, 43],
    ],
    [
      [0, 5],
      [5, 0, 0, 0],
      [15, 0, 0, 0],
      [25, 0, 0, 0],
      [45, 1, 20, 0],
    ],
  ]) {
    const watch = parkingWatch();
    for (const args of path) assert.equal(watch(fix(...args), now + args[0] * 1000), null);
  }
});
test("pilot private pin survives reload without assigning a bay", () => {
  const m = new Map(),
    storage = { getItem: (k) => m.get(k), setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
  parkHere(
    { lat: 42.4994, lon: -83.39955, mosqueArea: "east", pinSource: "gps", accuracy: 8, note: "tree" },
    storage,
  );
  assert.equal(getParked(storage).spaceId, "");
  assert.equal(getParked(storage).accuracy, 8);
  assert.equal(getParked(storage).mosqueArea, "east");
  clearParked(storage);
  assert.equal(getParked(storage), null);
});
