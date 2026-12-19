import test from "node:test";
import { projectOnSegment } from "../../src/lib/vision/geometry.js";
import assert from "node:assert/strict";
import {
  directionSite,
  driveway,
  mosque,
  mosqueLots,
  mosqueAccess,
  drivingPoint,
  front,
  east,
  linkError,
  lotKey,
  effectiveLinks,
} from "../../src/lib/world/lotLinks.js";
import { projector } from "../../src/lib/world/parkingTarget.js";
import { linkedPlan } from "../../src/lib/world/linkedPlan.js";
import { directionsDemo } from "../../src/lib/world/directionsDemo.js";
import { buildLaneGraph, routeToStall, deriveLot } from "../../src/lib/vision/lot.js";
import { withGuideLandmarks } from "../../src/lib/world/guideLandmarks.js";
import { handle, cleanLink } from "../../netlify/functions/lot-links.mjs";
import { startSession, userKey } from "../../netlify/shared/staffAuth.mjs";

const base = { lots: mosqueLots, links: effectiveLinks() };
test("Farmington Hills map, search, tile fragments, and either entrance resolve to the linked site", () => {
  const ring = [
    [-83.4018, 42.49933],
    [-83.40017, 42.49933],
    [-83.40017, 42.49961],
    [-83.4018, 42.49961],
    [-83.4018, 42.49933],
  ];
  assert.equal(lotKey({ ring, id: "tile" }), front);
  assert.equal(lotKey({ ring, holes: [ring], id: "another" }), "another");
  assert.equal(directionSite({ ...base, centre: [2, 48], zoom: 18 }), null);
  for (const params of [
    { lot: { id: "tile", ring } },
    { selected: mosque, lots: [] },
    { centre: mosque.centre, zoom: 17 },
    { lot: mosqueLots[1] },
  ]) {
    const site = directionSite({ ...base, ...params });
    const plan = linkedPlan(site);
    assert.equal(plan.linked, true);
    assert.equal(plan.stalls.length, 281);
    const demo = directionsDemo(site.first, null, () => 0.88, site.destination, plan);
    assert.equal(demo.goal.name, mosque.name);
    const shuffled = directionsDemo(null, demo, () => 0.65);
    assert.equal(shuffled.calibration, plan);
    const lot = withGuideLandmarks(deriveLot(plan), shuffled, shuffled.destination);
    assert.equal(lot.landmarks[0].name, mosque.name);
    assert.equal(lot.footprints[0].id, lot.landmarkId);
  }
});
test("two-way connection reaches both sections via the driveway and keeps occupancy simulated", () => {
  for (const first of mosqueLots) {
    const site = directionSite({ ...base, lot: first });
    const lot = deriveLot(linkedPlan(site)),
      g = buildLaneGraph(lot.lanes);
    assert.equal(g.controlled, true);
    const path = lot.lanes.find((l) => l.connector).points;
    // Straight runs are simplified. Check that the route crosses the centre
    // of the shared drive even if there is no turn or vertex there.
    const midpoint = path[1];
    assert.equal(path.length, 3);
    const ll = projector({ calibration: lot.calibration });
    assert.equal(lot.entrances.length, 2);
    assert.deepEqual(lot.entrance, lot.entrances[0]);
    const ends = [
      [-83.4019804, 42.4980444],
      [-83.4000224, 42.4980918],
    ];
    for (const [i, p] of lot.entrances.entries()) {
      const gate = mosqueAccess.find((e) => e.label === lot.calibration.gateNames[i]);
      const xy = ll(p),
        expected = ends[gate.id === front ? 0 : 1];
      assert.ok(xy.every((v, j) => Math.abs(v - expected[j]) < 1e-7));
      assert.deepEqual(drivingPoint({ id: gate.id }), { lon: expected[0], lat: expected[1] });
      const segment = lot.lanes.find((l) => l.id === gate.label);
      assert.deepEqual(segment.points[0], p);
      assert.ok(segment.points.at(-1).y < p.y - 140);
    }
    const stalls = lot.stalls.filter((s) => s.section !== first.id);
    assert.ok(stalls.length > 100);
    for (const st of lot.stalls) {
      const route = routeToStall(lot, g, st, lot.entrance, { strict: true });
      assert.ok(route.length > 2, st.label);
      if (st.section !== first.id)
        assert.ok(
          route.some((q, k) => k > 0 && projectOnSegment(midpoint, route[k - 1], q).distance < 0.1),
          st.label,
        );
    }
    assert.equal(first.reading, undefined);
  }
});
test("disabled links, reverse traffic and permits keep the two sections separate", () => {
  const first = mosqueLots[0],
    other = { ...mosqueLots[1], access: "private" };
  for (const params of [
    { lot: first, links: effectiveLinks([{ from: east, to: front, disabled: true }]) },
    { lot: other, links: [{ ...driveway, oneWay: true }] },
    { lot: first, lots: [first, other] },
  ]) {
    const site = directionSite({ ...base, ...params });
    assert.equal(site.second, undefined);
    assert.ok(linkedPlan(site).stalls.every((s) => s.section === site.origin));
  }
  const site = directionSite({ ...base, lot: first, lots: [first, other], permits: { [east]: "private" } });
  assert.equal(site.second.id, east);
  const plan = linkedPlan({ ...site, link: { ...driveway, oneWay: true } });
  const lot = deriveLot(plan),
    g = buildLaneGraph(lot.lanes);
  const dest = lot.stalls.find((s) => s.section === east),
    origin = lot.stalls[0];
  assert.ok(routeToStall(lot, g, dest, lot.entrance, { strict: true }).length > 2);
  const back = routeToStall(lot, g, origin, dest.front, { strict: true });
  assert.ok(back.length <= 2);
});
test("two other mapped lots join without overwriting their original spaces", () => {
  const group = (id, x) => ({
    id,
    pos: [x, 42],
    spaces: Array.from({ length: 6 }, (_, i) => {
      const a = x + i * 0.000033,
        b = a + 0.000032,
        z = 42.000045;
      return {
        properties: { reserved: !i },
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [a, 42],
              [b, 42],
              [b, z],
              [a, z],
              [a, 42],
            ],
          ],
        },
      };
    }),
  });
  const first = group("left", -83),
    second = group("right", -82.9996);
  const link = {
    from: "left",
    to: "right",
    path: [
      [-82.99979, 41.99997],
      [-82.99963, 41.99997],
    ],
    oneWay: false,
  };
  const snapshot = JSON.stringify([first, second]);
  assert.equal(linkError(first, second, link.path), "");
  assert.ok(
    linkError(first, second, [
      [0, 0],
      [0, 1],
    ]),
  );
  const plan = linkedPlan({ first, second, link });
  assert.equal(new Set(plan.stalls.map((s) => s.id)).size, 12);
  assert.equal(plan.stalls.filter((s) => s.reserved).length, 2);
  assert.equal(JSON.stringify([first, second]), snapshot);
  assert.equal(
    linkedPlan({
      first,
      second,
      link: {
        ...link,
        path: [
          [0, 0],
          [0, 1],
        ],
      },
    }),
    null,
  );
  assert.equal(
    linkedPlan({ first, second, link: { ...link, path: [link.path[0], [-82.99995, 42.00002], link.path[1]] } }),
    null,
  );
});
test("staff can save and disconnect shared map edges. Anonymous requests are read-only", async () => {
  const memory = new Map(),
    store = {
      get: async (k) => memory.get(k),
      setJSON: async (k, v) => memory.set(k, v),
      delete: async (k) => memory.delete(k),
      list: async ({ prefix }) => ({
        blobs: [...memory.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })),
      }),
    };
  const staff = { email: "staff@example.com", role: "staff", ver: 1 };
  await store.setJSON(await userKey(staff.email), staff);
  const token = await startSession(store, staff);
  const put = (edge, bearer) =>
    handle(
      new Request("https://example.org", {
        method: "PUT",
        body: JSON.stringify(edge),
        headers: bearer ? { authorization: "Bearer " + bearer } : {},
      }),
      store,
      store,
    );
  const get = async () =>
    effectiveLinks((await (await handle(new Request("https://example.org"), store, store)).json()).links);
  assert.equal((await put(driveway)).status, 401);
  assert.equal(
    (
      await put(
        {
          ...driveway,
          path: [
            [0, 0],
            [8, 8],
          ],
        },
        token,
      )
    ).status,
    400,
  );
  assert.equal(cleanLink({ ...driveway, to: front }), null);
  const other = { ...driveway, from: "x", to: "y" };
  assert.equal((await put({ ...other, secret: "discard" }, token)).status, 200);
  assert.deepEqual((await get())[1], other);
  await put({ from: "y", to: "x", disabled: true }, token);
  assert.deepEqual(await get(), [driveway]);
  await put({ from: east, to: front, disabled: true }, token);
  assert.deepEqual(await get(), []);
  await put(driveway, token);
  assert.deepEqual(await get(), [driveway]);
});
