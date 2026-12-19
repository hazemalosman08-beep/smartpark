import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { createPortal } from "react-dom";
import {
  Volume2, VolumeX, Accessibility, ArrowUp, ArrowUpLeft, ArrowUpRight, Box, Building2, Camera, CarFront, CornerUpLeft, CornerUpRight, Expand, Eye,
  Footprints, Map as MapIcon, Minimize, Moon, Move3d, Navigation, ParkingSquare, RotateCcw, Shuffle, Sun, X, Settings2, ChevronUp,
} from "lucide-react";
import DriverMap from "@/components/SmartPark/DriverMap";
import { webglAvailable } from "@/lib/three/webgl";
import { voiceID, voiceName } from "@/lib/vision/turnAudio";
import useTurnVoice from "@/hooks/useTurnVoice";
import useGuidance from "@/hooks/useGuidance";
import { directionsFor, distancesFrom, occupancyCounts } from "@/lib/vision/lot";
import { nextManeuver, pointAlong } from "@/lib/vision/navigation";

const Guide3D = lazy(() => import("@/components/SmartPark/Guide3D"));

const STEP_ICON = { straight: ArrowUp, left: CornerUpLeft, right: CornerUpRight, park: ParkingSquare, uturn: RotateCcw, walk: Footprints };
const MANEUVER_ICON = { left: CornerUpLeft, right: CornerUpRight, "slight-left": ArrowUpLeft, "slight-right": ArrowUpRight, uturn: RotateCcw, park: ParkingSquare };

const SOURCE = {
  recent: { label: "Recently updated", tone: "bg-amber-500/15 text-amber-200 ring-amber-400/30", dot: "bg-amber-400" },
  live: { label: "Live camera", tone: "bg-emerald-500/15 text-emerald-300 ring-emerald-400/30", dot: "bg-emerald-400 animate-pulse" },
  photo: { label: "Photo snapshot", tone: "bg-sky-500/15 text-sky-200 ring-sky-400/30", dot: "bg-sky-400" },
  demo: { label: "Demo: made-up cars", tone: "bg-fuchsia-500/15 text-fuchsia-200 ring-fuchsia-400/30", dot: "bg-fuchsia-400" },
  test: { label: "TEST · pretend data", tone: "bg-fuchsia-500/15 text-fuchsia-200 ring-fuchsia-400/30", dot: "bg-fuchsia-400" },
  simulated: { label: "Simulated data", tone: "bg-violet-500/15 text-violet-200 ring-violet-400/30", dot: "bg-violet-400" },
};

const loadPref = (key, fallback) => { try { return localStorage.getItem(key) || fallback; } catch { return fallback; } };
const savePref = (key, value) => { try { localStorage.setItem(key, value); } catch { /* storage blocked */ } };

// The screen drivers see: a 3D guide (or the flat map) with the way to a space.
export default function DriverView({ lot, graph, fromEntrance, statuses, tracks = [], source = "simulated", backdrop, scene, features, sceneRect, embedded = false, targetId = null, nav = null, followId = null }) {
  const rootRef = useRef(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [clock, setClock] = useState(() => new Date());
  const can3d = useMemo(() => webglAvailable(), []);
  // A new trip always opens behind the car. Keep in-trip overrides until
  // exit, including across reroutes, separate from the saved lot overview.
  const navigating = Boolean(nav);
  const [dim, setDim] = useState(() => {
    if (!can3d) return "2d";
    return navigating ? "3d" : loadPref("smartpark.guide.dim", "3d");
  });
  const [view, setView] = useState(() => (navigating ? "driver" : loadPref("smartpark.guide.view", "driver")));
  const [theme, setTheme] = useState(() => loadPref("smartpark.guide.theme", "dark"));
  const [photo, setPhoto] = useState(false);
  const [destinationId, setDestinationId] = useState(nav?.goal?.destinationId || null);
  const [localAccessible, setLocalAccessible] = useState(false);
  const accessible = nav?.setAccessible ? nav.accessible : localAccessible;
  const setAccessible = nav?.setAccessible || setLocalAccessible;
  const [driverId, setDriverId] = useState(followId);
  // A position that follows the driver by itself (test mode: the phone's GPS).
  useEffect(() => { if (followId && tracks.some((t) => t.vehicle_id === followId)) setDriverId((d) => d || followId); }, [followId, tracks]);
  const [progress, setProgress] = useState(null);
  const [resetKey, setResetKey] = useState(0); // "show the whole lot" in the 2D view
  const trial = Boolean(nav?.onShuffle);
  useEffect(() => { if (can3d && !navigating) savePref("smartpark.guide.dim", dim); }, [dim, can3d, navigating]);
  useEffect(() => { if (can3d && !navigating) savePref("smartpark.guide.view", view); }, [view, can3d, navigating]);
  useEffect(() => { if (!trial) savePref("smartpark.guide.theme", theme); }, [theme, trial]);

  // Lots with more than one way in: the route starts at the entrance the
  // driver arrives at (picked on the trip, or here).
  const entrances = lot.entrances?.length ? lot.entrances : lot.entrance ? [lot.entrance] : [];
  const [startAt, setStartAt] = useState(() => Math.min(nav?.startAt || 0, Math.max(0, entrances.length - 1)));
  const origin = nav?.resume || entrances[startAt] || lot.entrance;
  const startLot = useMemo(() => origin && origin !== lot.entrance ? { ...lot, entrance:origin } : lot,[lot,origin]);
  const fromStart = useMemo(() => (startLot === lot ? fromEntrance : distancesFrom(graph, startLot.entrance)), [startLot, lot, graph, fromEntrance]);
  const [settings, setSettings] = useState(false);
  // The bottom card slides down to just the space (drag or tap its handle), and back up.
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetDrag, setSheetDrag] = useState(0);
  const sheetStart = useRef(null);
  const sheetDown = (e) => { sheetStart.current = { y: e.clientY, moved: false }; e.currentTarget.setPointerCapture?.(e.pointerId); };
  const sheetMove = (e) => {
    const st = sheetStart.current;
    if (!st) return;
    const dy = e.clientY - st.y;
    if (Math.abs(dy) > 4) st.moved = true;
    setSheetDrag(sheetOpen ? Math.max(0, dy) : Math.min(0, dy));
  };
  const sheetUp = (e) => {
    const st = sheetStart.current;
    sheetStart.current = null;
    setSheetDrag(0);
    if (!st) return;
    const dy = e.clientY - st.y;
    if (!st.moved) { setSettings(false); setSheetOpen((v) => !v); }
    else if (dy > 40) setSheetOpen(false);
    else if (dy < -28) { setSettings(false); setSheetOpen(true); }
  };
  // The turn-by-turn card's height: the 3D view keeps the car above it.
  const cardRef = useRef(null);
  const [cardH, setCardH] = useState(0);
  useEffect(() => {
    const el = cardRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => setCardH(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, [Boolean(nav)]); // eslint-disable-line react-hooks/exhaustive-deps
  // A geographic destination takes precedence over any unrelated default
  // door drawn on the camera plan.
  const geographic = nav?.goal && !nav.goal.destinationId;
  const guideLot = useMemo(() => geographic ? { ...startLot, buildings: [], building: null } : startLot, [geographic, startLot]);
  const gps = nav?.gps;
  const suggestion = gps?.candidate;
  const g = useGuidance({ lot: guideLot, confirmedId:gps?.confirmed?.id, requireTarget: Boolean(nav?.goal), graph, fromEntrance: fromStart, statuses, tracks, features, destinationId, accessible, driverId, targetId });
  useEffect(() => {
    // Hold the last measured route until a new observation arrives.
    if (gps?.route && gps.match?.source !== "prediction") gps.route.current = g.route;
  },[gps?.route,gps?.match,g.route]);
  const { total, open, unknown, percent: pct } = occupancyCounts(lot.stalls, statuses);
  const full = total > 0 && open === 0;
  const steps = useMemo(() => directionsFor(g.route, g.target, lot.metersPerUnit), [g.route, g.target, lot.metersPerUnit]);
  const wk = g.walkInfo;
  const via = wk?.crossing && wk?.walkway ? " using the walkway and crossing" : wk?.crossing ? " using the crossing" : wk?.walkway ? " along the walkway" : "";
  const allSteps = wk ? [...steps, { kind: "walk", text: `Walk ${walkTime(wk.seconds)} (${wk.meters} m) to ${g.navLot.destination?.name || "the building"}${via}` }] : steps;
  // Progress along the route: the preview car's, or zero (the route is
  // re-planned from your live position).
  // A simulation animates a preview. Never advance real instructions on a timer.
  const stationary = Boolean(nav && !g.driver && (!trial || !can3d));
  // A freshly occupied target may be our own car. Give the stationary
  // phone and second camera frame a moment to agree before redirecting.
  const [checking,setChecking] = useState(false);
  const stopped = gps?.active && gps.match?.speed != null && gps.match.speed < 0.65;
  useEffect(() => {
    if (!stopped || suggestion) { setChecking(false); return undefined; }
    if (!checking) return undefined;
    const timer = setTimeout(()=>setChecking(false),7000);
    return () => clearTimeout(timer);
  },[checking,stopped,suggestion]);
  const paused = Boolean(checking || suggestion || (nav?.gps?.active && !g.driver));
  const previewing = !stationary && !g.driver && can3d; // the 2D view is the same scene, from above
  const done = previewing && progress?.id === g.target?.id ? progress?.meters || 0 : 0;
  const remaining = Math.max(0, g.summary.meters - done);
  const arrived = g.arrived || Boolean(trial && previewing && g.route.length && remaining < 0.1);
  const upcoming = paused ? null : nextManeuver(g.maneuvers, done);
  // After turning into the bay, left/right no longer describes the approach.
  const next = upcoming?.kind === "park" && done > upcoming.at && g.target
    ? { ...upcoming, side:"ahead", text:"Park in " + g.target.label } : upcoming;
  const simulated = trial || nav?.test || source === "demo" || source === "test";
  const voice = useTurnVoice({ active:Boolean(nav), target:g.target, next, route:g.route, unit:lot.metersPerUnit,
    paused, preview:stationary, simulated, arrived });
  const [alternates,setAlternates] = useState(false);
  const [reroute,setReroute] = useState("");
  const previous = useRef(null);
  useEffect(() => {
    const old = previous.current;
    if (suggestion || gps?.confirmed) { previous.current = g.target; setReroute(""); return; }
    if (nav && old && old.id !== g.target?.id && statuses.get(old.id)?.status !== "free") {
      if (stopped && statuses.get(old.id)?.status === "occupied" &&
          Math.hypot(old.centroid.x-gps.match.point.x,old.centroid.y-gps.match.point.y)*lot.metersPerUnit < 9) setChecking(true);
      setReroute(g.target ? old.label + " unavailable · Rerouted to " + g.target.label : old.label + " unavailable · No open alternative");
      setSheetOpen(false);
      setAlternates(false);
    } else if (old?.id !== g.target?.id) setReroute("");
    previous.current = g.target;
  }, [nav,g.target,statuses,suggestion,gps?.confirmed,gps?.match,stopped,lot.metersPerUnit]);
  useEffect(() => {
    if (!reroute) return undefined;
    const timer = setTimeout(() => setReroute(""),6000);
    return () => clearTimeout(timer);
  },[reroute]);
  // Keep the simulated car at its latest position on the aisle when the
  // driver switches spaces. Never start a new route from inside a bay.
  const previewPosition = () => {
    if (!trial || g.route.length < 3) return null;
    const p = pointAlong(g.route.slice(0,-2),done/lot.metersPerUnit);
    return p ? {x:p.x,y:p.y} : null;
  };

  // Cars the camera sees moving: one of them is the driver being guided.
  const candidates = tracks.filter((t) => (t.state !== "lost" && t.motion === "moving") || t.vehicle_id === driverId).slice(0, 6);
  // A stopped camera means no live position any more.
  useEffect(() => { if (driverId && source === "simulated") setDriverId(null); }, [source, driverId]);

  useEffect(() => {
    const t = setInterval(() => setClock(new Date()), 15000);
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => { clearInterval(t); document.removeEventListener("fullscreenchange", onChange); };
  }, []);
  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else rootRef.current?.requestFullscreen?.().catch(() => {});
  };

  const light = theme === "light" && can3d;
  const src = SOURCE[source] || SOURCE.simulated;
  const ManeuverIcon = next ? MANEUVER_ICON[next.kind] || ArrowUp : ArrowUp;
  const scale = lot.scaleSource === "measured" ? "" : " (estimated)";

  const banner = useRef(null);
  const [topH, setTopH] = useState(0);
  useEffect(() => {
    const el = banner.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => setTopH(Math.ceil(el.getBoundingClientRect().bottom)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [nav != null]); // eslint-disable-line react-hooks/exhaustive-deps
  const driving = nav && can3d && dim === "3d" && view === "driver";
  const eta = remaining < 60 * 2.8 ? "< 1 min" : Math.round(remaining / 2.8 / 60) + " min";
  const toggleSettings = () => { setSheetOpen(!settings || !sheetOpen); setSettings(true); };

  const view_ = (
    <div ref={rootRef} style={nav ? { height: "100dvh" } : undefined}
      className={nav ? "fixed inset-0 z-[1000] flex flex-col overflow-hidden bg-[#070b0e] text-slate-100" : `flex flex-col bg-[#070b0e] text-slate-100 ${embedded ? "min-h-full" : "h-full min-h-[calc(100vh-57px)]"}`}>
      {/* header strip (not in turn-by-turn navigation: the map fills the screen) */}
      {!nav && <header className="flex flex-wrap items-center gap-3 border-b border-white/5 px-4 py-3 sm:px-5">
        <span className="flex h-7 w-7 items-center justify-center rounded-md bg-emerald-500 text-sm font-black text-emerald-950">P</span>
        <div className="leading-tight">
          <p className="text-sm font-semibold tracking-wide">Parking guidance</p>
          <p className="text-[11px] text-slate-400">{clock.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</p>
        </div>
        <span className={`ml-auto flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] ring-1 ${src.tone}`} title="Where the occupancy comes from">
          <span className={`h-1.5 w-1.5 rounded-full ${src.dot}`} /> {src.label}
        </span>
        {can3d && (
          <Segmented value={dim} onChange={setDim} options={[["3d", <><Box className="h-3.5 w-3.5" /> 3D</>], ["2d", <><MapIcon className="h-3.5 w-3.5" /> 2D</>]]} />
        )}
        <button onClick={toggleFullscreen} className="flex items-center gap-1.5 rounded-md border border-white/10 px-2.5 py-1.5 text-[11px] text-slate-300 hover:bg-white/5" title="Full screen for an entrance display">
          {fullscreen ? <Minimize className="h-3.5 w-3.5" /> : <Expand className="h-3.5 w-3.5" />} <span className="hidden sm:inline">{fullscreen ? "Exit" : "Full screen"}</span>
        </button>
      </header>}

      <div className={nav ? "relative flex min-h-0 flex-1" : "flex flex-1 flex-col gap-4 p-3 sm:p-4 lg:flex-row lg:p-5"}>
        {/* map: first on phones */}
        <section className={nav ? `relative h-full w-full flex-1 overflow-hidden ${light ? "bg-[#e8edf2]" : "bg-[#0a0f14]"}` : `relative order-first h-[68vh] w-full overflow-hidden rounded-2xl ring-1 lg:order-last lg:h-auto lg:min-h-[60vh] lg:flex-1 ${light ? "bg-[#e8edf2] ring-black/10" : "bg-[#0a0f14] ring-white/5"}`}>
          <div className="absolute inset-0" style={nav && !driving ? { top: topH, bottom: cardH + 12 } : undefined}>
          {can3d ? (
            // 3D and 2D: one scene; 2D looks straight down and moves by hand.
            <Suspense fallback={<div className="flex h-full items-center justify-center text-sm text-slate-400">Loading map…</div>}>
              <Guide3D
                lot={nav?.sceneLot || lot} features={features} scene={scene} rect={sceneRect} statuses={statuses} tracks={tracks}
                stationary={stationary} guidance={g} destinationId={nav?.sceneLot?.landmarkId || g.navLot.destination?.id} theme={theme} mode={dim === "2d" ? "top" : view} onProgress={meters => setProgress({id:g.target?.id, meters})} resetKey={resetKey} insetBottom={driving ? cardH + 14 : 0} insetTop={driving ? topH + 6 : 0}
              />
            </Suspense>
          ) : (
            <div className="absolute inset-0 p-1 sm:p-3">
              <DriverMap lot={g.navLot} landmarks={nav?.sceneLot?.landmarks} footprints={nav?.sceneLot?.footprints} landmarkId={nav?.sceneLot?.landmarkId} statuses={statuses} recommended={g.target} route={g.route} backdrop={backdrop} photo={photo} scene={scene?.dark || null} walkPath={wk?.path} />
            </div>
          )}

          {nav?.sceneLot?.landmarks && <div className="absolute right-2 rounded bg-black/65 px-1.5 py-0.5 text-[10px] text-white/90"
            style={{ bottom: driving ? cardH + 16 : 4 }}>
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>
            {" · "}<a href="https://openfreemap.org/" target="_blank" rel="noreferrer">OpenFreeMap</a>
            {" · "}<a href="https://openmaptiles.org/" target="_blank" rel="noreferrer">OpenMapTiles</a>
          </div>}
          </div>
          {nav && <div ref={banner} className="absolute inset-x-3 z-10 mx-auto flex max-w-lg items-center gap-3 rounded-[20px] bg-[#084c3b]/95 p-2.5 pl-4 text-white shadow-lg ring-1 ring-emerald-200/20 backdrop-blur"
            style={{ top: "calc(env(safe-area-inset-top) + 10px)" }}>
            <ManeuverIcon className="h-8 w-8 shrink-0 text-emerald-100" strokeWidth={2.6} />
            <div className="min-w-0 flex-1 leading-tight">
              <p className="text-xl font-bold tabular-nums">{suggestion ? "Parked in " + suggestion.stall.label + "?" : checking ? "Checking your space" : paused ? "Guidance paused" : arrived ? "Arrived" : next ? next.kind === "park" && next.inMeters < 3 ? "Arriving" : Math.max(1, Math.round(next.inMeters)) + " m" : g.target ? "Your route" : "No eligible space"}</p>
              {suggestion && <>
                <p className="text-xs text-emerald-100">{suggestion.evidence === "track" ? "Camera match" : "Nearby space changed"} · Estimate</p>
                <div className="mt-1 flex gap-2">
                  <button onClick={gps.accept} className="min-h-11 rounded-xl bg-[#54edc1] px-3 font-semibold text-[#092724]">Yes</button>
                  <button onClick={gps.decline} className="min-h-11 rounded-xl bg-white/10 px-3">No</button>
                </div>
              </>}
              {arrived && !next && g.target && <p>Space {g.target.label}</p>}
              {next && <p className="text-sm font-medium text-emerald-50">{arrived ? "Space " + g.target?.label : next.text}</p>}
              {!checking && !suggestion && reroute && <p role="status" className="mt-1 text-xs text-amber-200">{reroute}</p>}
              {voice.error && <p role="status" className="text-xs text-amber-200">Voice paused · Tap speaker to retry</p>}
            </div>
            {voice.supported && <button type="button" aria-label={voice.enabled ? "Mute directions" : "Enable voice directions"}
              aria-pressed={voice.enabled} onClick={voice.toggle} className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-2xl bg-white/10 aria-pressed:bg-emerald-200 aria-pressed:text-emerald-950">
              {voice.enabled ? <Volume2 size={21} /> : <><VolumeX size={18} /><span className="text-[10px] font-semibold">Off</span></>}
            </button>}
            <button type="button" aria-label="View settings" aria-expanded={sheetOpen && settings} onClick={toggleSettings}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white/10 hover:bg-white/20"><Settings2 size={21} /></button>
          </div>}
          {/* next turn */}
          {!nav && g.target && next && (
            <div className={nav ? "pointer-events-none absolute inset-x-3 z-10 mx-auto max-w-xl" : "pointer-events-none absolute left-1/2 top-14 z-10 w-[min(92%,420px)] -translate-x-1/2 md:top-3 md:w-[min(52%,420px)]"}
              style={nav ? { top: "calc(env(safe-area-inset-top) + 12px)" } : undefined}>
              <div className="flex items-center gap-3 rounded-2xl bg-[#0f5132]/95 px-4 py-3 text-white shadow-xl ring-1 ring-emerald-300/30 backdrop-blur">
                <ManeuverIcon className="h-9 w-9 shrink-0" strokeWidth={2.4} />
                <div className="min-w-0 leading-tight">
                  <p className="text-2xl font-bold tabular-nums">{next.kind === "park" && next.inMeters < 3 ? "Arriving" : `${Math.max(1, Math.round(next.inMeters))} m`}</p>
                  <p className="truncate text-sm text-emerald-100">{next.text}</p>
                </div>
              </div>
            </div>
          )}

          {/* data honesty */}
          <div className={`absolute left-3 top-3 z-10 hidden flex-col items-start gap-1.5 text-[11px] ${nav ? "" : "md:flex"}`}>
            {g.driver?.stale ? (
              <Chip tone="bg-amber-500/25 text-amber-100"><Navigation className="h-3 w-3" /> {g.driver.vehicle_id} out of view · last seen {Math.max(1, Math.round((Date.now() - g.driver.lastSeenAt) / 1000))} s ago</Chip>
            ) : g.driver ? (
              <Chip tone="bg-emerald-500/20 text-emerald-200"><Navigation className="h-3 w-3" /> Following {g.driver.vehicle_id} · live</Chip>
            ) : driverId ? (
              <Chip tone="bg-amber-500/25 text-amber-100"><Eye className="h-3 w-3" /> {driverId} not in view · route from the entrance</Chip>
            ) : (
              <Chip tone="bg-black/55 text-slate-200"><Eye className="h-3 w-3" /> Route preview · no live position</Chip>
            )}
            {!lot.rectified && lot.calibration?.view !== "overhead" && <Chip tone="bg-amber-500/20 text-amber-100">Layout follows the camera's angle</Chip>}
          </div>

          {/* view controls */}
          {!nav && <div className="absolute right-3 top-3 z-10 flex flex-col items-end gap-1.5">
            {can3d ? (
              <>
                {dim === "3d" ? <Segmented
                  dark={!light}
                  value={view}
                  onChange={setView}
                  options={[["driver", <><Navigation className="h-3.5 w-3.5" /><span className="hidden sm:inline">Driver</span></>], ["bird", <><Eye className="h-3.5 w-3.5" /><span className="hidden sm:inline">Bird's-eye</span></>], ["free", <><Move3d className="h-3.5 w-3.5" /><span className="hidden sm:inline">Free</span></>]]}
                /> : (
                  <button onClick={() => setResetKey((k) => k + 1)} className={`flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs ring-1 backdrop-blur ${light ? "bg-white/80 text-slate-700 ring-black/10" : "bg-black/50 text-slate-200 ring-white/10"}`} title="Show the whole lot">
                    <Expand className="h-3.5 w-3.5" /> Whole lot
                  </button>
                )}
                <button onClick={() => setTheme(theme === "dark" ? "light" : "dark")} className={`rounded-lg p-2 ring-1 backdrop-blur ${light ? "bg-white/80 text-slate-700 ring-black/10" : "bg-black/50 text-slate-200 ring-white/10"}`} title={theme === "dark" ? "Light mode" : "Dark mode"}>
                  {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                </button>
              </>
            ) : backdrop && (
              <Segmented value={photo} onChange={setPhoto} options={[[false, "Map"], [true, "Photo"]]} />
            )}
          </div>}

          {/* turn-by-turn: the bottom card (space, walk, drive there, exit), as a maps app */}
          {nav && (
            <div ref={cardRef} className={`absolute inset-x-2.5 z-20 mx-auto max-w-lg overflow-hidden rounded-[22px] bg-[#101d22]/95 px-3 text-white shadow-xl ring-1 ring-white/10 backdrop-blur ${sheetDrag ? "" : "transition-transform duration-200"}`}
              style={{ bottom: "calc(env(safe-area-inset-bottom) + 10px)", transform: sheetDrag ? `translateY(${sheetDrag}px)` : undefined }}>
              <div className="flex items-center gap-2">
                <button onClick={nav.onExit} className="mt-1 grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/10 text-white hover:bg-white/15" aria-label="Exit navigation"><X size={20} /></button>
                <div role="button" tabIndex={0} aria-label={sheetOpen ? "Collapse directions" : "Show directions"} aria-expanded={sheetOpen}
                  onPointerDown={sheetDown} onPointerMove={sheetMove} onPointerUp={sheetUp} onPointerCancel={() => { sheetStart.current = null; setSheetDrag(0); }}
                  onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSettings(false); setSheetOpen(v => !v); } }}
                  onClick={e => { if (e.detail === 0) { setSettings(false); setSheetOpen(v => !v); } }}
                  className="flex min-h-[76px] min-w-0 flex-1 cursor-pointer select-none items-center gap-2 pb-2 pt-4" style={{ touchAction: "none" }}>
                  <span className="absolute left-1/2 top-2 h-1 w-9 -translate-x-1/2 rounded-full bg-white/30" />
                  <div className="min-w-0 flex-1">
                    {suggestion || checking ? <strong>Check the space number</strong> : g.target ? <div className="flex flex-wrap items-center gap-x-2 text-[15px] font-medium tabular-nums">
                      <strong className="text-[22px] leading-7 text-[#54edc1]">{g.target.label}</strong>
                      <span aria-hidden className="text-slate-500">·</span>
                      {arrived ? <span>Arrived</span> : <><span>{Math.round(remaining)} m</span>
                        <span aria-hidden className="text-slate-500">·</span><span>{eta}</span></>}
                    </div> : <p className="text-sm">{accessible ? "No open accessible space" : "No available space found"}</p>}
                    <div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-slate-300">
                      {simulated && <span className="shrink-0 rounded bg-violet-300/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-violet-200">Simulated</span>}
                      {suggestion ? <span>Confirm only after parking</span> : nav.unconfirmed ? <span className="text-amber-200">Unverified · may be taken</span>
                        : <span className="truncate">{(!trial || !can3d) && (stationary || nav.gps?.active) && (nav.gps?.message || "Preview") + " · "}{nav.goal?.name || nav.title}</span>}
                    </div>
                  </div>
                  <ChevronUp className={`h-5 w-5 shrink-0 text-slate-300 ${sheetOpen ? "rotate-180" : ""}`} />
                </div>
              </div>
              {sheetOpen && <div className="max-h-[min(42dvh,370px)] overflow-auto overscroll-contain border-t border-white/10 pb-3 pt-2">
                {settings ? <div className="space-y-3">
                  <h3 className="text-sm font-semibold">View settings</h3>
                  {voice.supported ? <div className="rounded-2xl bg-white/5 px-3 py-3">
                    <label className="block text-sm font-semibold">Navigation voice
                      <span className="relative mb-2 mt-1 block">
                        <select className="block min-h-11 w-full appearance-none truncate rounded-xl border border-white/15 bg-[#17272d] pl-3 pr-9 text-base font-normal text-white"
                          value={voice.preferred} onChange={e => voice.setPreferred(e.target.value)}>
                          <option value="">Auto · {voice.voices.length ? voiceName(voice.voices[0]) : "Phone default"}</option>
                          {voice.voices.map(v => <option key={voiceID(v)} value={voiceID(v)}>{voiceName(v)} · {v.lang}</option>)}
                        </select>
                        <ChevronUp aria-hidden size={18} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rotate-180 text-emerald-200" />
                      </span>
                    </label>
                    <label className="flex min-h-11 items-center justify-between gap-2 text-sm font-semibold">
                      Speech speed
                      <select className="min-h-11 rounded-xl border border-white/15 bg-[#17272d] px-3 text-base font-normal text-white"
                        value={voice.rate} onChange={e => voice.setRate(Number(e.target.value))}>
                        <option value="0.8">Slower</option>
                        <option value="0.9">Clear</option>
                        <option value="1">Normal</option>
                      </select>
                    </label>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold">Voice volume · {voice.volume}%</span>
                      <button type="button" onClick={voice.test} className="min-h-11 rounded-xl bg-emerald-300 px-3 text-sm font-semibold text-emerald-950">Test voice</button>
                    </div>
                    <input type="range" aria-label="Voice volume" min="5" max="100" step="5" value={voice.volume}
                      onChange={e => voice.setVolume(Number(e.target.value))} className="block h-11 w-full accent-emerald-300" />
                    <p className="text-xs text-slate-300">{voice.enabled ? "Test voice previews your selection at this volume." : "Test voice turns on spoken directions."}</p>
                  </div> : <p className="text-sm text-slate-300">Voice unavailable in this browser</p>}
                  {nav.gps?.available && !gps.confirmed && <label className="flex min-h-11 items-center gap-2 text-sm"><Navigation size={18} /> Follow my GPS
                    <input className="ml-auto h-5 w-5 accent-emerald-400" type="checkbox" checked={nav.gps.active} onChange={e => nav.gps.setFollowing(e.target.checked)} />
                  </label>}
                  {gps?.active && <div className="space-y-2 rounded-2xl bg-white/5 p-3 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span>Phone motion</span>
                      <button type="button" aria-pressed={gps.motion === "on"} onClick={gps.toggleMotion} className="min-h-11 rounded-xl bg-white/10 px-3">
                        {gps.motion === "on" ? "Turn off" : gps.motion === "unavailable" ? "Unavailable · Retry" : "Enable motion"}
                      </button>
                    </div>
                    <p className="text-xs text-slate-300">Mount the phone before driving. Turns and GPS stay on your phone.</p>
                    {gps.camera && (gps.code ? <div className="flex items-center justify-between gap-2">
                      <span>Camera · {gps.link || "Pairing…"}</span>
                      <button type="button" onClick={()=>gps.pair("")} className="min-h-11 px-2">Disconnect</button>
                    </div> : <form className="flex gap-2" onSubmit={e=>{ e.preventDefault(); gps.pair(e.currentTarget.elements.pilot.value.trim()); }}>
                      <input type="password" name="pilot" autoComplete="off" required pattern="[A-Za-z0-9_\-]{22}" aria-label="Private camera code" placeholder="Camera pilot code" className="min-w-0 flex-1 rounded-lg bg-black/30 px-2 text-base" />
                      <button type="submit" className="min-h-11 px-2 font-semibold text-emerald-300">Pair</button>
                    </form>)}
                  </div>}
                  {!gps?.confirmed && nav.setAccessible && lot.stalls.some(s => s.kind === "accessible") &&
                    <label className="flex min-h-11 items-center gap-2 text-sm"><Accessibility size={18} /> Accessible spaces only
                      <input type="checkbox" checked={accessible} onChange={e => setAccessible(e.target.checked)} className="ml-auto h-5 w-5 accent-emerald-400" />
                    </label>}
                  {can3d ? <>
                    <Choices items={[["3d","3D"],["2d","2D"]]} value={dim} onChange={setDim} />
                    {dim === "3d" ? <Choices items={[["driver","Driver"],["bird","Bird's-eye"],["free","Free"]]} value={view} onChange={setView} />
                      : <button className="min-h-11 text-sm text-emerald-300" onClick={() => setResetKey(k => k + 1)}>Show whole lot</button>}
                    <Choices items={[["dark","Dark"],["light","Light"]]} value={theme} onChange={setTheme} />
                  </> : backdrop ? <Choices items={[[false,"Map"],[true,"Photo"]]} value={photo} onChange={setPhoto} />
                    : <p className="text-sm text-slate-300">2D map · 3D requires WebGL</p>}
                  <button className="min-h-11 w-full rounded-xl bg-white/10 text-sm" onClick={() => setSettings(false)}>Show steps</button>
                </div> : <>
                <p className="text-sm font-semibold">{nav.title}</p>
                {nav.goal?.name && <p className="mt-1 text-xs text-slate-300">{nav.goal.name !== "Nearest building" && (nav.goal.automatic ? "Nearest building · " : "Destination · ")}{nav.goal.name}{nav.goal.meters != null && ` · ~${Math.round(nav.goal.meters)} m straight-line`}</p>}
                {nav.nearest && !nav.goal?.name && <p className="mt-1 text-xs text-amber-200">Building distance unavailable for this layout</p>}
                {trial && <div className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-violet-300/10 pl-3 text-xs text-violet-100">
                  <span>{open} of {total} open · {pct}% occupied</span>
                  <button type="button" onClick={nav.onShuffle} className="flex min-h-11 items-center gap-1.5 rounded-xl bg-violet-200 px-3 font-semibold text-violet-950"><Shuffle size={15} /> Shuffle</button>
                </div>}
                {nav.take && g.target && <button type="button" onClick={() => nav.take(g.target.id, previewPosition())}
                  className="min-h-11 text-sm text-violet-200">Simulate {g.target.label} taken</button>}
                {nav.goal?.alternatives?.length > 0 && <div className="border-y border-white/10">
                  <button type="button" aria-expanded={alternates} onClick={() => setAlternates(!alternates)}
                    className="flex min-h-11 w-full items-center justify-between text-sm text-emerald-200">
                    Other open spaces ({nav.goal.alternatives.length})<ChevronUp size={16} className={alternates ? "" : "rotate-180"} />
                  </button>
                  {alternates && <div className="mb-2 flex gap-2">{nav.goal.alternatives.map(option =>
                    <button key={option.id} className="min-h-11 flex-1 rounded-xl bg-white/10 px-2 text-sm"
                      onClick={() => { nav.choose(option.id,previewPosition()); setAlternates(false); setSheetOpen(false); }}>
                      Use {option.label}{option.meters != null && <span className="block text-xs text-slate-300">~{Math.round(option.meters)} m to building</span>}
                    </button>)}</div>}
                </div>}
                {simulated && <p className="mt-1.5 text-xs text-violet-200">Simulation · Availability and routes are for testing</p>}
                {!gps?.confirmed && entrances.length > 1 && <div className="mt-2 flex gap-2 overflow-auto">
                  {entrances.map((_,i) => <button key={i} aria-pressed={startAt === i} onClick={() => { setStartAt(i); nav.changeGate?.(i); }} className="min-h-11 shrink-0 rounded-xl bg-white/10 px-3 text-sm aria-pressed:text-emerald-300">Entrance {i+1}</button>)}
                </div>}
                {g.target && (
                <ol className="mt-3 space-y-1.5">
                  {allSteps.map((step, i) => {
                    const Icon = STEP_ICON[step.text.startsWith("Make a U-turn") ? "uturn" : step.kind] || ArrowUp;
                    const last = step.kind === "park";
                    return (
                      <li key={i} className="flex items-center gap-2.5">
                        <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${last ? "bg-emerald-400 text-emerald-950" : "bg-white/5 text-slate-200"}`}><Icon className="h-4 w-4" /></span>
                        <span className={`text-sm ${last ? "font-semibold text-emerald-200" : "text-slate-200"}`}>{step.text}</span>
                      </li>
                    );
                  })}
                </ol>
              )}
              </>}
              </div>}
            </div>
          )}
          {/* trip summary */}
          {!nav && g.target && (
            <div className="absolute inset-x-3 bottom-3 z-10 flex items-center gap-3 rounded-2xl bg-black/65 px-4 py-2.5 text-white ring-1 ring-white/10 backdrop-blur sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2">
              <span className="rounded-lg bg-emerald-400 px-2.5 py-0.5 text-lg font-extrabold text-emerald-950">{g.target.label}</span>
              {wk && (
                <span className="flex items-center gap-2 leading-tight">
                  <Footprints className="h-5 w-5 text-amber-300" />
                  <span>
                    <span className="block text-base font-bold tabular-nums text-amber-200">{walkTime(wk.seconds)} walk</span>
                    <span className="block text-[10px] uppercase tracking-wider text-slate-400">{wk.meters} m to {g.navLot.destination?.name || "the building"}</span>
                  </span>
                </span>
              )}
              <Stat value={`${Math.round(remaining)} m`} label={`drive${scale}`} />
            </div>
          )}

          {g.notice && (
            <div className="absolute inset-x-3 bottom-20 z-20 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-semibold text-amber-950 shadow-lg sm:left-1/2 sm:right-auto sm:-translate-x-1/2">{g.notice}</div>
          )}
          {g.parkedIn && !gps?.confirmed && (
            <div className="absolute inset-x-3 bottom-20 z-20 rounded-xl bg-emerald-400 px-4 py-2.5 text-sm text-emerald-950 shadow-lg sm:left-1/2 sm:right-auto sm:-translate-x-1/2">
              <b>Parked in {g.parkedIn.label}.</b>{wk ? ` ${walkTime(wk.seconds)} walk (${wk.meters} m) to ${g.navLot.destination?.name || "the building"}.` : ""} Saved for <Link to="/find" className="underline">Find my car</Link> (ID {g.driver?.vehicle_id}).
            </div>
          )}
        </section>

        {/* information */}
        {!nav && <aside className="flex flex-col gap-3 lg:w-[340px] lg:shrink-0">
          <section className="rounded-2xl bg-white/[0.03] p-5 ring-1 ring-white/5">
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-slate-400">Spaces available</p>
            <div className="mt-2 flex items-end gap-2">
              <span className={`text-6xl font-bold tabular-nums leading-none ${full ? "text-rose-400" : "text-emerald-400"}`}>{open}</span>
              <span className="pb-1 text-sm text-slate-400">of {total}</span>
            </div>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/5">
              <div className={`h-full rounded-full transition-all duration-700 ${pct >= 90 ? "bg-rose-500" : pct >= 70 ? "bg-amber-400" : "bg-emerald-500"}`} style={{ width: `${pct}%` }} />
            </div>
            <p className="mt-2 text-xs text-slate-500">{full ? "The lot is full" : `${pct}% occupied`} · {src.label.toLowerCase()}</p>
            {unknown > 0 && <p className="mt-1 text-xs text-slate-400">{unknown} space{unknown === 1 ? "" : "s"} not covered by a camera (shown gray)</p>}
          </section>

          {/* trip options */}
          {!trial && <section className="space-y-3 rounded-2xl bg-white/[0.03] p-4 ring-1 ring-white/5 text-sm">
            {lot.buildings?.length > 1 && (
              <label className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-amber-300" />
                <span className="text-slate-400">Going to</span>
                <select value={g.navLot.destination?.id || ""} onChange={(e) => setDestinationId(e.target.value)} className="ml-auto max-w-[60%] rounded-md border border-white/10 bg-[#0d1318] px-2 py-1 text-slate-100">
                  {lot.buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </label>
            )}
            {lot.buildings?.length === 1 && (
              <p className="flex items-center gap-2 text-slate-300"><Building2 className="h-4 w-4 text-amber-300" /> Going to {lot.buildings[0].name}</p>
            )}
            <label className="flex cursor-pointer items-center gap-2">
              <Accessibility className="h-4 w-4 text-sky-300" />
              <span className="text-slate-300">I need an accessible space</span>
              <input type="checkbox" checked={accessible} onChange={(e) => setAccessible(e.target.checked)} className="ml-auto h-4 w-4 accent-sky-400" />
            </label>
            {accessible && !lot.stalls.some((s) => s.kind === "accessible") && (
              <p className="text-xs text-amber-200/80">No accessible spaces are marked for this lot yet (Camera tab → More tools → Space type).</p>
            )}
            <div>
              <p className="mb-1.5 flex items-center gap-2 text-slate-400"><CarFront className="h-4 w-4" /> Your car</p>
              {source !== "live" && !followId ? (
                <p className="text-xs text-slate-500">Live position needs a running camera. Until then the route starts at the entrance.</p>
              ) : candidates.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {candidates.map((t) => (
                    <button key={t.vehicle_id} onClick={() => setDriverId(driverId === t.vehicle_id ? null : t.vehicle_id)}
                      className={`rounded-md px-2 py-1 font-mono text-xs ring-1 ${driverId === t.vehicle_id ? "bg-sky-500 text-white ring-sky-300" : "bg-white/5 text-slate-200 ring-white/10 hover:bg-white/10"}`}>
                      {t.vehicle_id}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">No moving car in view. Pick yours when it drives in.</p>
              )}
            </div>
          </section>}

          {g.target ? (
            <section className="rounded-2xl bg-emerald-500/10 p-5 ring-1 ring-emerald-400/30">
              <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-emerald-300/80">Your space</p>
              <div className="mt-2 flex items-center gap-4">
                <span className="rounded-xl bg-emerald-400 px-4 py-1.5 text-5xl font-extrabold tracking-tight text-emerald-950">{g.target.label}</span>
                <span className="text-sm leading-snug text-slate-300">
                  {g.target.kind === "accessible" && <span className="mb-1 flex items-center gap-1 text-sky-300"><Accessibility className="h-3.5 w-3.5" /> Accessible</span>}
                  {wk ? (
                    <>
                      <span className="flex items-center gap-1 text-base font-semibold text-amber-200"><Footprints className="h-4 w-4" /> {walkTime(wk.seconds)} walk</span>
                      <span className="text-slate-500">{wk.meters} m from this space to {g.navLot.destination?.name || "the building"}</span><br />
                    </>
                  ) : null}
                  <span className="text-slate-400">Drive {Math.round(g.summary.meters)} m</span> <span className="text-slate-500">{g.driver ? "from your car" : "from the entrance"}</span>
                </span>
              </div>
              <ol className="mt-5 space-y-2.5">
                {allSteps.map((step, i) => {
                  const Icon = STEP_ICON[step.text.startsWith("Make a U-turn") ? "uturn" : step.kind] || ArrowUp;
                  const last = step.kind === "park";
                  return (
                    <li key={i} className="flex items-center gap-3">
                      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${last ? "bg-emerald-400 text-emerald-950" : "bg-white/5 text-slate-200"}`}>
                        <Icon className="h-[18px] w-[18px]" />
                      </span>
                      <span className={`text-[15px] ${last ? "font-semibold text-emerald-200" : "text-slate-200"}`}>{step.text}</span>
                    </li>
                  );
                })}
              </ol>
            </section>
          ) : (
            <section className="rounded-2xl bg-white/[0.03] p-5 text-sm text-slate-400 ring-1 ring-white/5">
              {full ? "Every space is taken right now. Please wait a moment or use another lot." : !lot.entrance ? "Directions appear once an entrance is set on the Camera tab." : "No suitable space is free right now."}
            </section>
          )}

          <div className="mt-auto hidden flex-wrap items-center gap-x-4 gap-y-1 px-1 text-[11px] text-slate-500 lg:flex">
            <Legend swatch="bg-emerald-500/50" label="Available" />
            <Legend swatch="bg-rose-500/60" label="Occupied" />
            <Legend swatch="bg-blue-500/60" label="Reserved" />
            <Legend swatch="bg-slate-500/60" label="Not verified" />
            <span className="flex items-center gap-1"><Camera className="h-3 w-3" /> Cars move only when the camera sees them move</span>
          </div>
        </aside>}
      </div>
    </div>
  );
  // Turn-by-turn covers the whole page (app bar and sheets included), as a maps app.
  return nav ? createPortal(view_, document.body) : view_;
}

// Walking time, rounded the way people say it.
const walkTime = (seconds) => (seconds < 55 ? `${Math.max(10, Math.round(seconds / 10) * 10)} sec` : `${Math.max(1, Math.round(seconds / 60))} min`);

function Choices({ items, value, onChange }) {
  return <div className="flex gap-1 rounded-2xl bg-white/5 p-1">
    {items.map(([key,label]) => <button key={String(key)} aria-pressed={value === key} onClick={() => onChange(key)}
      className={`min-h-11 flex-1 rounded-xl text-sm font-semibold ${value === key ? "bg-emerald-300 text-emerald-950" : "text-slate-200"}`}>{label}</button>)}
  </div>;
}

function Segmented({ value, onChange, options, dark = true }) {
  return (
    <div className={`flex rounded-lg p-0.5 text-[11px] ring-1 backdrop-blur ${dark ? "bg-black/50 ring-white/10" : "bg-white/80 ring-black/10"}`}>
      {options.map(([v, label]) => (
        <button key={String(v)} onClick={() => onChange(v)}
          className={`flex items-center gap-1 rounded-md px-2.5 py-1 ${value === v ? (dark ? "bg-white/15 text-white" : "bg-slate-900 text-white") : dark ? "text-slate-400 hover:text-white" : "text-slate-600 hover:text-slate-900"}`}>
          {label}
        </button>
      ))}
    </div>
  );
}

function Chip({ tone, children }) {
  return <span className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 ring-1 ring-white/10 backdrop-blur ${tone}`}>{children}</span>;
}

function Stat({ value, label }) {
  return (
    <span className="leading-tight">
      <span className="block text-base font-bold tabular-nums">{value}</span>
      <span className="block text-[10px] uppercase tracking-wider text-slate-400">{label}</span>
    </span>
  );
}

function Legend({ swatch, label }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`h-2.5 w-2.5 rounded-sm ${swatch}`} /> {label}
    </span>
  );
}
