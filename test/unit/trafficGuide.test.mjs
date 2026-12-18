import test from "node:test";
import assert from "node:assert/strict";
import { buildLaneGraph, routeBetween, routeToStall, deriveLot, sampleCalibration, pathLength } from "../../src/lib/vision/lot.js";
import { eligibleSpace } from "../../src/lib/vision/traffic.js";
import { buildManeuvers } from "../../src/lib/vision/navigation.js";
import { nextPrompt } from "../../src/lib/vision/prompts.js";
import { closestSpace } from "../../src/lib/world/parkingTarget.js";
import { approachFix, matchAisle, matchedFix, lotProjection } from "../../src/lib/world/mapMatching.js";
import { directionsDemo, takeDemoSpace } from "../../src/lib/world/directionsDemo.js";
import { feedStatuses } from "../../src/lib/campusFeeds.js";

const point = (x,y=0) => ({x,y});
const forward = { id:"a", points:[point(0),point(40)],oneWay:true };
const around = { id:"b", points:[point(40),point(40,10),point(0,10),point(0)],oneway:"yes" };
test("one-way aisles require a legal loop even within one segment", () => {
  const g = buildLaneGraph([forward]);
  assert.equal(pathLength(routeBetween(g,point(3),point(14))),11);
  assert.deepEqual(routeBetween(g,point(14),point(13.99)),[]);
  const loop = buildLaneGraph([forward,around]);
  const path = routeBetween(loop,point(14),point(3));
  assert.equal(pathLength(path),89);
  assert.ok(path.some(p=>p.y === 10));
  const reverse = buildLaneGraph([{...forward,oneWay:-1}]);
  assert.equal(pathLength(routeBetween(reverse,point(14),point(3))),11);
  assert.deepEqual(routeBetween(reverse,point(3),point(14)),[]);
});
test("junctions are real crossings, not jumps to parallel aisles or closed lanes", () => {
  const cross = {points:[point(15,-7),point(15,7)]};
  const g = buildLaneGraph([forward,cross]);
  assert.equal(pathLength(routeBetween(g,point(5),point(15,5))),15);
  assert.deepEqual(routeBetween(g,point(20),point(15,5)),[]);
  assert.deepEqual(routeBetween(buildLaneGraph([forward,{...cross,blocked:true}]),point(5),point(15,5)),[]);
  assert.deepEqual(routeBetween(buildLaneGraph([forward,{points:[point(0,1),point(40,1)]}]),point(21),point(19)),[]);
});
test("driver can only choose a confirmed free and reachable eligible space", () => {
  const space = x => ({id:String(x), label:"S"+x, front:point(x,-1.75),back:point(x,-6.75),centroid:point(x,-4.25)});
  const lot = {lanes:[forward],entrance:point(15),metersPerUnit:1,buildings:[{name:"Hall",x:0,y:-9}],stalls:[space(2),space(18),space(21),space(24),space(28),space(33)]};
  lot.stalls[1].restricted = true;
  lot.stalls[2].kind = "accessible";
  const statuses = new Map(lot.stalls.map(s=>[s.id,{status:"free"}]));
  const g = buildLaneGraph(lot.lanes);
  assert.deepEqual(routeToStall(lot,g,lot.stalls[0]),[]);
  const goal = opts => closestSpace({calibration:{}},null,statuses,lot,g,false,{limit:3,...opts});
  assert.equal(goal().targetId,"24");
  assert.deepEqual(goal().alternatives.map(s=>s.id),["28","33"]);
  assert.equal(goal({preferred:"33"}).targetId,"33");
  statuses.set("33",{status:"occupied"});
  assert.equal(goal({preferred:"33"}).targetId,"24");
  statuses.delete("24");
  statuses.set("28",{status:"unknown"});
  assert.equal(goal().targetId,null);
  assert.equal(closestSpace({calibration:{}},null,statuses,lot,g,true).targetId,"21");
  assert.equal(goal({from:point(35)}).targetId,null);
});
test("permit, reserved, closed and accessible rules are enforced", () => {
  for (const rule of [{access:"private"},{access:"no"},{reserved:true},{kind:"permit"},{closed:true},{blocked:true},{kind:"reserved"},{restricted:true},{kind:"accessible"}])
    assert.equal(eligibleSpace(rule),false);
  assert.equal(eligibleSpace({kind:"accessible"},true),true);
  assert.equal(eligibleSpace({kind:"accessible",reserved:true},true),false);
  assert.equal(eligibleSpace({},true),false);
});
test("taking the suggested space reroutes without editing the live or original reading", () => {
  const trip = directionsDemo(null,null,()=>0.99);
  const changed = takeDemoSpace(trip,trip.targetId);
  const goal = closestSpace(changed,null,feedStatuses(changed));
  assert.notEqual(goal.targetId,trip.targetId);
  assert.equal(feedStatuses(trip).get(trip.targetId).status,"free");
  assert.equal(feedStatuses(changed).get(trip.targetId).status,"occupied");
  const live = {...trip,demo:false};
  assert.equal(takeDemoSpace(live,trip.targetId),live);
});
const now = 123456;
const fix = (x=0,y=0,accuracy=5) => ({timestamp:now,coords:{accuracy,longitude:x/111320,latitude:-y/110540,heading:null,speed:0}});
test("road approach ignores an adjacent street and rejects inaccurate or expired readings", () => {
  const lot = {ring:[[0,0],[0.001,0],[0.001,0.001],[0,0.001],[0,0]]};
  const map = {getSource:()=>true,querySourceFeatures:()=>[{geometry:{type:"LineString",coordinates:[[0,-0.00005],[0.001,-0.00005]]},properties:{class:"minor"}}]};
  const matched = approachFix(fix(22,3),map,lot,now);
  assert.ok(matched.onRoad);
  assert.equal(matched.arrived,false);
  assert.equal(approachFix(fix(22,-3),map,lot,now).arrived,true);
  assert.equal(approachFix(fix(22,5,75),map,lot,now),null);
  assert.equal(approachFix(fix(),map,lot,now+12000),null);
});
test("GPS suppresses ambiguous, stale, off-map and wrong-way fixes, maintains aisle continuity", () => {
  const lot = {metersPerUnit:1,lanes:[forward,{id:"near",points:[point(0,10),point(40,10)]}]};
  const match = (x,y,prev,heading=0) => matchAisle(lot,point(x,y),{accuracy:6,heading,timestamp:now},prev);
  assert.equal(match(10,5),null);
  assert.equal(match(10,1,null,Math.PI),null);
  const first = match(10,2);
  assert.deepEqual(first.point,point(10));
  assert.equal(match(11,5.4,first).id,"a");
  assert.equal(match(30,0,first),null);
  const project = lotProjection({auto:{lat:0,lon:0,mpu:1,pcx:0,pcy:0,angle:0}});
  assert.equal(matchedFix(fix(15,2),project,lot,null,now).id,"a");
  assert.equal(matchedFix(fix(15,2),project,lot,null,now+12000),null);
  assert.equal(matchedFix(fix(15,2,30),project,lot,null,now),null);
  assert.equal(matchedFix(fix(15,40),project,lot,null,now),null);
  assert.equal(lotProjection({calibration:sampleCalibration()}),null);
  const rotated = lotProjection({calibration:{geo:{lat0:0,lon0:0,x0:0,y0:0,turn:Math.PI/2}}});
  assert.ok(Math.abs(rotated([1/111320,0]).y-1)<1e-7);
});
test("speech cues announce turns, reroutes and signal loss without repeating on GPS jitter", () => {
  const state = {target:{id:"a",label:"A1"}, next:{kind:"left",text:"Turn left",at:20,inMeters:19}, route:[point(0),point(20)],unit:1,done:1};
  const first = nextPrompt(state);
  assert.equal(first.text,"Heading to space A, one. In 19 meters, turn left.");
  assert.equal(nextPrompt(state,first),null);
  const turn = nextPrompt({...state,next:{...state.next,inMeters:5}},first);
  assert.match(turn.text,/Turn left/);
  assert.equal(nextPrompt(state,turn),null);
  assert.match(nextPrompt({...state,target:{id:"b",label:"B7"}},turn).text,/New route to space B, seven/);
  assert.equal(nextPrompt({...state,paused:true},turn).key,"paused");
  assert.equal(nextPrompt({...state,target:null},turn).key,"empty");
});

test("a GPS start between sampled nodes never creates a spurious U-turn", () => {
  const lot = deriveLot(sampleCalibration()), graph = buildLaneGraph(lot.lanes);
  const stall = lot.stalls[4];
  const route = routeToStall(lot,graph,stall,point(8,52));
  const [first] = buildManeuvers(route,stall,lot.metersPerUnit);
  assert.equal(first.kind,"right");
  assert.ok(first.at > 4);
});
