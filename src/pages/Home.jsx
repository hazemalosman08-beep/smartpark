import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Camera, Image as ImageIcon, Map as MapIcon, Navigation, Radio } from "lucide-react";
import { startAssist, sealCars } from "@/lib/world/cameraAssist";
import { availability, availabilityText } from "@/lib/availability";
import { recordOccupancy } from "@/lib/cameraHistory";
import useReadingClock from "@/hooks/useReadingClock";
import TopBar, { ROLES, roleOf } from "@/components/SmartPark/TopBar";
import StaffLogin from "@/components/SmartPark/StaffLogin";
import { getStaff, onStaffChange, refreshStaff } from "@/lib/staffAuth";
import LiveCamera from "@/components/SmartPark/LiveCamera";
import LotView from "@/components/SmartPark/LotView";
import DriverView from "@/components/SmartPark/DriverView";
import { EmptyLot, EventLog, GuidanceCard, OccupancyCard, SimulationCard, VehicleList } from "@/components/SmartPark/LotPanel";
import useVehicleSessions from "@/hooks/useVehicleSessions";
import useScene from "@/hooks/useScene";
import { loadLocalCalibration, saveLocalCalibration } from "@/lib/lotLayout";
import {
  EMPTY_CALIBRATION, buildLaneGraph, deriveLot, distancesFrom, normalizeCalibration, occupancyCounts, pathLength, recommendStall, stallCost,
  routeToStall, sampleCalibration,
} from "@/lib/vision/lot";
import { createSimulation } from "@/lib/vision/simulation";
import { warpFrameToPlan } from "@/lib/vision/warp";
import { cameraLotToSiteLot } from "@/lib/vision/siteLink";
import { areaCounts, complexStatuses, complexCalibration, loadComplex, newCamera, saveComplex } from "@/lib/complex";
import { loadPhoto, savePhoto } from "@/lib/photoStore";
import { CameraLinkDialog, ComplexBar } from "@/components/SmartPark/SitePanel";
import FeedMatch from "@/components/SmartPark/FeedMatch";
import LotBuilder from "@/components/SmartPark/LotBuilder";
import { acceptEditLink, publishLot, publishReading, unpublishLot } from "@/lib/sharedLots";
import { feedPictures, loadFeeds, mapToAerial, newFeed, placeKey, readingFrom, saveFeeds } from "@/lib/campusFeeds";
import { autoPlaceHand, fitsPlace, handMetresPerUnit, placementToAuto } from "@/lib/feedPlacement";
import { toLatLon } from "@/lib/osm";

const EMPTY_MAP = new Map();
const CampusView = lazy(() => import("@/components/SmartPark/CampusView"));
const WorldExplore = lazy(() => import("@/components/SmartPark/WorldExplore"));

// The one camera (LiveCamera) lives in a DOM node that is moved between
// places: the Camera tab, or the Staff view while a lot's live feed is set
// up. Moving it does not restart it (a running camera keeps running).
function CameraSlot({ host, active, className }) {
  const ref = useRef(null);
  useEffect(() => { if (active && ref.current && host.parentNode !== ref.current) ref.current.appendChild(host); }, [active, host]);
  return <div ref={ref} className={className} />;
}

// A hand-built plan remembers the map lot plan it is shown as.
function withFeedId(cal, feedId) {
  if (!cal?.handBuilt) return cal;
  return { ...cal, handBuilt: { ...cal.handBuilt, feedId: feedId || undefined } };
}
// Where a hand-built plan sits on a place's map, at its real size: { fit
// (share of its spaces on the map's parking), lotId, lotIds, lotName, auto } or null.
function fitOnMap(osm, cal) {
  const mpu = handMetresPerUnit(cal);
  if (!osm?.parking?.length || !osm.bounds || !mpu) return null;
  const r = autoPlaceHand(deriveLot(normalizeCalibration(cal)), mpu, osm.parking, osm.buildings);
  if (!r) return null;
  const lot = osm.parking.find((p) => p.id === r.lotId);
  return { ...r, lotName: lot?.name || "", auto: placementToAuto(r.placement, osm.bounds) };
}
// A map lot's real outline (and the buildings within 40 m of it), for building it inside its shape.
function shapeOf(osm, lot) {
  if (!(lot?.outer?.length >= 3)) return null;
  const xs = lot.outer.map((p) => p.x), ys = lot.outer.map((p) => p.y);
  const x0 = Math.min(...xs) - 40, x1 = Math.max(...xs) + 40, y0 = Math.min(...ys) - 40, y1 = Math.max(...ys) + 40;
  const buildings = (osm?.buildings || []).filter((b) => b.outer?.length >= 3 && b.outer.some((p) => p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1))
    .map((b) => ({ outer: b.outer, name: b.name || "" }));
  return { outer: lot.outer, holes: lot.holes || [], buildings };
}
// A lot built inside a map lot's shape sits exactly on that lot.
function onShapeMap(osm, lot, cal) {
  const m = cal?.handBuilt?.onMap;
  if (!m || !osm?.bounds || !lot) return null;
  const { lat, lon } = toLatLon(osm.bounds, m.centre.x, m.centre.y);
  return { fit: 1, lotId: lot.id, lotIds: [lot.id], lotName: lot.name || "", auto: { lat, lon, angle: m.angle, flip: false, mpu: m.mpu, pcx: m.pcx, pcy: m.pcy } };
}
const here = (osm, f) => f.place === placeKey(osm) || osm.parking.some((p) => p.id === f.lotId);

export default function Home({ initialTab = "world" }) {
  const [tab, setTab] = useState(initialTab);
  // Staff screens are for signed-in staff only (checked again by the server).
  const [staffUser, setStaffUser] = useState(() => getStaff());
  useEffect(() => { refreshStaff(); return onStaffChange(setStaffUser); }, []);
  // Opened with a lot's edit link (from the staff's other device): this device may edit that lot too.
  const [editGranted, setEditGranted] = useState(() => {
    const id = acceptEditLink();
    if (id) { try { window.history.replaceState(null, "", window.location.pathname); } catch { /* ignore */ } }
    return id;
  });
  useEffect(() => { if (!editGranted) return undefined; const t = setTimeout(() => setEditGranted(null), 8000); return () => clearTimeout(t); }, [editGranted]);
  const [building, setBuilding] = useState(false); // "Build a lot by hand" open: true, or { osm, lot, feed } for a lot of the campus map
  const [calibration, setCalibrationState] = useState(() => loadLocalCalibration() || normalizeCalibration(EMPTY_CALIBRATION));
  const [remoteCode, setRemoteCode] = useState("");
  const [live, setLive] = useState({ tracks: [], statuses: EMPTY_MAP, streaming: false });
  const [events, setEvents] = useState([]);
  const [source, setSource] = useState("auto"); // auto | camera | sim
  const [simRunning, setSimRunning] = useState(true);
  const [simRate, setSimRate] = useState(6);
  const [sim, setSim] = useState({ tracks: [], statuses: EMPTY_MAP });
  const [selected, setSelected] = useState(null);
  const [frame, setFrame] = useState(null); // latest camera picture { url, width, height }
  const [photo, setPhoto] = useState(true); // plan backdrop: real photo or clean map
  const [warped, setWarped] = useState(null);
  const vehicleSessions = useVehicleSessions();

  // ------------------------------------------------------------ calibration
  const setCalibration = useCallback((next) => setCalibrationState(normalizeCalibration(next)), []);

  useEffect(() => { saveLocalCalibration(calibration); }, [calibration]);

  const lot = useMemo(() => deriveLot(calibration), [calibration]);

  // ------------------------------------------------------------- complex
  // Optional, for big places: a satellite picture of the whole complex,
  // animated in 3D, with every camera's lot placed on it. Each camera works
  // as a normal SmartPark camera; the calibration being edited is the active
  // camera's.
  const [complex, setComplexState] = useState(() => loadComplex());
  const setComplex = useCallback((next) => { setComplexState(next); saveComplex(next); }, []);
  const [satellite, setSatellite] = useState(null); // { blob, url }
  const [openPicture, setOpenPicture] = useState(null);
  const [linking, setLinking] = useState(false);
  const hasComplex = Boolean(complex);
  useEffect(() => {
    if (!hasComplex) { setSatellite(null); return undefined; }
    let gone = false;
    loadPhoto("complex").then((blob) => { if (!gone && blob) setSatellite((old) => { if (old) URL.revokeObjectURL(old.url); return { blob, url: URL.createObjectURL(blob) }; }); });
    return () => { gone = true; };
  }, [hasComplex]);
  const activeCam = complex?.cameras?.find((c) => c.id === complex.activeId) || null;
  const complexRef = useRef({});
  complexRef.current = { complex, activeCam, calibration };
  const addSatellite = async (file) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image(); img.src = url; await img.decode();
    await savePhoto(file, "complex");
    setSatellite({ blob: file, url });
    // The lot already mapped becomes the complex's first camera.
    const first = newCamera("Camera 1", calibration);
    setComplex({ version: 1, aspect: img.naturalWidth / img.naturalHeight, cameras: [first], activeId: first.id });
  };
  const removeComplex = () => {
    if (!window.confirm("Remove the satellite picture? Every camera keeps working on its own; the camera on screen stays.")) return;
    setComplex(null);
  };
  // Switch camera: the current camera's map, picture and last reading are
  // kept; the other camera's map and picture come back.
  const switchCamera = async (id) => {
    const c = complexRef.current.complex;
    if (!c || id === c.activeId) return;
    const snapshot = liveRef.current.streaming && liveRef.current.statuses?.size ? { at: Date.now(), statuses: [...liveRef.current.statuses.entries()] } : undefined;
    const cameras = c.cameras.map((cam) => (cam.id === c.activeId ? { ...cam, calibration, ...(snapshot ? { snapshot } : {}) } : cam));
    const photo = await loadPhoto();
    if (photo && c.activeId) await savePhoto(photo, `cam:${c.activeId}`);
    const next = cameras.find((cam) => cam.id === id);
    setComplex({ ...c, cameras, activeId: id });
    setCalibrationState(normalizeCalibration(next.calibration));
    const blob = await loadPhoto(`cam:${id}`);
    if (blob) { await savePhoto(blob); setOpenPicture({ blob, nonce: Date.now() }); } else setOpenPicture({ stop: true, nonce: Date.now() });
  };
  const addCamera = async () => {
    const c = complexRef.current.complex;
    const name = window.prompt("Name of this camera's lot (e.g. North lot)", `Camera ${c.cameras.length + 1}`);
    if (name === null) return;
    const cam = newCamera(name || `Camera ${c.cameras.length + 1}`);
    const withNew = { ...c, cameras: [...c.cameras, cam] };
    setComplex(withNew);
    complexRef.current.complex = withNew;
    await switchCamera(cam.id);
  };
  const renameCamera = (id) => {
    const c = complexRef.current.complex;
    const cam = c.cameras.find((x) => x.id === id);
    const name = window.prompt("Name of this camera's lot", cam?.name || "");
    if (name) setComplex({ ...c, cameras: c.cameras.map((x) => (x.id === id ? { ...x, name: name.slice(0, 24) } : x)) });
  };
  const saveLink = (link) => {
    const c = complexRef.current.complex;
    setComplex({ ...c, cameras: c.cameras.map((x) => (x.id === c.activeId ? { ...x, link, calibration } : x)) });
    setLinking(false);
  };
  // The active camera's map is kept in the complex as it changes.
  useEffect(() => {
    const c = complexRef.current.complex;
    if (!c?.activeId) return;
    const t = setTimeout(() => setComplex({ ...c, cameras: c.cameras.map((x) => (x.id === c.activeId ? { ...x, calibration } : x)) }), 800);
    return () => clearTimeout(t);
  }, [calibration, setComplex]);
  // The whole complex as one map (satellite %), with occupancy.
  const complexView = useMemo(() => {
    if (!complex || !activeCam) return null;
    const { calibration: cal, areas } = complexCalibration(complex, { id: activeCam.id, calibration });
    if (!cal.stalls.length) return null;
    return { calibration: cal, lot: deriveLot(cal), areas };
  }, [complex, activeCam, calibration]);
  const graph = useMemo(() => buildLaneGraph(lot.lanes), [lot]);
  const fromEntrance = useMemo(() => distancesFrom(graph, lot.entrance), [graph, lot]);

  // ------------------------------------------------------------- live feed
  const pendingEvents = useRef([]);
  const lastIngest = useRef(0);
  const liveRef = useRef(live);
  liveRef.current = live;

  // --------------------------------------------------- campus live feeds
  // Staff attach a camera to a lot of the campus map: the Camera tab maps
  // that lot; its readings become the lot's free spaces on the map.
  const [feeds, setFeedsState] = useState(() => loadFeeds());
  const setFeeds = useCallback((fn) => setFeedsState((prev) => { const next = typeof fn === "function" ? fn(prev) : fn; saveFeeds(next); return next; }), []);
  const [feedSetup, setFeedSetup] = useState(null); // the feed being set up in the Camera tab
  const [activeFeedId, setActiveFeedId] = useState(null); // the feed this camera is running as
  const activeFeed = feeds.find((f) => f.id === activeFeedId) || null;
  const statusTime = useReadingClock(Boolean(activeFeed) && tab === "camera");
  const [showInside, setShowInside] = useState(null);
  const [camHost] = useState(() => { const d = document.createElement("div"); d.className = "flex min-h-[70vh] flex-1 flex-col"; return d; }); // { id, nonce }: open a lot's guide in the Staff view
  // Setting up a lot's feed, in steps: "aerial" (a satellite / aerial picture
  // of the lot, its spaces mapped: the lot's 3D animation), "camera" (the
  // lot's camera, its spaces mapped), then "link" (4+ matching ground points:
  // the camera's readings land on the satellite picture's spaces).
  const [aerialUrl, setAerialUrl] = useState(null);
  const frameBlob = useCallback(async () => {
    try { return frame?.url ? await (await fetch(frame.url)).blob() : await loadPhoto(); } catch { return null; }
  }, [frame]);
  const resetCamera = (cal = EMPTY_CALIBRATION, blob = null) => {
    setCalibrationState(normalizeCalibration(cal));
    setOpenPicture(blob ? { blob, nonce: Date.now() } : { stop: true, nonce: Date.now() });
  };
  const addFeed = useCallback((osm, lot) => {
    setFeedSetup({ ...newFeed(osm, lot), stage: "aerial" });
    setActiveFeedId(null);
    resetCamera();
  }, []);
  const openFeed = useCallback(async (feed) => {
    setActiveFeedId(null);
    if (feed.camera) {
      setFeedSetup({ ...feed, stage: "camera", aerialCal: feed.calibration });
      resetCamera(feed.camera.calibration, await feedPictures.load(`${feed.id}:camera`));
    } else {
      setFeedSetup({ ...feed, stage: "camera" });
      resetCamera(feed.calibration || EMPTY_CALIBRATION, await feedPictures.load(feed.id));
    }
  }, []);
  // Step 1 done: keep the satellite picture and its spaces; on to the camera.
  const aerialDone = useCallback(async ({ blob, calibration: aerialCal, geo = null }) => {
    const f = feedSetup;
    if (blob) await feedPictures.save(f.id, blob);
    setFeedSetup({ ...f, stage: "camera", aerialCal, aerialGeo: geo });
    resetCamera();
  }, [feedSetup]);
  // A lot from an aerial photo alone (no camera): saved for every driver; its spaces
  // start unknown and drivers' check-ins fill them in. Staff line it up on the map from its corners.
  const savePhotoLot = useCallback(async ({ blob, calibration: cal, geo = null }) => {
    const f = feedSetup;
    if (!f) return;
    if (blob) await feedPictures.save(f.id, blob);
    const { stage, aerialCal, cameraCal, aerialGeo, ...rest } = f; // eslint-disable-line no-unused-vars
    // aligning: the photo shows on the map until staff line it up and press Done.
    const lot = { ...rest, calibration: withFeedId(cal, f.id), handBuilt: true, aerial: true, geo, aligning: !geo, camera: null, reading: null, updatedAt: new Date().toISOString(), share: "saving" };
    setFeeds((prev) => [...prev.filter((x) => x.id !== f.id), lot]);
    setFeedSetup(null);
    shareLot(lot);
  }, [feedSetup, setFeeds]); // eslint-disable-line react-hooks/exhaustive-deps
  const skipAerial = useCallback(() => { setFeedSetup((f) => ({ ...f, stage: "camera", aerialCal: null })); resetCamera(); }, []);
  // Step 2 done: with a satellite picture, match the camera to it; else save.
  const saveFeedSetup = useCallback(async () => {
    const f = feedSetup;
    if (!f) return;
    const blob = await frameBlob();
    if (f.aerialCal) {
      if (blob) await feedPictures.save(`${f.id}:camera`, blob);
      const aerialBlob = await feedPictures.load(f.id);
      setAerialUrl((old) => { if (old) URL.revokeObjectURL(old); return aerialBlob ? URL.createObjectURL(aerialBlob) : null; });
      setFeedSetup({ ...f, stage: "link", cameraCal: calibration });
      return;
    }
    const live = liveRef.current;
    const reading = live.camera && live.statuses?.size ? readingFrom(calibration, live.statuses) : null;
    const { stage, aerialCal, cameraCal, ...rest } = f; // eslint-disable-line no-unused-vars
    setFeeds((prev) => [...prev.filter((x) => x.id !== f.id), { ...rest, calibration, reading, aerial: false, camera: null, updatedAt: new Date().toISOString() }]);
    if (blob) await feedPictures.save(f.id, blob);
    setActiveFeedId(f.id);
    setFeedSetup(null);
    setShowInside({ id: f.id, nonce: Date.now() });
  }, [feedSetup, calibration, frameBlob, setFeeds]);
  // Step 3: the link saved; the feed is complete.
  const saveFeedLink = useCallback((link) => {
    const f = feedSetup;
    const statuses = mapToAerial(f.aerialCal, f.cameraCal, link, liveRef.current.statuses);
    const reading = liveRef.current.camera ? readingFrom(f.aerialCal, statuses) : null;
    const { stage, aerialCal, cameraCal, aerialGeo, ...rest } = f; // eslint-disable-line no-unused-vars
    setFeeds((prev) => [...prev.filter((x) => x.id !== f.id), { ...rest, calibration: aerialCal, aerial: true, geo: aerialGeo || null, camera: { calibration: cameraCal, link }, reading, updatedAt: new Date().toISOString() }]);
    setActiveFeedId(f.id);
    setFeedSetup(null);
    setShowInside({ id: f.id, nonce: Date.now() });
  }, [feedSetup, setFeeds]);
  // A lot of the campus map built by hand: its spaces become the lot's guide
  // for drivers and staff (made-up cars, shown as DEMO, until a camera is added).
  // It is placed by itself at its real size where its spaces sit on the
  // map's parking and its buildings on the map's buildings.
  const saveHandBuilt = useCallback(({ osm, lot, feed }, cal) => {
    const { builtIn, demo, statuses, ...base } = feed || newFeed(osm, lot); // eslint-disable-line no-unused-vars
    const found = onShapeMap(osm, lot, cal) || fitOnMap(osm, cal);
    const fit = found && found.fit >= 0.5 ? found : null; // else stretched over the lot picked, as before
    const f = {
      ...base, calibration: withFeedId(cal, base.id), handBuilt: true, aerial: true, camera: null, reading: null, updatedAt: new Date().toISOString(), share: "saving",
      ...(fit ? { lotId: fit.lotId, lotIds: fit.lotIds, lotName: fit.lotName || base.lotName, auto: fit.auto, placement: undefined } : { auto: null, lotIds: undefined, placement: feed ? base.placement : undefined }),
    };
    setFeeds((prev) => [...prev.filter((x) => x.id !== f.id), f]);
    setBuilding(false);
    setShowInside({ id: f.id, nonce: Date.now() });
    shareLot(f);
    return f;
  }, [setFeeds]); // eslint-disable-line react-hooks/exhaustive-deps
  // The place last open on the campus map, and a lot built on the Lot plan
  // screen that fits it (offered to show on that map).
  const placeRef = useRef(null);
  const feedsRef = useRef(feeds);
  feedsRef.current = feeds;
  const calRef = useRef(calibration);
  calRef.current = calibration;
  const [handOffer, setHandOffer] = useState(null); // { osm, fit } | { none: placeName }
  const planOnMap = (cal) => { const id = cal?.handBuilt?.feedId; return id ? feedsRef.current.find((f) => f.id === id) || null : null; };
  const onPlaceLoaded = useCallback((osm) => {
    placeRef.current = osm;
    const cal = calRef.current;
    if (!cal?.handBuilt || planOnMap(cal)) { setHandOffer(null); return; }
    const fit = fitOnMap(osm, cal);
    setHandOffer(fitsPlace(fit) ? { osm, fit } : null);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // The Lot plan's hand-built lot onto the map of a place.
  const putPlanOnMap = useCallback((osm, cal) => {
    const fit = fitOnMap(osm, cal);
    if (!fit) return null;
    const old = planOnMap(cal);
    const lot = osm.parking.find((x) => x.id === fit.lotId) || { id: fit.lotId, name: fit.lotName };
    const f = saveHandBuilt({ osm, lot, feed: old }, cal);
    setCalibrationState(normalizeCalibration(f.calibration));
    setHandOffer(null);
    return f;
  }, [saveHandBuilt]); // eslint-disable-line react-hooks/exhaustive-deps
  // Saved on the server too, so every driver's phone sees it (kept here if that fails).
  const shareLot = useCallback((f) => {
    publishLot(f)
      .then(() => setFeeds((prev) => prev.map((x) => (x.id === f.id ? { ...x, share: "shared", shareError: null } : x))))
      .catch((e) => setFeeds((prev) => prev.map((x) => (x.id === f.id ? { ...x, share: "local", shareError: String(e?.message || e) } : x))));
  }, [setFeeds]);
  const shareTimer = useRef(null);
  // Staff line a live lot's spaces up with the lot on the campus map.
  const placeFeed = useCallback((feed, placement) => {
    // A lot built into the app, lined up here: this device's copy (saved for everyone too).
    setFeeds((prev) => (prev.some((f) => f.id === feed.id) ? prev.map((f) => (f.id === feed.id ? { ...f, placement } : f)) : [...prev, { ...feed, builtIn: undefined, demo: undefined, statuses: undefined, reading: null, placement }]));
    if (feed.handBuilt || feed.cameraLot) { // lined up: save it for everyone once the buttons stop
      clearTimeout(shareTimer.current);
      shareTimer.current = setTimeout(() => shareLot({ ...feed, placement }), 1200);
    }
  }, [setFeeds, shareLot]);
  // A lot's plan changed on the map (staff added an entrance): saved here and for everyone.
  const updateFeed = useCallback((feed, patch) => {
    const next = { ...feed, builtIn: undefined, demo: undefined, statuses: undefined, reading: null, ...patch, updatedAt: new Date().toISOString() };
    setFeeds((prev) => (prev.some((f) => f.id === feed.id) ? prev.map((f) => (f.id === feed.id ? { ...f, ...patch, updatedAt: next.updatedAt } : f)) : [...prev, next]));
    if (feed.handBuilt || feed.cameraLot) { clearTimeout(shareTimer.current); shareTimer.current = setTimeout(() => shareLot(next), 1200); }
  }, [setFeeds, shareLot]);
  const removeFeed = useCallback((feed) => {
    if (!window.confirm(`Remove the live feed from ${feed.lotName || "this lot"}?`)) return;
    setFeeds((prev) => prev.filter((x) => x.id !== feed.id));
    if (feed.handBuilt || feed.cameraLot) unpublishLot(feed).catch(() => {});
    feedPictures.remove(feed.id);
    feedPictures.remove(`${feed.id}:camera`);
    setActiveFeedId((id) => (id === feed.id ? null : id));
  }, [setFeeds]);
  // While this camera runs as a feed, its readings go to that lot (every 2 s).
  const [assist,setAssist] = useState(null);
  useEffect(() => {
    if (!assist) return undefined;
    if (assist.id !== activeFeedId || !live.camera || !staffUser || feedSetup) { setAssist(null); return undefined; }
    const timer = setTimeout(() => setAssist(null),Math.max(0,assist.expires-Date.now()));
    return () => clearTimeout(timer);
  },[assist,activeFeedId,live.camera,staffUser,feedSetup]);
  const lastFeedWrite = useRef(0);
  const sharedPlan = useRef({ key: "", at: 0 });
  useEffect(() => {
    if (!activeFeedId || feedSetup || !live.statuses?.size || !live.camera) return;
    const now = Date.now();
    if (now - lastFeedWrite.current < 2000) return;
    lastFeedWrite.current = now;
    const cur = feedsRef.current.find((f) => f.id === activeFeedId);
    if (!cur || cur.handBuilt) return;
    // With a satellite picture, the camera's readings land on its spaces.
    const next = cur.camera
      ? { ...cur, cameraLot: true, camera: { ...cur.camera, calibration }, reading: readingFrom(cur.calibration, mapToAerial(cur.calibration, calibration, cur.camera.link, live.statuses), now) }
      : { ...cur, cameraLot: true, calibration, reading: readingFrom(calibration, live.statuses, now) };
    // Only paired test devices can read the camera measurements. No phone
    // coordinates, camera identifiers or images are sent with a reading.
    const publish = async () => {
      let packet;
      if (assist && staffUser) {
        try {
          packet = await sealCars(assist,next,live.tracks,lot,cur.camera ? deriveLot(cur.calibration) : lot);
        } catch { /* retain ordinary occupancy if camera assistance fails */ }
      }
      if (lastFeedWrite.current === now && broadcastingId.current === next.id)
        await publishReading(next,fetch,packet);
    };
    recordOccupancy(next);
    setFeeds((prev) => prev.map((f) => (f.id === activeFeedId ? next : f)));
    // Every driver's phone gets it too: the lot's plan (again when its spaces change) and each reading.
    const planKey = `${next.id}:${next.calibration.stalls.map((st) => st.id).join(",")}:${JSON.stringify(next.placement || {})}`;
    if (sharedPlan.current.key !== planKey && now - sharedPlan.current.at > 10000) {
      sharedPlan.current = { key: planKey, at: now, pending: true };
      publishLot(next).then(() => { sharedPlan.current.pending = false; publish(); }).catch(() => { sharedPlan.current = { key: "", at: now }; });
    } else if (sharedPlan.current.key === planKey && !sharedPlan.current.pending) publish();
  }, [live, activeFeedId, feedSetup, calibration, setFeeds, assist, staffUser, lot]);

  const broadcastingId = useRef(null);
  useEffect(() => {
    const previous = broadcastingId.current;
    broadcastingId.current = live.camera && !feedSetup ? activeFeedId : null;
    if (!previous || previous === broadcastingId.current) return;
    lastFeedWrite.current = 0;
    const feed = feedsRef.current.find(f => f.id === previous);
    if (!feed?.reading) return;
    const offline = { ...feed, reading: { ...readingFrom(feed.calibration, new Map()), online: false } };
    setFeeds(list => list.map(f => f.id === previous ? offline : f));
    publishReading(offline);
  }, [live.camera, activeFeedId, feedSetup, setFeeds]);

  const onLiveUpdate = useCallback((raw) => {
    if (raw.frame) { setFrame(raw.frame); return; }
    if (!raw.tracks) return;
    const update = raw;
    setLive({ tracks: update.tracks, statuses: update.statuses, streaming: update.streaming, still: update.still, camera: update.camera });
    if (update.events?.length) {
      pendingEvents.current.push(...update.events);
      setEvents((prev) => [...update.events.map((e, i) => ({ ...e, key: `${e.occurred_at}-${e.vehicle_id}-${e.type}-${i}` })), ...prev].slice(0, 60));
    }
    // Parking sessions are written at most once a second.
    const now = Date.now();
    if (now - lastIngest.current > 1000 || update.events?.some((e) => e.type === "exit")) {
      lastIngest.current = now;
      const batch = pendingEvents.current;
      pendingEvents.current = [];
      vehicleSessions.ingest(update.tracks.filter((t) => t.vehicle_id), batch);
    }
  }, [vehicleSessions.ingest]);

  const mode = source === "auto" ? (live.streaming ? "camera" : "sim") : source;

  // Photo backdrop in plan coordinates. Without lot corners the plan IS the
  // camera picture (scaled by its aspect); with them the picture is un-tilted.
  useEffect(() => {
    if (!frame || !lot.rectified) { setWarped(null); return undefined; }
    let cancelled = false;
    const timer = setTimeout(() => {
      warpFrameToPlan(frame.url, lot).then((w) => {
        if (cancelled) { URL.revokeObjectURL(w.href); return; }
        setWarped((old) => { if (old) setTimeout(() => URL.revokeObjectURL(old.href), 2000); return w; });
      }).catch(() => {});
    }, 200);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [frame, lot]);
  const backdrop = useMemo(() => {
    if (!frame || calibration.sample) return null;
    if (lot.rectified) return warped;
    return { href: frame.url, x: 0, y: 0, w: 100 * (calibration.aspect || frame.width / frame.height), h: 100 };
  }, [frame, lot, warped, calibration.aspect, calibration.sample]);

  // ------------------------------------------------------------- simulation
  const simRef = useRef(null);
  // The guide demo starts from the real lot: the cars the camera sees parked
  // stay where they are (in their real colours), and new arrivals are guided
  // to the best free space along the aisles.
  const inSim = mode === "sim";
  useEffect(() => {
    if (!lot.stalls.length) { simRef.current = null; setSim({ tracks: [], statuses: EMPTY_MAP }); return; }
    const real = liveRef.current;
    let seed = null;
    if (real.statuses?.size) {
      seed = new Map();
      const byId = new Map(real.tracks.map((t) => [t.vehicle_id, t]));
      for (const [stallId, st] of real.statuses) {
        if (st.status === "occupied") seed.set(stallId, { vehicle_id: st.vehicle_id || undefined, color: byId.get(st.vehicle_id)?.color });
      }
    }
    // Guided arrivals take the same "best space" the guide recommends.
    const rank = lot.entrance || lot.building ? (stall) => stallCost(lot, graph, stall, fromEntrance) : null;
    simRef.current = createSimulation(lot, graph, { arrivalsPerMinute: simRate, seed, rank });
    setSim({ tracks: simRef.current.tracks(), statuses: simRef.current.statuses() });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lot, graph, inSim]);
  useEffect(() => { simRef.current?.setRate(simRate); }, [simRate]);

  useEffect(() => {
    if (tab !== "lot" || mode !== "sim" || !simRunning || !simRef.current) return undefined;
    let raf;
    let last = performance.now();
    let lastPaint = 0;
    const loop = (t) => {
      const dt = (t - last) / 1000;
      last = t;
      const s = simRef.current;
      if (s) {
        const ev = s.step(dt);
        if (ev.length) setEvents((prev) => [...ev.map((e, i) => ({ ...e, key: `${e.occurred_at}-${e.vehicle_id}-${e.type}-${i}-${Math.random()}` })), ...prev].slice(0, 60));
        if (t - lastPaint > 33) {
          lastPaint = t;
          setSim({ tracks: s.tracks(), statuses: s.statuses() });
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [tab, mode, simRunning, lot]);

  const simManual = (fn) => {
    const s = simRef.current;
    if (!s) return;
    const ev = fn(s);
    if (ev.length) setEvents((prev) => [...ev.map((e, i) => ({ ...e, key: `${e.occurred_at}-${e.vehicle_id}-${i}-${Math.random()}` })), ...prev].slice(0, 60));
    setSim({ tracks: s.tracks(), statuses: s.statuses() });
  };

  // ------------------------------------------------------------- plan data
  const shown = mode === "camera" ? live : sim;
  // Real occupancy: the camera when it runs, otherwise the plan's own traffic.
  // Every number on every screen comes from this; the Guide demo only animates.
  const realStatuses = live.streaming ? live.statuses : sim.statuses;
  const counts = occupancyCounts(lot.stalls, realStatuses);
  const occupied = counts.taken;
  const occupiedKey = lot.stalls.map((s) => ({ occupied: 1, unknown: 2 }[shown.statuses.get(s.id)?.status] || 0)).join("");
  const recommended = useMemo(() => recommendStall(lot, graph, shown.statuses, lot.entrance, fromEntrance),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lot, graph, fromEntrance, occupiedKey]);
  const route = useMemo(() => (recommended && lot.entrance ? routeToStall(lot, graph, recommended) : []), [lot, graph, recommended]);
  // The driver screen always follows the real lot (camera), not the demo
  // traffic; where the numbers come from is shown on it.
  const driverSource = live.streaming ? (live.still ? "photo" : "live") : "simulated";
  const driverTracks = useMemo(() => (live.streaming ? live.tracks.filter((t) => t.ground && t.vehicle_id) : []), [live]);
  // A complex: the Driver tab shows the whole complex on the satellite map.
  const complexLive = useMemo(() => {
    if (!complexView) return null;
    const { statuses, sources } = complexStatuses(complex, complexView.calibration, live.streaming ? { cameraId: complex.activeId, statuses: live.statuses } : null);
    const cam = activeCam?.link?.H ? activeCam : null;
    const tracks = cam && live.streaming
      ? driverTracks.map((t) => ({ ...t, ground: cameraLotToSiteLot(lot, complexView.lot, cam.link, t.ground) })).filter((t) => t.ground)
      : [];
    return { statuses, sources, tracks, areas: areaCounts(complexView.areas, statuses) };
  }, [complexView, complex, live, activeCam, driverTracks, lot]);
  const complexGraph = useMemo(() => (complexView ? buildLaneGraph(complexView.lot.lanes) : null), [complexView]);
  const complexFrom = useMemo(() => (complexView ? distancesFrom(complexGraph, complexView.lot.entrance) : null), [complexView, complexGraph]);
  const complexBackdrop = useMemo(() => (complexView && satellite ? { href: satellite.url, x: 0, y: 0, w: 100 * (complex.aspect || 1.5), h: 100 } : null), [complexView, satellite, complex?.aspect]);
  const showComplex = Boolean(complexView && complexBackdrop);
  const areasKey = JSON.stringify(complexLive?.areas?.map((a) => [a.open, a.taken, a.unknown]) || []);
  const driverLot = useMemo(() => (showComplex ? { ...complexView.lot, campus: true, areas: complexLive.areas } : lot),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [showComplex, complexView, lot, areasKey]);
  const { scene, features, rect: sceneRect } = useScene(tab === "driver" ? (showComplex ? complexBackdrop : backdrop) : null, driverLot);
  useEffect(() => {
    if (!import.meta.env.DEV) return undefined;
    window.__smartparkComplex = () => ({ stalls: complexView?.calibration.stalls || [], statuses: [...(complexLive?.statuses || new Map()).entries()], areas: complexLive?.areas || [] });
    return () => { delete window.__smartparkComplex; };
  }, [complexView, complexLive]);
  const lotTracks = useMemo(() => shown.tracks.filter((t) => t.ground && t.vehicle_id), [shown.tracks]);
  const selectedTrack = lotTracks.find((t) => t.key === selected);

  const status = live.streaming
    ? `Camera: ${live.tracks.filter((t) => t.state !== "lost").length} vehicles tracked`
    : calibration.stalls.length ? `${calibration.stalls.length} stalls mapped` : "Lot not mapped yet";

  if (roleOf(tab) === "staff" && !staffUser) return <StaffLogin onBack={() => setTab("world")} />;
  return (
    <div className="flex min-h-screen flex-col bg-[#0b111b] text-white">
      {editGranted && (
        <div role="status" className="fixed inset-x-3 top-3 z-[2000] mx-auto max-w-md rounded-2xl bg-emerald-500 px-4 py-3 text-sm font-semibold text-emerald-950 shadow-2xl">
          This device can now edit that lot (Staff → Camera lots). <button onClick={() => setEditGranted(null)} className="ml-2 underline">OK</button>
        </div>
      )}
      {/* On the map, SmartPark World's own header carries Drivers / Staff and the other screens. */}
      {tab !== "world" && tab !== "explore" && <TopBar tab={tab} setTab={setTab} status={status} />}
      {building && (
        <LotBuilder onClose={() => setBuilding(false)} initial={building.feed?.calibration?.handBuilt || (building === true && calibration.handBuilt) || null} lotName={building.lot?.name || ""}
          shape={building.lot ? shapeOf(building.osm, building.lot) : null}
          onBuild={(cal) => {
            if (building.lot) { saveHandBuilt(building, cal); return; }
            // Built on the Lot plan screen: the Guide shows it, and the
            // Drivers and Staff maps too (where it was shown before, or the
            // place open on the map when it fits there).
            const old = planOnMap(calibration);
            const osm = placeRef.current;
            const kept = withFeedId(cal, old?.id);
            setCalibrationState(normalizeCalibration(kept)); setBuilding(false); setTab("driver");
            if (old) {
              const f = { ...old, calibration: kept, updatedAt: new Date().toISOString(), share: "saving" };
              const fit = osm && (here(osm, old) ? fitOnMap(osm, kept) : null);
              Object.assign(f, fit ? { lotId: fit.lotId, lotIds: fit.lotIds, auto: fit.auto, placement: undefined } : { auto: null });
              setFeeds((prev) => prev.map((x) => (x.id === f.id ? f : x)));
              shareLot(f);
            } else if (osm) {
              const fit = fitOnMap(osm, kept);
              if (fitsPlace(fit)) putPlanOnMap(osm, kept);
            }
          }} />
      )}

      {/* The camera keeps running while the plan is open, so the plan stays live. */}
      <main className={tab === "camera" ? "flex flex-1 flex-col gap-3 p-3 lg:p-4" : "hidden"}>
        {!feedSetup && activeFeed && (
          <section className="flex flex-wrap items-center gap-2 rounded-xl border border-brand-500/30 bg-brand-500/[0.05] px-3 py-2 text-xs text-brand-100">
            <b>{activeFeed.lotName || "Camera lot"}</b>
            <span>{availabilityText(availability(activeFeed, statusTime))}</span>
            {live.streaming && !live.camera && <span>Preview only · No live updates</span>}
            {staffUser && live.camera && window.crypto?.subtle && (assist ? <>
              <label>Private pilot code <input readOnly onFocus={e=>e.target.select()} value={assist.code} className="w-48 rounded bg-black/30 p-2 font-mono" /></label>
              <button onClick={()=>setAssist(null)} className="min-h-11 px-2">Stop sharing</button>
              <span>Only share with authorized testers. Code holders can read moving car positions for up to 15 minutes.</span>
            </> : <button onClick={()=>setAssist(startAssist(activeFeed.id))} className="min-h-11 px-2">Share car positions · 15 min pilot</button>)}
            <button onClick={() => setActiveFeedId(null)} className="ml-auto rounded-md px-2 py-1 ring-1 ring-brand-400/40 hover:bg-white/5">Stop feed</button>
          </section>
        )}
        <ComplexBar
          complex={complex}
          activeId={complex?.activeId}
          onAddSatellite={addSatellite}
          onRemove={removeComplex}
          onSwitch={switchCamera}
          onAddCamera={addCamera}
          onRename={renameCamera}
          onLink={() => setLinking(true)}
          canLink={Boolean(frame && satellite && calibration.stalls.length)}
          onShow={() => setTab("driver")}
        />
        {linking && frame && satellite && (
          <CameraLinkDialog
            cameraUrl={frame.url}
            siteUrl={satellite.url}
            cameraStalls={calibration.stalls}
            otherStalls={(complexView?.calibration.stalls || []).filter((s) => s.camera !== complex?.activeId)}
            initial={activeCam?.link}
            cameraAspect={frame.width / frame.height}
            onClose={() => setLinking(false)}
            onSave={saveLink}
          />
        )}
        <CameraSlot host={camHost} active={!(feedSetup && tab === "staff")} className="flex min-h-[70vh] flex-1 flex-col" />
        {createPortal(
          <LiveCamera
            calibration={calibration}
            onCalibrationChange={setCalibration}
            lot={lot}
            openPicture={openPicture}
            onUpdate={onLiveUpdate}
            assignVehicleId={vehicleSessions.assignVehicleId}
            remoteCode={remoteCode}
            onRemoteCodeChange={setRemoteCode}
            visible={tab === "camera" || Boolean(feedSetup && tab === "staff")}
          />,
          camHost,
        )}
        {calibration.sample && (
          <p className="rounded-md border border-violet-500/40 bg-violet-500/10 px-3 py-2 text-xs text-violet-200">
            The sample lot is loaded. Use <b>Clear map</b> and draw your own stalls to map the lot in your camera picture.
          </p>
        )}
      </main>

      {feedSetup?.stage === "link" && frame && aerialUrl && (
        <FeedMatch cameraUrl={frame.url} aerialUrl={aerialUrl} cameraCal={feedSetup.cameraCal} aerialCal={feedSetup.aerialCal}
          onSave={saveFeedLink} onBack={() => setFeedSetup((f) => ({ ...f, stage: "camera" }))} onManual={() => setFeedSetup((f) => ({ ...f, stage: "link4" }))} />
      )}
      {feedSetup?.stage === "link4" && frame && aerialUrl && (
        <CameraLinkDialog
          cameraUrl={frame.url}
          siteUrl={aerialUrl}
          cameraStalls={feedSetup.cameraCal?.stalls || []}
          otherStalls={feedSetup.aerialCal?.stalls || []}
          initial={feedSetup.camera?.link}
          cameraAspect={frame.width / frame.height}
          onClose={() => setFeedSetup((f) => ({ ...f, stage: "link" }))}
          onSave={saveFeedLink}
        />
      )}
      {(tab === "explore" || tab === "world") && (
        <main className="flex flex-1 flex-col">
          <Suspense fallback={<p className="p-6 text-sm text-neutral-400">Loading the world map…</p>}>
            <WorldExplore key={tab} feeds={feeds} staff={tab === "explore"} tabs={tab === "explore" ? ROLES.staff.filter((t) => t.key !== "explore") : []}
              onRole={(r) => setTab(r === "staff" ? "explore" : "world")} onTab={setTab} />
          </Suspense>
        </main>
      )}
      {(tab === "campus" || tab === "staff") && (
        <main className="flex flex-1 flex-col">
          <Suspense fallback={<p className="p-6 text-sm text-neutral-400">Loading 3D…</p>}>
            <CampusView mode={tab === "staff" ? "staff" : "user"} feeds={feeds} activeFeedId={activeFeedId}
              onAddFeed={addFeed} onOpenFeed={openFeed} onRemoveFeed={removeFeed}
              feedSetup={feedSetup} setupSpaces={calibration.stalls.length} onSaveFeed={saveFeedSetup} onCancelFeed={() => setFeedSetup(null)}
              onAerialDone={aerialDone} onSkipAerial={skipAerial} onSavePhotoLot={savePhotoLot}
              cameraSlot={<CameraSlot host={camHost} active={Boolean(feedSetup) && tab === "staff"} className="flex min-h-[640px] flex-col" />}
              showInside={showInside} onPlaceFeed={placeFeed} onUpdateFeed={updateFeed} onBuildLot={(o, l, f) => setBuilding({ osm: o, lot: l, feed: f })} onPlaceLoaded={onPlaceLoaded} />
          </Suspense>
          {handOffer && (
            <div className="fixed inset-x-3 bottom-20 z-40 mx-auto max-w-md rounded-xl border border-brand-400/40 bg-[#101826]/95 p-3 text-sm text-neutral-200 shadow-xl backdrop-blur">
              <p>Your lot built by hand ({calibration.stalls.length} spaces) fits the parking at <b>{handOffer.osm.name || "this place"}</b>: {Math.round(handOffer.fit.fit * 100)}% of its spaces sit on the map&apos;s parking{handOffer.fit.buildingFit === null ? "" : ` and ${Math.round(handOffer.fit.buildingFit * 100)}% of its buildings on the map's buildings`}.</p>
              <div className="mt-2 flex gap-2">
                <button onClick={() => putPlanOnMap(handOffer.osm, calibration)} className="rounded-md bg-brand-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-400">Show it on this map</button>
                <button onClick={() => setHandOffer(null)} className="rounded-md px-3 py-1.5 text-xs text-neutral-300 ring-1 ring-white/15 hover:bg-white/5">Not here</button>
              </div>
            </div>
          )}
        </main>
      )}

      {tab === "driver" && (
        <main className="flex flex-1 flex-col">
          {lot.stalls.length || showComplex ? (
            <DriverView
              lot={driverLot}
              graph={showComplex ? complexGraph : graph}
              fromEntrance={showComplex ? complexFrom : fromEntrance}
              statuses={showComplex ? complexLive.statuses : realStatuses}
              tracks={showComplex ? complexLive.tracks : driverTracks}
              source={driverSource}
              backdrop={showComplex ? complexBackdrop : backdrop}
              scene={scene}
              features={features}
              sceneRect={sceneRect}
            />
          ) : (
            <EmptyLot onSample={() => setCalibrationState(sampleCalibration())} onCamera={() => setTab("camera")} onBuild={() => setBuilding(true)} />
          )}
        </main>
      )}

      {tab === "lot" && (
        <main className="grid flex-1 gap-3 p-3 lg:grid-cols-[minmax(0,1fr)_340px] lg:p-4">
          <section className="flex min-h-[60vh] flex-col overflow-hidden rounded-xl border border-neutral-800 bg-[#121a27]">
            <div className="flex flex-wrap items-center gap-2 border-b border-neutral-800 px-3 py-2">
              <span className="text-[10px] font-semibold tracking-[0.2em] text-neutral-500">LOT PLAN</span>
              <span className="text-[11px] text-neutral-400">
                {calibration.sample ? "sample lot" : calibration.handBuilt ? "built by hand" : lot.rectified ? "true-to-scale (calibrated)" : "as seen by the camera"}
              </span>
              <button onClick={() => setBuilding(true)} className="rounded-md px-2 py-0.5 text-[11px] text-brand-200 ring-1 ring-brand-400/40 hover:bg-brand-500/10">{calibration.handBuilt ? "Edit by hand" : "Build by hand"}</button>
              {calibration.handBuilt && (planOnMap(calibration)
                ? <span className="text-[11px] text-green-300">On the campus map: {planOnMap(calibration).placeName || "saved"}{planOnMap(calibration).share === "shared" ? " · saved for every phone" : planOnMap(calibration).share === "local" ? " · this device only (server not reached)" : ""}</span>
                : <button onClick={() => {
                    const osm = placeRef.current;
                    if (!osm) { window.alert("Open the place on the Camera lots map first (search for it there); then come back and press this again."); setTab("staff"); return; }
                    const fit = fitOnMap(osm, calibration);
                    if (!fit) { window.alert(`This lot doesn't fit any parking on the map of ${osm.name || "the place open"}. Open the right place on the Camera lots map first.`); return; }
                    if (!fitsPlace(fit) && !window.confirm(`This lot doesn't match the map of ${osm.name || "the place open"} well: ${Math.round(fit.fit * 100)}% of its spaces sit on mapped parking${fit.buildingFit === null ? "" : ` and ${Math.round(fit.buildingFit * 100)}% of its buildings on mapped buildings`}. Put it there anyway? (You can turn and move it on the Staff map.)`)) return;
                    putPlanOnMap(osm, calibration);
                  }} className="rounded-md bg-brand-500 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-brand-400">Show on the campus map</button>)}
              <div className="ml-auto flex items-center gap-1 rounded-md border border-neutral-800 bg-neutral-900 p-0.5 text-[11px]">
                <SourceBtn active={mode === "camera"} disabled={!live.streaming} onClick={() => setSource("camera")} title={live.streaming ? "Cars from the camera" : "Start a camera on the Camera tab"}>
                  <Radio className="h-3 w-3" /> Live camera
                </SourceBtn>
                <SourceBtn active={mode === "sim"} onClick={() => setSource("sim")} title="Animated guide: new cars are led to the best free space">
                  <Navigation className="h-3 w-3" /> Guide demo
                </SourceBtn>
              </div>
              {backdrop && (
                <div className="flex items-center gap-1 rounded-md border border-neutral-800 bg-neutral-900 p-0.5 text-[11px]">
                  <SourceBtn active={photo} onClick={() => setPhoto(true)} title="Show the real lot under the plan"><ImageIcon className="h-3 w-3" /> Photo</SourceBtn>
                  <SourceBtn active={!photo} onClick={() => setPhoto(false)} title="Clean drawn map"><MapIcon className="h-3 w-3" /> Map</SourceBtn>
                </div>
              )}
            </div>
            {!lot.rectified && lot.stalls.length > 0 && !calibration.sample && calibration.view !== "overhead" && (
              <p className="border-b border-neutral-800 bg-brand-500/5 px-3 py-1.5 text-[11px] text-brand-200">
                The plan follows the camera's perspective. For a true-to-scale plan, use <b>Lot corners</b> (under More tools) on the Camera tab
                and enter the lot's size in metres.
              </p>
            )}
            {mode === "sim" && live.streaming && (
              <p className="border-b border-neutral-800 bg-violet-500/5 px-3 py-1.5 text-[11px] text-violet-200">
                Guide demo: the cars moving on this map are animated. The numbers on the right stay live from the camera.
              </p>
            )}
            <div className="relative flex-1">
              {lot.stalls.length ? (
                <div className="absolute inset-0 p-2">
                  <LotView
                    lot={lot}
                    statuses={shown.statuses}
                    tracks={lotTracks}
                    recommended={recommended}
                    route={route}
                    selected={selected}
                    onSelect={setSelected}
                    backdrop={backdrop}
                    photo={photo}
                  />
                </div>
              ) : (
                <EmptyLot onSample={() => setCalibrationState(sampleCalibration())} onCamera={() => setTab("camera")} onBuild={() => setBuilding(true)} />
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-neutral-800 px-3 py-2 text-[11px] text-neutral-400">
              <Legend color="rgba(74,222,128,0.8)" label="Free" />
              <Legend color="rgba(248,113,113,0.8)" label="Occupied" />
              <Legend color="#4ade80" label="Recommended + route" dashed />
              {mode === "camera" && <span className="flex items-center gap-1"><Camera className="h-3 w-3" /> Positions come from the camera tracker</span>}
              {selectedTrack && (
                <span className="ml-auto font-mono text-neutral-200">
                  {selectedTrack.vehicle_id} · {selectedTrack.motion}{selectedTrack.spot_label ? ` in ${selectedTrack.spot_label}` : ""}{selectedTrack.speed ? ` · ${Math.round(selectedTrack.speed * 3.6)} km/h` : ""}
                </span>
              )}
            </div>
          </section>

          <aside className="flex min-w-0 flex-col gap-3">
            <OccupancyCard total={lot.stalls.length} occupied={occupied} />
            <GuidanceCard
              recommended={recommended}
              distanceMeters={route.length ? pathLength(route) * lot.metersPerUnit : NaN}
              full={lot.stalls.length > 0 && occupied >= lot.stalls.length}
            />
            {mode === "sim" && lot.stalls.length > 0 && (
              <SimulationCard
                running={simRunning}
                onToggle={() => setSimRunning((v) => !v)}
                rate={simRate}
                onRate={setSimRate}
                onAdd={() => simManual((s) => s.addCar())}
                onRemove={() => simManual((s) => s.removeCar())}
              />
            )}
            <VehicleList tracks={lotTracks} selected={selected} onSelect={setSelected} />
            <EventLog events={events.filter((e) => (mode === "sim" ? e.source === "simulation" : e.source !== "simulation"))} />
          </aside>
        </main>
      )}
    </div>
  );
}

function SourceBtn({ active, disabled, onClick, children, title }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`flex items-center gap-1 rounded px-2 py-1 transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${active ? "bg-neutral-700 text-white" : "text-neutral-400 hover:text-white"}`}
    >
      {children}
    </button>
  );
}

function Legend({ color, label, dashed }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="inline-block h-2.5 w-4 rounded-sm" style={dashed ? { borderTop: `2px dashed ${color}` } : { background: color }} />
      {label}
    </span>
  );
}
