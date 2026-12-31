import { ChoiceSettings, ParkingChoice } from "./ParkingChoice";
import {fetchCheckins} from "@/lib/checkins";
import {fetchHolds,heldByOthers} from "@/lib/holds";
import DraftDiff from "./DraftDiff";
import { readChoices, key as choicesKey, lotOffer, readingLabel } from "@/lib/driverChoices";
import { approachFix } from "@/lib/world/mapMatching";
import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { mountSmartPark } from "@/lib/world/vendor/mountSmartPark.js";
import { arrivalHint, availability, availabilityText, rankParking, stillPermitted } from "@/lib/availability";
import useReadingClock from "@/hooks/useReadingClock";
import { AccessDialog, ArrivalCard } from "./DriverActions";
import MobileDriverMap from "./MobileDriverMap";
import { siteBuildings } from "@/lib/world/siteBuildings";
import { clickedRoof, containsBuilding, localIndex, mapBuildings, orchardBuildings } from "@/lib/world/buildingSearch";
import { guideBuildings } from "@/lib/world/guideBuildings";
import worldStyle from "./driverWorld.css?inline";
import { readingFromSpaces } from "@/lib/campusFeeds";
import { fetchReadings, fetchSharedLots } from "@/lib/sharedLots";
import LotConnections, { useLotConnections } from "./LotConnections";
import { directionSite, drivingPoint, east, front, linkedLots, lotKey, mosque, mosqueAt } from "@/lib/world/lotLinks";
import { linkedPlan } from "@/lib/world/linkedPlan";
import { directionsDemo, takeDemoSpace } from "@/lib/world/directionsDemo";
import { testFeedFor } from "@/lib/world/testPlan";
import { addSearch, buildingAt, campusBuildingHeights, distToLot, growRing, inRing, liveOnWorld, lotPoint, nearestLots } from "@/lib/world/worldHost";
import { MAPS_APPS, directionsUrl } from "@/lib/parkedCar";
import { approve, discard, draftFromWorldLot, draftsFromWorldExport, loadStore, mergeDrafts, osmIdOf, saveStore, spaceKind, toGeoJson, visibleRecords } from "@/lib/world/lotDrafts";

// SmartPark World (public/smartpark-world, the supplied build) inside the app.
// The module runs in a same-origin frame; its events come here:
// - onLot / onSpace: the selection, shown in the panel below the map.
// - onDraft / onLayout / onExport: unverified geometry, into the review list.
//   Nothing becomes approved (with permanent ids) until staff press Approve,
//   and an approved lot is never overwritten by a later preview or restore.
// index.html named outright: a dev server would answer the bare folder with the app's own page.
const BASE = `${import.meta.env.BASE_URL || "/"}smartpark-world-v3/`; // v3 build (a fresh, versioned folder)
const SRC = `${BASE}index.html?deferOrtho=1`;
const loadLiveLotView = () => import("@/components/SmartPark/LiveLotView");
const LiveLotView = lazy(loadLiveLotView);
const StaffOverview = lazy(()=>import("./StaffOverview"));
const BuildingSearch = lazy(() => import("./BuildingSearch"));
const KIND = { mapped: "OpenStreetMap outline", traced: "traced from a photo", manual: "drawn by hand", detected: "detected" };
const SPACE_KIND = { detected: "detected paint", estimated: "estimates", manual: "manual rows", proposed: "proposed layout (hypothetical)", inferred: "inferred (hidden)" };

const ARMED_KEY = "smartpark.parkHere";
const VIEW_KEY = "smartpark.worldView"; // the last map view, to reopen where the driver was
const WIDE_VIEW = { center: [-83.25, 42.45], zoom: 10.3, pitch: 0, bearing: 0 }; // Metro Detroit, when there is nothing better
const PERMITS = "smartpark.lotAccess";
function readPermits() {
  try { return JSON.parse(sessionStorage.getItem(PERMITS)) || {}; } catch { return {}; }
}

// v3 closes the selected lot when the map flies across into the campus area,
// so select once more after the fly if World hid the lot's panel.
function selectLot(api, lot) {
  if (!api || !lot) return;
  api.select(lot, true);
  api.map?.once("moveend", () => setTimeout(() => {
    const d = api.map.getContainer().ownerDocument.getElementById("detail");
    if (d?.hidden) api.select(lot, false);
  }, 400));
}
const pref = (key, fallback = "") => { try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; } };
const savePref = (key, value) => { try { localStorage.setItem(key, value); } catch { /* blocked */ } };
// World's own "Park here" record ({ source: "world", lotId, name, pos, ring, at }); older records were for the old map.
// Search history: on this device only (never sent anywhere).
const HISTORY_KEY = "smartpark.searchHistory";
// The temporary driver preview never changes live availability or the staff test mode.
const DRIVER_TEST = import.meta.env.VITE_DRIVER_DIRECTIONS_TEST !== "off";
const readHistory = () => { try { const h = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"); return Array.isArray(h) ? h : []; } catch { return []; } };
const saveHistory = (h) => { try { if (h.length) localStorage.setItem(HISTORY_KEY, JSON.stringify(h)); else localStorage.removeItem(HISTORY_KEY); } catch { /* blocked */ } };
const readArmed = () => { try { const a = JSON.parse(localStorage.getItem(ARMED_KEY) || "null"); return a?.source === "world" ? a : null; } catch { return null; } };
const appleDevice = () => typeof navigator !== "undefined" && /iPhone|iPad|Macintosh/.test(navigator.userAgent) && typeof document !== "undefined" && "ontouchend" in document;

const countKinds = (spaces = []) => spaces.reduce((m, s) => ({ ...m, [s.kind]: (m[s.kind] || 0) + 1 }), {});
const kindsText = (spaces, includeInferred) => Object.entries(countKinds(spaces))
  .filter(([k]) => includeInferred || k !== "inferred")
  .map(([k, n]) => `${n} ${SPACE_KIND[k] || k}`).join(" · ") || "no spaces";

export default function WorldExplore({ feeds = [], staff = true, tabs = [], onRole, onTab }) {
  const hostRef = useRef(null);
  const frameRef = useRef(null);
  const navigate = useNavigate();
  const [lotsKey, setLotsKey] = useState(""); // World's lots in view changed
  const [shared, setShared] = useState([]); // camera lots saved on the server
  const [readings, setReadings] = useState({}); // their latest readings
  const [near, setNear] = useState(null); // building chosen by search or a map tap
  const [choices, setChoices] = useState(readChoices);
  const [prefs, setPrefs] = useState(false);
  const [dashboard, setDashboard]=useState(false);
  const [checkins,setCheckins]=useState({});
  const [holds,setHolds]=useState({});
  const [diff, setDiff] = useState(null);
  const previous = useRef(new Map());
  const rememberChoices = next => {
    setChoices(next);
    savePref(choicesKey, JSON.stringify(next));
  };
  const [findingBuilding, setFindingBuilding] = useState(false);
  const selectedBuilding = useRef(null);
  const district = useRef([]);
  const pickBuilding = b => {
    setFindingBuilding(false);
    selectedBuilding.current = b;
    apiRef.current.go(b.centre, b.name, 16.5);
    setNear(b);
  };
  const [inside, setInside] = useState(null); // the camera lot open in the live view
  const [state, setState] = useState("loading"); // loading | ready | error
  const [error, setError] = useState("");
  const [lot, setLot] = useState(null); // the selected World lot
  const [bay, setBay] = useState(null); // the selected space (GeoJSON feature)
  const [store, setStore] = useState(() => loadStore());
  const [note, setNote] = useState("");
  const [showInferred, setShowInferred] = useState(false);
  const apiRef = useRef(null);
  const latestStore = useRef(store);
  useEffect(() => { saveStore(store); latestStore.current = store; }, [store]);
  const rememberDrafts = drafts => {
    for (const next of drafts) {
      const prior = latestStore.current.records[next.key];
      previous.current.set(next.key, { prior, next });
    }
  };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    let gone = false;
    const review = (lots, event) => {
      const drafts = [], rejected = [];
      for (const l of lots) { const r = draftFromWorldLot(l, { event }); if (r.draft) drafts.push(r.draft); else rejected.push(r.rejected); }
      rememberDrafts(drafts);
      setStore((s) => {
        const r = mergeDrafts(s, drafts);
        setNote(`${event === "layout" ? "Layout" : "Draft"} received for review: ${drafts.map((d) => d.name || d.sourceId).join(", ") || "nothing"}${r.keptApproved ? " (an approved lot was kept as it is)" : ""}.${rejected.length ? ` Not taken: ${rejected.join("; ")}` : ""}`);
        return r.store;
      });
    };
    let viewer;
    try {
      viewer = mountSmartPark(host, {
        src: SRC,
        onLot: (l) => { if (!gone) { setLot(l); setBay(null); } },
        onSpace: (f) => { if (!gone) setBay(f); },
        onDraft: (l) => { if (!gone) review([l], "draft"); },
        onLayout: (l) => { if (!gone) review([l], "layout"); },
        onExport: (data) => {
          if (gone) return;
          const { drafts, rejected } = draftsFromWorldExport(data);
          rememberDrafts(drafts);
          setStore((s) => {
            const r = mergeDrafts(s, drafts);
            setNote(`Export received: ${r.added} new draft${r.added === 1 ? "" : "s"}, ${r.updated} refreshed${r.keptApproved ? `, ${r.keptApproved} approved kept as they are` : ""}.${rejected.length ? ` Not imported: ${rejected.join("; ")}` : ""}`);
            return r.store;
          });
        },
      });
    } catch (e) { setState("error"); setError(e.message); return undefined; }
    const timer = setTimeout(() => { if (!apiRef.current && !gone) { setState("error"); setError("The world map did not start (took over 45 s). Check your connection and reload."); } }, 45000);
    frameRef.current = viewer.frame;
    viewer.ready.then((api) => { if (gone) return; apiRef.current = api; clearTimeout(timer); setState("ready"); })
      .catch((e) => { if (!gone) { clearTimeout(timer); setState("error"); setError(e.message || "The world map could not start."); } });
    return () => { gone = true; clearTimeout(timer); apiRef.current = null; frameRef.current = null; viewer.destroy(); };
  }, []);

  // ---- Drivers / Staff and the app's other screens, in World's own header ----
  const [testMode, setTest] = useState(() => staff && new URLSearchParams(location.search).get("test") === "allfree");
  const connections = useLotConnections();
  const [trial, setTrial] = useState(null);
  const [chooseTest, setChooseTest] = useState("");
  const launchTest = useRef(DRIVER_TEST && !staff && new URLSearchParams(location.search).get("test") === "directions");
  const endTrial = () => {
    setTrial(null);
    setChooseTest("");
    const url = new URL(location.href);
    if (url.searchParams.get("test") === "directions") {
      url.searchParams.delete("test");
      if (url.searchParams.get("site") === "mosque") url.searchParams.delete("site");
      window.history.replaceState(window.history.state, "", url);
    }
  };
  const [accessRequest, setAccessRequest] = useState(null);
  const [permits, setPermits] = useState(readPermits);
  const rememberAccess = (entries) => {
    setPermits(entries);
    try { sessionStorage.setItem(PERMITS, JSON.stringify(entries)); } catch { /* memory only */ }
  };
  // Keep permissions specific to this lot, access type and tab.
  const requireAccess = (l, proceed, purpose) => {
    if (!stillPermitted(l, permits)) {
      setAccessRequest({ lot: l, proceed, purpose });
      return;
    }
    proceed();
  };
  const navRef = useRef({});
  navRef.current = { onRole, onTab, navigate, setTest, clearAccess: () => rememberAccess({}) };
  useEffect(() => {
    const doc = frameRef.current?.contentDocument;
    const brand = doc?.getElementById("brand");
    if (state !== "ready" || !brand) return undefined;
    const box = doc.createElement("div");
    box.id = "sp-host-nav";
    box.style.cssText = "display:flex;align-items:center;gap:6px;flex-shrink:0;margin-left:10px;font:500 12px/1 Inter,system-ui,sans-serif";
    const pill = doc.createElement("div");
    pill.setAttribute("role", "tablist");
    pill.setAttribute("aria-label", "Who is using the app");
    pill.style.cssText = "display:flex;padding:2px;border-radius:999px;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)";
    for (const [r, label] of [["driver", "Drivers"], ["staff", "Staff"]]) {
      const b = doc.createElement("button");
      const on = (r === "staff") === staff;
      b.id = "sp-" + r;
      b.type = "button"; b.textContent = label; b.setAttribute("role", "tab"); b.setAttribute("aria-selected", String(on));
      b.style.cssText = `border:0;cursor:pointer;border-radius:999px;padding:6px 11px;font:inherit;${on ? "background:#fff;color:#0a0a0a" : "background:transparent;color:#d4d4d4"}`;
      b.onclick = () => { if (!on) navRef.current.onRole?.(r); };
      pill.append(b);
    }
    box.append(pill);
    const sel = doc.createElement("select");
    sel.setAttribute("aria-label", "More");
    sel.style.cssText = "max-width:110px;border:0;border-radius:10px;padding:7px 8px;font:inherit;color:#e5e5e5;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(255,255,255,.1);cursor:pointer";
    const items = [["", "More"], ...tabs.map((t) => [`tab:${t.key}`, t.label]), ["go:/find", "Find my car"], staff ? ["go:/staff-account", "Staff account"] : ["go:/account", "Account"], ...(staff ? [testMode ? ["test:off", "Turn off test mode"] : ["test:on", "Test mode (all free)"]] : Object.keys(permits).length ? [["forget", "Forget lot permissions"]] : [])];
    if (staff) items.splice(1,0,["dashboard","Staff dashboard"]);
    if (!staff) items.splice(1, 0, ["preferences", "Favorites & preferences"]);
    if (DRIVER_TEST && !staff) items.splice(1, 0, ["directions-demo", "Test directions"]);
    items.splice(1,0,staff ? ["go:/mosque/staff", "Mosque lot updates"] : ["go:/mosque", "Mosque parking"]);
    for (const [v, label] of items) { const o = doc.createElement("option"); o.value = v; o.textContent = label; o.style.color = "#111"; sel.append(o); }
    sel.onchange = () => {
      const v = sel.value; sel.value = "";
      if (v.startsWith("tab:")) navRef.current.onTab?.(v.slice(4));
      else if (v.startsWith("go:")) navRef.current.navigate(v.slice(3));
      else if (v === "dashboard" && staff) setDashboard(true);
      else if (v === "preferences") setPrefs(true);
      else if (v === "directions-demo") actRef.current.testDrive(apiRef.current?.selected);
      else if (v === "forget") navRef.current.clearAccess();
      else if (v.startsWith("test:")) navRef.current.setTest(v === "test:on");
    };
    box.append(sel);
    brand.after(box);
    return () => box.remove();
  }, [state, staff, testMode, permits, tabs.map((t) => t.key).join()]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- World's lots in view (they change as the map moves or a place loads) ----
  useEffect(() => {
    const api = apiRef.current;
    if (state !== "ready" || !api) return undefined;
    const update = () => setLotsKey([...api.campus, ...api.lots].map(l => l.id + ":" + (l.spaces?.length || 0)).join(","));
    update();
    // Tile lots can arrive after the flight to a searched building finishes.
    api.map.on("moveend", update);
    api.map.on("idle", update);
    return () => { api.map.off("moveend", update); api.map.off("idle", update); };
  }, [state]);
  const worldLots = useMemo(() => {
    const api = apiRef.current;
    if (!api) return [];
    const seen = new Set();
    return [...api.campus, ...api.lots].filter((l) => !seen.has(l.id) && seen.add(l.id));
  }, [lotsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Live cameras: this app's camera lots (this device's and those saved
  // for every driver) on the same map lots, with their latest readings ----
  const mapIds = useMemo(() => worldLots.map((l) => osmIdOf(l.id, l.source)).filter(Boolean).sort().join(","), [worldLots]);
  useEffect(() => {
    if (!mapIds) { setShared([]); return undefined; }
    let gone = false;
    const get = () => fetchSharedLots("", mapIds.split(",")).then((l) => { if (!gone) setShared(l.filter((x) => x.cameraLot)); }).catch(() => {});
    get();
    const id = setInterval(get, 120000);
    return () => { gone = true; clearInterval(id); };
  }, [mapIds]);
  const cameraIds = [...new Set([...shared, ...feeds.filter(f => f.camera || f.cameraLot)].map(f => f.id))].sort().join(",");
  useEffect(() => {
    if (!cameraIds) return undefined;
    let gone = false;
    let busy = false;
    const get = async () => {
      if (document.visibilityState !== "visible" || busy || gone) return;
      busy = true;
      try {
        const r = await fetchReadings(cameraIds.split(","));
        if (!gone && r?.readings) setReadings(prev => {
          const updates = Object.entries(r.readings).filter(([id, v]) => v?.at > (prev[id]?.at || 0));
          return updates.length ? { ...prev, ...Object.fromEntries(updates) } : prev;
        });
      } finally { busy = false; }
    };
    get();
    const id = setInterval(get, inside && !inside.test ? 1500 : 5000);
    document.addEventListener("visibilitychange", get);
    return () => { gone = true; clearInterval(id); document.removeEventListener("visibilitychange", get); };
  }, [cameraIds, inside]);
  const liveFeeds = useMemo(() => {
    const byId = new Map([...shared, ...feeds.filter(f => f.camera || f.cameraLot)].map(f => [f.id, f]));
    return [...byId.values()].map(f => {
      const r = readings[f.id];
      return r && r.at > (f.reading?.at || 0) ? { ...f, reading: readingFromSpaces(r.spaces, r.at, r.online) } : f;
    });
  }, [feeds, shared, readings]);
  const fixRef = useRef(null);
  const now = useReadingClock(liveFeeds.length > 0);
  const scopedFeeds=useMemo(()=>{
    const ids=new Set(mapIds.split(",").filter(Boolean));
    return liveFeeds.filter(f=>[f.lotId,...(f.lotIds||[])].some(id=>ids.has(String(id))));
  },[liveFeeds,mapIds]);
  const scopedIds=scopedFeeds.map(f=>f.id).sort().join(",");
  useEffect(()=>{
    if (!scopedIds || (staff&&!dashboard)) return;
    let stop=false, timer;
    async function update(){
      const result=await (staff?fetchCheckins:fetchHolds)(scopedIds.split(","));
      if(stop)return;
      if(staff)setCheckins(result||{});
      else if(result)setHolds(result);
      timer=setTimeout(update,5000);
    }
    update();
    return ()=>{stop=true;clearTimeout(timer)};
  },[staff,dashboard,scopedIds]);
  const liveMap = useMemo(() => {
    const m = liveOnWorld(worldLots, liveFeeds, Math.max(now, Date.now()));
    if (!staff) {
      const held=heldByOthers(holds,Math.max(now,Date.now()));
      for (const reading of m.values()) reading.held=held;
    }
    if (staff && testMode) {
      for (const l of worldLots) {
        if (m.has(l.id) || (l.spaces?.length || 0) < 3) continue;
        const n = l.spaces.length;
        m.set(l.id, { test: true, free: n, total: n, state: "test", label: "TEST", simulated: true, stale: false, feed: null });
      }
    }
    return m;
  }, [worldLots, liveFeeds, testMode, staff, now, holds]);
  const nearLots = useMemo(() => near ? nearestLots(worldLots, near.centre, worldLots.length, { inside: true }).filter(x => x.d <= 1000) : [], [near, worldLots]);
  const nearby = useMemo(() => {
    const rows = rankParking(nearLots, liveMap, permits);
    const matched = row => lotOffer(liveMap.get(row.lot.id),choices);
    return rows.filter(row => matched(row)!==0)
      .sort((a,b)=>Number(matched(b)>0)-Number(matched(a)>0)).slice(0,4);
  }, [nearLots, liveMap, permits, choices]);
  const activeFeed = inside?.test ? inside : liveFeeds.find(f => f.id === inside?.id) || inside;

  // Live badges on World's map, kept on their lots as the map moves.
  useEffect(() => {
    const api = apiRef.current;
    const doc = frameRef.current?.contentDocument;
    const mapEl = doc?.getElementById("map");
    if (state !== "ready" || !api || !mapEl || !liveMap.size) return undefined;
    const layer = doc.createElement("div");
    layer.style.cssText = "position:absolute;inset:0;pointer-events:none;overflow:hidden";
    const marks = [];
    for (const [id, v] of liveMap) {
      const l = worldLots.find((x) => x.id === id);
      if (!l?.pos || (!staff && near && nearby[0]?.lot.id===id)) continue;
      const b = doc.createElement("button");
      b.type = "button";
      b.title = (l.name || "Parking lot") + " · " + availabilityText(v);
      b.textContent = availabilityText(v, true);
      b.className = "sp-status " + v.state;
      b.onclick = () => selectLot(api, l);
      layer.append(b);
      marks.push([b, l.pos]);
    }
    mapEl.append(layer);
    const place = () => {
      const width = mapEl.clientWidth;
      for (const [b, pos] of marks) {
        const pt = api.map.project(pos);
        const edge = b.offsetWidth / 2;
        b.style.visibility = pt.x < edge || pt.x > width - edge || pt.y < 45 ? "hidden" : "visible";
        b.style.left = `${pt.x}px`;
        b.style.top = `${pt.y}px`;
      }
    };
    place();
    api.map.on("move", place);
    return () => { api.map.off("move", place); layer.remove(); };
  }, [state, liveMap, worldLots, staff, near, nearby]);

  // ---- Tap a building: its closest parking ----
  const [campusBuildings, setCampusBuildings] = useState([]);
  useEffect(() => { fetch(`${BASE}campus.json`).then((r) => r.json()).then((c) => setCampusBuildings(c.buildings || [])).catch(() => {}); }, []);
  const campusHeights = useMemo(() => campusBuildingHeights(campusBuildings), [campusBuildings]);
  useEffect(() => {
    const doc = frameRef.current?.contentDocument;
    const form = doc?.getElementById("search");
    if (state !== "ready" || !form) return undefined;
    const button = doc.createElement("button");
    button.type = "button";
    button.className = "sp-buildings";
    button.textContent = "Buildings";
    button.setAttribute("aria-haspopup", "dialog");
    button.onclick = () => setFindingBuilding(true);
    form.append(button);
    const clear = () => { selectedBuilding.current = null; setNear(null); };
    const results = doc.getElementById("results");
    form.addEventListener("submit", clear);
    results?.addEventListener("pointerdown", clear, true);
    return () => {
      button.remove();
      form.removeEventListener("submit", clear);
      results?.removeEventListener("pointerdown", clear, true);
    };
  }, [state]);
  useEffect(() => {
    const map = apiRef.current?.map;
    if (state !== "ready" || !map) return undefined;
    const load = () => {
      const c = map.getCenter();
      if (Math.abs(c.lng + 83.07) < 0.05 && Math.abs(c.lat - 42.36) < 0.04 && !district.current.length) {
        localIndex().then(rows => { district.current = rows; }).catch(() => {});
      }
    };
    load();
    map.on("moveend", load);
    return () => map.off("moveend", load);
  }, [state]);
  const guideContext = (l, saved = null) => {
    if (!l) return { destination:saved, landmarks:[] };
    const selected = selectedBuilding.current;
    const pins = [];
    const options = [...orchardBuildings(campusBuildings, campusHeights), ...district.current];
    const map = apiRef.current?.map;
    try {
      // Campus POI pins may sit in a driveway. Only use actual buildings
      // for automatic selection. A driver can still explicitly choose a pin.
      for (const b of mapBuildings(map,l)) {
        if (b.shape?.ring) options.push(b);
        else pins.push(b);
      }
    } catch { /* bundled buildings still work without loaded vector tiles */ }
    const chosen = saved || (selected && distToLot(selected.centre,l)<=1000 ? selected : null);
    return guideBuildings(l, chosen, options, pins);
  };
  const testDrive = (l, requested = null, savedLayout = false) => {
    const map = apiRef.current.map;
    const centre = map.getCenter().toArray();
    const zoom = map.getZoom();
    const title = frameRef.current.contentDocument.querySelector(".destination")?.title || "";
    const target = requested ? null : near ? nearby[0]?.lot : l;
    const selected = requested || near || (target && selectedBuilding.current &&
      distToLot(selectedBuilding.current.centre,target) <= 350 ? selectedBuilding.current : null);
    const site = directionSite({ lot:target, selected, lots:worldLots, links:connections.links, permits, centre, zoom, title });
    if (!site) {
      setChooseTest("Select a parking lot or building on the map to test its directions.");
      return;
    }
    const {first,second,destination} = site;
    const start = () => {
      const context = guideContext(first,destination);
      const savedSite = [front,east].includes(lotKey(first));
      const layout = savedLayout && savedSite ? {
        ...site, first:{...first,spaces:[]}, second:second && {...second,spaces:[]}
      } : site;
      const plan = (second || savedSite) ? linkedPlan(layout) : null;
      if ((second || savedSite) && !plan) {
        setChooseTest(second ? "These lots are linked, but the mapped aisles do not meet the driveway. Check the layout in Staff." : "This parking layout is incomplete.");
        return;
      }
      const demo = directionsDemo(first,null,Math.random,context.destination,plan);
      if (!demo) {
        setChooseTest("This lot needs a usable layout before directions can start.");
        return;
      }
      setChooseTest("");
      setTrial({...demo,landmarks:context.landmarks});
    };
    requireAccess(first,start,"park");
  };
  const lotsRef = useRef([]);
  lotsRef.current = worldLots;
  useEffect(() => {
    const api = apiRef.current;
    if (state !== "ready" || !api) return undefined;
    const onClick = (e) => {
      if (actRef.current.editing) return;
      const at = [e.lngLat.lng, e.lngLat.lat];
      const lots = lotsRef.current;
      const feats = api.map.queryRenderedFeatures(e.point);
      const f = feats.find((x) => /building/i.test(x.sourceLayer || x.layer?.id || ""));
      let b = buildingAt(campusBuildings, at);
      const site = siteBuildings.find(s=>containsBuilding(s.shape,at));
      if (site) { selectedBuilding.current = site; setNear(site); return; }
      // A tap inside a lot is World's (it selects the lot), unless it is on a building:
      // some lots are mapped around the buildings they serve.
      if (!b && !f && lots.some((l) => l.ring?.length >= 4 && inRing(at, l.ring))) return;
      if (b) {
        const i = campusBuildings.findIndex((x) => x[1] === b.ring);
        b.height = campusHeights[i] ?? 10;
      } else if (f) {
        const roof = clickedRoof(f.geometry,at);
        if (!roof) return;
        const {ring,holes} = roof;
        const mid = ring?.length >= 4 ? ring.slice(0, -1).reduce((a, q, _, r) => [a[0] + q[0] / r.length, a[1] + q[1] / r.length], [0, 0]) : at;
        // Map tiles carry no building names: use a named place drawn inside it (e.g. "West Oaks I").
        const label = api.map.getLayer("sp-poi-name") && api.map.queryRenderedFeatures({ layers: ["sp-poi-name"] })
          .find(x=>x.geometry?.type==="Point" && containsBuilding(roof,x.geometry.coordinates));
        b = { name: f.properties?.name || label?.properties?.["name:en"] || label?.properties?.name || "", centre: containsBuilding(roof,mid) ? mid : at, ring, holes, height: Number(f.properties?.render_height) || 8, base: Number(f.properties?.render_min_height) || 0 };
      }
      if (!b) { setNear(null); return; }
      selectedBuilding.current = { name: b.name || "This building", centre: b.centre, shape: b.ring ? { ring: b.ring, holes:b.holes, height: b.height, base: b.base || 0 } : null };
      setNear(selectedBuilding.current);
    };
    api.map.on("click", onClick);
    return () => api.map.off("click", onClick);
  }, [state, campusBuildings, campusHeights]);

  // ---- Directions in the phone's maps app (asked the first time, then remembered) ----
  const [mapsApp, setMapsApp] = useState(() => pref("smartpark.mapsApp"));
  const resetMapsApp = () => { savePref("smartpark.mapsApp", ""); setMapsApp(""); };
  const [askMaps, setAskMaps] = useState(null); // { at, mode } waiting for the choice
  const routeOnly = l => requireAccess(l, () => {
    const at = drivingPoint(l);
    if (!at) return;
    if (mapsApp) window.open(dirUrl(at), "_blank", "noopener,noreferrer");
    else setAskMaps({at, mode:"driving"});
  }, "directions");
  const dirUrl = (at, mode = "driving", app = mapsApp) => directionsUrl(at, { app: app || (appleDevice() ? "apple" : "google"), mode, appleDevice: appleDevice() });

  // ---- "Park here": SmartPark waits, then notifies the phone once the driver
  // is close and opens the lot (its live camera view when it has one).
  // Kept on this phone, so reopening SmartPark keeps waiting. ----
  const [armed, setArmedState] = useState(readArmed);
  const setArmed = (v) => { setArmedState(v); try { if (v) localStorage.setItem(ARMED_KEY, JSON.stringify(v)); else localStorage.removeItem(ARMED_KEY); } catch { /* blocked */ } };
  const [arrived, setArrived] = useState(null); // { name, text } shown in the app on arrival
  const [checking, setChecking] = useState(""); // lot name while "Park here" checks where the driver is
  // Where the phone is right now: [lon, lat], or null (no GPS, refused or too slow).
  // Our own limit too: a phone's timeout doesn't count the time a permission
  // prompt is open (or stuck), so the check could otherwise wait forever.
  const locateOnce = (lot, limit = 12000) => new Promise((done) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) { done(null); return; }
    const stop = setTimeout(() => done(null), limit);
    const end = (v) => { clearTimeout(stop); done(v); };
    navigator.geolocation.getCurrentPosition(q => {
      if (!lot) { end([q.coords.longitude,q.coords.latitude]); return; }
      const fix = approachFix(q,apiRef.current?.map,lot);
      fixRef.current = fix?.point || null;
      end(fix);
    }, () => end(null), { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 });
  });
  const checkRef = useRef(0); // which "Park here" check is running (Cancel ends it)
  // "Park here": already in range, straight into the lot. Not yet: directions in
  // the maps app, and SmartPark waits to notify the phone when it gets there.
  const startParkHere = (l) => requireAccess(l, () => beginParking(l), "park");
  const beginParking = async (l) => {
    if (!l) return;
    const rec = { source: "world", access:l.access, destination: guideContext(l).destination, lotId: l.id, name: l.name || "Parking lot", pos: l.pos || null, ring: l.ring || null, at: Date.now() };
    setArmed(null);
    setMe(null);
    setArrived(null);
    loadLiveLotView().catch(() => {}); // ready before the driver gets there, so the switch is instant
    setChecking(rec.name);
    const run = ++checkRef.current;
    // Asked, but never waited on: an unanswered prompt must not hold up directions.
    if (typeof Notification !== "undefined" && Notification.permission === "default") { try { Notification.requestPermission().catch(() => {}); } catch { /* old browsers */ } }
    const here = await locateOnce(rec);
    if (run !== checkRef.current) return; // cancelled
    setChecking("");
    if (here?.arrived) { arrive(rec, false, true); return; }
    // Not in the lot yet: SmartPark waits and opens the guide the moment the
    // phone enters it. Directions stay a quiet link of their own (a tap of its
    // own, so phones don't block it or leave a blank page).
    setMe(here);
    setArmed(rec);
  };
  function arrive(a, notify = true, gps = false) {
    const l = worldLots.find((x) => x.id === a.lotId);
    const lv = l ? liveMap.get(l.id) : null;
    if (l) selectLot(apiRef.current, l);
    const info = lv?.test ? lv : lv && availability(lv.feed);
    const text = info ? availabilityText(info) : "No camera here. Check signs and look for an open space.";
    const feed = info?.stale ? null : lv?.test ? testFeedFor(l, fixRef.current) : lv?.feed;
    if (feed) {
      const open = () => { setArrived(null); setInside({ ...feed, gps, ...guideContext(l,a.destination) }); };
      if (l.access === "no" || l.access !== a.access) requireAccess(l,open,"park");
      else open();
    }
    else setArrived({ ...a, text });
    if (notify) notifyArrived(a.name + " · " + text);
  }
  const notifyArrived = async (text) => {
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
    if (typeof document !== "undefined" && document.visibilityState === "visible") return; // already looking at SmartPark
    const opts = { body: text, tag: "smartpark-arrived", renotify: true, icon: "/icons/icon-192.png", data: { url: "/" } };
    try {
      const reg = await navigator.serviceWorker?.getRegistration?.();
      if (reg) await reg.showNotification("You're here: SmartPark is guiding you", opts);
      else new Notification("You're here: SmartPark is guiding you", opts);
    } catch { /* not allowed */ }
  };
  const [me, setMe] = useState(null); // Road match while waiting for arrival
  useEffect(() => {
    if (trial || !armed || typeof navigator === "undefined" || !navigator.geolocation) return undefined;
    const id = navigator.geolocation.watchPosition(p => {
      const fix = approachFix(p,apiRef.current?.map,armed);
      fixRef.current = fix?.point || null;
      setMe(fix);
    }, () => setMe(null), { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
    return () => navigator.geolocation.clearWatch(id);
  }, [armed, trial]);
  const armedAway = armed && me ? distToLot(me.point, armed) : null;
  useEffect(() => {
    if (trial || !armed || !me?.arrived || Date.now()-me.timestamp > 10000) return;
    setArmed(null);
    arrive(armed, true, true);
  }, [armed, me, worldLots, liveMap, trial]); // eslint-disable-line react-hooks/exhaustive-deps

  // World's own lot panel: its "Drive here" (a drive simulator) becomes
  // "Take me here" (the phone's maps app) and "Park here"; its Drive mode is hidden.
  const openLive = (l, feed) => {
    if (!l || !feed) return;
    const open = () => setInside({ ...feed, ...guideContext(l) });
    if (staff) open();
    else requireAccess(l,open,"park");
  };
  const connectedIndex = useMemo(() => linkedLots(worldLots), [worldLots]);
  const actRef = useRef({});
  actRef.current = { choices, connectedIndex, editing:connections.editing, links:connections.links, connect:connections.setEditing, refresh: actRef.current.refresh, mapsApp, dirUrl, setAskMaps, startParkHere, requireAccess, lot, liveMap, testDrive, openLive };
  useEffect(() => {
    const doc = frameRef.current?.contentDocument;
    if (state !== "ready" || !doc?.body) return undefined;
    const style = doc.createElement("style");
    // Drivers: no scanning or layout tools (staff only): the scan button, outline editing,
    // the scan dialog and the lot panel's tool buttons (all but Park here).
    style.textContent = worldStyle + `#drive{display:none!important}@media (max-width:760px){#results{left:0!important}}${staff ? "" : "#autoScan,#outline,#edit,#review,#detail button.alt:not([data-sp]){display:none!important}"}`;
    doc.head.append(style);
    const search = doc.getElementById("query");
    if (search) search.placeholder = "Search places";
    const swap = () => {
      for (const b of doc.querySelectorAll("button.go")) {
        if (b.dataset.sp || !/Drive here/.test(b.textContent)) continue;
        const current = () => apiRef.current?.selected || actRef.current.lot;
        const at = lotPoint(current());
        const a = doc.createElement("button");
        a.type = "button";
        a.className = "sp-directions";
        a.textContent = "Get directions";
        a.disabled = !at;
        a.onclick = () => {
          const l = current();
          const p = drivingPoint(l);
          if (!p) return;
          actRef.current.requireAccess(l, () => {
            if (actRef.current.mapsApp) window.open(actRef.current.dirUrl(p), "_blank", "noopener,noreferrer");
            else actRef.current.setAskMaps({ at: p, mode: "driving" });
          }, "directions");
        };
        const park = doc.createElement("button");
        park.type = "button"; park.className = "go"; park.dataset.sp = "1";
        const icon = b.querySelector("svg");
        if (icon) park.append(icon);
        park.append("Park here");
        park.onclick = () => actRef.current.startParkHere(current());
        const actions = doc.createElement("div");
        actions.className = "sp-actions";
        actions.append(park, a);
        if (!staff) {
          const liveButton = doc.createElement("button");
          liveButton.type = "button";
          liveButton.className = "sp-live";
          liveButton.textContent = "See the live lot";
          liveButton.onclick = () => {
            const l = current();
            const reading = actRef.current.liveMap.get(l?.id);
            if (reading?.feed && !reading.stale) actRef.current.openLive(l, reading.feed);
          };
          actions.append(liveButton);
          const partner = doc.createElement("button");
          partner.type = "button";
          partner.className = "sp-connected";
          partner.hidden = true;
          partner.onclick = () => {
            const other = actRef.current.connectedIndex.get(partner.dataset.lot);
            if (other) selectLot(apiRef.current,other);
          };
          actions.append(partner);
        }
        if (staff) {
          const connect = doc.createElement("button");
          connect.type = "button";
          connect.className = "sp-trial";
          connect.textContent = "Connect lots";
          connect.onclick = () => actRef.current.connect(current());
          actions.append(connect);
        }
        if (DRIVER_TEST && !staff) {
          const demo = doc.createElement("button");
          demo.type = "button";
          demo.className = "sp-trial";
          demo.textContent = "Test directions · simulated cars";
          demo.onclick = () => actRef.current.testDrive(current());
          actions.append(demo);
        }
        b.replaceWith(actions);
      }
    };
    const update = () => {
      swap();
      const l = apiRef.current?.selected || actRef.current.lot;
      const v = actRef.current.liveMap.get(l?.id);
      if(!staff) {
        const park=doc.querySelector("#detail .sp-actions .go");
        const directions=doc.querySelector("#detail .sp-directions");
        const open=lotOffer(v,actRef.current.choices);
        if (park && directions) {
          const strong = open>0;
          const label=strong?"Start guidance":"Check on arrival";
          if(park.textContent!==label) park.textContent=label;
          park.hidden = open===0;
          const route = [front,east].includes(lotKey(l)) ? "Route to entrance" : "Directions to lot";
          if(directions.textContent!==route) directions.textContent=route;
          park.parentElement.classList.toggle("sp-muted", !strong);
          park.parentElement.classList.add("sp-driver-actions");
        }
      }
      const partner = doc.querySelector("#detail .sp-connected");
      if (partner) {
        const {links,connectedIndex}=actRef.current;
        const key=lotKey(l);
        const id=links.flatMap(edge=>edge.from===key?[edge.to]:edge.to===key && !edge.oneWay?[edge.from]:[]).find(other=>connectedIndex.has(other));
        partner.hidden = !id;
        if(id) {
          partner.dataset.lot=id;
          const other=connectedIndex.get(id);
          const text="View connected lot · "+(id===front?"Front lot":id===east?"East lot":other.name||id);
          if(partner.textContent!==text)partner.textContent=text;
        }
      }
      const detailButton = doc.querySelector("#detail .sp-trial");
      if (detailButton) {
        const key = lotKey(l);
        const paired = actRef.current.links.some(edge=>edge.from===key || edge.to===key);
        const text = staff ? (paired ? "Manage connected lots" : "Connect lots")
          : (paired ? "Test directions · connected lots" : "Test directions · simulated cars");
        if (detailButton.textContent !== text) detailButton.textContent = text;
      }
      const liveButton = doc.querySelector(".sp-live");
      if (liveButton) liveButton.hidden = !v?.feed || v.stale;
      const field = [...doc.querySelectorAll("#detail dt")].find(el => el.textContent === "Occupancy")?.nextElementSibling;
      if (field) {
        const text = v ? availabilityText(v) + (!v.stale && !v.simulated ? " · "+readingLabel(v,Date.now()) : "") : "Unknown";
        if (field.textContent !== text) field.textContent = text;
        field.className = "sp-occupancy " + (v?.state || "");
      }
    };
    update();
    const obs = new MutationObserver(update);
    obs.observe(doc.getElementById("detail") || doc.body, { childList: true, subtree: true });
    actRef.current.refresh = update;
    return () => { obs.disconnect(); style.remove(); };
  }, [state, staff]);
  useEffect(() => { actRef.current.refresh?.(); }, [liveMap, lot, connections.links, connectedIndex, choices]);

  // ---- Start like a maps app, not on one campus: at the driver's location (when
  // the browser already allows it), else where they last looked, else a wide view
  // of Metro Detroit. World's Home / logo and the ✕ go back to the same place. ----
  const startView = async (asked) => {
    const api = apiRef.current;
    if (!api) return;
    const map = api.map;
    let perm = null;
    try { perm = (await navigator.permissions?.query({ name: "geolocation" }))?.state; } catch { /* not supported */ }
    if (!trial && (perm === "granted" || (asked && perm !== "denied"))) {
      const here = await locateOnce();
      if (here) { map.easeTo({ center: here, zoom: 15.5, pitch: 0, bearing: 0, duration: asked ? 700 : 0 }); return; }
    }
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(VIEW_KEY) || "null"); } catch { /* blocked */ }
    if (!asked && saved?.center) { map.jumpTo(saved); return; }
    map.easeTo({ ...WIDE_VIEW, duration: asked ? 700 : 0 });
  };
  const startRef = useRef(startView);
  startRef.current = startView;
  useEffect(() => {
    const api = apiRef.current;
    const doc = frameRef.current?.contentDocument;
    if (state !== "ready" || !api || !doc) return undefined;
    const map = api.map;
    const positioned = startRef.current(false);
    positioned.then(() => {
      if (disposed || !launchTest.current) return;
      launchTest.current = false;
      const explicit = new URLSearchParams(location.search).get("site") === "mosque";
      actRef.current.testDrive(null,explicit ? mosque : null);
    });
    // Remember the view (like a maps app reopening where you were).
    const keep = () => { try { const c = map.getCenter(); localStorage.setItem(VIEW_KEY, JSON.stringify({ center: [c.lng, c.lat], zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() })); } catch { /* blocked */ } };
    map.on("moveend", keep);
    // World's own Home and logo fly to its campus: after it tidies up (pin, search box), go to ours instead.
    const home = () => { selectedBuilding.current = null; setNear(null); setTimeout(() => startRef.current(true), 0); };
    // Only load the full campus image when its actual footprint is in view.
    // Let the initial location jump finish before inspecting the bounds.
    const loaded = new WeakSet();
    const loadCampusPhoto = () => {
      if (map.getZoom() < 13) return;
      const source = map.getSource("ortho");
      if (!source?.coordinates?.length || loaded.has(source)) return;
      const b = map.getBounds();
      const xs = source.coordinates.map(p => p[0]), ys = source.coordinates.map(p => p[1]);
      if (Math.min(...xs) > b.getEast() || Math.max(...xs) < b.getWest() ||
          Math.min(...ys) > b.getNorth() || Math.max(...ys) < b.getSouth()) return;
      loaded.add(source);
      source.updateImage({ url: new URL("ortho.jpg", doc.baseURI).href });
    };
    let disposed = false;
    positioned.then(() => {
      if (disposed) return;
      map.on("moveend", loadCampusPhoto);
      map.on("styledata", loadCampusPhoto);
      loadCampusPhoto();
    });
    const btns = ["home", "brand"].map((id) => doc.getElementById(id)).filter(Boolean);
    for (const b of btns) {
      b.title = b.id === "brand" ? "SmartPark" : "Return to home view";
      b.addEventListener("click", home);
    }
    return () => {
      disposed = true;
      map.off("moveend", keep);
      map.off("moveend", loadCampusPhoto);
      map.off("styledata", loadCampusPhoto);
      for (const b of btns) b.removeEventListener("click", home);
    };
  }, [state]);

  // ---- ✕ next to a searched place (e.g. "Powerhouse Gym"): clears it and goes back home ----
  useEffect(() => {
    const api = apiRef.current;
    const doc = frameRef.current?.contentDocument;
    const fold = doc?.getElementById("fold");
    const title = doc?.getElementById("title");
    if (state !== "ready" || !api || !fold || !title) return undefined;
    const x = doc.createElement("button");
    x.type = "button";
    x.id = "sp-exit-place";
    x.title = "Close this place";
    x.setAttribute("aria-label", "Close this place and go back");
    x.textContent = "✕";
    x.style.cssText = "float:right;height:24px;width:24px;margin-right:6px;border:0;border-radius:6px;background:rgba(255,255,255,.08);color:#e5e5e5;font:600 13px/24px Inter,system-ui,sans-serif;cursor:pointer;padding:0";
    const sub = doc.getElementById("subtitle");
    x.onclick = () => {
      setNear(null);
      selectedBuilding.current = null;
      api.goHome();
      // World keeps the place's name in its panel away from its campus: back to its plain heading.
      title.textContent = "Explore parking";
      if (sub) sub.textContent = "OpenStreetMap · Nearby parking";
      setTimeout(() => startRef.current(true), 0);
    };
    fold.after(x);
    // Shown while a searched place is open (its pin on the map).
    const sync = () => { x.hidden = !doc.querySelector(".destination"); };
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(doc.getElementById("intro") || title, { childList: true, subtree: true, characterData: true });
    const mo2 = new MutationObserver(sync);
    mo2.observe(doc.getElementById("map") || doc.body, { childList: true, subtree: true });
    return () => { obs.disconnect(); mo2.disconnect(); x.remove(); };
  }, [state]);

  // ---- Search history: recent searches under the empty search box (this device only) ----
  useEffect(() => {
    const api = apiRef.current;
    const doc = frameRef.current?.contentDocument;
    const query = doc?.getElementById("query"), results = doc?.getElementById("results");
    if (state !== "ready" || !api || !query || !results) return undefined;
    // The line under the result the driver tapped (e.g. "Detroit, Michigan, US"), kept with the place.
    let sub = "";
    const onPick = (e) => {
      const b = e.target.closest?.("button");
      if (b && results.contains(b) && !b.dataset.spHistory) sub = b.querySelector("small")?.textContent || "";
    };
    results.addEventListener("click", onPick, true);
    // A searched place opens: World puts its pin (.destination) on the map, then flies there.
    let pinned = null;
    const record = () => {
      const pin = doc.querySelector(".destination");
      if (pin === pinned) return;
      pinned = pin;
      if (!pin?.title) return;
      const label = pin.title, line = sub;
      sub = "";
      api.map.once("moveend", () => {
        const c = api.map.getCenter();
        if (/muslim community mosque/i.test(label) && mosqueAt([c.lng,c.lat],api.map.getZoom(),label)) {
          selectedBuilding.current = mosque;
          setNear(mosque);
        }
        saveHistory(addSearch(readHistory(), { label, sub: line, center: [c.lng, c.lat], zoom: api.map.getZoom() }));
      });
    };
    const mo = new MutationObserver(record);
    mo.observe(doc.getElementById("map") || doc.body, { childList: true, subtree: true });

    const item = (strong, small, onPress, extra = "") => {
      const b = doc.createElement("button");
      b.type = "button";
      b.dataset.spHistory = "1";
      if (extra) b.style.cssText = extra;
      const span = doc.createElement("span");
      const st = doc.createElement("strong"); st.textContent = strong; span.append(st);
      if (small) { const sm = doc.createElement("small"); sm.textContent = small; span.append(sm); }
      b.append(span);
      // pointerdown, so the search box keeps focus and the list isn't closed first
      b.addEventListener("pointerdown", (e) => { e.preventDefault(); onPress(); });
      b.addEventListener("click", (e) => { if (e.detail === 0) onPress(); }); // keyboard
      return b;
    };
    const show = () => {
      const h = readHistory();
      if (query.value.trim() || !h.length) return;
      const head = doc.createElement("p");
      head.dataset.spHistory = "1";
      head.textContent = "Recent searches · saved on this device";
      head.style.cssText = "margin:0;padding:6px 12px 2px;font-size:11px;color:#9fb0b5";
      const rows = h.map((x) => item(`🕘 ${x.label}`, x.sub, () => {
        sub = x.sub || "";
        results.hidden = true;
        query.blur();
        api.go(x.center, x.label, x.zoom);
      }));
      const clear = item("Clear search history", "", () => { saveHistory([]); results.hidden = true; }, "color:#fca5a5");
      results.replaceChildren(head, ...rows, clear);
      results.hidden = false;
    };
    const onInput = () => { if (!query.value.trim()) show(); };
    const onBlur = () => setTimeout(() => { if (doc.activeElement !== query && results.firstElementChild?.dataset.spHistory) results.hidden = true; }, 150);
    query.addEventListener("focus", show);
    query.addEventListener("input", onInput);
    query.addEventListener("blur", onBlur);
    return () => {
      mo.disconnect();
      results.removeEventListener("click", onPick, true);
      query.removeEventListener("focus", show);
      query.removeEventListener("input", onInput);
      query.removeEventListener("blur", onBlur);
    };
  }, [state]);

  // ---- Place and building names on the map (OpenStreetMap, through World's
  // own map tiles), like a maps app: hotels, restaurants, cinemas, shops...
  // and the campus building names. ----
  useEffect(() => {
    const api = apiRef.current;
    const win = frameRef.current?.contentWindow;
    if (state !== "ready" || !api || !win) return undefined;
    const map = api.map;
    const own = (o) => win.JSON.parse(JSON.stringify(o)); // World's MapLibre takes only its own window's objects
    const name = ["coalesce", ["get", "name:en"], ["get", "name"]];
    const colour = ["match", ["get", "class"],
      "lodging", "#ec4899",
      ["restaurant", "fast_food", "cafe", "bar", "beer", "ice_cream", "bakery"], "#f97316",
      ["cinema", "theatre", "entertainment", "attraction", "museum", "art_gallery", "music"], "#a855f7",
      ["shop", "grocery", "clothing_store", "department_store", "furniture", "electronics", "hardware", "mall", "supermarket"], "#3b82f6",
      ["college", "school", "library", "town_hall", "place_of_worship"], "#0ea5e9",
      ["hospital", "doctors", "pharmacy", "dentist"], "#ef4444",
      ["fuel", "car", "car_repair"], "#64748b",
      "#6b7280"];
    const named = ["all", ["has", "name"], ["!=", ["get", "class"], "parking"]];
    const centre = (ring) => ring.slice(0, -1).reduce((a, q, _, r) => [a[0] + q[0] / r.length, a[1] + q[1] / r.length], [0, 0]);
    const campusNames = { type: "FeatureCollection", features: campusBuildings.filter(([n, r]) => n && r?.length >= 4).map(([n, r]) => ({ type: "Feature", properties: { name: n.replace(/^Building T /, "").replace(/ Building /, " Building\n") }, geometry: { type: "Point", coordinates: centre(r) } })) };
    const font = ["Noto Sans Regular"];
    const add = () => {
      try {
        if (map.getSource("world") && !map.getLayer("sp-poi-dot")) {
          map.addLayer(own({ id: "sp-poi-dot", type: "circle", source: "world", "source-layer": "poi", minzoom: 15, filter: named, paint: { "circle-radius": 6, "circle-color": colour, "circle-stroke-color": "#ffffff", "circle-stroke-width": 1.5 } }));
          map.addLayer(own({ id: "sp-poi-name", type: "symbol", source: "world", "source-layer": "poi", minzoom: 15, filter: named,
            layout: { "text-field": name, "text-font": font, "text-size": 12.5, "text-anchor": "left", "text-offset": [0.9, 0], "text-max-width": 9, "text-optional": false },
            paint: { "text-color": "#ffffff", "text-halo-color": "#111827", "text-halo-width": 2 } }));
        }
        if (campusNames.features.length && !map.getSource("sp-campus-names")) map.addSource("sp-campus-names", own({ type: "geojson", data: campusNames }));
        if (campusNames.features.length && !map.getLayer("sp-campus-names")) {
          map.addLayer(own({ id: "sp-campus-names", type: "symbol", source: "sp-campus-names", minzoom: 15.5,
            layout: { "text-field": ["get", "name"], "text-font": font, "text-size": 13.5, "text-max-width": 10, "text-padding": 4 },
            paint: { "text-color": "#ffffff", "text-halo-color": "#111827", "text-halo-width": 2 } }));
        }
      } catch { /* style still loading: added on its next styledata */ }
    };
    add();
    map.on("styledata", add); // World swaps styles (3D map / satellite): add them again
    return () => {
      map.off("styledata", add);
      try { for (const id of ["sp-poi-dot", "sp-poi-name", "sp-campus-names"]) if (map.getLayer(id)) map.removeLayer(id); if (map.getSource("sp-campus-names")) map.removeSource("sp-campus-names"); } catch { /* map gone */ }
    };
  }, [state, campusBuildings]);

  // On a phone, World's lot panel sits above the Park here banner instead of under it.
  const bannerRef = useRef(null);
  const bannerOn = Boolean(armed || arrived || checking);
  useEffect(() => {
    const doc = frameRef.current?.contentDocument;
    const el = bannerRef.current;
    if (state !== "ready" || !bannerOn || !el || !doc?.head) return undefined;
    const st = doc.createElement("style");
    const fit = () => {
      const h = Math.ceil(el.getBoundingClientRect().height);
      el.parentElement?.style.setProperty("--sp-banner", h + "px");
      st.textContent = "@media (max-width: 760px){#panel{display:none!important}}";
    };
    fit();
    doc.head.append(st);
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => { ro.disconnect(); st.remove(); };
  }, [state, bannerOn]);

  // The map measures its panel for camera padding. Keep it the same size as
  // the replacement card on phones so both the building and lot stay in view.
  const nearCard = useRef(null);
  useEffect(() => {
    const doc = frameRef.current?.contentDocument;
    if (state !== "ready" || !near || !doc?.head) return undefined;
    const st = doc.createElement("style");
    const card = nearCard.current;
    const fit = () => {
      const rect = card.getBoundingClientRect();
      const bottom = window.innerHeight - rect.bottom;
      st.textContent = `@media (max-width:760px){ #panel { visibility:hidden!important; pointer-events:none; height:${Math.ceil(rect.height)}px!important; bottom:${bottom}px!important; } }`;
    };
    fit();
    doc.head.append(st);
    const observer = new ResizeObserver(fit);
    observer.observe(card);
    return () => { observer.disconnect(); st.remove(); };
  }, [state, Boolean(near)]); // eslint-disable-line react-hooks/exhaustive-deps

  // The closest lot to the tapped building, outlined in blue on World's map.
  useEffect(() => {
    const api = apiRef.current;
    const best = nearby?.[0]?.lot;
    if (state !== "ready" || !api || !near) return undefined;
    const map = api.map;
    let data = best?.ring?.length >= 4
      ? { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [best.ring] } }
      : Array.isArray(best?.pos) ? { type: "Feature", properties: {}, geometry: { type: "Point", coordinates: best.pos } } : null;
    if (!data && !near.shape?.ring) return undefined;
    // Made in World's own window: its MapLibre does not take objects from this one.
    const win = frameRef.current?.contentWindow;
    if (data && win) data = win.JSON.parse(JSON.stringify(data));
    // The tapped building in yellow: drawn just outside its own walls and roof.
    const shape = near.shape;
    let bdata = shape?.ring?.length >= 4 ? { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [growRing(shape.ring, 0.7), ...(shape.holes || [])] } } : null;
    if (bdata && win) bdata = win.JSON.parse(JSON.stringify(bdata));
    const ids = ["sp-bldg", "sp-near-glow", "sp-near-line", "sp-near-dot"];
    const add = () => {
      try {
        if (bdata && !map.getSource("sp-bldg")) map.addSource("sp-bldg", { type: "geojson", data: bdata });
        if (bdata && !map.getLayer("sp-bldg")) map.addLayer(win ? win.JSON.parse(JSON.stringify({ id: "sp-bldg", type: "fill-extrusion", source: "sp-bldg", paint: { "fill-extrusion-color": "#facc15", "fill-extrusion-height": shape.height + 0.8, "fill-extrusion-base": shape.base || 0, "fill-extrusion-opacity": 0.95 } })) : null);
        if (!data) return;
        if (!map.getSource("sp-near")) map.addSource("sp-near", { type: "geojson", data });
        const poly = data.geometry.type === "Polygon";
        if (poly && !map.getLayer("sp-near-glow")) map.addLayer({ id: "sp-near-glow", type: "line", source: "sp-near", paint: { "line-color": "#3b82f6", "line-width": 12, "line-opacity": 0.35, "line-blur": 4 } });
        if (poly && !map.getLayer("sp-near-line")) map.addLayer({ id: "sp-near-line", type: "line", source: "sp-near", paint: { "line-color": "#3b82f6", "line-width": 4 } });
        if (!poly && !map.getLayer("sp-near-dot")) map.addLayer({ id: "sp-near-dot", type: "circle", source: "sp-near", paint: { "circle-radius": 14, "circle-color": "rgba(59,130,246,0.25)", "circle-stroke-color": "#3b82f6", "circle-stroke-width": 4 } });
      } catch { /* style still loading: added on its next styledata */ }
    };
    try { if (data && map.getSource("sp-near")) map.getSource("sp-near").setData(data); if (bdata && map.getSource("sp-bldg")) map.getSource("sp-bldg").setData(bdata); } catch { /* none yet */ }
    add();
    map.on("styledata", add); // World swaps styles (3D map / satellite): add it again
    // Building and its closest lot both in view, clear of the card. (World already pads
    // the map for its own panel, which the card takes the place of on a phone; this adds to it.)
    try {
      const pts = [...(shape?.ring || [near.centre]), ...(best?.ring || (best?.pos ? [best.pos] : []))];
      if (pts.length) {
        const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
        const phone = (frameRef.current?.clientWidth || 999) <= 760;
        if (phone && nearCard.current) {
          const view = map.getContainer().getBoundingClientRect();
          const top = nearCard.current.getBoundingClientRect().top;
          const bottom = Math.min(view.height - 160, view.bottom - top + 12);
          map.setPadding({ top: 14, bottom: Math.max(30, Math.round(bottom)), left: 10, right: 58 });
        }
        map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: phone ? { top: 40, bottom: 30, left: 30, right: 40 } : { top: 60, bottom: 60, left: 60, right: 360 }, maxZoom: 17.5, duration: 700 });
      }
    } catch { /* map busy */ }
    return () => {
      map.off("styledata", add);
      try { for (const id of ids) if (map.getLayer(id)) map.removeLayer(id); for (const src of ["sp-near", "sp-bldg"]) if (map.getSource(src)) map.removeSource(src); } catch { /* map gone */ }
    };
  }, [state, near, nearby?.[0]?.lot?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const record = lot ? store.records[`smartpark-world:${lot.id}`] : null;
  const live = lot ? liveMap.get(lot.id) || null : null;

  const records = useMemo(() => visibleRecords(store, { includeInferred: true }).filter((r) => r.source === "smartpark-world"), [store]);
  const pending = records.filter((r) => r.status === "draft");
  const exportApproved = () => {
    const approved = { ...store, records: Object.fromEntries(Object.entries(store.records).filter(([, r]) => r.status === "approved" && r.source === "smartpark-world")) };
    const blob = new Blob([JSON.stringify(toGeoJson(approved, { includeInferred: showInferred }), null, 1)], { type: "application/geo+json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "smartpark-approved-lots.geojson"; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const openReview = () => { const api = apiRef.current; if (api && lot) api.review(api.selected || null).catch(() => {}); };

  return (
    <div className="flex flex-1 flex-col" inert={trial ? "" : undefined}>
      <div className="relative w-full" style={{ height: "100dvh" }}>
        <div ref={hostRef} className="absolute inset-0" data-testid="world-host" />
        {state === "ready" && apiRef.current && <LotConnections map={apiRef.current.map} lots={worldLots} model={connections} staff={staff} />}
        {chooseTest && <div role="dialog" aria-label="Test directions" className="absolute inset-x-3 bottom-12 z-30 mx-auto max-w-sm space-y-3 rounded-2xl bg-[#101c22] p-5 text-sm text-white shadow-lg">
          <div className="flex items-center justify-between"><strong className="text-lg">Test directions</strong>
            <button onClick={endTrial} className="p-1 text-emerald-300">Back to map</button></div>
          <p className="text-slate-300">{chooseTest}</p>
          <button onClick={()=>testDrive(null,mosque,true)} className="w-full rounded-xl bg-emerald-300 p-3 font-bold text-emerald-950">Muslim Community Mosque · saved layout</button>
          <button onClick={()=>{setChooseTest(""); setTrial(directionsDemo());}} className="w-full rounded-xl bg-white/10 p-3">Use sample lot</button>
        </div>}
        {!staff && state === "ready" && apiRef.current && (
          <MobileDriverMap api={apiRef.current} doc={frameRef.current.contentDocument} buildings={campusBuildings}
            heights={campusHeights} actions={actRef} canTest={DRIVER_TEST} onResetMaps={mapsApp ? resetMapsApp : null} hasPermits={Object.keys(permits).length > 0}
            onBrowse={text => setFindingBuilding(text || true)} onSelect={pickBuilding} />
        )}
        {prefs && !staff && <ChoiceSettings choices={choices} change={rememberChoices} close={()=>setPrefs(false)} pick={pickBuilding}/>}
        {diff && staff && <DraftDiff pair={diff} close={()=>setDiff(null)}/>}
        {findingBuilding && apiRef.current && (
          <Suspense fallback={<div role="status" className="absolute inset-x-4 top-24 z-30 rounded-xl bg-slate-900 p-4 text-center text-white">Loading building search…</div>}>
            <BuildingSearch map={apiRef.current.map} buildings={campusBuildings} heights={campusHeights}
              onClose={() => setFindingBuilding(false)}
              initialText={typeof findingBuilding === "string" ? findingBuilding : ""} onSelect={pickBuilding} />
          </Suspense>
        )}
        {near && (
          <div ref={nearCard} className={`absolute z-10 max-h-[55dvh] overflow-auto rounded-3xl bg-[#101c22] px-4 pt-3 pb-1 text-sm text-neutral-200 shadow-2xl ring-1 ring-white/10 max-sm:inset-x-2 max-sm:max-h-[50dvh] sm:right-3 sm:w-[360px] ${armed || arrived || checking ? "bottom-[calc(var(--sp-banner,80px)+48px)]" : "bottom-[38px]"}`} role="dialog" aria-label="Closest parking">
            {near.demoFeedId === mosque.demoFeedId && (
              <button className="mb-2 min-h-11 w-full rounded-xl bg-emerald-300 font-semibold text-emerald-950"
                onClick={()=>navigate(staff?"/mosque/staff":"/mosque")}>{staff?"Update mosque lots":"Check mosque lots & entrances"}</button>
            )}
            <ParkingChoice key={near.name} dest={near} nearby={nearby} liveMap={liveMap} choices={choices} change={rememberChoices}
              settings={()=>setPrefs(true)} now={now}
              close={()=>{setNear(null);selectedBuilding.current=null}}
              select={l=>{selectLot(apiRef.current,l);setNear(null)}}
              start={l=>{startParkHere(l);selectLot(apiRef.current,l);setNear(null)}}
              route={routeOnly} demo={!staff && DRIVER_TEST && near.demoFeedId ? ()=>testDrive(null,near) : null}
              empty={nearLots.length?"No matching open lots. Check parking preferences and access.":"No mapped parking found within 1 km yet."}/>
          </div>
        )}
        {testMode && (
          <div className="absolute left-1/2 top-1 z-20 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-fuchsia-700/95 px-3 py-1 text-[11px] font-semibold text-white shadow-lg" role="note">
            TEST MODE · all spaces shown free
            <button type="button" onClick={() => setTest(false)} className="rounded-full bg-white/20 px-2 py-0.5 hover:bg-white/30">Turn off</button>
          </div>
        )}
        {accessRequest && <AccessDialog request={accessRequest} onClose={() => setAccessRequest(null)}
          onConfirm={(remember) => {
            const { lot: l, proceed } = accessRequest;
            if (remember) rememberAccess({ ...permits, [l.id]: l.access });
            setAccessRequest(null);
            proceed();
          }} />}
        {bannerOn && <div ref={bannerRef} className="absolute inset-x-3 bottom-12 z-10 mx-auto max-w-md">
          <ArrivalCard checking={checking} armed={armed} arrived={arrived}
            hint={arrivalHint(Boolean(me), typeof Notification !== "undefined" && Notification.permission === "granted")}
            distance={armedAway}
            onCancel={() => { checkRef.current += 1; setChecking(""); setArmed(null); setArrived(null); }}
            onArrive={() => { setArmed(null); arrive(armed, false); }}
            href={drivingPoint(armed) ? dirUrl(drivingPoint(armed)) : null}
            onDirections={e => { if (!mapsApp) { e.preventDefault(); setAskMaps({ at: drivingPoint(armed), mode: "driving" }); } }}
          />
        </div>}
        {askMaps && (
          <div role="dialog" aria-label="Open directions in" className="absolute inset-x-3 bottom-3 z-20 mx-auto max-w-sm rounded-2xl bg-[#0e1524]/95 p-4 text-white shadow-2xl ring-1 ring-brand-400/40">
            <div className="flex items-start justify-between">
              <p className="text-base font-semibold">Open directions in</p>
              <button type="button" onClick={() => setAskMaps(null)} aria-label="Close" className="text-neutral-400 hover:text-white">✕</button>
            </div>
            <p className="mt-1 text-sm text-neutral-300">We&apos;ll remember your choice.</p>
            <div className="mt-3 flex flex-col gap-2">
              {MAPS_APPS.filter((m) => !m.appleOnly || appleDevice()).map((m) => (
                <a key={m.id} href={dirUrl(askMaps.at, askMaps.mode, m.id)} target="_blank" rel="noreferrer"
                  onClick={() => { savePref("smartpark.mapsApp", m.id); setMapsApp(m.id); setAskMaps(null); }}
                  className="flex items-center justify-between rounded-xl px-4 py-2.5 text-sm font-semibold ring-1 ring-white/15 hover:bg-white/5">
                  <span>{m.label}</span>
                  {m.note && <span className="text-xs font-normal text-neutral-400">{m.note}</span>}
                </a>
              ))}
            </div>
          </div>
        )}
        {state !== "ready" && (
          <div className={`absolute inset-x-3 top-3 z-10 mx-auto max-w-md rounded-lg px-3 py-2 text-sm shadow-lg ${state === "error" ? "bg-rose-950/95 text-rose-100 ring-1 ring-rose-400/40" : "bg-[#101826]/95 text-neutral-200 ring-1 ring-white/10"}`} role={state === "error" ? "alert" : "status"}>
            {state === "error" ? <>World map: {error}</> : "Loading the world map…"}
          </div>
        )}
      </div>

      {staff && <button type="button" className="mx-4 mt-3 min-h-12 rounded-xl bg-emerald-300 px-4 text-sm font-semibold text-emerald-950" onClick={()=>setDashboard(true)}>Staff dashboard · {scopedFeeds.length} linked lots</button>}
      {staff && dashboard && <Suspense fallback={<p>Loading dashboard…</p>}>
        <StaffOverview placeName="Linked camera lots in this area" feeds={scopedFeeds} checkins={checkins}
          onClose={()=>setDashboard(false)} onOpenLot={row=>{
            const feed=scopedFeeds.find(f=>f.id===row.feedId);
            const l=worldLots.find(lot=>[feed?.lotId,...(feed?.lotIds||[])].includes(osmIdOf(lot.id,lot.source)));
            setDashboard(false);
            if(l){selectLot(apiRef.current,l);hostRef.current?.scrollIntoView();}
          }}/>
      </Suspense>}
      <section className={`${staff ? "grid" : "hidden min-[761px]:grid"} gap-3 p-3 lg:grid-cols-2 lg:p-4`} aria-label="World map details">
        <div className="rounded-xl border border-neutral-800 bg-neutral-900/60 p-3 text-sm text-neutral-300">
          <p className="text-[11px] uppercase tracking-[0.18em] text-neutral-500">Selected lot</p>
          {!lot ? <p className="mt-1 text-neutral-400">Tap a parking lot on the map.</p> : (
            <>
              <p className="mt-1 text-base font-semibold text-white">{lot.name || "Unnamed lot"}</p>
              <p className="text-xs text-neutral-400">
                Map id {lot.id} · {KIND[record?.geometryKind] || lot.source || "source not given"}{lot.access ? ` · access: ${lot.access}` : ""}
                {lot.capacity ? ` · capacity ${lot.capacity} (as the source reports it)` : " · capacity not reported"}
              </p>
              <p className="mt-1 text-xs text-neutral-400">Spaces drawn: {(lot.spaces || []).length} ({kindsText((lot.spaces || []).map((f) => ({ kind: spaceKind(f.properties?.source) })), showInferred)}). Not an official count.</p>
              <p className="mt-1 text-xs">
                <span className={live?.test ? "text-fuchsia-300" : !live || live.stale ? "text-neutral-300" : "text-green-300"}>{availabilityText(live)}</span>
              </p>
              {!staff && mapsApp && (
                <p className="mt-1 text-[11px] text-neutral-500">&quot;Take me here&quot; opens {MAPS_APPS.find((m) => m.id === mapsApp)?.label || mapsApp} · <button type="button" onClick={resetMapsApp} className="text-brand-300 underline">Change</button></p>
              )}
              {live && !live.stale && <button type="button" onClick={() => openLive(lot, live.test ? testFeedFor(lot,fixRef.current) : live.feed)} className="mt-2 rounded-md bg-green-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-green-500">{live.test ? "Open the test guide" : "See the live lot"}</button>}
              {bay && <p className="mt-1 rounded bg-white/5 px-2 py-1 text-xs text-neutral-300">Space {bay.properties?.id} · {bay.properties?.source || "source not given"} · status {bay.properties?.status || "unknown"}{bay.properties?.reviewRequired ? " · needs review" : ""}</p>}
              <div className="mt-2 flex flex-wrap gap-1.5">
                {staff && <button type="button" onClick={openReview} disabled={state !== "ready"} className="rounded-md bg-brand-500 px-2.5 py-1 text-xs font-semibold text-white hover:bg-brand-400 disabled:opacity-40">Scan / review this lot</button>}
                {staff && <button type="button" onClick={() => review1(lot)} className="rounded-md px-2.5 py-1 text-xs text-neutral-200 ring-1 ring-white/15 hover:bg-white/5">Add to review list</button>}
              </div>
            </>
          )}
        </div>

        {staff && (
          <div className="rounded-xl border border-neutral-800 bg-neutral-900/60 p-3 text-sm text-neutral-300" aria-label="Review list">
            <div className="flex items-center gap-2">
              <p className="text-[11px] uppercase tracking-[0.18em] text-neutral-500">Review ({pending.length} waiting, {records.length - pending.length} approved)</p>
              <label className="ml-auto flex items-center gap-1 text-xs text-neutral-400"><input type="checkbox" checked={showInferred} onChange={(e) => setShowInferred(e.target.checked)} /> Show inferred</label>
            </div>
            <p className="mt-1 text-xs text-neutral-500">Drafts, scans and exports from the map are unverified. Approve a lot only after checking it; approval gives it and its spaces permanent ids.</p>
            {note && <p className="mt-2 rounded bg-white/5 px-2 py-1 text-xs text-neutral-300" role="status">{note}</p>}
            <div className="mt-2 max-h-72 overflow-auto">
              {records.map((r) => (
                <div key={r.key} className="flex items-center gap-2 rounded px-1 py-1.5 hover:bg-white/5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-neutral-200">{r.name || r.sourceId}</p>
                    <p className="truncate text-[11px] text-neutral-500">{r.status === "approved" ? `Approved · ${r.id}` : `Draft (${r.event || "draft"})`} · outline {KIND[r.geometryKind] || r.geometryKind} · {kindsText(r.spaces, showInferred)} · occupancy unknown</p>
                  </div>
                  <button type="button" className="min-h-10 text-xs text-emerald-300" onClick={()=>setDiff(previous.current.get(r.key) || {next:r})}>Compare</button>
                  {r.status === "draft" && (
                    <>
                      <button type="button" onClick={() => setStore((s) => approve(s, r.key))} className="shrink-0 rounded bg-green-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-green-500">Approve</button>
                      <button type="button" onClick={() => setStore((s) => discard(s, r.key))} className="shrink-0 rounded px-1.5 py-0.5 text-[11px] text-neutral-400 ring-1 ring-white/10 hover:bg-white/5" aria-label={`Remove draft ${r.name || r.sourceId}`}>✕</button>
                    </>
                  )}
                </div>
              ))}
              {!records.length && <p className="text-xs text-neutral-500">Nothing to review yet. Select a lot and scan it, or export from the map.</p>}
            </div>
            <button type="button" onClick={exportApproved} disabled={records.length === pending.length} className="mt-2 rounded-md px-2.5 py-1 text-xs text-neutral-200 ring-1 ring-white/15 hover:bg-white/5 disabled:opacity-40">Download approved lots (GeoJSON)</button>
          </div>
        )}
      </section>
      {trial && (
        <Suspense fallback={<div className="fixed inset-0 z-[80] grid place-items-center bg-[#0b111b] text-sm text-white">Opening directions test…</div>}>
          <LiveLotView key={trial.targetId} feed={trial} onBack={endTrial}
            trip={{ targetId: trial.targetId, onTaken: id => setTrial(t => takeDemoSpace(t,id)),
              onShuffle: () => setTrial(directionsDemo(null, trial)) }} />
        </Suspense>
      )}
      {inside && (
        <Suspense fallback={<div className="fixed inset-0 z-[80] flex items-center justify-center bg-[#0b111b] text-sm text-neutral-300">Opening the guide…</div>}>
          <div className="fixed inset-0 z-[80] overflow-auto bg-[#0b111b]">
            <LiveLotView key={activeFeed.id} feed={activeFeed} trip={staff ? null : { nearest: true, destination: inside.destination, landmarks:inside.landmarks, gps:inside.gps }} lotName={inside.lotName || lot?.name} onBack={() => setInside(null)} />
          </div>
        </Suspense>
      )}
    </div>
  );

  function review1(l) {
    const r = draftFromWorldLot(l, { event: "selected" });
    if (!r.draft) { setNote(r.rejected); return; }
    rememberDrafts([r.draft]);
    setStore((s) => { const m = mergeDrafts(s, [r.draft]); setNote(m.keptApproved ? "Already approved: kept as it is." : `${r.draft.name || r.draft.sourceId} added for review.`); return m.store; });
  }
}
