import React, { useEffect, useMemo, useState } from "react";
import useReadingClock from "@/hooks/useReadingClock";
import { availability, availabilityText } from "@/lib/availability";
import { ArrowLeft } from "lucide-react";
import { lotMemory } from "@/lib/finder";
import { walkPlan } from "@/lib/walkPlan";
import { parkHere } from "@/lib/parkedCar";
import WalkGuide from "./WalkGuide";
import DriverView from "@/components/SmartPark/DriverView";
import useScene from "@/hooks/useScene";
import { buildLaneGraph, deriveLot, distancesFrom, normalizeCalibration } from "@/lib/vision/lot";
import { warpFrameToPlan } from "@/lib/vision/warp";
import { fetchHolds, heldByOthers } from "@/lib/holds";
import { feedPictures, feedStatuses } from "@/lib/campusFeeds";
import { withSurroundings } from "@/lib/feedPlacement";
import { withGuideLandmarks } from "@/lib/world/guideLandmarks";
import { closestSpace, projector } from "@/lib/world/parkingTarget";
import { readChoices } from "@/lib/driverChoices";
import useAislePosition from "@/hooks/useAislePosition";

// Inside one lot of the campus: the lot's own 3D guide (the Driver screen)
// from its live feed: every space free or taken as the camera sees it, the
// best free space and the route to it from the entrance.
// trip (from "Take me there"): { targetId, label, driveLink } — the guide
// leads to that space, and the driver can start driving directions.
const PHONE = "Your phone";
export default function LiveLotView({ feed, lotName, surroundings = null, onBack, trip = null }) {
  // By content: a copy of the same plan (reloaded from the server) must not rebuild the guide.
  const calKey = JSON.stringify(feed.calibration);
  const calibration = useMemo(() => normalizeCalibration(feed.calibration), [calKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // The lot, with the real buildings around it from the map (their outlines
  // and names). A building drawn by hand where the map has a real one is
  // left out; the hand-drawn door (where people walk to) stays.
  const lot = useMemo(() => withSurroundings(deriveLot(calibration), surroundings), [calibration, surroundings]);
  const graph = useMemo(() => buildLaneGraph(lot.lanes), [lot]);
  const fromEntrance = useMemo(() => distancesFrom(graph, lot.entrance), [graph, lot]);
  const camera = Boolean(feed.camera || feed.cameraLot) && !feed.demo && !feed.test;
  const now = useReadingClock(camera);
  const info = availability(feed, Math.max(now, Date.now()));
  const source = feed.demo ? "demo" : feed.test ? "test" : camera ? info.state : "photo";
  // Respect existing SmartPark holds on other drivers' trips. Do not create a
  // hold just because somebody opens a guide or looks at another space.
  const [holds,setHolds] = useState(null);
  const holdFeed = camera && trip?.nearest ? feed.id : null;
  useEffect(() => {
    if (!holdFeed) return undefined;
    let stopped = false, timer;
    const poll = async () => {
      const value = await fetchHolds([holdFeed]);
      if (stopped) return;
      if (value) setHolds(value);
      timer = setTimeout(poll,5000);
    };
    poll();
    return () => { stopped = true; clearTimeout(timer); };
  },[holdFeed]);
  const statuses = useMemo(() => {
    const observed = feedStatuses(feed);
    // Missing stall IDs can occur during a camera remap. Never treat them as free.
    if (camera) for (const s of lot.stalls) {
      if (!observed.has(s.id) || info.stale) observed.set(s.id, { status: "unknown" });
    }
    if (holds && holdFeed) {
      const unavailable = heldByOthers(holds);
      for (const [id,status] of observed) {
        if (unavailable.has(holdFeed+"|"+id)) observed.set(id,{...status,held:true,status:"unknown"});
      }
    }
    return observed;
  }, [feed, camera, lot, info.stale, holds, holdFeed]);

  // The picture the lot was mapped on: the ground under the 3D lot.
  const [picture, setPicture] = useState(null); // { url, width, height }
  useEffect(() => {
    let url = null, gone = false;
    feedPictures.load(feed.id).then(async (blob) => {
      if (!blob || gone) return;
      url = URL.createObjectURL(blob);
      const img = new Image();
      img.src = url;
      await img.decode().catch(() => {});
      if (!gone) setPicture({ url, width: img.naturalWidth || 1, height: img.naturalHeight || 1 });
    });
    return () => { gone = true; if (url) URL.revokeObjectURL(url); };
  }, [feed.id]);
  const [warped, setWarped] = useState(null);
  useEffect(() => {
    if (!picture || !lot.rectified) { setWarped(null); return undefined; }
    let cancelled = false;
    warpFrameToPlan(picture.url, lot).then((w) => { if (!cancelled) setWarped(w); }).catch(() => {});
    return () => { cancelled = true; };
  }, [picture, lot]);
  const backdrop = useMemo(() => {
    if (!picture) return null;
    if (lot.rectified) return warped;
    return { href: picture.url, x: 0, y: 0, w: 100 * (calibration.aspect || picture.width / picture.height), h: 100 };
  }, [picture, lot, warped, calibration.aspect]);
  const { scene, features, rect } = useScene(backdrop, lot);
  const [accessible, setAccessible] = useState(() => trip?.nearest ? readChoices().accessible : false);
  const [ev, setEV] = useState(() => trip?.nearest ? readChoices().ev : false);
  const nearest = trip?.nearest || Boolean(trip?.onShuffle);
  const destination = trip?.destination || feed.destination;
  const landmarks = trip?.landmarks || feed.landmarks;
  // Keep scenery independent of live readings and the navigation graph.
  const placementKey = JSON.stringify([feed.auto,feed.placement]);
  const sceneLot = useMemo(() => withGuideLandmarks(lot,feed,destination,landmarks),
    [lot,placementKey,destination,landmarks]); // eslint-disable-line react-hooks/exhaustive-deps
  const [parked,setParked] = useState(null);
  const gps = useAislePosition(feed, lot, !parked && trip?.nearest && !feed.demo && !info.stale, trip?.gps || feed.test);
  const phoneAt = gps.match?.point;
  const tracks = phoneAt ? [{ vehicle_id:PHONE, ground:phoneAt, heading:gps.match.heading, state:"tracking", motion:"moving" }] : [];
  const followId = phoneAt ? PHONE : null;
  const [gate,setGate] = useState(trip?.startAt || 0);
  const [preferred, setPreferred] = useState(null);
  const [resume,setResume] = useState(null);
  const from = phoneAt || resume || lot.entrances[gate] || lot.entrance;
  const goal = useMemo(() => nearest ? closestSpace(feed,destination,statuses,lot,graph,accessible,
    {from, preferred, ev, fallback:true, limit:3, obstacle:features?.obstacle}) : null,
    [feed, nearest, destination, statuses, lot, graph, accessible, ev, from, preferred, features?.obstacle]);
  useEffect(() => {
    if (nearest) setPreferred(goal?.targetId || null);
  }, [nearest,goal?.targetId]);
  const choose = (id,position) => {
    if (position) setResume(position);
    setPreferred(id);
  };
  const take = trip?.onTaken && ((id,position) => {
    if (position) setResume(position);
    trip.onTaken(id);
  });
  const changeGate = i => { setGate(i); setPreferred(null); setResume(null); };

  const onPark = stall => {
    const simulated=Boolean(feed.demo||feed.test||trip?.test||trip?.onShuffle);
    const walkLot=!sceneLot.landmarkId && destination?.shape
      ? withGuideLandmarks(lot,feed,destination,landmarks,220) : sceneLot;
    const plan=walkPlan(walkLot,stall,goal,features);
    const project=projector(feed);
    const point=project?.(stall.centroid);
    const layout=lotMemory(walkLot,stall,project);
    if (simulated && layout) layout.parked=walkLot.stalls.flatMap((s,i)=>statuses.get(s.id)?.status==="occupied"?[i]:[]);
    let saved=false;
    if(!simulated&&point) {
      try { saved=!!parkHere({lon:point[0],lat:point[1],lotName:lotName||feed.lotName,
        feedId:feed.id,spaceId:stall.id,spaceLabel:stall.label,walkPlan:plan,layout}); } catch { /* private storage */ }
    }
    setParked({plan,label:stall.label,simulated,saved,layout,point,lotName:lotName||feed.lotName});
  };
  if (parked) return <WalkGuide parked={parked} onExit={onBack}/>;
  if (camera && info.stale) return (
    <div className="absolute inset-0 z-20 grid place-items-center bg-[#0d171d] p-5 text-white">
      <section role="status" className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#122328] p-6">
        <p className="text-sm text-amber-200">{info.label}</p>
        <h2 className="my-2 text-2xl font-bold">{lotName || feed.lotName || "Parking lot"}</h2>
        <p className="mb-5 text-sm text-slate-300">Guidance paused. We’ll check for a new camera reading while you’re here.</p>
        <button className="min-h-11 w-full rounded-xl bg-[#54edc1] font-semibold text-[#092724]" onClick={onBack}>Back to the map</button>
      </section>
    </div>
  );
  // "Take me there": turn-by-turn on the whole screen, as a maps app.
  if (trip && lot.stalls.length) {
    return (
      <DriverView lot={lot} graph={graph} fromEntrance={fromEntrance} statuses={statuses} tracks={tracks} followId={followId} source={source}
        backdrop={backdrop} scene={scene} features={features} sceneRect={rect} embedded targetId={goal ? goal.targetId : trip.targetId || null}
        nav={{ goal, sceneLot, ev, setEV:nearest ? setEV : null, onPark, cameraAt:camera ? info.at : null, nearest, gps, resume, choose, take, changeGate, accessible, setAccessible: nearest ? setAccessible : null, title: lotName || feed.lotName || "Parking lot", onExit: onBack, onShuffle: trip.onShuffle, test: trip.test, unconfirmed: trip.unconfirmed, startAt: trip.startAt || 0 }} />
    );
  }
  return (
    <div className="absolute inset-0 z-20 flex flex-col bg-[#0b111b]">
      <div className="flex flex-wrap items-center gap-2 border-b border-neutral-800 px-3 py-2 text-sm">
        <button onClick={onBack} className="flex items-center gap-1.5 rounded-md px-2 py-1 text-neutral-200 ring-1 ring-white/10 hover:bg-white/5"><ArrowLeft className="h-4 w-4" /> Camera lots map</button>
        <span className="font-semibold text-white">{lotName || feed.lotName || "Parking lot"}</span>
        {trip?.label && <span className="rounded-md bg-green-500/20 px-2 py-0.5 text-xs font-semibold text-green-200 ring-1 ring-green-400/40">Your space: {trip.label}</span>}
        {(camera || feed.demo || feed.test) && <span className={info.simulated ? "text-xs text-fuchsia-300" : info.state === "recent" ? "text-xs text-amber-200" : "text-xs text-green-300"}>{availabilityText(info)}</span>}
      </div>
      <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain pb-16">
        {lot.stalls.length ? (
          <DriverView lot={lot} graph={graph} fromEntrance={fromEntrance} statuses={statuses} tracks={tracks} followId={followId} source={source} targetId={trip?.targetId || feed.targetId || null}
            backdrop={backdrop} scene={scene} features={features} sceneRect={rect} embedded />
        ) : (
          <p className="p-6 text-sm text-neutral-400">This lot&apos;s camera has no spaces mapped yet.</p>
        )}
      </div>
    </div>
  );
}

