import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { mountSmartPark } from "@/lib/world/vendor/mountSmartPark.js";
import { READING_MAX_AGE_MS, readingFromSpaces } from "@/lib/campusFeeds";
import { fetchReadings, fetchSharedLots } from "@/lib/sharedLots";
import { testFeedFor, testRoute } from "@/lib/world/testPlan";
import { addSearch, buildingAt, campusBuildingHeights, distToLot, growRing, inRing, liveOnWorld, lotPoint, nearestLots, walkMin } from "@/lib/world/worldHost";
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
const SRC = `${BASE}index.html`;
const LiveLotView = lazy(() => import("@/components/SmartPark/LiveLotView"));
const KIND = { mapped: "OpenStreetMap outline", traced: "traced from a photo", manual: "drawn by hand", detected: "detected" };
const SPACE_KIND = { detected: "detected paint", estimated: "estimates", manual: "manual rows", proposed: "proposed layout (hypothetical)", inferred: "inferred (hidden)" };

const NEAR_M = 400; // "Park here" fires this close to the lot (the same distance as the old campus map)
const ARMED_KEY = "smartpark.parkHere";
const VIEW_KEY = "smartpark.worldView"; // the last map view, to reopen where the driver was
const WIDE_VIEW = { center: [-83.25, 42.45], zoom: 10.3, pitch: 0, bearing: 0 }; // Metro Detroit, when there is nothing better
// OpenStreetMap access values a driver can't just park in (labels as World's panel words them).
const RESTRICTED = { private: "Private", no: "Restricted", customers: "Customers", permit: "Permit" };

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
// TEST MODE: every lot with spaces looks like it has a camera and every space
// is free, so Park here and the in-lot guide can be tried without a camera.
// Turned on with ?test=allfree in the address (off: ?test=off); this device only.
const TEST_KEY = "smartpark.testAllFree";
function readTestMode() {
  try {
    const q = new URLSearchParams(window.location.search).get("test");
    if (q === "allfree") localStorage.setItem(TEST_KEY, "1");
    if (q === "off") localStorage.removeItem(TEST_KEY);
    return localStorage.getItem(TEST_KEY) === "1";
  } catch { return false; }
}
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
  const [near, setNear] = useState(null); // { name, list } after a tap on a building
  const [inside, setInside] = useState(null); // the camera lot open in the live view
  const [guide, setGuide] = useState(null); // test mode: { feed, name } guided on World's own map
  const guideOn = Boolean(guide);
  // Test mode: directions to a space drawn on World's own map, from where the phone is.
  const [phonePos, setPhonePos] = useState(null);
  const insideTest = Boolean(inside?.test || guide);
  useEffect(() => {
    if (!insideTest || typeof navigator === "undefined" || !navigator.geolocation) return undefined;
    const id = navigator.geolocation.watchPosition((q) => setPhonePos([q.coords.longitude, q.coords.latitude]), () => {}, { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 });
    return () => navigator.geolocation.clearWatch(id);
  }, [insideTest]);
  const [state, setState] = useState("loading"); // loading | ready | error
  const [error, setError] = useState("");
  const [lot, setLot] = useState(null); // the selected World lot
  const [bay, setBay] = useState(null); // the selected space (GeoJSON feature)
  const [store, setStore] = useState(() => loadStore());
  const [note, setNote] = useState("");
  const [showInferred, setShowInferred] = useState(false);
  const apiRef = useRef(null);
  useEffect(() => { saveStore(store); }, [store]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    let gone = false;
    const review = (lots, event) => {
      const drafts = [], rejected = [];
      for (const l of lots) { const r = draftFromWorldLot(l, { event }); if (r.draft) drafts.push(r.draft); else rejected.push(r.rejected); }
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
  const [testMode, setTestMode] = useState(readTestMode);
  const setTest = (on) => { try { if (on) localStorage.setItem(TEST_KEY, "1"); else localStorage.removeItem(TEST_KEY); } catch { /* blocked */ } setTestMode(on); if (!on) setGuide(null); };
  const navRef = useRef({});
  navRef.current = { onRole, onTab, navigate, setTest };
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
      b.type = "button"; b.textContent = label; b.setAttribute("role", "tab"); b.setAttribute("aria-selected", String(on));
      b.style.cssText = `border:0;cursor:pointer;border-radius:999px;padding:6px 11px;font:inherit;${on ? "background:#fff;color:#0a0a0a" : "background:transparent;color:#d4d4d4"}`;
      b.onclick = () => { if (!on) navRef.current.onRole?.(r); };
      pill.append(b);
    }
    box.append(pill);
    const sel = doc.createElement("select");
    sel.setAttribute("aria-label", "More");
    sel.style.cssText = "max-width:110px;border:0;border-radius:10px;padding:7px 8px;font:inherit;color:#e5e5e5;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(255,255,255,.1);cursor:pointer";
    const items = [["", "More"], ...tabs.map((t) => [`tab:${t.key}`, t.label]), ["go:/find", "Find my car"], staff ? ["go:/staff-account", "Staff account"] : ["go:/account", "Account"], testMode ? ["test:off", "Turn off test mode"] : ["test:on", "Test mode (all free)"]];
    for (const [v, label] of items) { const o = doc.createElement("option"); o.value = v; o.textContent = label; o.style.color = "#111"; sel.append(o); }
    sel.onchange = () => {
      const v = sel.value; sel.value = "";
      if (v.startsWith("tab:")) navRef.current.onTab?.(v.slice(4));
      else if (v.startsWith("go:")) navRef.current.navigate(v.slice(3));
      else if (v.startsWith("test:")) navRef.current.setTest(v === "test:on");
    };
    box.append(sel);
    brand.after(box);
    return () => box.remove();
  }, [state, staff, testMode, tabs.map((t) => t.key).join()]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- World's lots in view (they change as the map moves or a place loads) ----
  useEffect(() => {
    const api = apiRef.current;
    if (state !== "ready" || !api) return undefined;
    const update = () => setLotsKey([...api.campus, ...api.lots].map((l) => l.id).join(","));
    update();
    api.map.on("moveend", update);
    return () => api.map.off("moveend", update);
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
    if (!mapIds) return undefined;
    let gone = false;
    const get = () => fetchSharedLots("", mapIds.split(",")).then((l) => { if (!gone) setShared(l.filter((x) => x.cameraLot)); }).catch(() => {});
    get();
    const id = setInterval(get, 120000);
    return () => { gone = true; clearInterval(id); };
  }, [mapIds]);
  const cameraIds = shared.map((f) => f.id).sort().join(",");
  useEffect(() => {
    if (!cameraIds) return undefined;
    let gone = false;
    const get = async () => {
      if (document.visibilityState !== "visible") return;
      const r = await fetchReadings(cameraIds.split(","));
      if (!gone && r?.readings) setReadings(r.readings);
    };
    get();
    const id = setInterval(get, 5000);
    return () => { gone = true; clearInterval(id); };
  }, [cameraIds]);
  const liveFeeds = useMemo(() => {
    const mine = feeds.filter((f) => f.camera && f.reading?.total);
    const theirs = shared.filter((f) => !mine.some((m) => m.id === f.id)).map((f) => (readings[f.id] ? { ...f, reading: readingFromSpaces(readings[f.id].spaces, readings[f.id].at) } : f));
    return [...mine, ...theirs];
  }, [feeds, shared, readings]);
  const fixRef = useRef(null); // the phone's last known [lon, lat] (test plans start at the nearest lane end)
  const liveMap = useMemo(() => {
    const m = liveOnWorld(worldLots, liveFeeds, Date.now(), READING_MAX_AGE_MS);
    if (testMode) {
      for (const l of worldLots) {
        if (m.has(l.id) || (l.spaces?.length || 0) < 3) continue;
        const n = l.spaces.length;
        m.set(l.id, { test: true, free: n, total: n, at: Date.now(), stale: false, feed: null });
      }
    }
    return m;
  }, [worldLots, liveFeeds, testMode]);

  // Live badges on World's map, kept on their lots as the map moves.
  useEffect(() => {
    const api = apiRef.current;
    const doc = frameRef.current?.contentDocument;
    const mapEl = doc?.getElementById("map");
    if (state !== "ready" || !api || !mapEl || !liveMap.size || guideOn) return undefined; // hidden while guiding: they'd cover the route
    const layer = doc.createElement("div");
    layer.style.cssText = "position:absolute;inset:0;pointer-events:none;z-index:2;overflow:hidden";
    const marks = [];
    for (const [id, v] of liveMap) {
      const l = worldLots.find((x) => x.id === id);
      if (!l?.pos) continue;
      const b = doc.createElement("button");
      b.type = "button";
      b.title = v.test ? `TEST: ${l.name || "lot"} (pretend, all free)` : `Live camera: ${l.name || "lot"}`;
      b.textContent = `${v.test ? "TEST " : "● "}${v.free} free / ${v.total}`;
      b.style.cssText = `position:absolute;transform:translate(-50%,-150%);pointer-events:auto;cursor:pointer;border:0;border-radius:999px;padding:5px 9px;font:600 12px/1 Inter,system-ui,sans-serif;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,.4);${v.test ? "background:#a21caf;color:#fff" : v.stale ? "background:#78350f;color:#fde68a" : "background:#16a34a;color:#fff"}`;
      b.onclick = () => selectLot(api, l);
      layer.append(b);
      marks.push([b, l.pos]);
    }
    mapEl.append(layer);
    const place = () => { for (const [b, pos] of marks) { const pt = api.map.project(pos); b.style.left = `${pt.x}px`; b.style.top = `${pt.y}px`; } };
    place();
    api.map.on("move", place);
    return () => { api.map.off("move", place); layer.remove(); };
  }, [state, liveMap, worldLots, guideOn]);

  // ---- Tap a building: its closest parking ----
  const [campusBuildings, setCampusBuildings] = useState([]);
  useEffect(() => { fetch(`${BASE}campus.json`).then((r) => r.json()).then((c) => setCampusBuildings(c.buildings || [])).catch(() => {}); }, []);
  const campusHeights = useMemo(() => campusBuildingHeights(campusBuildings), [campusBuildings]);
  const lotsRef = useRef([]);
  lotsRef.current = worldLots;
  useEffect(() => {
    const api = apiRef.current;
    if (state !== "ready" || !api) return undefined;
    const onClick = (e) => {
      const at = [e.lngLat.lng, e.lngLat.lat];
      const lots = lotsRef.current;
      const feats = api.map.queryRenderedFeatures(e.point);
      const f = feats.find((x) => /building/i.test(x.sourceLayer || x.layer?.id || ""));
      let b = buildingAt(campusBuildings, at);
      // A tap inside a lot is World's (it selects the lot), unless it is on a building:
      // some lots are mapped around the buildings they serve.
      if (!b && !f && lots.some((l) => l.ring?.length >= 4 && inRing(at, l.ring))) return;
      if (b) {
        const i = campusBuildings.findIndex((x) => x[1] === b.ring);
        b.height = campusHeights[i] ?? 10;
      } else if (f) {
        const ring = f.geometry?.type === "Polygon" ? f.geometry.coordinates[0] : f.geometry?.type === "MultiPolygon" ? f.geometry.coordinates[0][0] : null;
        const mid = ring?.length >= 4 ? ring.slice(0, -1).reduce((a, q, _, r) => [a[0] + q[0] / r.length, a[1] + q[1] / r.length], [0, 0]) : at;
        // Map tiles carry no building names: use a named place drawn inside it (e.g. "West Oaks I").
        const label = ring ? api.map.queryRenderedFeatures({ layers: ["sp-poi-name"] }).find((x) => x.geometry?.type === "Point" && inRing(x.geometry.coordinates, ring)) : null;
        b = { name: f.properties?.name || label?.properties?.["name:en"] || label?.properties?.name || "", centre: ring && inRing(mid, ring) ? mid : at, ring, height: Number(f.properties?.render_height) || 8, base: Number(f.properties?.render_min_height) || 0 };
      }
      if (!b) { setNear(null); return; }
      // Lots drivers may use come first; private or permit-only ones after, marked.
      const list = nearestLots(lots, b.centre, 8, { inside: true }).sort((x, y) => Boolean(RESTRICTED[x.lot.access]) - Boolean(RESTRICTED[y.lot.access])).slice(0, 4);
      setNear({ name: b.name || "This building", list, shape: b.ring ? { ring: b.ring, height: b.height, base: b.base || 0 } : null });
    };
    api.map.on("click", onClick);
    return () => api.map.off("click", onClick);
  }, [state, campusBuildings, campusHeights]);

  // ---- Directions in the phone's maps app (asked the first time, then remembered) ----
  const [mapsApp, setMapsApp] = useState(() => pref("smartpark.mapsApp"));
  const [askMaps, setAskMaps] = useState(null); // { at, mode } waiting for the choice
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
  const locateOnce = (limit = 12000) => new Promise((done) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) { done(null); return; }
    const stop = setTimeout(() => done(null), limit);
    const end = (v) => { clearTimeout(stop); done(v); };
    navigator.geolocation.getCurrentPosition((q) => { fixRef.current = [q.coords.longitude, q.coords.latitude]; end(fixRef.current); }, () => end(null), { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 });
  });
  const checkRef = useRef(0); // which "Park here" check is running (Cancel ends it)
  // "Park here": already in range, straight into the lot. Not yet: directions in
  // the maps app, and SmartPark waits to notify the phone when it gets there.
  const startParkHere = async (l) => {
    if (!l) return;
    const rec = { source: "world", lotId: l.id, name: l.name || "Parking lot", pos: l.pos || null, ring: l.ring || null, at: Date.now() };
    const to = lotPoint(l);
    setArrived(null);
    // Test mode is pretend: straight into the lot's guide, wherever the phone is.
    if (liveMap.get(l.id)?.test) { setArmed(null); setChecking(""); checkRef.current += 1; arrive(rec, false); return; }
    setChecking(rec.name);
    const run = ++checkRef.current;
    // Asked, but never waited on: an unanswered prompt must not hold up directions.
    if (typeof Notification !== "undefined" && Notification.permission === "default") { try { Notification.requestPermission().catch(() => {}); } catch { /* old browsers */ } }
    const here = await locateOnce();
    if (run !== checkRef.current) return; // cancelled
    setChecking("");
    if (here && distToLot(here, rec) <= NEAR_M) { arrive(rec, false); return; }
    // Not here (or no location yet): SmartPark waits; the banner's Directions
    // button opens the maps app (a tap of its own, so phones don't block it or
    // leave a blank page) and "I'm here" opens the lot now.
    setArmed(rec);
    if (to && !mapsApp) setAskMaps({ at: to, mode: "driving" });
  };
  function arrive(a, notify = true) {
    const l = worldLots.find((x) => x.id === a.lotId);
    const lv = l ? liveMap.get(l.id) : null;
    if (l && !lv?.test) selectLot(apiRef.current, l);
    const text = lv?.test ? `Tap to open: TEST: all ${lv.total} spaces in ${a.name} shown free (no camera).`
      : lv ? `Tap to open: ${lv.free} free of ${lv.total} in ${a.name} (live camera).` : `Tap to open: you're at ${a.name}. No live camera here, so free spaces aren't known.`;
    setArrived({ name: a.name, text: text.replace(/^Tap to open: /, "") });
    // The guide: the lot's live view (test mode: a plan from the map, from where the phone is).
    if (lv?.test) { const f = testFeedFor(l, fixRef.current); if (f) { setArrived(null); setGuide({ feed: f, name: a.name }); } }
    else if (lv?.feed) setInside(lv.feed);
    if (notify) notifyArrived(text);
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
  const [me, setMe] = useState(null); // [lon, lat] from the phone's GPS, only while waiting
  useEffect(() => {
    if (!armed || typeof navigator === "undefined" || !navigator.geolocation) return undefined;
    const id = navigator.geolocation.watchPosition((p) => { fixRef.current = [p.coords.longitude, p.coords.latitude]; setMe(fixRef.current); }, () => {}, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
    return () => navigator.geolocation.clearWatch(id);
  }, [Boolean(armed)]); // eslint-disable-line react-hooks/exhaustive-deps
  const armedAway = armed && me ? distToLot(me, armed) : null;
  useEffect(() => {
    if (!armed || armedAway === null || armedAway > NEAR_M) return;
    setArmed(null);
    arrive(armed);
  }, [armed, armedAway, worldLots, liveMap]); // eslint-disable-line react-hooks/exhaustive-deps

  // World's own lot panel: its "Drive here" (a drive simulator) becomes
  // "Take me here" (the phone's maps app) and "Park here"; its Drive mode is hidden.
  const actRef = useRef({});
  actRef.current = { mapsApp, dirUrl, setAskMaps, startParkHere, lot };
  useEffect(() => {
    const doc = frameRef.current?.contentDocument;
    if (state !== "ready" || !doc?.body) return undefined;
    const style = doc.createElement("style");
    // Drivers: no scanning or layout tools (staff only): the scan button, outline editing,
    // the scan dialog and the lot panel's tool buttons (all but Park here).
    style.textContent = `#drive{display:none!important}@media (max-width:760px){#results{left:0!important}}${staff ? "" : "#autoScan,#outline,#edit,#review,#detail button.alt:not([data-sp]){display:none!important}"}`;
    doc.head.append(style);
    const swap = () => {
      for (const b of doc.querySelectorAll("button.go")) {
        if (b.dataset.sp || !/Drive here/.test(b.textContent)) continue;
        const current = () => apiRef.current?.selected || actRef.current.lot;
        const at = lotPoint(current());
        const a = doc.createElement("a");
        a.className = "go"; a.dataset.sp = "1"; a.target = "_blank"; a.rel = "noreferrer";
        a.style.cssText = "box-sizing:border-box;text-decoration:none;display:flex;align-items:center;justify-content:center;gap:6px";
        const icon = b.querySelector("svg, i");
        if (icon) a.append(icon);
        a.append(doc.createTextNode("Take me here"));
        a.href = at ? actRef.current.dirUrl(at) : "#";
        a.onclick = (e) => {
          const p = lotPoint(current());
          if (!p) { e.preventDefault(); return; }
          a.href = actRef.current.dirUrl(p);
          if (!actRef.current.mapsApp) { e.preventDefault(); actRef.current.setAskMaps({ at: p, mode: "driving" }); }
        };
        const park = doc.createElement("button");
        park.type = "button"; park.className = "alt"; park.dataset.sp = "1";
        park.textContent = "Park here";
        park.title = "SmartPark waits and tells you when you're close";
        park.onclick = () => actRef.current.startParkHere(current());
        b.replaceWith(a, park);
      }
    };
    swap();
    const obs = new MutationObserver(swap);
    obs.observe(doc.body, { childList: true, subtree: true });
    return () => { obs.disconnect(); style.remove(); };
  }, [state, staff]);

  // ---- Start like a maps app, not on one campus: at the driver's location (when
  // the browser already allows it), else where they last looked, else a wide view
  // of Metro Detroit. World's Home / logo and the ✕ go back to the same place. ----
  const startView = async (asked) => {
    const api = apiRef.current;
    if (!api) return;
    const map = api.map;
    let perm = null;
    try { perm = (await navigator.permissions?.query({ name: "geolocation" }))?.state; } catch { /* not supported */ }
    if (perm === "granted" || (asked && perm !== "denied")) {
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
    startRef.current(false);
    // Remember the view (like a maps app reopening where you were).
    const keep = () => { try { const c = map.getCenter(); localStorage.setItem(VIEW_KEY, JSON.stringify({ center: [c.lng, c.lat], zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() })); } catch { /* blocked */ } };
    map.on("moveend", keep);
    // World's own Home and logo fly to its campus: after it tidies up (pin, search box), go to ours instead.
    const home = () => setTimeout(() => startRef.current(true), 0);
    const btns = ["home", "brand"].map((id) => doc.getElementById(id)).filter(Boolean);
    for (const b of btns) b.addEventListener("click", home);
    return () => { map.off("moveend", keep); for (const b of btns) b.removeEventListener("click", home); };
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

  // ---- Test guide on World's own map: the route line, the space and the phone ----
  const guideRoute = useMemo(() => (guide ? testRoute(guide.feed.calibration, guide.feed.targetId, phonePos || fixRef.current) : null), [guide, phonePos]);
  const GUIDE_LAYERS = ["sp-guide-space", "sp-guide-space-line", "sp-guide-route-casing", "sp-guide-route", "sp-guide-label", "sp-guide-me"];
  const GUIDE_SOURCES = ["sp-guide-route", "sp-guide-space", "sp-guide-me"];
  useEffect(() => {
    const api = apiRef.current, win = frameRef.current?.contentWindow;
    if (state !== "ready" || !api || !win || !guideRoute) return undefined;
    const map = api.map;
    const own = (o) => win.JSON.parse(JSON.stringify(o)); // World's MapLibre takes only its own window's objects
    const fc = (features) => ({ type: "FeatureCollection", features });
    const data = {
      "sp-guide-route": fc([{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: guideRoute.line } }]),
      "sp-guide-space": fc([{ type: "Feature", properties: { label: guideRoute.label }, geometry: { type: "Polygon", coordinates: [guideRoute.space] } }]),
      "sp-guide-me": fc(guideRoute.fromPhone ? [{ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: guideRoute.start } }] : []),
    };
    const round = { "line-cap": "round", "line-join": "round" };
    const add = () => {
      try {
        for (const [id, d] of Object.entries(data)) { const src = map.getSource(id); if (src) src.setData(own(d)); else map.addSource(id, own({ type: "geojson", data: d })); }
        const layer = (o) => { if (!map.getLayer(o.id)) map.addLayer(own(o)); };
        layer({ id: "sp-guide-space", type: "fill", source: "sp-guide-space", paint: { "fill-color": "#22c55e", "fill-opacity": 0.8 } });
        layer({ id: "sp-guide-space-line", type: "line", source: "sp-guide-space", paint: { "line-color": "#ffffff", "line-width": 2.5 } });
        layer({ id: "sp-guide-route-casing", type: "line", source: "sp-guide-route", layout: round, paint: { "line-color": "#1e3a8a", "line-width": 12 } });
        layer({ id: "sp-guide-route", type: "line", source: "sp-guide-route", layout: round, paint: { "line-color": "#3b82f6", "line-width": 7 } });
        layer({ id: "sp-guide-label", type: "symbol", source: "sp-guide-space", layout: { "text-field": ["get", "label"], "text-font": ["Noto Sans Regular"], "text-size": 15, "text-allow-overlap": true }, paint: { "text-color": "#ffffff", "text-halo-color": "#14532d", "text-halo-width": 2.5 } });
        layer({ id: "sp-guide-me", type: "circle", source: "sp-guide-me", paint: { "circle-radius": 9, "circle-color": "#2563eb", "circle-stroke-color": "#ffffff", "circle-stroke-width": 3 } });
      } catch { /* style still loading: added on its next styledata */ }
    };
    add();
    map.on("styledata", add); // World swaps styles (3D map / satellite): add them again
    return () => map.off("styledata", add);
  }, [state, guideRoute]); // eslint-disable-line react-hooks/exhaustive-deps
  // Taken off the map when the guide ends.
  useEffect(() => {
    const api = apiRef.current;
    if (state !== "ready" || !api || !guide) return undefined;
    return () => { try { for (const id of GUIDE_LAYERS) if (api.map.getLayer(id)) api.map.removeLayer(id); for (const id of GUIDE_SOURCES) if (api.map.getSource(id)) api.map.removeSource(id); } catch { /* map gone */ } };
  }, [state, guide]); // eslint-disable-line react-hooks/exhaustive-deps
  // The camera: the whole route first, then it follows the phone, pointing the way to drive.
  const guideFit = useRef(null);
  useEffect(() => {
    const api = apiRef.current, win = frameRef.current?.contentWindow;
    if (state !== "ready" || !api || !win || !guideRoute) return;
    const own = (o) => win.JSON.parse(JSON.stringify(o));
    const line = guideRoute.line;
    const mPerLon = 111320 * Math.cos((line[0][1] * Math.PI) / 180);
    let ahead = line[line.length - 1], gone = 0;
    for (let i = 1; i < line.length; i += 1) { gone += Math.hypot((line[i][0] - line[i - 1][0]) * mPerLon, (line[i][1] - line[i - 1][1]) * 110540); if (gone >= 12) { ahead = line[i]; break; } }
    const bearing = (Math.atan2((ahead[0] - line[0][0]) * mPerLon, (ahead[1] - line[0][1]) * 110540) * 180) / Math.PI;
    if (guideFit.current !== guide) {
      guideFit.current = guide;
      const pts = [...line, ...guideRoute.space];
      const lons = pts.map((p) => p[0]), lats = pts.map((p) => p[1]);
      try { api.map.fitBounds(own([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]]), own({ padding: { top: 170, bottom: 150, left: 50, right: 50 }, bearing, maxZoom: 19.5, duration: 900 })); } catch { /* map busy */ }
      return;
    }
    if (guideRoute.fromPhone) { try { api.map.easeTo(own({ center: guideRoute.start, bearing, zoom: Math.max(api.map.getZoom(), 18.6), duration: 900 })); } catch { /* map busy */ } }
  }, [state, guideRoute]); // eslint-disable-line react-hooks/exhaustive-deps
  // World's own lot panel steps aside while guiding.
  useEffect(() => {
    const doc = frameRef.current?.contentDocument;
    if (state !== "ready" || !guide || !doc?.head) return undefined;
    const st = doc.createElement("style");
    st.textContent = "#panel { display: none !important }";
    doc.head.append(st);
    return () => st.remove();
  }, [state, Boolean(guide)]); // eslint-disable-line react-hooks/exhaustive-deps

  // On a phone, World's lot panel sits above the Park here banner instead of under it.
  const bannerRef = useRef(null);
  const bannerOn = Boolean(armed || arrived || checking);
  useEffect(() => {
    const doc = frameRef.current?.contentDocument;
    const el = bannerRef.current;
    if (state !== "ready" || !bannerOn || !el || !doc?.head) return undefined;
    const st = doc.createElement("style");
    const fit = () => {
      const h = Math.ceil(el.getBoundingClientRect().height) + 48; // banner + the map credits under it
      el.parentElement?.style.setProperty("--sp-banner", `${h - 48}px`); // the closest-parking card sits above it too
      st.textContent = `@media (max-width: 760px) { #panel { bottom: ${h}px !important; max-height: calc(48dvh - ${h - 37}px) !important } }`;
    };
    fit();
    doc.head.append(st);
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => { ro.disconnect(); st.remove(); };
  }, [state, bannerOn]);

  // On a phone, World's own lot panel steps aside while the closest-parking card is open.
  useEffect(() => {
    const doc = frameRef.current?.contentDocument;
    if (state !== "ready" || !near || !doc?.head) return undefined;
    const st = doc.createElement("style");
    st.textContent = "@media (max-width: 760px) { #panel { display: none !important } }";
    doc.head.append(st);
    return () => st.remove();
  }, [state, Boolean(near)]); // eslint-disable-line react-hooks/exhaustive-deps

  // The closest lot to the tapped building, outlined in blue on World's map.
  useEffect(() => {
    const api = apiRef.current;
    const best = near?.list?.[0]?.lot;
    if (state !== "ready" || !api || !best) return undefined;
    const map = api.map;
    let data = best.ring?.length >= 4
      ? { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [best.ring] } }
      : Array.isArray(best.pos) ? { type: "Feature", properties: {}, geometry: { type: "Point", coordinates: best.pos } } : null;
    if (!data) return undefined;
    // Made in World's own window: its MapLibre does not take objects from this one.
    const win = frameRef.current?.contentWindow;
    if (win) data = win.JSON.parse(JSON.stringify(data));
    // The tapped building in yellow: drawn just outside its own walls and roof.
    const shape = near.shape;
    let bdata = shape?.ring?.length >= 4 ? { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [growRing(shape.ring, 0.7)] } } : null;
    if (bdata && win) bdata = win.JSON.parse(JSON.stringify(bdata));
    const ids = ["sp-bldg", "sp-near-glow", "sp-near-line", "sp-near-dot"];
    const add = () => {
      try {
        if (bdata && !map.getSource("sp-bldg")) map.addSource("sp-bldg", { type: "geojson", data: bdata });
        if (bdata && !map.getLayer("sp-bldg")) map.addLayer(win ? win.JSON.parse(JSON.stringify({ id: "sp-bldg", type: "fill-extrusion", source: "sp-bldg", paint: { "fill-extrusion-color": "#facc15", "fill-extrusion-height": shape.height + 0.8, "fill-extrusion-base": shape.base || 0, "fill-extrusion-opacity": 0.95 } })) : null);
        if (!map.getSource("sp-near")) map.addSource("sp-near", { type: "geojson", data });
        const poly = data.geometry.type === "Polygon";
        if (poly && !map.getLayer("sp-near-glow")) map.addLayer({ id: "sp-near-glow", type: "line", source: "sp-near", paint: { "line-color": "#3b82f6", "line-width": 12, "line-opacity": 0.35, "line-blur": 4 } });
        if (poly && !map.getLayer("sp-near-line")) map.addLayer({ id: "sp-near-line", type: "line", source: "sp-near", paint: { "line-color": "#3b82f6", "line-width": 4 } });
        if (!poly && !map.getLayer("sp-near-dot")) map.addLayer({ id: "sp-near-dot", type: "circle", source: "sp-near", paint: { "circle-radius": 14, "circle-color": "rgba(59,130,246,0.25)", "circle-stroke-color": "#3b82f6", "circle-stroke-width": 4 } });
      } catch { /* style still loading: added on its next styledata */ }
    };
    try { if (map.getSource("sp-near")) map.getSource("sp-near").setData(data); if (bdata && map.getSource("sp-bldg")) map.getSource("sp-bldg").setData(bdata); } catch { /* none yet */ }
    add();
    map.on("styledata", add); // World swaps styles (3D map / satellite): add it again
    // Building and its closest lot both in view, clear of the card. (World already pads
    // the map for its own panel, which the card takes the place of on a phone; this adds to it.)
    try {
      const pts = [...(shape?.ring || []), ...(best.ring || (best.pos ? [best.pos] : []))];
      if (pts.length) {
        const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
        const phone = (frameRef.current?.clientWidth || 999) < 640;
        map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: phone ? { top: 40, bottom: 30, left: 30, right: 40 } : { top: 60, bottom: 60, left: 60, right: 360 }, maxZoom: 17.5, duration: 700 });
      }
    } catch { /* map busy */ }
    return () => {
      map.off("styledata", add);
      try { for (const id of ids) if (map.getLayer(id)) map.removeLayer(id); for (const src of ["sp-near", "sp-bldg"]) if (map.getSource(src)) map.removeSource(src); } catch { /* map gone */ }
    };
  }, [state, near]);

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
    <div className="flex flex-1 flex-col">
      <div className="relative w-full" style={{ height: "max(480px, 100dvh)" }}>
        <div ref={hostRef} className="absolute inset-0" data-testid="world-host" />
        {near && (
          <div className={`absolute z-10 overflow-auto rounded-xl bg-[#101826] p-2.5 text-sm text-neutral-200 shadow-2xl ring-1 ring-white/10 max-sm:inset-x-2 max-sm:max-h-[42dvh] sm:right-3 sm:w-[320px] ${armed || arrived || checking ? "bottom-[calc(var(--sp-banner,80px)+48px)]" : "bottom-2 sm:bottom-8"}`} role="dialog" aria-label="Closest parking">
            <div className="flex items-center gap-2">
              <p className="min-w-0 flex-1 truncate"><span className="text-[11px] text-neutral-400">Closest parking to </span><span className="font-semibold text-white">{near.name}</span></p>
              <button type="button" onClick={() => setNear(null)} aria-label="Close" className="rounded px-1.5 text-neutral-400 hover:bg-white/10">✕</button>
            </div>
            {near.list.length ? near.list.map(({ lot: l, d }, i) => {
              const lv = liveMap.get(l.id);
              const shut = RESTRICTED[l.access];
              return (
                <React.Fragment key={l.id}>
                <button type="button" onClick={() => { selectLot(apiRef.current, l); setNear(null); }}
                  className={`mt-1 flex w-full items-center gap-2 rounded-lg bg-white/[0.04] px-2 py-1.5 text-left hover:bg-white/10 ${i > 2 ? "max-sm:hidden" : ""}`}>
                  <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white ${shut ? "bg-neutral-600" : "bg-blue-500"}`}>{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate">{l.name || "Unnamed lot"}
                    {shut && <span className="ml-1.5 rounded bg-amber-500/15 px-1 py-px text-[10px] font-medium text-amber-300">{shut}</span>}
                    {lv && <span className={`ml-1.5 text-[11px] ${lv.test ? "text-fuchsia-300" : "text-green-300"}`}>{lv.test ? "TEST " : ""}{lv.free} free / {lv.total}</span>}</span>
                  <span className="shrink-0 text-[11px] text-neutral-400">{d > 0 ? `${Math.round(d)} m · ${walkMin(d)} min` : "around it"}</span>
                </button>
                {i === 0 && (
                  <div className="mt-1 flex gap-1.5 pl-7">
                    <a href={lotPoint(l) ? dirUrl(lotPoint(l)) : "#"} target="_blank" rel="noreferrer"
                      onClick={(e) => { selectLot(apiRef.current, l); if (!mapsApp) { e.preventDefault(); if (lotPoint(l)) setAskMaps({ at: lotPoint(l), mode: "driving" }); } }}
                      className="rounded-md bg-green-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-green-500">Take me here</a>
                    <button type="button" onClick={() => { startParkHere(l); selectLot(apiRef.current, l); setNear(null); }} className="rounded-md px-2.5 py-1 text-xs text-neutral-200 ring-1 ring-white/15 hover:bg-white/5">Park here</button>
                  </div>
                )}
                </React.Fragment>
              );
            }) : <p className="mt-1 text-xs text-neutral-400">No parking lots mapped near here.</p>}
            <p className="mt-1 text-[10px] text-neutral-500">Straight-line distance, estimated walk. Free spaces show only where a lot has a live camera.</p>
          </div>
        )}
        {testMode && (
          <div className="absolute left-1/2 top-1 z-20 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-fuchsia-700/95 px-3 py-1 text-[11px] font-semibold text-white shadow-lg" role="note">
            TEST MODE · all spaces shown free
            <button type="button" onClick={() => setTest(false)} className="rounded-full bg-white/20 px-2 py-0.5 hover:bg-white/30">Turn off</button>
          </div>
        )}
        {guide && guideRoute && (
          <>
            <div className="absolute inset-x-3 top-9 z-20 mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-green-800 px-4 py-3 text-white shadow-2xl ring-1 ring-white/10" role="status" aria-label="Next turn">
              <span className="text-3xl leading-none" aria-hidden="true">{guideRoute.arrived ? "🅿️" : { left: "↰", right: "↱", "slight-left": "↖", "slight-right": "↗", uturn: "↶", park: "🅿️" }[guideRoute.next?.kind] || "↑"}</span>
              <p className="min-w-0 flex-1">
                {guideRoute.arrived ? <span className="block text-lg font-bold">You&apos;re at {guideRoute.label}</span> : (
                  <>{guideRoute.next?.kind !== "park" && <span className="block text-2xl font-bold leading-tight">{guideRoute.next?.in ?? Math.round(guideRoute.meters)} m</span>}
                    <span className="block text-sm text-green-50">{guideRoute.next?.text || `Drive to ${guideRoute.label}`}</span></>
                )}
              </p>
            </div>
            <div className="absolute inset-x-3 bottom-10 z-20 mx-auto flex max-w-md items-center gap-3 rounded-xl bg-[#101826]/95 px-3 py-2 text-sm text-neutral-200 shadow-2xl ring-1 ring-white/10">
              <span className="rounded-md bg-green-500 px-2 py-1 text-base font-bold text-[#052e16]">{guideRoute.label}</span>
              <p className="min-w-0 flex-1">
                <span className="block font-semibold text-white">{Math.round(guideRoute.meters)} m · {guide.name}</span>
                <span className="block truncate text-xs text-fuchsia-300">TEST · pretend free space · {guideRoute.fromPhone ? "from your location" : "from the lot entrance (no GPS in the lot)"}</span>
              </p>
              <button type="button" onClick={() => setGuide(null)} className="shrink-0 rounded-md px-2.5 py-1.5 text-xs font-semibold text-neutral-100 ring-1 ring-white/20 hover:bg-white/5">End</button>
            </div>
          </>
        )}
        {(armed || arrived || checking) && !guide && (
          <div ref={bannerRef} className="absolute inset-x-3 bottom-10 z-10 mx-auto flex max-w-md items-center gap-2 rounded-xl bg-[#101826]/95 px-3 py-2 text-sm text-neutral-200 shadow-2xl ring-1 ring-brand-400/40" role="status">
            {checking && !armed ? (
              <p className="min-w-0 flex-1"><span className="block truncate font-semibold text-white">Park here · {checking}</span><span className="block text-xs text-neutral-400">Checking where you are…</span></p>
            ) : armed ? (
              <p className="min-w-0 flex-1"><span className="block truncate font-semibold text-white">Park here is on · {armed.name}</span>
                <span className="block text-xs text-neutral-400">{armedAway === null ? "Waiting for your location…" : `Waiting until you're close… (${armedAway < 1000 ? `${Math.round(armedAway)} m` : `${(armedAway / 1000).toFixed(1)} km`} away)`} We&apos;ll notify you when you get there.</span></p>
            ) : (
              <p className="min-w-0 flex-1"><span className="block truncate font-semibold text-white">You&apos;re at {arrived.name}</span><span className="block text-xs text-neutral-400">{arrived.text}</span></p>
            )}
            {armed && lotPoint(armed) && (
              <a href={dirUrl(lotPoint(armed))} target="_blank" rel="noreferrer"
                onClick={(e) => { if (!mapsApp) { e.preventDefault(); setAskMaps({ at: lotPoint(armed), mode: "driving" }); } }}
                className="shrink-0 rounded-md bg-green-600 px-2 py-1 text-xs font-semibold text-white hover:bg-green-500">Directions</a>
            )}
            {armed && <button type="button" onClick={() => { const a = armed; setArmed(null); arrive(a, false); }} className="shrink-0 rounded-md px-2 py-1 text-xs text-neutral-200 ring-1 ring-white/15 hover:bg-white/5">I&apos;m here</button>}
            {checking && !armed && <button type="button" onClick={() => { checkRef.current += 1; setChecking(""); }} className="shrink-0 rounded-md px-2 py-1 text-xs text-neutral-200 ring-1 ring-white/15 hover:bg-white/5">Cancel</button>}
            {!(checking && !armed) && <button type="button" onClick={() => (armed ? setArmed(null) : setArrived(null))} className="shrink-0 rounded-md px-2 py-1 text-xs text-neutral-200 ring-1 ring-white/15 hover:bg-white/5">{armed ? "Cancel" : "OK"}</button>}
          </div>
        )}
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

      <section className="grid gap-3 p-3 lg:grid-cols-2 lg:p-4" aria-label="World map details">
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
                {live?.test ? <span className="text-fuchsia-300">TEST: all {live.total} spaces shown free (no camera; pretend data)</span>
                  : live ? <span className={live.stale ? "text-amber-200" : "text-green-300"}>Live from this lot&apos;s camera: {live.free} free of {live.total}{live.stale ? " (reading is old)" : ""}</span>
                  : <span className="text-neutral-400">Occupancy unknown (no live camera on this lot yet).</span>}
              </p>
              {!staff && mapsApp && (
                <p className="mt-1 text-[11px] text-neutral-500">&quot;Take me here&quot; opens {MAPS_APPS.find((m) => m.id === mapsApp)?.label || mapsApp} · <button type="button" onClick={() => { savePref("smartpark.mapsApp", ""); setMapsApp(""); }} className="text-brand-300 underline">Change</button></p>
              )}
              {live && <button type="button" onClick={() => { if (!live.test) { setInside(live.feed); return; } const f = testFeedFor(lot, fixRef.current); if (f) setGuide({ feed: f, name: lot.name || "Parking lot" }); }} className="mt-2 rounded-md bg-green-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-green-500">{live.test ? "Open the test guide" : "See the live lot"}</button>}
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
      {inside && (
        <Suspense fallback={null}>
          <div className="fixed inset-0 z-[80] overflow-auto bg-[#0b111b]">
            <LiveLotView feed={inside} lotName={inside.lotName || lot?.name} onBack={() => setInside(null)} phone={inside.test ? phonePos || fixRef.current : null} />
          </div>
        </Suspense>
      )}
    </div>
  );

  function review1(l) {
    const r = draftFromWorldLot(l, { event: "selected" });
    if (!r.draft) { setNote(r.rejected); return; }
    setStore((s) => { const m = mergeDrafts(s, [r.draft]); setNote(m.keptApproved ? "Already approved: kept as it is." : `${r.draft.name || r.draft.sourceId} added for review.`); return m.store; });
  }
}
