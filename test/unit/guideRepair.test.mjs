import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { planFromWorldLot } from "../../src/lib/world/testPlan.js";
import { deriveLot, buildLaneGraph, routeToStall } from "../../src/lib/vision/lot.js";
import { buildManeuvers } from "../../src/lib/vision/navigation.js";
import { dist, pointInPolygon } from "../../src/lib/vision/geometry.js";
import { CAR, parkedScale } from "../../src/lib/three/parkingFit.js";
import { voiceClips } from "../../src/lib/vision/voiceClips.js";
import { nextPrompt } from "../../src/lib/vision/prompts.js";

const read = name => JSON.parse(readFileSync(new URL(name, import.meta.url)));
const lots = read("../fixtures/orchard-ridge-world-lots.json");
const west = lots.find(l => l.name === "West lot");

test("every Orchard Ridge parked sedan fits its own outline, including cross rows", () => {
  for (const source of lots) {
    const lot = deriveLot(planFromWorldLot(source));
    for (const st of lot.stalls) {
      const name = source.name + " / " + st.label;
      assert.ok(dist(st.front, st.back) > dist(...st.poly), name);
      const scale = parkedScale(st, lot.metersPerUnit);
      assert.ok(scale > 0 && scale <= 1, name);
      const c = Math.cos(st.heading), s = Math.sin(st.heading);
      for (const u of [-1, 1]) for (const v of [-1, 1]) {
        const x = u * (CAR.length/2 + 0.05) * scale / lot.metersPerUnit;
        const y = v * CAR.width/2 * scale / lot.metersPerUnit;
        assert.ok(pointInPolygon({x: st.centroid.x + c*x - s*y, y: st.centroid.y + s*x + c*y}, st.poly), name);
      }
    }
  }
});

test("West lot Z1 faces the open aisle regardless of polygon winding or first corner", () => {
  const source = structuredClone(west);
  for (let pass=0; pass<4; pass++) {
    const lot = deriveLot(planFromWorldLot(source));
    const z = lot.stalls.find(st => st.label === "Z1");
    assert.ok(z.id.endsWith("westR261"));
    assert.ok(z.front.x > z.back.x + 5);
    const path = routeToStall(lot, buildLaneGraph(lot.lanes), z, lot.entrance, { strict:true });
    assert.ok(path.length > 3);
    assert.ok(path.at(-3).x > z.front.x);
    assert.deepEqual(path.at(-1), z.centroid);
    assert.equal(buildManeuvers(path, z).at(-1).side, "left");
    for (let i=1; i<path.length-2; i++) {
      const a=path[i-1], b=path[i];
      for (let t=0; t<=1; t+=0.05) {
        const p = {x:a.x+(b.x-a.x)*t, y:a.y+(b.y-a.y)*t};
        assert.ok(!lot.stalls.some(st=>pointInPolygon(p, st.poly)));
      }
    }
    for (const sp of source.spaces) {
      const r = sp.geometry.coordinates[0].slice(0,-1);
      if (pass === 1) r.reverse();
      else r.push(r.shift());
      sp.geometry.coordinates[0] = [...r, r[0]];
    }
  }
});

test("the local voice covers turns, arrival, paused guidance, reroutes, numbers and test audio", () => {
  const clips = read("../../src/lib/vision/guide-voice.json");
  const state = {target:{id:"z",label:"Z01"}, next:{kind:"left",at:123,inMeters:123}, unit:1};
  const first = nextPrompt(state);
  assert.deepEqual(voiceClips(state, first), ["in","1","hundred","20","3","meters","left"]);
  assert.deepEqual(voiceClips(state, {key:"arrived"}), ["arrived","Z","0","1"]);
  assert.deepEqual(voiceClips(state, first, {id:"b"}).slice(0,4), ["reroute","Z","0","1"]);
  for (const key of ["paused","empty","test"]) assert.deepEqual(voiceClips({}, {key}), [key]);
  for (const kind of ["park","slight-left","slight-right","uturn","left","right"]) {
    for (const side of ["left","right"]) for (const inMeters of [1,6,12,25,41,165,1200]) {
      const s = {...state, next:{kind,side,inMeters,at:25}};
      for (const k of voiceClips(s, nextPrompt(s))) {
        assert.ok(clips[k]?.[1] > 0, k);
      }
    }
  }
  const near = {...state, simulated:true, next:{kind:"park",side:"left",inMeters:4}};
  assert.deepEqual(voiceClips(near, {key:"park"}), ["short-left"]);
  assert.equal(voiceClips({...state,target:{label:"自動車"}}, first), null);
});
