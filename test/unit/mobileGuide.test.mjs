import test from "node:test";
import assert from "node:assert/strict";
import { driveFrame } from "../../src/lib/three/driveFrame.js";
import { closestSpace, parkingDestination } from "../../src/lib/world/parkingTarget.js";
import { directionsDemo } from "../../src/lib/world/directionsDemo.js";
import { planFromWorldLot } from "../../src/lib/world/testPlan.js";
import { sampleCalibration, deriveLot } from "../../src/lib/vision/lot.js";
import { feedStatuses } from "../../src/lib/campusFeeds.js";

const box = (x,y,w,h) => [[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]];
const west = { name:"West", centre:[-83.001,42] };
const east = { name:"East", centre:[-82.999,42] };
const free = lot => new Map(lot.stalls.map(s => [s.id, { status:"free" }]));

test("use the chosen building, otherwise compare the lot and building boundaries", () => {
  const lot = { pos:[-83,42], ring:box(-83.0004,41.9998,0.0008,0.0004) };
  const long = { name:"Hall", centre:[-82.998,42], shape:{ ring:box(-82.99958,41.99995,0.00316,0.0001) } };
  assert.equal(parkingDestination(lot, west, [long, east]), west);
  const auto = parkingDestination(lot, null, [east, west, long]);
  assert.equal(auto.name, "Hall");
  assert.equal(auto.automatic, true);
  assert.equal(parkingDestination(lot, null, [{centre:[0,0]}]), null);
  assert.equal(parkingDestination(null, null), null);
});

// A sloped row with the bay centres deliberately running west to east.
const field = { spaces:Array.from({length:8}, (_, i) => {
  const ring = box(i*3,-2.5,2.6,5).map(([x,y]) =>
    [-83 + (0.8*x-0.6*y)/82726,42 + (0.6*x+0.8*y)/110540]);
  return { properties:{id:"bay"+i}, geometry:{type:"Polygon", coordinates:[ring]} };
}) };
test("rotate plan coordinates back to the map and skip restricted and unconfirmed bays", () => {
  const spaces = structuredClone(field.spaces);
  spaces[2].properties.reserved = true;
  spaces[3].properties.accessible = true;
  spaces[4].properties.blocked = true;
  const calibration = planFromWorldLot({spaces});
  const lot = deriveLot(calibration);
  const states = free(lot);
  const goal = b => closestSpace({calibration}, b, states);
  assert.match(goal(west).targetId, /-bay0$/);
  assert.match(goal(east).targetId, /-bay7$/);
  for (const [i, status] of ["occupied","unknown"].entries()) {
    states.set(lot.stalls.find(s => s.id.endsWith("-bay"+i)).id, {status});
  }
  assert.match(goal(west).targetId, /-bay5$/);
  assert.match(closestSpace({calibration}, west, states, lot, undefined, true).targetId, /-bay3$/);
  states.clear();
  assert.equal(goal(west).targetId, null);
});
test("real camera positioning uses saved placement including staff flips", () => {
  const calibration = sampleCalibration();
  const lot = deriveLot(calibration);
  const auto = {lat:42, lon:-83, mpu:1, angle:0, pcx:0, pcy:0};
  const goal = feed => closestSpace({calibration,...feed}, east, free(lot));
  assert.equal(goal({}), null);
  const x = result => lot.stalls.find(s => s.id === result.targetId).centroid.x;
  assert.ok(x(goal({auto})) > x(goal({auto,placement:{flip:true}})));
});
test("each shuffle retains the building and recomputes the nearest free bay", () => {
  let trip;
  for (let n = 0; n < 3; n++) {
    trip = trip ? directionsDemo(null, trip, () => 0.99) : directionsDemo(field, null, () => 0.99, east);
    const available = [...feedStatuses(trip)].filter(([,s]) => s.status === "free");
    const highest = Math.max(...available.map(([id]) => Number(id.at(-1))));
    assert.equal(trip.goal.name, east.name);
    assert.ok(trip.targetId.endsWith("-bay" + highest));
  }
});
test("sample directions choose the open space closest to the local building", () => {
  const trip = directionsDemo(null, null, () => 0.99);
  const lot = deriveLot(trip.calibration);
  const b = lot.buildings[0], readings = feedStatuses(trip);
  const distance = s => Math.hypot(s.centroid.x-b.x,s.centroid.y-b.y);
  const candidates = lot.stalls.filter(s => readings.get(s.id).status === "free" && !s.blocked && !["reserved","accessible"].includes(s.kind));
  assert.equal(trip.targetId, candidates.sort((a,c) => distance(a)-distance(c))[0].id);
});
test("portrait driver framing fits the car and the parking pin between both sheets", () => {
  const car = {x:0,y:150}, pin = {x:340,y:-190};
  const turn = {x:-110,y:-30};
  for (const bottom of [100,300]) {
    const {x,y,zoom} = driveFrame(390,650,88,bottom,car,pin,1,1,[turn]);
    for (const p of [car,pin,turn]) {
      const px = 195-x+p.x*zoom, py = 325-y+p.y*zoom;
      assert.ok(px >= 45 && px <= 345);
      assert.ok(py > 88 && py < 650-bottom);
    }
  }
});
