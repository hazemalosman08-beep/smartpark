import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { detroitBuildings, findBuildings, mapBuildings, onlineBuildings, orchardBuildings } from "../../src/lib/world/buildingSearch.js";
import { nearestLots } from "../../src/lib/world/worldHost.js";

const data = path => JSON.parse(readFileSync(new URL("../../public/" + path, import.meta.url)));
const occ = data("smartpark-world-v3/campus.json");
const wsu = data("demo/wayne-state-osm.json");
const catalog = [...orchardBuildings(occ.buildings, []), ...detroitBuildings(wsu.elements)];
const names = (text, scope = "all") => findBuildings(catalog, text, scope, [-83.25, 42.45]).map(b => b.name);

test("buildings: campus, partial name, letter and alternate order work across the two bundled directories", () => {
  for (const q of ["K", "Building K", "K Bldg", "OCC King", "King Lib", "Orchard Ridge K"]) {
    assert.equal(names(q)[0], "K Building King Library", q);
  }
  assert.match(names("T","occ")[0], /Wallace/);
  assert.match(names("WSU State Hall")[0], /Roy Wilson State Hall/);
  assert.match(names("Undergraduate Lib","wsu")[0], /Adamany/);
  assert.deepEqual(names("King Library","wsu"), []);
  assert.deepEqual(names("Old Main","occ"), []);
  assert.deepEqual(names("Old Main","wsu"), ["Old Main"]);
});

test("buildings: real campus footprints have usable coordinates for the nearby lot picker", () => {
  for (const [query, lots] of [["King Library", occ.lots], ["Old Main", data("smartpark-world-v3/detroit.json").lots]]) {
    const b = findBuildings(catalog, query, "all", [-83,42])[0];
    assert.ok(b.shape.ring.length > 3);
    assert.ok(nearestLots(lots,b.centre,1,{inside:true})[0]?.d < 1000, query);
  }
});

test("buildings: prefer local matches, deduplicate nearby labels, ignore invalid features and support other languages", () => {
  const features = ["Bibliothèque centrale", "West Hall"].map(name => ({ geometry: {type: "Point", coordinates: [2,48]}, properties: {name, class: "library"} }));
  const visible = mapBuildings({getZoom: () => 16, getSource: () => true, getBounds: () => ({contains: () => true}), querySourceFeatures: () => features});
  const online = onlineBuildings([
    { name:"Bibliothèque centrale", centre: {lon:2,lat:48}, kind:"library" },
    { name:"Building", centre: {lon:99,lat:100} },
    { name:"Main St", kind:"street", centre:{lon:1,lat:50} },
    { name:"図書館", centre:{lon:139,lat:35}, kind:"library" },
  ]);
  assert.equal(online.length,2);
  assert.deepEqual(findBuildings([...visible,...online.slice(0,1)],"bibliotheque","all",[2,48]).map(b=>b.scope),["map"]);
  assert.equal(findBuildings(online,"図書館","all",[139,35])[0].name,"図書館");
});
