import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Activity, Bell, BellOff, Building2, Camera, Car, Clock, Crosshair, LocateFixed, Navigation, Star, FileUp, Footprints, Loader2, Lock, MapPin, Moon, Plus, Search, ShieldCheck, Sun, Video, X } from "lucide-react";
import { canEdit, editLink, fetchReadings, fetchSharedLots } from "@/lib/sharedLots";
import { worldConfig } from "@/lib/world/config";
import WorldDrafts from "@/components/SmartPark/WorldDrafts";
import { builtInsFor } from "@/lib/builtInLots";
import { estimatedFeeds } from "@/lib/estimatedLots";
import { demoFeed, feedOccupancy, feedPictures, feedStatuses, placeKey, readingFrom, readingFromSpaces, stepDemoFeed } from "@/lib/campusFeeds";
import LiveLotView from "@/components/SmartPark/LiveLotView";
import FeedGuide from "@/components/SmartPark/FeedGuide";
import AerialDrop from "@/components/SmartPark/AerialDrop";
import StaffOverview from "@/components/SmartPark/StaffOverview";
import { autoPlaceHand, autoToPlacement, buildingsAround, fitInsidePlacement, fromCampus, handMetresPerUnit, placementFor, placementFromCorners, placementToAuto, pointToPolygon, toCampus } from "@/lib/feedPlacement";
import { planToMetres, shapePlanToMetres } from "@/lib/vision/lotBuilder";
import { deriveLot, normalizeCalibration } from "@/lib/vision/lot";
import { ATTRIBUTION, buildingCounts, destinations, fetchArea, fetchOutline, fetchRaw, mainOutlineBounds, mergeOsm, LOT_FILTERS, matchesFilters, nearbyPlaces, regionAt, tilesToLoad, toLatLon, toLocalBox, limitBounds, nearestParking, parkingSummary, parseOsm, searchDestinations, searchPlaces } from "@/lib/osm";
import { CampusScene } from "@/lib/three/campusScene";
import { LEVEL_COLOR, createSimulation, occupancyLevel } from "@/lib/occupancySim";
import { STATES, stateByCode } from "@/lib/usStates";

// "0.3 mi" in the US and UK, "450 m" / "1.2 km" elsewhere.
const fmtDistance = (m, cc) => {
  if (cc === "US" || cc === "GB") { const mi = m / 1609.34; return mi < 0.1 ? `${Math.max(50, Math.round(m * 3.28084 / 50) * 50)} ft` : `${mi.toFixed(1)} mi`; }
  return m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(1)} km`;
};
// Is a point (local metres) inside a polygon?
const insidePoly = (pt, poly) => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > pt.y) !== (b.y > pt.y) && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
};
const kindLabel = (k) => (k ? k.charAt(0).toUpperCase() + k.slice(1) : "Place");
import { addRecent, isSaved, readPlaces, removeRecent, toggleSaved } from "@/lib/savedPlaces";
import { COUNTRIES, countryArea, countryByCode } from "@/lib/countries";
import TypePick from "@/components/SmartPark/TypePick";
import { getAccount, onAccountChange, saveAccount } from "@/lib/account";
import { makeTestFeed, stepTestFeed } from "@/lib/testFeed"; // TEST FEED
import { MAPS_APPS, clearParked, directionsUrl, getParked, parkHere, parkedAgo, updateParked, usualLot } from "@/lib/parkedCar";
import { parkingCandidates, polyCentre, spaceAt } from "@/lib/parkConfirm";
import { checkIn, checkOut, fetchCheckins, withCheckins } from "@/lib/checkins";
import { createLiveFusion } from "@/lib/hybrid/liveFusion";
import { createParkDetector } from "@/lib/hybrid/phoneParking";
import { fetchHolds, heldByOthers, holdSpace, releaseHold } from "@/lib/holds";
import { Home } from "lucide-react";

const pref = (key, fallback = "") => { try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; } };
const savePref = (key, value) => { try { localStorage.setItem(key, value); } catch { /* blocked */ } };

// A box you can type in (with suggestions) or pick from: a country, a state.

// A big place can be explored up to this size (around its own point);
// more of it is loaded as the view moves.
const MAX_EXPLORE_M = 12000;
const AROUND_M = 8000;

function around(b, m) {
  const lat = (b.minlat + b.maxlat) / 2, lon = (b.minlon + b.maxlon) / 2;
  const dLat = m / 2 / 111320, dLon = m / 2 / (111320 * Math.cos((lat * Math.PI) / 180));
  return { minlat: lat - dLat, maxlat: lat + dLat, minlon: lon - dLon, maxlon: lon + dLon };
}

function clampBox(b, maxM, centre) {
  const lat = (b.minlat + b.maxlat) / 2;
  const kx = 111320 * Math.cos((lat * Math.PI) / 180), ky = 111320;
  const hw = Math.min((b.maxlon - b.minlon) * kx, maxM) / 2 / kx, hh = Math.min((b.maxlat - b.minlat) * ky, maxM) / 2 / ky;
  const c = centre && Number.isFinite(centre.lat) ? centre : { lat, lon: (b.minlon + b.maxlon) / 2 };
  const cl = Math.min(b.maxlat - hh, Math.max(b.minlat + hh, c.lat)), co = Math.min(b.maxlon - hw, Math.max(b.minlon + hw, c.lon));
  return { minlat: cl - hh, maxlat: cl + hh, minlon: co - hw, maxlon: co + hw };
}


// Farther than this (about 10 minutes on foot) is not a real recommendation.
const FAR_WALK_M = 800;

function StepDot({ n, active = false, done = false }) {
  return <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${done ? "bg-brand-500/25 text-brand-100" : active ? "bg-brand-500 text-white" : "bg-neutral-700 text-neutral-300"}`}>{n}</span>;
}

// The lot chosen for the driver: the first option, unless even that is too
// far to recommend (then nothing is chosen; the driver can still pick one).
const firstChoice = (options) => (options[0] && options[0].allowed !== false && options[0].walkMeters <= FAR_WALK_M ? options[0] : null);

// Closest parking; with occupancy data, full lots go to the end.
function rankParking(osm, building, permit, occ, filters = [], hintPermit = true) {
  const all = nearestParking(osm, building, 8, { permit, filters });
  const full = (o) => occ?.get(o.lot.id)?.free === 0;
  // Usable lots with space, then usable but full, then lots the driver may not use.
  const rank = (o) => (!o.allowed ? 2 : full(o) ? 1 : 0);
  const ranked = all.map((o, i) => ({ o, i })).sort((a, b) => rank(a.o) - rank(b.o) || a.i - b.i).map((x) => x.o).slice(0, 5);
  // Without a permit, the closest lot may be a permit or private one: list
  // it too (marked), so the driver sees it is there.
  if (!permit && hintPermit) {
    const near = nearestParking(osm, building, 1, { permit: true, filters })[0];
    if (near && !ranked.some((o) => o.lot.id === near.lot.id) && (!ranked[0] || near.walkMeters < ranked[0].walkMeters)) ranked.push({ ...near, allowed: false });
  }
  return ranked;
}

// The card of a picked lot, pinned to the lot on the map (it follows the
// view). Staff can add, open or remove the lot's live feed.
// Staff: a lot's entrances, each with its own remove button (the first is the main one).
function GateList({ count, onRemove, dark = true }) {
  if (count < 1) return null;
  return (
    <ul className="mt-1.5 flex flex-wrap gap-1">
      {Array.from({ length: count }, (_, i) => (
        <li key={i} className={`flex items-center gap-1 rounded-full py-0.5 pl-2 pr-0.5 text-[11px] font-semibold ${dark ? "bg-white/10 text-white" : "bg-amber-950/10 text-amber-950"}`}>
          Entrance {i + 1}{i === 0 && count > 1 ? " (main)" : ""}
          {count > 1 && (
            <button type="button" onClick={() => onRemove(i)} aria-label={`Remove entrance ${i + 1}`}
              className="flex h-5 w-5 items-center justify-center rounded-full hover:bg-red-500/80 hover:text-white"><X className="h-3 w-3" /></button>
          )}
        </li>
      ))}
    </ul>
  );
}

const NEAR_M = 400; // live free spaces show to drivers this close to a lot

/** A lot made from a staff member's aerial photo, with no camera. */
const isPhotoLot = (f) => Boolean(f?.calibration?.imageRights) && !f.camera;
// The lot's outline in its plan: the crop drawn round it in the photo (% of the
// picture), else the corners of its spaces.
const photoOutline = (f, stalls) => {
  const o = f.calibration?.outline, w = 100 * (f.calibration?.aspect || 1.5);
  return o?.length >= 3 ? o.map((q) => ({ x: (q.x / 100) * w, y: q.y })) : stalls.flatMap((st) => st.poly);
};
// No camera and no made-up cars: spaces are unknown until drivers check in.
const noLiveData = (f) => !f.camera && !f.demo && f.id !== "test-feed" && (f.estimated || f.handBuilt || isPhotoLot(f));

function LotCard({ lot, engine, o, feed, staff, active, onAdd, onBuild, onOpen, onRemove, onClose, onInside, onPlace, onPark, parkedHere, driveLink = null, docked = false, gates = 0, placingGate = false, onGate = null, onGateRemove = null, onCorners = null, onEditPhoto = null, onAlign = null, onNewPhoto = null, photoMissing = false }) {
  const pl = feed?.placement || {};
  const place = (patch) => onPlace(feed, { ...pl, ...patch });
  // A lot built on another device: everyone sees it; only that device edits it.
  const mine = !feed?.shared || canEdit(feed.id);
  const ref = useRef(null);
  useEffect(() => {
    if (docked) return undefined; // in the phone sheet: not pinned to the map
    let raf;
    const loop = () => {
      const p = engine.current?.screenOf(lot);
      const el = ref.current;
      if (el) {
        if (p) { el.style.left = `${p.x}px`; el.style.top = `${p.y}px`; el.style.visibility = "visible"; } else el.style.visibility = "hidden";
      }
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [lot, engine, docked]);
  const used = o && o.total ? 1 - o.free / o.total : 0;
  return (
    <div ref={ref} className={docked
      ? "relative w-full rounded-xl bg-[#13254a] p-3 text-center text-sm text-white ring-1 ring-brand-400/50"
      : "absolute z-10 w-60 -translate-x-1/2 -translate-y-[calc(100%+14px)] rounded-xl bg-[#13254a]/95 p-3 text-center text-sm text-white shadow-2xl ring-2 ring-brand-400/70 backdrop-blur"} style={docked ? undefined : { visibility: "hidden" }}>
      <button onClick={onClose} aria-label="Close" className="absolute right-2 top-2 text-brand-100/60 hover:text-white"><X className="h-3.5 w-3.5" /></button>
      <p className="px-4 text-base font-bold leading-tight">{lot.name || (/multi/.test(lot.kind) ? "Parking structure" : "Parking lot")}</p>
      <p className="mt-0.5 text-[11px] text-brand-100/70">{/multi/.test(lot.kind) ? "Parking structure" : "Surface lot"}{lot.point ? " · location only" : ""}{lot.capacity ? ` · ${lot.capacity} spaces` : ""}{lot.fee === "yes" ? " · paid" : ""}{lot.access && lot.access !== "yes" ? ` · ${lot.access}` : ""}</p>
      {o && (
        <div className="mt-2 text-left">
          <p className="flex items-baseline justify-between"><FreeBadge o={o} className="text-sm" /><span className="text-[11px] text-brand-100/60">of {o.total}{o.estimated ? " (size estimate)" : ""}</span></p>
          {!o.stale && <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full transition-all duration-700" style={{ width: `${Math.round(used * 100)}%`, background: LEVEL_COLOR[occupancyLevel(o)] }} /></div>}
          <p className="mt-1 text-[10px] text-brand-100/60">{o.demo ? "Demo: made-up cars, no camera on this lot yet" : o.live ? `Camera reading ${ago(o.at)}` : `Simulated: ${o.trend > 0 ? "filling up" : o.trend < 0 ? "emptying" : "steady"}`}</p>
        </div>
      )}
      {!o && !staff && <p className="mt-1 text-[11px] text-brand-100/60">No camera on this lot yet</p>}
      {!staff && (onPark || driveLink) && (
        <div className="mt-2 flex gap-1.5">
          {driveLink && (
            <a {...driveLink} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-brand-500 px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand-400">
              <Navigation className="h-4 w-4" /> Take me here
            </a>
          )}
          {onPark && (
            <button onClick={onPark} className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold ${parkedHere ? "bg-green-500/20 text-green-100" : "text-white ring-1 ring-white/20 hover:bg-white/5"}`}>
              <Car className="h-4 w-4" /> {parkedHere ? "Your car is here ✓" : "I parked here"}
            </button>
          )}
        </div>
      )}
      {feed?.estimated && (
        <p className="mt-1.5 rounded bg-amber-400/10 px-2 py-1 text-[10px] text-amber-100/90 ring-1 ring-amber-300/30">
          Spaces estimated from the map ({feed.estimate?.spaces}{feed.estimate?.mapCapacity ? `; map says ${feed.estimate.mapCapacity}` : ""}), not checked on site. Taken = a driver checked in.
          {staff ? " Build it by hand to fix it." : ""}
        </p>
      )}
      {staff && feed?.handBuilt && !feed.estimated && (
        <p className="mt-1.5 text-[10px] text-brand-100/60">{feed.builtIn ? "Built into the app: every phone shows it ✓" : !mine ? "Built on another device. To change it here, open its edit link (Copy edit link on that device)." : feed.share === "shared" || feed.shared ? "Saved for every driver ✓" : feed.share === "saving" ? "Saving for every driver…" : feed.share === "local" ? `Saved on this device only (${feed.shareError || "server not reachable"})` : ""}</p>
      )}
      {staff && mine && feed?.reading?.spaces?.length > 0 && (
        <div className="mt-2 rounded-lg bg-black/25 p-2 text-[11px] text-brand-100/80">
          {onAlign && feed.aligning !== false && photoMissing && (
            <p className="mb-2 rounded-md bg-red-500/15 px-2 py-1.5 text-left text-[11px] text-red-100 ring-1 ring-red-300/30">
              The photo isn't on this device (it stays on the phone or computer it was uploaded from). Press <b>Use a new photo</b> to add it here.
            </p>
          )}
          {onAlign && feed.aligning !== false && !photoMissing && (
            <p className="mb-2 rounded-md bg-amber-400/15 px-2 py-1.5 text-left text-[11px] text-amber-100 ring-1 ring-amber-300/30">
              Your photo is on the map. Line it up with the lot (Turn, ↺ ↻, Bigger/Smaller, arrows), then press <b>Done</b>. After that only the spaces show.
            </p>
          )}
          {onCorners && (
            <button onClick={onCorners} className="mb-2 w-full rounded-md bg-brand-500 px-2 py-1.5 text-xs font-semibold text-white hover:bg-brand-400">Line up: tap the photo's 2 top corners on the map</button>
          )}
          <p className="mb-1">{onCorners ? "Then fine-tune:" : "Line the spaces up with the lot:"}</p>
          <div className="flex flex-wrap justify-center gap-1">
            {[["Turn", { rot: ((pl.rot || 0) + 1) % 4 }], ["Flip", { flip: !pl.flip }], ["Smaller", { size: (pl.size || 1) / 1.1 }], ["Bigger", { size: (pl.size || 1) * 1.1 }],
              ...(onAlign ? [["↺ 2°", { tilt: (pl.tilt || 0) - 2 }], ["↻ 2°", { tilt: (pl.tilt || 0) + 2 }], ["↺ ½°", { tilt: (pl.tilt || 0) - 0.5 }], ["↻ ½°", { tilt: (pl.tilt || 0) + 0.5 }]] : []),
              ["↑", { dy: (pl.dy || 0) - 4 }], ["↓", { dy: (pl.dy || 0) + 4 }], ["←", { dx: (pl.dx || 0) - 4 }], ["→", { dx: (pl.dx || 0) + 4 }]].map(([t, patch]) => (
              <button key={t} onClick={() => place(patch)} className="rounded bg-[#0b1630] px-2 py-1 text-white ring-1 ring-white/10 hover:bg-black">{t}</button>
            ))}
          </div>
          {onAlign && (
            <label className="mt-2 flex items-center gap-2 text-left">
              <span className="shrink-0">Tilt</span>
              <input type="range" min={-90} max={90} step={0.5} value={pl.tilt || 0} onChange={(e) => place({ tilt: Number(e.target.value) })} className="min-w-0 flex-1 accent-brand-400" aria-label="Tilt the photo" />
              <span className="w-10 shrink-0 text-right tabular-nums">{(pl.tilt || 0).toFixed(1)}°</span>
            </label>
          )}
          {onAlign && (feed.aligning !== false
            ? <button onClick={() => onAlign(false)} className="mt-2 w-full rounded-md bg-green-500 px-2 py-1.5 text-xs font-semibold text-white hover:bg-green-400">Done: keep the spaces here</button>
            : <button onClick={() => onAlign(true)} className="mt-2 w-full rounded-md px-2 py-1.5 text-xs text-brand-100 ring-1 ring-brand-400/40 hover:bg-white/5">Line up again with the photo</button>)}
        </div>
      )}
      {staff && mine && feed?.handBuilt && onGate && (
        <div className={`mt-2 rounded-lg p-2 text-[11px] ${placingGate ? "bg-amber-400/15 text-amber-100 ring-1 ring-amber-300/50" : "bg-black/25 text-brand-100/80"}`}>
          {placingGate ? (
            <div className="flex items-center justify-between gap-2">
              <span className="text-left font-semibold">Tap the map where cars drive into this lot</span>
              <button onClick={() => onGate(false)} className="shrink-0 rounded bg-[#0b1630] px-2 py-1 text-white ring-1 ring-white/10 hover:bg-black">Cancel</button>
            </div>
          ) : (
            <div className="text-left">
              <div className="flex items-center justify-between gap-2">
                <span>Entrances: <b className="text-white">{gates}</b></span>
                <button onClick={() => onGate(true)} className="rounded bg-brand-500 px-2 py-1 font-semibold text-white hover:bg-brand-400">+ Entrance</button>
              </div>
              <GateList count={gates} onRemove={onGateRemove} />
            </div>
          )}
        </div>
      )}
      {staff && mine && feed?.handBuilt && !feed.builtIn && editLink(feed.id) && (
        <button onClick={async () => {
          const link = editLink(feed.id);
          try { await navigator.clipboard.writeText(link); window.alert("Edit link copied. Open it on your other phone or computer to edit this lot there too. Keep it private: anyone with it can change the lot."); }
          catch { window.prompt("Open this link on your other device to edit this lot there too (keep it private):", link); }
        }} className="mt-2 w-full rounded-lg px-3 py-1.5 text-[11px] text-brand-100 ring-1 ring-white/10 hover:bg-white/5">Copy edit link (for my other devices)</button>
      )}
      {feed?.reading?.spaces?.length > 0 && (
        <button onClick={() => onInside(feed)} className="mt-2 w-full text-center text-[11px] text-brand-200/80 underline hover:text-white">Open the full-screen guide</button>
      )}
      {staff && (!feed || feed.estimated) && lot.id && (
        <button onClick={onAdd} className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0b1630] px-3 py-2 text-sm font-medium text-white ring-1 ring-white/10 hover:bg-black">
          <Plus className="h-4 w-4" /> Add live feed
        </button>
      )}
      {staff && (!feed || feed.estimated) && lot.id && onBuild && (
        <button onClick={() => onBuild()} className="mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-brand-100 ring-1 ring-white/10 hover:bg-white/5">
          Build its spaces by hand
        </button>
      )}
      {staff && feed && mine && !feed.estimated && (
        <div className="mt-2.5 flex gap-1.5">
          {isPhotoLot(feed) ? (onEditPhoto && <>
              <button onClick={() => onEditPhoto(feed)} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0b1630] px-2 py-1.5 text-xs text-white ring-1 ring-white/10 hover:bg-black">Edit the spaces</button>
              {onNewPhoto && <button onClick={() => onNewPhoto(feed)} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0b1630] px-2 py-1.5 text-xs text-white ring-1 ring-white/10 hover:bg-black">Use a new photo</button>}
            </>)
            : feed.handBuilt && !feed.camera ? (
            <button onClick={() => onBuild?.(feed)} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0b1630] px-2 py-1.5 text-xs text-white ring-1 ring-white/10 hover:bg-black">Edit the spaces</button>
          ) : (
            <button onClick={() => onOpen(feed)} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0b1630] px-2 py-1.5 text-xs text-white ring-1 ring-white/10 hover:bg-black">
              <Video className="h-3.5 w-3.5" /> {active ? "Camera running" : "Open camera"}
            </button>
          )}
          {!feed.builtIn && <button onClick={() => onRemove(feed)} className="rounded-lg px-2 py-1.5 text-xs text-red-200 ring-1 ring-red-400/40 hover:bg-red-500/10">Remove</button>}
        </div>
      )}
    </div>
  );
}

// Where the car is: walk back in the phone's maps app, show it on the map,
// a photo and a note to find it ("Level 3, by the stairs"), and "I've left".
function ParkedCard({ car, here, onShow, onClear, onPhoto, onNote, walkLink }) {
  const photoRef = useRef(null);
  const [noting, setNoting] = useState(false);
  const [note, setNote] = useState(car.note || "");
  return (
    <div className="rounded-xl border border-brand-400/30 bg-brand-500/10 p-3">
      <div className="flex items-start gap-3">
        {car.photo
          ? <img src={car.photo} alt="Where you parked" className="h-14 w-14 shrink-0 rounded-lg object-cover ring-1 ring-white/10" />
          : <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-500 text-white"><Car className="h-5 w-5" /></span>}
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-200">Your car</p>
          <p className="truncate text-sm font-semibold text-white">{car.lotName || "Saved spot"}{car.place ? <span className="font-normal text-neutral-300"> · {car.place}</span> : ""}</p>
          <p className="text-xs text-neutral-400">Parked {parkedAgo(car.at)}</p>
          {car.note && !noting && <p className="mt-1 text-xs text-neutral-200">“{car.note}”</p>}
        </div>
        <button type="button" onClick={onClear} className="shrink-0 rounded-md px-2 py-1 text-xs font-medium text-neutral-300 ring-1 ring-white/15 hover:bg-white/5" title="Forget this spot">I&apos;ve left</button>
      </div>
      {noting && (
        <form className="mt-2 flex gap-1.5" onSubmit={(e) => { e.preventDefault(); onNote(note.trim()); setNoting(false); }}>
          <input autoFocus value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} placeholder="e.g. Level 3, by the stairs"
            className="min-w-0 flex-1 rounded-md border border-neutral-700 bg-neutral-900 px-2.5 py-1.5 text-sm text-white placeholder:text-neutral-500" />
          <button className="rounded-md bg-brand-500 px-3 text-sm font-semibold text-white">Save</button>
        </form>
      )}
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        <a {...walkLink}
          className="flex items-center gap-1.5 rounded-lg bg-brand-500 px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand-400"><Navigation className="h-4 w-4" /> Walk back</a>
        <button type="button" onClick={onShow} className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm text-neutral-100 ring-1 ring-white/15 hover:bg-white/5"><MapPin className="h-4 w-4" /> Find my car</button>
        <button type="button" onClick={() => photoRef.current?.click()} className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm text-neutral-100 ring-1 ring-white/15 hover:bg-white/5"><Camera className="h-4 w-4" /> {car.photo ? "New photo" : "Photo"}</button>
        {!noting && <button type="button" onClick={() => { setNote(car.note || ""); setNoting(true); }} className="rounded-lg px-3 py-1.5 text-sm text-neutral-100 ring-1 ring-white/15 hover:bg-white/5">{car.note ? "Edit note" : "Add note"}</button>}
        <input ref={photoRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { onPhoto(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
    </div>
  );
}

// Free / Accessible / EV charging / Garage.
function FilterChips({ filters, onToggle }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter parking">
      {LOT_FILTERS.map((f) => {
        const on = filters.includes(f.id);
        return (
          <button key={f.id} type="button" onClick={() => onToggle(f.id)} aria-pressed={on}
            className={`rounded-full px-3 py-1 text-xs font-medium ring-1 transition ${on ? "bg-brand-500 text-white ring-brand-400" : "text-neutral-300 ring-white/15 hover:bg-white/5"}`}>
            {f.id === "accessible" ? "♿ " : f.id === "ev" ? "⚡ " : ""}{f.label}
          </button>
        );
      })}
    </div>
  );
}

// What the filters left out, when nothing passes them.
const filterHint = (filters) => {
  const names = LOT_FILTERS.filter((f) => filters.includes(f.id)).map((f) => f.label.toLowerCase());
  return `No lots here match ${names.join(" + ")}. Many lots in OpenStreetMap don't list accessible or EV spaces yet, so they may still exist.`;
};

// "♿ 4 · ⚡ 6" for a lot's mapped features.
const featureText = (lot) => [lot.accessible ? `♿ ${lot.accessible === true ? "yes" : lot.accessible}` : "", lot.ev ? `⚡ ${lot.ev === true ? "yes" : lot.ev}` : ""].filter(Boolean).join(" · ");

function FreeBadge({ o, className = "" }) {
  if (!o) return null;
  const level = occupancyLevel(o);
  if (o.stale) return <span className={`font-semibold ${className}`} style={{ color: LEVEL_COLOR.unknown }}>No recent data</span>;
  return <span className={`font-semibold tabular-nums ${className}`} style={{ color: LEVEL_COLOR[level] }}>{o.live && <span className={`mr-1 text-[0.8em] ${o.test || o.demo ? "text-fuchsia-300" : "text-green-300"}`}>{o.test ? "● TEST" : o.demo ? "● DEMO" : "● LIVE"}</span>}{o.free ? `${o.free} free` : "Full"}</span>;
}

const ago = (t) => { const s = Math.max(0, Math.round((Date.now() - t) / 1000)); return s < 60 ? `${s} s ago` : s < 3600 ? `${Math.round(s / 60)} min ago` : `${Math.round(s / 3600)} h ago`; };

// A whole complex in 3D from OpenStreetMap: find it by name, see every
// building, road and parking lot. (Occupancy from cameras comes on top later.)
// The complex stays while switching tabs, but not after the app is reloaded
// or reopened (it then starts clean).
let visitOsm = null;
let exploreSeeded = false;

export default function CampusView({ mode = "user", feeds = [], activeFeedId = null, onAddFeed, onOpenFeed, onRemoveFeed,
  feedSetup = null, setupSpaces = 0, onSaveFeed, onCancelFeed, cameraSlot = null, showInside = null, onPlaceFeed, onUpdateFeed, onAerialDone, onSkipAerial, onSavePhotoLot = null, onBuildLot, onPlaceLoaded, explore = false }) {
  const staff = mode === "staff";
  const [aerial, setAerial] = useState(null); // step 1 of a feed: { blob, calibration, geo }
  const canvasRef = useRef(null);
  const engine = useRef(null);
  const fileRef = useRef(null);
  const [query, setQuery] = useState(() => visitOsm?.name || "");
  const [places, setPlaces] = useState([]); // suggestions while typing
  const [placesOpen, setPlacesOpen] = useState(false);
  const [placesBusy, setPlacesBusy] = useState(false);
  const [active, setActive] = useState(0);
  const typed = useRef(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [osm, setOsm] = useState(() => visitOsm);
  const placesFor = useRef(""); // the text (and state) the shown suggestions are for
  // Search only in one state (remembered on this device; "" = anywhere).
  // Where to search: a country first, then (United States) a state. Kept
  // on this device. (An earlier version kept only a state: that means US.)
  const [countryCode, setCountryCode] = useState(() => pref("smartpark.country", pref("smartpark.state") ? "US" : ""));
  const [stateCode, setStateCode] = useState(() => pref("smartpark.state"));
  const [area, setArea] = useState(null); // the country's search area
  const country = countryByCode(countryCode);
  // Explore searches the whole world (no country or state filter).
  const searchState = !explore && countryCode === "US" ? stateByCode(stateCode) : null;
  const searchCountry = !explore && country ? { ...country, area: area?.code === countryCode ? area.area : null } : null;
  const where = searchState ? searchState.name : searchCountry?.name || "";
  const whereKey = `${explore ? "world" : countryCode}/${searchState?.code || ""}/${area?.code === countryCode ? 1 : 0}`;
  const [picked, setPicked] = useState(null);
  // Light or dark map: follows the phone's setting until the driver picks one.
  const systemTheme = () => { try { return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark"; } catch { return "dark"; } };
  const [theme, setThemeState] = useState(() => pref("smartpark.mapTheme") || systemTheme());
  const setTheme = (t) => { setThemeState(t); savePref("smartpark.mapTheme", t); };
  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-color-scheme: light)");
    const follow = () => { if (!pref("smartpark.mapTheme")) setThemeState(mq.matches ? "light" : "dark"); };
    mq?.addEventListener?.("change", follow);
    return () => mq?.removeEventListener?.("change", follow);
  }, []);
  // 2D (straight down) by default: easiest to move around and find a building.
  const [flat, setFlat] = useState(() => pref("smartpark.map3d") !== "1");
  const touch = useMemo(() => { try { return window.matchMedia("(pointer: coarse)").matches; } catch { return false; } }, []);
  // "Where are you going?"
  const [goText, setGoText] = useState("");
  const [goOpen, setGoOpen] = useState(false);
  const [trip, setTrip] = useState(null); // { building, options, chosen }
  // Lot filters (Free, Accessible, EV charging, Garage), kept on this device.
  const [filters, setFilters] = useState(() => { try { return JSON.parse(pref("smartpark.filters", "[]")).filter((id) => LOT_FILTERS.some((f) => f.id === id)); } catch { return []; } });
  useEffect(() => savePref("smartpark.filters", JSON.stringify(filters)), [filters]);
  const toggleFilter = (id) => setFilters((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  // Where the car is parked (this device only).
  const [parked, setParked] = useState(() => getParked());
  // "Lot full" alerts for the lot the driver is heading to.
  const [alertsOn, setAlertsOn] = useState(() => pref("smartpark.alerts") === "1");
  const [fullAlert, setFullAlert] = useState(null); // { lot, alt }
  const [permit, setPermit] = useState(() => { try { return localStorage.getItem("smartpark.permit") === "1"; } catch { return false; } });
  const [permitAsked, setPermitAsked] = useState(() => pref("smartpark.permitAsked") || (getAccount() ? (getAccount().permit ? "yes" : "no") : ""));
  // Preview of live camera data with made-up numbers (clearly labelled).
  const [simOn, setSimOn] = useState(false);
  const [locating, setLocating] = useState(false);
  // "Near you": where the driver is and the places around them.
  const [here, setHere] = useState(null);
  const [nearby, setNearby] = useState({ status: "idle", places: [] }); // idle | asking | loading | done | error | denied
  // Saved (starred) and recently opened places, on this device.
  const [myPlaces, setMyPlaces] = useState(() => readPlaces());
  const [current, setCurrent] = useState(null); // the place on the map (to star it)
  // The signed-up driver: their country, state and permit set the search and
  // the lots; their home campus opens by itself.
  const [account, setAccount] = useState(() => getAccount());
  useEffect(() => onAccountChange(() => {
    const a = getAccount();
    setAccount(a);
    if (a) { setCountryCode(a.country || ""); setStateCode(a.state || ""); setPermit(Boolean(a.permit)); }
  }), []);
  const openedHome = useRef(false);
  // Phones and small tablets: the map fills the screen under the header and
  // the panel is a sheet over its bottom (a peek, or pulled up).
  const [mobile, setMobile] = useState(() => typeof window !== "undefined" && window.matchMedia?.("(max-width: 1023px)").matches);
  const [sheet, setSheet] = useState("peek");
  const [headerBottom, setHeaderBottom] = useState(46);
  useEffect(() => {
    const mq = window.matchMedia?.("(max-width: 1023px)");
    const measure = () => { setMobile(Boolean(mq?.matches)); setHeaderBottom(Math.round(document.querySelector("header")?.getBoundingClientRect().bottom || 46)); };
    measure();
    mq?.addEventListener?.("change", measure);
    window.addEventListener("resize", measure);
    return () => { mq?.removeEventListener?.("change", measure); window.removeEventListener("resize", measure); };
  }, [mode]);
  const sheetRef = useRef(null);
  const dockRef = useRef(null);
  const [dockH, setDockH] = useState(0);
  useEffect(() => {
    const el = dockRef.current;
    if (!el) { setDockH(0); return undefined; }
    const ro = new ResizeObserver(() => setDockH(Math.min(el.offsetHeight, Math.round(window.innerHeight * 0.6))));
    ro.observe(el);
    return () => ro.disconnect();
  });
  const [simOcc, setOcc] = useState(null); // simulated: Map lot id -> { free, total, estimated, trend }
  const [occAt, setOccAt] = useState(0);
  const occRef = useRef(null);

  useEffect(() => {
    const e = new CampusScene(canvasRef.current, { onPick: setPicked, flat });
    engine.current = e;
    const parent = canvasRef.current.parentElement;
    const ro = new ResizeObserver(() => e.resize(parent.clientWidth, parent.clientHeight));
    ro.observe(parent);
    e.resize(parent.clientWidth, parent.clientHeight);
    e.start();
    return () => { ro.disconnect(); e.dispose(); };
  }, []);
  // More of a big place, loaded as the view moves: merged in place (the
  // view, the trip and the search stay as they are).
  const extending = useRef(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const osmRef = useRef(null);
  osmRef.current = osm;
  useEffect(() => {
    if (!osm) return;
    if (extending.current) { extending.current = false; engine.current?.setData(osm, { fit: false }); return; }
    engine.current?.setData(osm); setTrip(null); setGoText("");
  }, [osm]);
  useEffect(() => {
    // Tiles in view first (nearest to the centre), two downloads at a time;
    // each is merged as soon as it arrives and the map redrawn at most once
    // a second. Then a ring around the view is fetched quietly, so the next
    // move is usually already there.
    const st = { place: null, queue: [], inFlight: new Set(), done: new Set(), visible: new Set(), map: null, flushed: 0, timer: null };
    const indicator = () => setLoadingMore([...st.inFlight, ...st.queue.map((q) => q.id)].some((id) => st.visible.has(id)));
    const flush = () => {
      st.timer = null;
      if (!st.map || st.map === osmRef.current) return;
      // Not while a finger is moving the map: rebuilding it then stutters.
      if (engine.current && (engine.current.interacting || performance.now() - engine.current.lastActive < 250)) {
        st.timer = -1;
        engine.current.whenIdle(() => { st.timer = null; flush(); });
        return;
      }
      st.flushed = Date.now();
      extending.current = true;
      visitOsm = st.map;
      setOsm(st.map);
    };
    const scheduleFlush = () => { if (!st.timer) st.timer = setTimeout(flush, Math.max(0, 1000 - (Date.now() - st.flushed))); };
    const pump = () => {
      while (st.inFlight.size < 2 && st.queue.length) {
        const t = st.queue.shift();
        if (st.done.has(t.id) || st.inFlight.has(t.id)) continue;
        st.inFlight.add(t.id);
        const place = st.place;
        fetchRaw(t.box)
          .then((data) => {
            if (st.place !== place) return;
            const base = st.map || osmRef.current;
            st.map = mergeOsm(base, parseOsm(data, base.bounds), t.box);
            st.done.add(t.id);
            scheduleFlush();
          })
          .catch(() => { /* tried again on the next move */ })
          .finally(() => { st.inFlight.delete(t.id); indicator(); pump(); });
      }
      indicator();
    };
    const onView = (v) => {
      const o = osmRef.current;
      if (!o?.full) return;
      if (st.place !== o.fetchedAt) Object.assign(st, { place: o.fetchedAt, queue: [], done: new Set(), map: null });
      const base = st.map || o;
      const at = toLatLon(o.bounds, v.x, v.y);
      const r = Math.min(1400, Math.max(450, v.distance * 0.9));
      const visible = tilesToLoad(at, r, o.full, base.loaded, st.done);
      const ring = tilesToLoad(at, r + 900, o.full, base.loaded, st.done).filter((t) => !visible.some((x) => x.id === t.id)).slice(0, 8);
      st.visible = new Set(visible.map((t) => t.id));
      st.queue = [...visible, ...ring];
      pump();
    };
    if (engine.current) engine.current.onViewChange = onView;
  }, []);

  useEffect(() => { if (engine.current) engine.current.onPickTrip = (o) => setTrip((t) => (t ? { ...t, chosen: t.options.find((x) => x.lot.id === o.lot.id) || o, fly: false, manual: true } : t)); }, []);
  // Changing the permit switch re-ranks the current trip.
  useEffect(() => {
    try { localStorage.setItem("smartpark.permit", permit ? "1" : "0"); } catch { /* blocked */ }
    setTrip((t) => { if (!t || !osm) return t; const options = rankParking(osm, t.building, permit, occRef.current, filters, permitAsked !== "no"); return { ...t, options, chosen: firstChoice(options) }; });
  }, [permit, osm, simOn, filters, permitAsked]); // eslint-disable-line react-hooks/exhaustive-deps
  // The simulation: new numbers every few seconds while the preview is on.
  const simRef = useRef(null);
  useEffect(() => {
    if (!simOn || !osmRef.current) { setOcc(null); simRef.current = null; return undefined; }
    let seed = 7;
    for (const ch of osmRef.current.name || "") seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
    const sim = createSimulation(osmRef.current, { seed });
    simRef.current = sim;
    const tick = () => { setOcc(sim.snapshot()); setOccAt(Date.now()); };
    tick();
    const id = setInterval(() => { sim.ensure(osmRef.current); sim.step(); tick(); }, 4000);
    return () => clearInterval(id);
  }, [simOn, osm?.name, osm?.fetchedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  // Lots loaded later get numbers at once.
  useEffect(() => { if (simRef.current && osm) { simRef.current.ensure(osm); setOcc(simRef.current.snapshot()); } }, [osm]);
  // Live feeds of this place (real counts from the lots' cameras) on top of
  // the simulated preview (if it is on). Re-checked every 30 s for age.
  const [clock, setClock] = useState(Date.now());
  useEffect(() => { const id = setInterval(() => setClock(Date.now()), 30000); return () => clearInterval(id); }, []);
  const key = osm ? placeKey(osm) : "";
  // The place open on the map, for the Lot plan screen (to show a lot built there on this map).
  useEffect(() => { if (osm) onPlaceLoaded?.(osm); }, [osm]); // eslint-disable-line react-hooks/exhaustive-deps
  // A lot plan belongs here when it was saved for this place or covers one of its map lots.
  const mapLotIds = useMemo(() => (osm?.parking || []).map((p) => String(p.id)), [osm]);
  const lotSet = useMemo(() => new Set(mapLotIds), [mapLotIds]);
  const ofPlace = useCallback((f) => f.place === key || lotSet.has(String(f.lotId)) || (f.lotIds || []).some((id) => lotSet.has(String(id))), [key, lotSet]);
  // TEST FEED: a pretend camera on a random Wayne State lot (testing only).
  const [testFeed, setTestFeed] = useState(null);
  useEffect(() => { setTestFeed(makeTestFeed(osm)); }, [osm?.name, osm?.fetchedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!testFeed) return undefined;
    const id = setInterval(() => setTestFeed((f) => (f ? stepTestFeed(f) : f)), 5000);
    return () => clearInterval(id);
  }, [Boolean(testFeed)]); // eslint-disable-line react-hooks/exhaustive-deps
  // Lots built by hand on any device (saved on the server): loaded for this
  // place, again every 2 minutes. This device's own copy wins.
  const [shared, setShared] = useState([]);
  useEffect(() => {
    setShared([]);
    if (!key) return undefined;
    let dead = false;
    const load = () => fetchSharedLots(key, mapLotIds).then((l) => { if (!dead) setShared(l); }).catch(() => {});
    load();
    const id = setInterval(load, 120000);
    return () => { dead = true; clearInterval(id); };
  }, [key, mapLotIds.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps
  // Camera lots' latest readings from the server (posted by the staff camera every 2 s): every driver sees them.
  const [remoteReadings, setRemoteReadings] = useState({});
  const allFeeds = useMemo(() => {
    const saved = [...feeds, ...shared.filter((x) => !feeds.some((f) => f.id === x.id))]
      .map((f) => { const r = remoteReadings[f.id]; return r && (!f.reading || r.at > f.reading.at) ? { ...f, reading: readingFromSpaces(r.spaces, r.at) } : f; });
    // A lot made from a staff photo (no camera): its spaces start unknown; drivers' check-ins fill them in.
    const real = [...saved, ...builtInsFor(saved)].map((f) => ((isPhotoLot(f) || (f.handBuilt && !f.camera)) && !f.reading?.spaces?.length ? { ...f, reading: readingFrom(f.calibration, new Map(), 0) } : f)); // built into the app (the mosque's) unless one is saved for the same lots
    // Every other surface lot on the map: spaces laid out automatically (an estimate; check-ins only, no made-up cars).
    const covered = new Set(real.flatMap((f) => [f.lotId, ...(f.lotIds || [])].map(String)));
    return [...real, ...estimatedFeeds(osm, covered, key)];
  }, [feeds, shared, osm, key, remoteReadings]);
  // Lots built by hand with no camera: made-up cars (DEMO) only while "Preview with cameras" is on;
  // otherwise their spaces are unknown until drivers check in. A few cars change every 5 s.
  const [demos, setDemos] = useState(() => new Map());
  const handIds = !simOn ? "" : allFeeds.filter((f) => f.handBuilt && !f.camera && !f.estimated && !isPhotoLot(f) && ofPlace(f)).map((f) => `${f.id}:${f.calibration?.stalls?.length || 0}`).join(",");
  useEffect(() => {
    const hand = !simOn ? [] : allFeeds.filter((f) => f.handBuilt && !f.camera && !f.estimated && !isPhotoLot(f) && ofPlace(f));
    // Lots already running keep their cars; new or rebuilt lots get new ones.
    setDemos((prev) => new Map(hand.map((f) => { const d = prev.get(f.id); return [f.id, d && d.statuses.size === (f.calibration?.stalls?.length || 0) ? d : demoFeed(f)]; })));
    if (!hand.length) return undefined;
    const id = setInterval(() => setDemos((m) => new Map([...m].map(([k, f]) => [k, stepDemoFeed(f)]))), 5000);
    return () => clearInterval(id);
  }, [handIds]); // eslint-disable-line react-hooks/exhaustive-deps
  // A demo keeps its cars; the lot's plan and placement come from the latest copy.
  // The space a driver is being taken to stays free in a demo (made-up cars
  // don't take it from them).
  const locked = trip?.locked || null;
  const placeFeeds = useMemo(() => [...allFeeds.filter(ofPlace).map((f) => {
    const d = demos.get(f.id);
    if (!d) return f;
    if (locked?.feedId === f.id && d.statuses.has(locked.spaceId)) {
      const statuses = new Map(d.statuses).set(locked.spaceId, { status: "free" });
      return { ...f, demo: true, statuses, reading: readingFrom(f.calibration, statuses) };
    }
    return { ...f, demo: true, statuses: d.statuses, reading: d.reading };
  }), ...(testFeed && testFeed.place === key ? [testFeed] : [])], [allFeeds, key, ofPlace, testFeed, demos, locked?.feedId, locked?.spaceId]); // eslint-disable-line react-hooks/exhaustive-deps
  const feedOcc = useMemo(() => {
    const m = feedOccupancy(placeFeeds.filter((f) => !noLiveData(f)).map((f) => (f.place === key ? f : { ...f, place: key })), key, clock); // already this place's (by name or by its map lots)
    for (const [k, v] of m) if (v.feedId === "test-feed") m.set(k, { ...v, test: true }); // TEST FEED
    for (const f of placeFeeds) if (f.demo && m.has(f.lotId)) m.set(f.lotId, { ...m.get(f.lotId), demo: true });
    return m;
  }, [placeFeeds, key, clock]);
  // Where the driver is (the phone's GPS) while the Drivers map is open.
  // Live free spaces show only near the lots; farther away, just the spaces.
  // TEST: "at the entrance" pretends the car has just driven in.
  const [me, setMe] = useState(null);
  const [atEntrance, setAtEntrance] = useState(false);
  useEffect(() => {
    if (staff || !osm || typeof navigator === "undefined" || !navigator.geolocation) return undefined;
    // Drove, stopped, then walked: "Did you park here?" Drove off again: "Did you leave?"
    // (A web page gets GPS speed only: no car Bluetooth or motion sensors, so this is a guess the driver confirms.)
    let origin = null;
    const det = createParkDetector({ onEvent: (e) => parkEventRef.current?.(e, origin) });
    const id = navigator.geolocation.watchPosition((p) => {
      const c = p.coords;
      setMe({ lat: c.latitude, lon: c.longitude });
      origin ??= { lat: c.latitude, lon: c.longitude, k: Math.cos((c.latitude * Math.PI) / 180) };
      if (!Number.isFinite(c.speed)) return; // no speed from this phone: nothing to tell
      det.push({ t: p.timestamp / 1000, x: (c.longitude - origin.lon) * 111320 * origin.k, y: (c.latitude - origin.lat) * 110540, speed: c.speed, acc: c.accuracy, heading: Number.isFinite(c.heading) ? c.heading : null });
    }, () => {}, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
    return () => navigator.geolocation.clearWatch(id);
  }, [staff, Boolean(osm)]); // eslint-disable-line react-hooks/exhaustive-deps
  const meAt = useMemo(() => {
    if (!me || !osm) return null;
    const b = toLocalBox(osm.bounds, { minlat: me.lat, maxlat: me.lat, minlon: me.lon, maxlon: me.lon });
    return { x: b.minX, y: b.minY };
  }, [me, osm]);
  const meToLots = useMemo(() => {
    if (!meAt || !osm?.parking?.length) return null;
    const at = meAt;
    let d = Infinity;
    for (const l of osm.parking) if (l.outer?.length > 2) d = Math.min(d, insidePoly(at, l.outer) ? 0 : pointToPolygon(at, l.outer).d);
    return d;
  }, [meAt, osm]);
  const reallyNear = meToLots !== null && meToLots <= NEAR_M;
  const near = staff || atEntrance || reallyNear;
  const occ = useMemo(() => {
    if (!near) return null;
    if (!simOcc && !feedOcc.size) return null;
    const m = new Map(simOcc || []);
    for (const [k, v] of feedOcc) m.set(k, v);
    return m;
  }, [simOcc, feedOcc, near]);
  occRef.current = occ;
  const realLive = [...feedOcc.values()].filter((v) => !v.test && !v.demo).length; // real cameras only
  const estimatedCount = placeFeeds.filter((f) => f.estimated).length; // lots laid out from the map (grey spaces, check-ins only)
  const feedByLot = useMemo(() => new Map(placeFeeds.map((f) => [f.lotId, f])), [placeFeeds]);
  // Inside a live lot: its own 3D guide (by feed id, so it follows new readings).
  const [insideId, setInsideId] = useState(null);
  const insideFeed = placeFeeds.find((f) => f.id === insideId) || null;
  // A feed just saved: show its lot on the map, space by space.
  useEffect(() => {
    const f = feeds.find((x) => x.id === showInside?.id);
    const lot = f && osm?.parking.find((p) => p.id === f.lotId);
    if (lot) { engine.current?.flyToLot(lot); setPicked(lot); }
  }, [showInside?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  // Drivers' check-ins ("I parked here") for this place's lots, from the
  // SmartPark server, every 30 s while the map is open. None without the server.
  const [checkins, setCheckins] = useState({});
  const feedIdsKey = placeFeeds.map((f) => f.id).sort().join(",");
  const refreshCheckins = useCallback(async () => {
    if (!feedIdsKey) return;
    const r = await fetchCheckins(feedIdsKey.split(","));
    if (r) setCheckins(r);
  }, [feedIdsKey]);
  useEffect(() => {
    if (!osm || staff || !feedIdsKey) return undefined;
    refreshCheckins();
    const id = setInterval(() => { if (document.visibilityState === "visible") refreshCheckins(); }, 30000);
    return () => clearInterval(id);
  }, [Boolean(osm), staff, feedIdsKey, refreshCheckins]); // eslint-disable-line react-hooks/exhaustive-deps
  // Camera lots' readings, every 3 s while the map is open and the page is visible.
  const cameraIdsKey = allFeeds.filter((f) => f.cameraLot && ofPlace(f)).map((f) => f.id).sort().join(",");
  useEffect(() => {
    if (!osm || !cameraIdsKey) return undefined;
    let gone = false;
    const get = async () => {
      if (document.visibilityState !== "visible") return;
      const r = await fetchReadings(cameraIdsKey.split(","));
      if (!gone && r?.readings) setRemoteReadings((prev) => {
        const next = { ...prev };
        for (const [id, v] of Object.entries(r.readings)) if (!prev[id] || prev[id].at !== v.at) next[id] = v;
        return next;
      });
    };
    get();
    const id = setInterval(get, 3000);
    return () => { gone = true; clearInterval(id); };
  }, [Boolean(osm), cameraIdsKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // Live lots on the campus map, space by space (the camera's lot map placed
  // in the lot's outline; staff can turn, flip, move and resize it).
  const plans = useRef(new Map());
  const liveLots = useMemo(() => {
    if (!osm) return [];
    const out = [];
    for (const f of placeFeeds) {
      const lot = osm.parking.find((p) => p.id === f.lotId);
      const hand = f.handBuilt && handMetresPerUnit(f.calibration);
      if ((!lot && !hand) || !f.calibration || !f.reading?.spaces?.length) continue;
      let plan = plans.current.get(f.id);
      if (!plan || plan.cal !== f.calibration) { plan = { cal: f.calibration, lot: deriveLot(normalizeCalibration(f.calibration)) }; plans.current.set(f.id, plan); }
      const stalls = plan.lot.stalls;
      if (!stalls.length) continue;
      const L = plan.lot;
      const fill = f.aerial ? (L.rectified ? { w: L.width, h: L.height } : { w: 100 * (normalizeCalibration(f.calibration).aspect || 1.5), h: 100 }) : null;
      // Fetched online: placed by its real corners on the map.
      const geoBox = f.geo ? toLocalBox(osm.bounds, f.geo) : null;
      // Built by hand: at its real size where it fits the map (found once, then saved with the lot).
      // (Lots saved before this: found here. auto null: it did not fit, so stretched over its lot.)
      if (hand && f.auto === undefined && !plan.found) { const r = autoPlaceHand(L, hand, osm.parking, osm.buildings); plan.found = { r: r && r.fit >= 0.5 ? r : null }; }
      const handPl = hand && (f.auto ? autoToPlacement(f.auto, osm.bounds, f.placement || {}) : plan.found?.r && autoToPlacement(placementToAuto(plan.found.r.placement, osm.bounds), osm.bounds, f.placement || {}));
      // Lined up by staff from two corners on the map (an aerial photo's lot): saved as lat/lon.
      const cornerPl = !hand && f.auto ? autoToPlacement(f.auto, osm.bounds, f.placement || {}) : null;
      if (!lot && !handPl && !cornerPl) continue;
      const pl = handPl || cornerPl || (geoBox && fill
        ? { pcx: fill.w / 2, pcy: fill.h / 2, cx: (geoBox.minX + geoBox.maxX) / 2 + (f.placement?.dx || 0), cy: (geoBox.minY + geoBox.maxY) / 2 + (f.placement?.dy || 0), angle: 0, flip: false,
          sx: (geoBox.maxX - geoBox.minX) / fill.w, sy: (geoBox.maxY - geoBox.minY) / fill.h, scale: Math.sqrt(((geoBox.maxX - geoBox.minX) / fill.w) * ((geoBox.maxY - geoBox.minY) / fill.h)) }
        // A photo lot without a camera (often a tilted crop): the outline drawn round
        // the lot in the photo (else its spaces) fitted inside the map lot, then lined up by staff.
        : isPhotoLot(f) ? fitInsidePlacement(photoOutline(f, stalls), lot.outer, f.placement || {})
        : placementFor(stalls, lot.outer, f.placement || {}, { fill }));
      const stale = feedOcc.get(f.lotId)?.stale || !near; // far away: the spaces, no live status
      // Check-ins fill in the spaces no camera sees (a demo's made-up cars give way to them);
      // this phone's own parked space counts at once, before the server answers.
      const own = parked?.feedId === f.id && parked.spaceId ? { [parked.spaceId]: { at: parked.at } } : null;
      const statuses = withCheckins(feedStatuses(f), { ...(checkins[f.id] || {}), ...own }, { overrideAll: Boolean(f.demo) });
      out.push({
        lotId: f.lotId, feedId: f.id, feed: f, plan: plan.lot, placement: pl, statuses: stale ? new Map() : statuses,
        spaces: stalls.map((st) => ({
          id: st.id, label: st.label, kind: st.kind,
          poly: st.poly.map((p) => toCampus(p, pl)), front: toCampus(st.front, pl), back: toCampus(st.back, pl),
          status: stale ? "unknown" : statuses.get(st.id)?.status || "unknown",
        })),
      });
    }
    return out;
  }, [osm, placeFeeds, feedOcc, near, checkins, parked?.feedId, parked?.spaceId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Beliefs per space (src/lib/hybrid): camera readings and check-ins fade
  // with time, so a space counts as free for a trip only if it is very likely
  // still free when the driver gets there.
  const fusion = useRef(null);
  if (!fusion.current) fusion.current = createLiveFusion({ minArriveFree: 0.98 });
  const beliefs = useMemo(() => {
    const now = Date.now();
    for (const ll of liveLots) if (ll.feed?.reading?.at) fusion.current.update(ll.feedId, ll.spaces, { reading: ll.feed.reading, checkins: checkins[ll.feedId], now });
    return { at: now };
  }, [liveLots, checkins]);
  // Soft holds: spaces other SmartPark drivers are on their way to (not reservations).
  const [holds, setHolds] = useState({});
  const [holdNote, setHoldNote] = useState(null);
  const holdFeeds = liveLots.map((l) => l.feedId).join(",");
  useEffect(() => {
    if (!trip || !holdFeeds) return undefined;
    let gone = false;
    const get = async () => { const h = await fetchHolds(holdFeeds.split(",")); if (!gone && h) setHolds(h); };
    get();
    const id = setInterval(get, 15000);
    return () => { gone = true; clearInterval(id); };
  }, [Boolean(trip), holdFeeds]); // eslint-disable-line react-hooks/exhaustive-deps
  const heldOthers = useMemo(() => heldByOthers(holds), [holds]);

  // Staff: a lot's entrances, added by tapping the map where cars drive in.
  const [gateFor, setGateFor] = useState(null); // feed id while placing one
  const gatesOfFeed = (f) => { const c = normalizeCalibration(f?.calibration); return c.entrances.length ? c.entrances : c.entrance ? [c.entrance] : []; };
  const setGates = (feed, list) => {
    const cal = feed.calibration, frame = cal.handBuilt?.frame;
    const r1 = (v) => Math.round(v * 10) / 10;
    const shaped = cal.handBuilt?.inShape; // built inside the lot's shape: its entrance in map metres
    const first = shaped && list[0] ? shapePlanToMetres(list[0], cal.handBuilt) : null;
    const handBuilt = shaped ? { ...cal.handBuilt, inShape: { ...shaped, entrance: first ? { x: r1(first.x), y: r1(first.y) } : null } }
      : cal.handBuilt && frame ? { ...cal.handBuilt, entrances: list.map((q) => { const m = planToMetres(q, frame); return { x: r1(m.x), y: r1(m.y) }; }) } : cal.handBuilt;
    onUpdateFeed?.(feed, { calibration: { ...cal, entrances: list, entrance: list[0] || cal.entrance, handBuilt } });
  };
  const gateRef = useRef(null);
  gateRef.current = (pt) => {
    const ll = liveLots.find((l) => l.feedId === gateFor);
    setGateFor(null);
    if (!ll) return;
    const q = ll.plan.toCamera(fromCampus(pt, ll.placement));
    if (!Number.isFinite(q?.x) || !Number.isFinite(q?.y)) return;
    const list = [...gatesOfFeed(ll.feed), { x: Math.round(q.x * 100) / 100, y: Math.round(q.y * 100) / 100 }];
    setGates(ll.feed, list);
    setGateDone(`Entrance ${list.length} added to ${ll.feed.lotName || "the lot"} ✓ Drivers are guided from it.`);
  };
  // Staff: an aerial photo's lot lined up by tapping where its top-left, then top-right, corner is.
  const [cornersFor, setCornersFor] = useState(null); // { feedId, a }
  const [overviewOpen, setOverviewOpen] = useState(false); // staff: every lot at a glance
  const cornerRef = useRef(null);
  cornerRef.current = (pt) => {
    if (!cornersFor) return;
    if (!cornersFor.a) { setCornersFor({ ...cornersFor, a: pt }); return; }
    const ll = liveLots.find((l) => l.feedId === cornersFor.feedId);
    setCornersFor(null);
    if (!ll || !osm) return;
    const pl = placementFromCorners(cornersFor.a, pt, ll.plan.width, ll.plan.height);
    if (!pl) { setGateDone("The two corners were too close together. Try again."); return; }
    onUpdateFeed?.(ll.feed, { auto: placementToAuto(pl, osm.bounds), placement: {} });
    setGateDone(`${ll.feed.lotName || "The lot"} lined up from its corners ✓ Fine-tune with the buttons if needed.`);
  };
  const startCorners = (f) => {
    setPicked(null); setGateFor(null); setCornersFor({ feedId: f.id, a: null });
    const lot = osm?.parking.find((p) => p.id === f.lotId);
    if (lot) engine.current?.flyToLot(lot);
  };
  // Staff: fix the spaces of a lot saved from an aerial photo (the photo is kept on the device that added it).
  const [photoEdit, setPhotoEdit] = useState(null); // { feed, blob, cal, fresh, geo }
  // Photo lots whose picture is not stored on this device (uploaded elsewhere).
  const [missingPhotos, setMissingPhotos] = useState(() => new Set());
  const setPhotoMissing = useCallback((id, missing) => setMissingPhotos((prev) => {
    if (prev.has(id) === missing) return prev;
    const next = new Set(prev);
    if (missing) next.add(id); else next.delete(id);
    return next;
  }), []);
  // A new photo for the lot: its spaces are found again, then it is lined up on the map again.
  const newPhoto = (f) => { setPicked(null); setPhotoEdit({ feed: f, blob: null, cal: null, fresh: true }); };
  const editPhoto = async (f) => {
    const blob = await feedPictures.load(f.id).catch(() => null);
    if (!blob) { setGateDone("The aerial picture of this lot is on the device it was added from. Edit its spaces there, or press Use a new photo."); return; }
    setPicked(null);
    setPhotoEdit({ feed: f, blob, cal: f.calibration });
  };
  const savePhotoEdit = async () => {
    const { feed: f, cal, fresh, blob, geo } = photoEdit;
    setPhotoEdit(null);
    if (fresh) {
      if (blob) await feedPictures.save(f.id, blob);
      onUpdateFeed?.(f, { calibration: { ...cal, handBuilt: f.calibration?.handBuilt }, geo: geo || null, placement: {}, auto: null, aligning: !geo });
      setGateDone(`${f.lotName || "The lot"}: new photo, ${cal.stalls.length} spaces ✓ Line it up on the map, then press Done.`);
      return;
    }
    onUpdateFeed?.(f, { calibration: { ...f.calibration, stalls: cal.stalls } });
    setGateDone(`${f.lotName || "The lot"}: ${cal.stalls.length} spaces saved ✓`);
  };
  const cornerProps = (f) => (f?.aerial && !f.estimated && onUpdateFeed ? { onCorners: () => startCorners(f), ...(isPhotoLot(f) ? { onEditPhoto: editPhoto, onNewPhoto: newPhoto, onAlign: (on) => onUpdateFeed(f, { aligning: on }), photoMissing: missingPhotos.has(f.id) } : {}) } : {});
  const groundFor = () => (gateFor ? (pt) => gateRef.current?.(pt) : cornersFor ? (pt) => cornerRef.current?.(pt) : null);
  useEffect(() => { if (engine.current) engine.current.onGround = groundFor(); }, [gateFor, cornersFor]); // eslint-disable-line react-hooks/exhaustive-deps
  const [gateDone, setGateDone] = useState("");
  // Any entrance can go (not the only one): removing the main one makes the next the main one.
  const removeGate = (f, i) => {
    const g = gatesOfFeed(f);
    if (g.length < 2 || !g[i]) return;
    setGates(f, g.filter((_, j) => j !== i));
    setGateDone(`Entrance ${i + 1} removed from ${f.lotName || "the lot"} ✓${i === 0 ? " The next one is now the main entrance." : ""}`);
  };
  useEffect(() => { if (!gateDone) return undefined; const t = setTimeout(() => setGateDone(""), 4000); return () => clearTimeout(t); }, [gateDone]);
  // Staff: the lots built by hand here, each with "Add entrance" (on a building's card, the staff list).
  const gateLots = staff && onUpdateFeed ? placeFeeds.filter((f) => f.handBuilt && !f.estimated && (!f.shared || canEdit(f.id))) : [];
  const startGate = (f) => {
    setPicked(null); setGateFor(f.id);
    const lot = osm?.parking.find((p) => p.id === f.lotId);
    if (lot) engine.current?.flyToLot(lot);
  };
  const gateButtons = (cls = "") => gateLots.map((f) => (
    <div key={f.id}>
      <button type="button" onClick={() => startGate(f)}
        className={`flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 py-2.5 text-sm font-semibold text-amber-950 hover:bg-amber-300 ${cls}`}>
        <Plus className="h-4 w-4" /> Add entrance to {f.lotName || "this lot"} ({gatesOfFeed(f).length} now)
      </button>
      <GateList count={gatesOfFeed(f).length} onRemove={(i) => removeGate(f, i)} />
    </div>
  ));
  const gateProps = (f) => (f?.handBuilt && onUpdateFeed ? {
    gates: gatesOfFeed(f).length, placingGate: gateFor === f.id,
    onGate: (on) => setGateFor(on ? f.id : null),
    onGateRemove: (i) => removeGate(f, i),
  } : {});

  // Inside a lot: the real buildings around it (from the map) in its guide.
  // Kept the same while they are the same (new demo readings every few seconds
  // must not rebuild the guide: that made the car jump and the screen stutter).
  const lastInside = useRef({ key: "", value: null });
  const insideBuildings = useMemo(() => {
    const ll = insideFeed && liveLots.find((l) => l.feedId === insideFeed.id);
    const value = ll ? buildingsAround(osm?.buildings, ll.spaces, ll.placement) : null;
    const key = JSON.stringify(value);
    if (key === lastInside.current.key) return lastInside.current.value;
    lastInside.current = { key, value };
    return value;
  }, [insideFeed?.id, liveLots, osm]); // eslint-disable-line react-hooks/exhaustive-deps

  // The trip down to one space: the free space closest to the building
  // among every lot with live spaces the driver may use (not just the
  // closest lot), and the walk from it. A lot the driver picked by hand:
  // its own closest free space.
  const shownTrip = useMemo(() => {
    if (!trip?.chosen) return trip ? { ...trip, target: null } : trip;
    if (!near) return { ...trip, target: null, far: true };
    const optionOf = (id) => trip.options.find((o) => o.lot.id === id);
    const usable = (o) => o && o.allowed !== false;
    let best = null, guess = null, maybe = null; // guess: closest space with no live reading; maybe: free at the last reading, but not sure to stay free
    // Rough time to the space: straight-line distance at ~20 km/h, plus parking.
    const etaTo = (c) => (meAt ? Math.hypot(c.x - meAt.x, c.y - meAt.y) * 1.4 / 5.5 + 20 : 90);
    const centreOf = (sp) => sp.poly.reduce((a, p) => ({ x: a.x + p.x / sp.poly.length, y: a.y + p.y / sp.poly.length }), { x: 0, y: 0 });
    // On the way to a space ("Take me there"): it stays the space while it is free.
    if (trip.locked) {
      const ll = liveLots.find((l) => l.feedId === trip.locked.feedId);
      const sp = ll?.spaces.find((x) => x.id === trip.locked.spaceId && x.status === "free");
      if (sp) {
        const c = centreOf(sp), ids = [ll.lotId, ...(ll.feed?.lotIds || [])];
        const option = ids.map(optionOf).find((o) => o && pointToPolygon(c, o.lot.outer).d < 3) || optionOf(ll.lotId) || trip.chosen;
        best = { sp, c, ...pointToPolygon(c, trip.building.outer), ll, option };
      }
    }
    for (const ll of best ? [] : liveLots) {
      const ids = [ll.lotId, ...(ll.feed?.lotIds || [])];
      if (trip.manual ? !ids.includes(trip.chosen.lot.id) : !ids.some((id) => usable(optionOf(id)))) continue;
      for (const sp of ll.spaces) {
        if ((sp.status !== "free" && sp.status !== "unknown") || sp.kind === "accessible" || sp.kind === "reserved") continue;
        if (heldOthers.has(`${ll.feedId}|${sp.id}`)) continue; // another SmartPark driver is on the way
        const c = centreOf(sp);
        // the map lot the space is in (a lot plan can cover several)
        const inLot = ids.map(optionOf).find((o) => o && pointToPolygon(c, o.lot.outer).d < 3) || optionOf(ll.lotId) || null;
        if (trip.manual ? inLot?.lot.id !== trip.chosen.lot.id && ids.length > 1 : !usable(inLot)) continue;
        const g = pointToPolygon(c, trip.building.outer);
        const cand = { sp, c, ...g, ll, option: inLot || trip.chosen };
        if (sp.status === "free") {
          // Demo lots and lots with no timed reading: the reading as it is.
          const sure = ll.feed?.demo || !ll.feed?.reading?.at || fusion.current.goodEnough(ll.feedId, sp.id, etaTo(c));
          if (sure) { if (!best || g.d < best.d) best = cand; }
          else if (!maybe || g.d < maybe.d) maybe = cand;
        } else if (!guess || g.d < guess.d) guess = cand;
      }
    }
    // No camera reading right now: still take the driver to the closest space.
    // Free at the last look but not sure to stay free: still a space, said honestly.
    const unsure = !best && Boolean(maybe);
    if (unsure) best = maybe;
    const unconfirmed = !best && Boolean(guess);
    if (unconfirmed) best = guess;
    if (!best) {
      const live = liveLots.some((l) => [l.lotId, ...(l.feed?.lotIds || [])].includes(trip.chosen.lot.id));
      return { ...trip, target: null, full: live };
    }
    const walkMeters = Math.round(best.d * 1.3);
    const chosen = { ...best.option, from: best.c, to: best.at, distance: Math.round(best.d), walkMeters, walkMinutes: Math.max(1, Math.round(walkMeters / 1.3 / 60)), space: best.sp.label };
    return { ...trip, chosen, options: trip.options.map((o) => (o.lot.id === chosen.lot.id ? chosen : o)), target: { spaceId: best.sp.id, label: best.sp.label, feedId: best.ll.feedId, lotId: best.ll.lotId, unconfirmed, unsure,
      arrive: unsure ? fusion.current.arriveChance(best.ll.feedId, best.sp.id, etaTo(best.c)) : null, eta: Math.round(etaTo(best.c)),
      row: String(best.sp.label || "").replace(/\d+/g, ""), rowFree: unsure ? best.ll.spaces.filter((x) => x.status === "free" && String(x.label || "").replace(/\d+/g, "") === String(best.sp.label || "").replace(/\d+/g, "")).length : 0 } };
  }, [trip, liveLots, near, beliefs, heldOthers, meAt]);
  // "Take me there": into the guide screen of that space's lot, routed to it.
  const [insideTrip, setInsideTrip] = useState(null);
  // "Did you park here?" { cands: [{ lot, space, d }], i (the guess shown), picking (tap the map), accuracy, fallback (save without a space) }
  const [confirmPark, setConfirmPark] = useState(null);
  const takeMeThere = () => {
    const t = shownTrip?.target;
    if (!t) return false;
    // A lot with several ways in: the route starts at the one nearest the driver (GPS).
    const ll = liveLots.find((l) => l.feedId === t.feedId);
    const gates = ll?.plan.entrances || [];
    let startAt = 0;
    if (reallyNear && meAt && gates.length > 1) {
      const d = gates.map((e) => { const c = toCampus(e, ll.placement); return Math.hypot(c.x - meAt.x, c.y - meAt.y); });
      startAt = d.indexOf(Math.min(...d));
    }
    setInsideTrip({ targetId: t.spaceId, label: t.label, test: !reallyNear, startAt, unconfirmed: Boolean(t.unconfirmed || t.unsure) });
    // Tell other SmartPark drivers this space is taken by someone on the way (a soft hold, not a reservation).
    setHoldNote(null);
    if (!ll?.feed?.demo) holdSpace(t.feedId, t.spaceId, (t.eta || 90) + 120).then((r) => {
      if (r?.taken) { setHolds((h) => ({ ...h, [t.feedId]: { ...(h[t.feedId] || {}), [t.spaceId]: { until: r.until || Date.now() + 300000, mine: false } } })); setHoldNote(`Another SmartPark driver is already heading to space ${t.label}. Go back to get another space.`); }
      else if (r?.ok) setHoldNote(`Space ${t.label} is held for you among SmartPark drivers for ${Math.round(((t.eta || 90) + 120) / 60)} min. This is not a reservation: drivers without SmartPark can still take it.`);
    });
    setTrip((x) => (x ? { ...x, locked: { spaceId: t.spaceId, feedId: t.feedId }, fly: false } : x));
    setInsideId(t.feedId);
    return true;
  };
  // Far from the lot (or testing): the car is put at the lot's entrance, then
  // guided to the closest free space.
  const [pendingTake, setPendingTake] = useState(false);
  const [noGuide, setNoGuide] = useState(null);
  useEffect(() => {
    if (!pendingTake || !near || !shownTrip) return;
    setPendingTake(false);
    if (shownTrip.target) takeMeThere();
  }, [pendingTake, near, shownTrip]); // eslint-disable-line react-hooks/exhaustive-deps
  const planned = (lot) => Boolean(lot) && liveLots.some((l) => [l.lotId, ...(l.feed?.lotIds || [])].includes(lot.id));

  // "Park here" (pressed before leaving home). Already in range: straight to a
  // free space. Not yet: SmartPark waits, notifies the phone the moment the
  // driver is in range and opens the guide to a space. Kept on this phone, so
  // reopening SmartPark keeps waiting.
  const ARMED_KEY = "smartpark.parkHere";
  const [armed, setArmedState] = useState(() => { try { return JSON.parse(localStorage.getItem(ARMED_KEY) || "null"); } catch { return null; } });
  const setArmed = (v) => { setArmedState(v); try { if (v) localStorage.setItem(ARMED_KEY, JSON.stringify(v)); else localStorage.removeItem(ARMED_KEY); } catch { /* blocked */ } };
  // Reopened while waiting: the same trip again.
  useEffect(() => {
    if (!armed || trip || !osm || armed.place !== key) return;
    const b = buildingsList.find((x) => x.name === armed.name);
    if (b) goTo(b);
  }, [armed, osm, key, Boolean(trip)]); // eslint-disable-line react-hooks/exhaustive-deps
  const startParkHere = async () => {
    if (shownTrip?.target) { takeMeThere(); return; } // in range: straight there
    if (typeof Notification !== "undefined" && Notification.permission === "default") { try { await Notification.requestPermission(); } catch { /* old browsers */ } }
    setArmed({ place: key, name: trip?.building?.name || "", lot: lotTitle(trip?.chosen?.lot), at: Date.now() });
  };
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
  // In range while waiting (or the test "I'm here"): notify, then into the guide.
  useEffect(() => {
    if (!armed || !(reallyNear || atEntrance) || !trip) return;
    const t = shownTrip?.target;
    if (!t) {
      // The lot's map may still be loading: give it a moment before saying so.
      const id = setTimeout(() => {
        setArmed(null);
        setNoGuide(shownTrip?.full ? `${armed.lot || "The lot"} is full right now.` : `${armed.lot || "This lot"} has no space map yet, so SmartPark can't guide you to a space.`);
      }, 6000);
      return () => clearTimeout(id);
    }
    setArmed(null);
    if (!takeMeThere()) return undefined;
    notifyArrived(t.unconfirmed ? `Tap to open: directions to space ${t.label}.` : `Tap to open: space ${t.label} is free.`);
    return undefined;
  }, [armed, reallyNear, atEntrance, Boolean(trip), shownTrip?.target?.spaceId, shownTrip?.full]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { engine.current?.setTrip(shownTrip, { fly: shownTrip?.fly !== false }); }, [trip]); // eslint-disable-line react-hooks/exhaustive-deps
  const lastTarget = useRef("");
  useEffect(() => {
    // "Did you park here?": the lots of the guesses, the current guess pulsing.
    const guess = confirmPark && !confirmPark.picking ? confirmPark.cands[confirmPark.i] : null;
    const askLots = confirmPark ? [...new Map(confirmPark.cands.map((c) => [c.lot.feedId, liveLots.find((l) => l.feedId === c.lot.feedId) || c.lot])).values()] : [];
    engine.current?.setLiveLots(askLots, { target: guess ? { spaceId: guess.space.id, label: `Here? ${guess.space.label}`, pulse: true } : null });
    // Readings change: redraw the walk from the (possibly new) space, without flying.
    const key = `${shownTrip?.target?.spaceId || ""}`;
    if (shownTrip && key !== lastTarget.current) { lastTarget.current = key; engine.current?.setTrip({ ...shownTrip, fly: false }, { fly: false }); }
  }, [liveLots, shownTrip, confirmPark]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { engine.current?.setOccupancy(occ, { staff, feeds: feedByLot }); }, [occ, staff, feedByLot]);
  const occTotals = useMemo(() => {
    if (!occ) return null;
    let free = 0, total = 0, estimated = 0;
    let live = 0;
    for (const o of occ.values()) { if (o.stale) continue; free += o.free; total += o.total; if (o.estimated) estimated += 1; if (o.live) live += 1; }
    return { free, total, estimated, lots: occ.size, live };
  }, [occ]);
  const buildingsList = useMemo(() => (osm ? destinations(osm) : []), [osm]);
  const suggestions = useMemo(() => searchDestinations(buildingsList, goText), [buildingsList, goText]);
  // First destination ever: ask once whether they have a permit (saved).
  // "No": permit lots and permit hints are left out from then on.
  const [askPermit, setAskPermit] = useState(null); // the building waiting for the answer
  const answerPermit = (yes) => {
    const b = askPermit;
    setAskPermit(null);
    setPermit(yes);
    setPermitAsked(yes ? "yes" : "no");
    savePref("smartpark.permitAsked", yes ? "yes" : "no");
    if (b) goTo(b, { permitNow: yes, hint: yes });
  };
  const goTo = (building, { permitNow = permit, hint = permitAsked !== "no" } = {}) => {
    if (!permitAsked && !askPermit) { setAskPermit(building); setPicked(null); setGoOpen(false); setGoText(building.name); return; }
    const options = rankParking(osm, building, permitNow, occRef.current, filters, hint);
    setTrip({ building, options, chosen: firstChoice(options) });
    setGoText(building.name);
    setGoOpen(false);
    setPicked(null);
  };
  useEffect(() => { engine.current?.setTheme(theme); }, [theme]);
  useEffect(() => { engine.current?.setFlat(flat); savePref("smartpark.map3d", flat ? "0" : "1"); }, [flat]);

  const keep = (data) => { visitOsm = data; setOsm(data); setPicked(null); };

  // Suggestions as you type (after a short pause, newest answer wins).
  useEffect(() => {
    if (!typed.current) return undefined;
    const q = query.trim();
    if (q.length < 2) { setPlaces([]); return undefined; }
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      setPlacesBusy(true);
      try {
        const near = osm?.bounds ? { lat: (osm.bounds.minlat + osm.bounds.maxlat) / 2, lon: (osm.bounds.minlon + osm.bounds.maxlon) / 2 } : null;
        const found = await searchPlaces(q, { signal: ctl.signal, near, state: searchState, country: searchCountry });
        setPlaces(found); placesFor.current = `${q}|${whereKey}`; setActive(0); setPlacesOpen(true); setError("");
      } catch (err) {
        if (err?.name !== "AbortError") setError(navigator.onLine === false ? "You are offline." : "Place search is not reachable right now. Try again in a moment.");
      }
      setPlacesBusy(false);
    }, 280);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [query, whereKey]);
  useEffect(() => { savePref("smartpark.country", countryCode); savePref("smartpark.state", countryCode === "US" ? stateCode : ""); }, [countryCode, stateCode]);
  // The country's area for the search (looked up once per country).
  useEffect(() => {
    if (!country) return undefined;
    const ctl = new AbortController();
    countryArea(country, { signal: ctl.signal }).then((a) => { if (a) setArea({ code: country.code, area: a }); }).catch(() => {});
    return () => ctl.abort();
  }, [countryCode]); // eslint-disable-line react-hooks/exhaustive-deps

  const load = async (place) => {
    setPlacesOpen(false); setError("");
    typed.current = false;
    setQuery(place.name);
    // Too big to show whole (e.g. a university whose outline takes in its
    // airport and farms): its main piece, centred on the place itself.
    let area = place.bounds;
    if (limitBounds(area).limited && place.osm) {
      setBusy(`Finding ${place.name}…`);
      const outline = await fetchOutline(place.osm).catch(() => null);
      area = (outline && mainOutlineBounds(outline, area)) || area;
    }
    const { bounds, limited } = limitBounds(area, place.centre);
    setBusy(`Downloading ${place.name}…`);
    try {
      const data = await fetchArea(bounds, { onStatus: setBusy, outlineOf: place.osm });
      if (!data.buildings.length && !data.parking.length && !data.roads.length) throw new Error("OpenStreetMap has no buildings or roads mapped here yet.");
      // The area that can be explored by dragging: the whole place if it is
      // big, else about 8 km around it (a bridge, a stadium and what is
      // around them); more of it loads as the view moves.
      setCurrent(place.nearMe ? null : place);
      if (!place.nearMe) setMyPlaces((l) => addRecent(l, place));
      fillRegion(place.countryCode, place.state);
      keep({ ...data, name: place.name, detail: place.detail, limited, full: limited ? clampBox(place.bounds, MAX_EXPLORE_M, place.centre) : around(bounds, AROUND_M) });
    } catch (err) {
      setError(err?.message && !/fetch/i.test(err.message) ? err.message : "The map servers are busy right now. Try again in a minute.");
    }
    setBusy("");
  };
  const search = async (e) => {
    e?.preventDefault();
    const q = query.trim();
    // Suggestions still for an earlier, shorter text (Enter pressed before
    // they caught up): search the whole text now instead.
    if (placesFor.current !== `${q}|${whereKey}` && q.length >= 2) {
      setPlacesBusy(true);
      try {
        const found = await searchPlaces(q, { state: searchState, country: searchCountry });
        placesFor.current = `${q}|${whereKey}`;
        setPlaces(found);
        if (found[0]) load(found[0]); else setError(`Nothing found for "${q}".`);
      } catch {
        setError("Place search is not reachable right now. Try again in a moment.");
      }
      setPlacesBusy(false);
      return;
    }
    if (places[active]) load(places[active]);
  };
  // Explore opens at its default place (Orchard Ridge) the first time.
  useEffect(() => {
    if (!explore || exploreSeeded) return;
    exploreSeeded = true;
    if (osm?.name !== worldConfig.defaultPlace.name) load(worldConfig.defaultPlace);
  }, [explore]); // eslint-disable-line react-hooks/exhaustive-deps
  // An Overpass JSON file (e.g. exported from overpass-turbo.eu).
  const openFile = async (file, name = null) => {
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const pts = (data.elements || []).flatMap((el) => el.geometry || (el.lat ? [el] : []) || []).filter((g) => g && Number.isFinite(g.lat));
      if (!pts.length) throw new Error("No map data in this file");
      const bounds = { minlat: Math.min(...pts.map((g) => g.lat)), maxlat: Math.max(...pts.map((g) => g.lat)), minlon: Math.min(...pts.map((g) => g.lon)), maxlon: Math.max(...pts.map((g) => g.lon)) };
      keep({ ...parseOsm(data, bounds, { outline: data.outline }), bounds, name: name || file.name.replace(/\.json$/i, ""), fetchedAt: new Date().toISOString() });
    } catch (err) { setError(err.message || "Could not read the file"); }
  };

  const summary = useMemo(() => (osm ? parkingSummary(osm) : null), [osm]);
  const counts = useMemo(() => (osm ? buildingCounts(osm) : null), [osm]);
  const lots = useMemo(() => (osm ? osm.parking.filter((p) => !p.space).sort((a, b) => ((a.inComplex === false) - (b.inComplex === false)) || (!a.name - !b.name) || (a.name || "").localeCompare(b.name || "", undefined, { numeric: true }) || (b.capacity || 0) - (a.capacity || 0)) : []), [osm]);

  // ---- Where I parked ----
  const lotCentre = (lot) => {
    const c = lot.outer.reduce((a, q) => ({ x: a.x + q.x / lot.outer.length, y: a.y + q.y / lot.outer.length }), { x: 0, y: 0 });
    return toLatLon(osm.bounds, c.x, c.y);
  };
  // Apple devices open Apple Maps; everything else Google Maps.
  const walkApple = typeof navigator !== "undefined" && /iPhone|iPad|Macintosh/.test(navigator.userAgent) && "ontouchend" in document;
  // Driving directions to a lot in the phone's maps app ("Take me here").
  // Which maps app directions open in: asked the first time, then remembered.
  const [mapsApp, setMapsApp] = useState(() => pref("smartpark.mapsApp"));
  const [askMaps, setAskMaps] = useState(null); // { at, mode } waiting for the choice
  const dirUrl = (at, mode, app = mapsApp) => directionsUrl(at, { app: app || (walkApple ? "apple" : "google"), mode, appleDevice: walkApple });
  // Props for a real link (a tap on a link is what opens the maps app on a
  // phone); without a saved choice it asks first.
  const dirLink = (at, mode) => ({
    href: dirUrl(at, mode), target: "_blank", rel: "noreferrer",
    onClick: (e) => { if (!mapsApp) { e.preventDefault(); setAskMaps({ at, mode }); } },
  });
  const lotTitle = (lot) => lot?.name || (/multi/.test(lot?.kind || "") ? "Parking structure" : "Parking lot");
  const parkInLot = (lot) => {
    const at = lotCentre(lot);
    setParked(parkHere({ lat: at.lat, lon: at.lon, place: osm?.name || "", placeKey: key, lotId: lot.id, lotName: lotTitle(lot), placeObj: current ? { name: current.name, detail: current.detail || "", bounds: current.bounds, centre: current.centre, osm: current.osm || null, countryCode: current.countryCode || "", state: current.state || "" } : null }));
  };
  const placeObjNow = () => (current ? { name: current.name, detail: current.detail || "", bounds: current.bounds, centre: current.centre, osm: current.osm || null, countryCode: current.countryCode || "", state: current.state || "" } : null);
  /** Ask which space: the space the driver was guided to (if any) first, then the spaces nearest the GPS fix. False if there is nothing to ask about. */
  const askWhichSpace = ({ at = null, accuracy = 5, guided = null, fallback = null } = {}) => {
    if (!osm || staff) return false;
    let cands = at ? parkingCandidates(at, liveLots, { accuracy }) : [];
    const gl = guided && liveLots.find((l) => l.feedId === guided.feedId);
    const gs = gl?.spaces.find((x) => x.id === guided.spaceId);
    if (gs) cands = [{ lot: gl, space: gs, d: 0 }, ...cands.filter((c) => !(c.lot.feedId === gl.feedId && c.space.id === gs.id))];
    if (!cands.length) return false;
    setCarOpen(false); setPicked(null);
    setConfirmPark({ cands, i: 0, picking: false, accuracy, fallback, guidedFirst: Boolean(gs) });
    return true;
  };
  const confirmYes = () => {
    const c = confirmPark?.cands[confirmPark.i];
    if (!c || !osm) return;
    const cen = polyCentre(c.space.poly), ll = toLatLon(osm.bounds, cen.x, cen.y);
    const lotObj = osm.parking.find((p) => p.id === c.lot.lotId);
    setParked(parkHere({ lat: ll.lat, lon: ll.lon, place: osm.name || "", placeKey: key, lotId: c.lot.lotId, lotName: lotObj?.name || c.lot.feed?.lotName || lotTitle(lotObj), feedId: c.lot.feedId, spaceId: c.space.id, spaceLabel: c.space.label, placeObj: placeObjNow() }));
    setConfirmPark(null);
    // Shared: every driver's map shows this space taken (when the server is there).
    checkIn(c.lot.feedId, c.space.id).then((r) => { if (r?.ok) refreshCheckins(); else if (r?.error) setError(`Saved on this phone only: ${r.error}`); });
  };
  const confirmNo = () => setConfirmPark((cf) => (cf.i + 1 < cf.cands.length ? { ...cf, i: cf.i + 1 } : { ...cf, picking: true }));
  const confirmSkip = () => { confirmPark?.fallback?.(); setConfirmPark(null); };
  // Fly to each guess, close enough to tell it from its neighbours.
  useEffect(() => {
    const c = confirmPark && !confirmPark.picking ? confirmPark.cands[confirmPark.i] : null;
    if (!c) return;
    const cen = polyCentre(c.space.poly);
    engine.current?.flyTo({ x: cen.x, z: cen.y }, 55);
  }, [confirmPark?.i, confirmPark?.picking, confirmPark?.cands]); // eslint-disable-line react-hooks/exhaustive-deps
  // "Pick it on the map": the next tap on a space answers.
  useEffect(() => {
    if (!engine.current || !confirmPark?.picking) return undefined;
    engine.current.onGround = (pt) => {
      const hit = spaceAt(pt, liveLots);
      if (hit) setConfirmPark((cf) => (cf ? { ...cf, cands: [hit, ...cf.cands.filter((c) => !(c.lot.feedId === hit.lot.feedId && c.space.id === hit.space.id))], i: 0, picking: false, guidedFirst: false, tapped: true } : cf));
    };
    return () => { if (engine.current) engine.current.onGround = groundFor(); };
  }, [confirmPark?.picking, liveLots]); // eslint-disable-line react-hooks/exhaustive-deps
  // Saved from the start screen: once the map around the spot (and its lots' spaces) is in, ask which space.
  const [pendingAsk, setPendingAsk] = useState(null);
  useEffect(() => {
    if (!pendingAsk || !osm) return undefined;
    const b = toLocalBox(osm.bounds, { minlat: pendingAsk.lat, maxlat: pendingAsk.lat, minlon: pendingAsk.lon, maxlon: pendingAsk.lon });
    if (askWhichSpace({ at: { x: b.minX, y: b.minY }, accuracy: pendingAsk.accuracy })) { setPendingAsk(null); return undefined; }
    // The lots' space maps can arrive a moment after the map: wait for them, then give up quietly.
    const id = setTimeout(() => setPendingAsk(null), Math.max(0, pendingAsk.until - Date.now()));
    return () => clearTimeout(id);
  }, [pendingAsk, osm, liveLots]); // eslint-disable-line react-hooks/exhaustive-deps
  // The phone's own guess (GPS speed): parked → ask which space; drove off → offer "I've left".
  const [leftAsk, setLeftAsk] = useState(false);
  const parkEventRef = useRef(null);
  parkEventRef.current = (e, origin) => {
    if (!origin) return;
    if (e.type === "parked" && !parked && !confirmPark) setPendingAsk({ lat: origin.lat + e.at.y / 110540, lon: origin.lon + e.at.x / (111320 * origin.k), accuracy: Math.max(5, e.acc || 10), until: Date.now() + 20000 });
    if (e.type === "left" && parked) setLeftAsk(true);
  };
  // "I've left": forget the car here and free its space for every driver.
  const leaveCar = () => {
    const had = parked?.spaceId;
    clearParked(); setParked(null);
    if (had) checkOut().then((ok) => { if (ok) refreshCheckins(); });
  };
  const [parkingGps, setParkingGps] = useState(false);
  const parkByGps = () => {
    if (!navigator.geolocation) { setError("This browser can't share your location."); return; }
    setParkingGps(true);
    navigator.geolocation.getCurrentPosition((pos) => {
      setParkingGps(false);
      const at = { lat: pos.coords.latitude, lon: pos.coords.longitude };
      // In a lot of the open map: remember which one.
      let lot = null, local = null;
      if (osm) {
        const b = toLocalBox(osm.bounds, { minlat: at.lat, maxlat: at.lat, minlon: at.lon, maxlon: at.lon });
        local = { x: b.minX, y: b.minY };
        lot = osm.parking.find((l) => !l.space && insidePoly(local, l.outer)) || null;
      }
      const saveLot = () => setParked(parkHere({ lat: at.lat, lon: at.lon, place: osm?.name || "", placeKey: osm ? key : "", lotId: lot?.id || "", lotName: lot ? lotTitle(lot) : "", ...(osm ? { placeObj: current ? { name: current.name, detail: current.detail || "", bounds: current.bounds, centre: current.centre, osm: current.osm || null, countryCode: current.countryCode || "", state: current.state || "" } : null } : {}) }));
      // A lot with a space map: show the likeliest space and ask (skipping saves the lot, as before).
      if (local && askWhichSpace({ at: local, accuracy: pos.coords.accuracy || 5, fallback: saveLot })) return;
      saveLot();
      // No map open (the start screen): the spot is saved; open the map around it and ask which space.
      if (!osm) {
        setPendingAsk({ ...at, accuracy: pos.coords.accuracy || 5, until: Date.now() + 20000 });
        const dLat = 0.0025, dLon = 0.0025 / Math.max(0.2, Math.cos((at.lat * Math.PI) / 180));
        load({ name: "Near you", detail: "", nearMe: true, centre: at, bounds: { minlat: at.lat - dLat, maxlat: at.lat + dLat, minlon: at.lon - dLon, maxlon: at.lon + dLon } });
      }
    }, (err) => { setParkingGps(false); setError(err?.code === 1 ? "Location access is off, so the spot can't be saved by GPS. Pick the lot on the map instead." : "Couldn't find your location. Try again outside, or pick the lot on the map."); }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  };
  const carPhoto = async (file) => {
    if (!file) return;
    try {
      const img = await createImageBitmap(file);
      const k = Math.min(1, 640 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      const next = updateParked({ photo: c.toDataURL("image/jpeg", 0.7) });
      if (next) setParked(next); else setError("The photo is too big to keep on this device.");
    } catch { setError("Couldn't read that photo."); }
  };
  const carHere = parked && osm && parked.placeKey === key;
  useEffect(() => {
    if (!engine.current) return;
    // While asking "did you park here?", the yellow space is the only marker (the rough GPS pin would cover it).
    if (!parked || !osm || confirmPark) { engine.current.setCar(null); return; }
    const b = toLocalBox(osm.bounds, { minlat: parked.lat, maxlat: parked.lat, minlon: parked.lon, maxlon: parked.lon });
    engine.current.setCar(Math.hypot(b.minX, b.minY) < 15000 ? { x: b.minX, y: b.minY } : null);
  }, [parked, osm, Boolean(confirmPark)]); // eslint-disable-line react-hooks/exhaustive-deps
  // "Find my car": the map flies to the car and shows its card (like a
  // tapped building). From another place (or the start screen) the car's
  // place opens first.
  const [carOpen, setCarOpen] = useState(false);
  const findingCar = useRef(false);
  const showCar = () => {
    if (!parked || !osm) return;
    const b = toLocalBox(osm.bounds, { minlat: parked.lat, maxlat: parked.lat, minlon: parked.lon, maxlon: parked.lon });
    engine.current?.flyTo({ x: b.minX, z: b.minY }, 160);
    setPicked(null);
    setCarOpen(true);
    if (useSheet) { setSheet("peek"); if (sheetRef.current) sheetRef.current.scrollTop = 0; }
  };
  const findCar = () => {
    if (!parked) return;
    if (carHere) { showCar(); return; }
    findingCar.current = true;
    if (parked.placeObj) { load(parked.placeObj); return; }
    // Saved by GPS with no place open: the map around the car.
    const dLat = 0.005, dLon = 0.005 / Math.max(0.2, Math.cos((parked.lat * Math.PI) / 180));
    load({ name: parked.place || "Your car", detail: "", nearMe: true, centre: { lat: parked.lat, lon: parked.lon }, bounds: { minlat: parked.lat - dLat, maxlat: parked.lat + dLat, minlon: parked.lon - dLon, maxlon: parked.lon + dLon } });
  };
  useEffect(() => { if (findingCar.current && osm && !busy) { findingCar.current = false; setTimeout(showCar, 1200); } }, [osm?.fetchedAt, busy]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (engine.current) engine.current.onPickCar = () => setCarOpen(true); });
  useEffect(() => { if (picked) setCarOpen(false); }, [picked]);
  useEffect(() => { if (picked && useSheet) { setSheet("peek"); if (sheetRef.current) sheetRef.current.scrollTop = 0; } }, [picked]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!parked) setCarOpen(false); }, [parked]);
  // ---- Your usual lot here ----
  const usual = useMemo(() => {
    const u = osm ? usualLot(key) : null;
    const lot = u && osm.parking.find((l) => l.id === u.lotId);
    return lot ? { lot, o: occ?.get(lot.id) || null } : null;
  }, [osm, key, occ, parked]); // eslint-disable-line react-hooks/exhaustive-deps
  const openLot = (lot) => { engine.current?.flyToLot(lot); setPicked(lot); if (useSheet) setSheet("peek"); };
  // ---- "Lot full" alert ----
  const lastFree = useRef({ id: "", free: null });
  useEffect(() => {
    const chosen = trip?.chosen?.lot;
    const o = chosen && occ?.get(chosen.id);
    if (!chosen || !o || o.stale) { lastFree.current = { id: chosen?.id || "", free: null }; return; }
    const was = lastFree.current.id === chosen.id ? lastFree.current.free : null;
    lastFree.current = { id: chosen.id, free: o.free };
    if (!(was > 0 && o.free === 0)) return;
    const alt = rankParking(osm, trip.building, permit, occ, filters).find((x) => x.lot.id !== chosen.id && x.allowed !== false && (occ.get(x.lot.id)?.free ?? 1) > 0) || null;
    setFullAlert({ lot: chosen, alt });
    if (alertsOn && typeof Notification !== "undefined" && Notification.permission === "granted" && document.hidden) {
      try {
        new Notification(`${lotTitle(chosen)} just filled up`, { body: alt ? `${lotTitle(alt.lot)}${occ.get(alt.lot.id) ? ` has ${occ.get(alt.lot.id).free} free` : " is the next closest"} · ${alt.walkMinutes} min walk` : "Open SmartPark to pick another lot.", tag: "smartpark-full" });
      } catch { /* notifications blocked */ }
    }
  }, [occ, trip?.chosen?.lot?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setFullAlert(null); }, [trip?.building?.id]);
  const toggleAlerts = async () => {
    if (alertsOn) { setAlertsOn(false); savePref("smartpark.alerts", ""); return; }
    if (typeof Notification !== "undefined" && Notification.permission === "default") { try { await Notification.requestPermission(); } catch { /* old browsers */ } }
    setAlertsOn(true); savePref("smartpark.alerts", "1");
  };
  const shownLots = lots.filter((l) => matchesFilters(l, filters));

  const quick = [...myPlaces.saved.map((p) => ({ ...p, starred: true })), ...myPlaces.recent.filter((p) => !isSaved(myPlaces, p))];
  const placeRow = (p, { onPick, big = false }) => (
    <div key={`${p.starred ? "s" : "r"}-${p.osm ? `${p.osm.type}${p.osm.id}` : p.name}`} className={`group flex items-center gap-1 ${big ? "rounded-lg hover:bg-white/[0.04]" : ""}`}>
      <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => onPick(p)} className={`flex min-w-0 flex-1 items-start gap-2.5 text-left ${big ? "px-2 py-2" : "px-3 py-2 hover:bg-white/10"}`}>
        {p.starred ? <Star className="mt-0.5 h-4 w-4 shrink-0 fill-amber-300 text-amber-300" /> : <Clock className="mt-0.5 h-4 w-4 shrink-0 text-neutral-500" />}
        <span className="min-w-0">
          <span className="block truncate text-sm text-white">{p.name}</span>
          {p.detail && <span className="block truncate text-[11px] text-neutral-400">{p.detail}</span>}
        </span>
      </button>
      <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => setMyPlaces((l) => toggleSaved(l, p))}
        aria-label={p.starred ? `Remove ${p.name} from saved` : `Save ${p.name}`} title={p.starred ? "Remove from saved" : "Save"}
        className="rounded-md p-1.5 text-neutral-500 hover:bg-white/5 hover:text-amber-300"><Star className={`h-4 w-4 ${p.starred ? "fill-amber-300 text-amber-300" : ""}`} /></button>
      {!p.starred && (
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => setMyPlaces((l) => removeRecent(l, p))} aria-label={`Remove ${p.name} from recent`} title="Remove from recent"
          className="rounded-md p-1.5 text-neutral-600 hover:bg-white/5 hover:text-white"><X className="h-3.5 w-3.5" /></button>
      )}
    </div>
  );

  useEffect(() => {
    if (openedHome.current || mode === "staff" || osm || busy || !account?.home) return;
    openedHome.current = true;
    load(account.home);
  }, [account, mode]); // eslint-disable-line react-hooks/exhaustive-deps
  const isHome = Boolean(account?.home && current && account.home.name === current.name && JSON.stringify(account.home.bounds) === JSON.stringify(current.bounds));

  // Drivers, before a place is chosen: one welcoming question instead of a form.
  const hero = mode !== "staff" && !osm && !busy;
  const useSheet = mobile && !hero;
  // Closed, only the handle shows; pulled up, the details fill the screen
  // under the search bars.
  // One line in the closed sheet: the lot being headed to, else the parked
  // car here, else this place's usual lot.
  // A destination with no lot picked: say why, and offer the fix.
  const pill = (label, onClick) => <button type="button" onClick={onClick} className="flex shrink-0 items-center gap-1 rounded-full bg-brand-500 px-3 py-1.5 text-xs font-semibold text-white">{label}</button>;
  const closerPermit = !permit && permitAsked !== "no" && trip?.chosen ? trip.options.find((o) => o.allowed === false && o.walkMeters < trip.chosen.walkMeters) : null;
  const noLotLine = () => {
    const b = trip.building.name || "there";
    const first = trip.options[0];
    if (!first) {
      return filters.length
        ? { kind: "lot", title: "No lots match your filters", sub: LOT_FILTERS.filter((f) => filters.includes(f.id)).map((f) => f.label).join(" + "), onClick: () => setSheet("full"), action: pill("Clear filters", () => setFilters([])) }
        : { kind: "lot", title: `No parking lots mapped near ${b}`, sub: "Street parking is your best option", onClick: () => setSheet("full") };
    }
    if (first.allowed === false) {
      return permitAsked === "no"
        ? { kind: "lot", title: `No public lot near ${b}`, sub: "The lots close by are permit-only · street parking may be best", onClick: () => setSheet("full") }
        : { kind: "lot", title: `Lots near ${b} need a permit`, sub: `${lotTitle(first.lot)} · ${first.walkMinutes} min walk`, onClick: () => openLot(first.lot), action: pill("I have a permit", () => setPermit(true)) };
    }
    return { kind: "lot", title: `Closest lot: ${lotTitle(first.lot)} · ${first.walkMinutes} min walk`, sub: "A long walk: street parking may be closer", onClick: () => openLot(first.lot) };
  };
  const peekLine = !useSheet || !osm || busy ? null
    : trip?.chosen ? { kind: "lot", title: shownTrip?.target ? `Space ${shownTrip.target.label} · ${lotTitle(shownTrip.chosen.lot)} · ${shownTrip.chosen.walkMinutes} min walk` : `${lotTitle(trip.chosen.lot)} · ${(shownTrip?.chosen || trip.chosen).walkMinutes} min walk`,
      sub: closerPermit ? `A permit lot is closer (${closerPermit.walkMinutes} min)` : shownTrip?.far && planned(trip.chosen.lot) ? (armed ? "We'll notify you when you're close" : "Press Park here before you leave") : `To ${trip.building.name}`, o: occ?.get(trip.chosen.lot.id), onClick: () => openLot(trip.chosen.lot),
      action: closerPermit ? pill("I have a permit", () => setPermit(true))
        : shownTrip?.target
          ? <button type="button" onClick={startParkHere} className="flex shrink-0 items-center gap-1 rounded-full bg-brand-500 px-3 py-1.5 text-xs font-semibold text-white"><Navigation className="h-3.5 w-3.5" /> Park here</button>
          : planned(trip.chosen.lot)
            ? <button type="button" onClick={startParkHere} disabled={Boolean(armed)} className="flex shrink-0 items-center gap-1 rounded-full bg-brand-500 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"><Navigation className="h-3.5 w-3.5" /> {armed ? "Waiting…" : "Park here"}</button>
            : null }
    : trip ? noLotLine()
    : carHere ? { kind: "car", title: `Your car · ${parked.lotName || "saved spot"}${parked.spaceLabel ? `, space ${parked.spaceLabel}` : ""}`, sub: `Parked ${parkedAgo(parked.at)}${parked.note ? ` · ${parked.note}` : ""}`, onClick: showCar,
      action: <button type="button" onClick={showCar} className="flex shrink-0 items-center gap-1 rounded-full bg-brand-500 px-3 py-1.5 text-xs font-semibold text-white"><Car className="h-3.5 w-3.5" /> Find my car</button> }
    : usual ? { kind: "lot", title: `Your usual lot: ${lotTitle(usual.lot)}`, sub: usual.o ? "Tap to show it" : "No camera on it yet", o: usual.o, onClick: () => openLot(usual.lot) }
    : null;
  const buildingTitle = (b) => b.name || b.address || "Unnamed building";
  const buildingSub = (b) => [b.name && b.address, b.inComplex === false ? `Outside ${osm?.name || "the complex"}` : "", !b.name ? "No name on OpenStreetMap" : ""].filter(Boolean).join(" · ");
  // Phones: a tapped building opens in the sheet, above its usual line.
  const sheetBuilding = useSheet && picked?.building ? picked.building : null;
  // ... and a tapped lot too (its card's height is measured: it varies).
  const sheetLot = useSheet && picked && !picked.building ? picked : null;
  const peekPx = 30 + (sheetBuilding ? 104 : 0) + (sheetLot ? dockH + 8 : 0) + (peekLine ? 48 : 0);
  const PEEK = `calc(${peekPx}px + env(safe-area-inset-bottom))`;
  // Phones, like a maps app: the search (and "where are you going") float on
  // top of the map; the sheet at the bottom holds the details.
  const topBar = (row) => ({ top: headerBottom + 8 + row * 56 });
  const [barsOpen, setBarsOpen] = useState(true);
  const goInputRef = useRef(null);
  // A search done (a place opened, a destination picked): fold the bars.
  useEffect(() => { if (osm && !busy) setBarsOpen(false); }, [osm?.fetchedAt, busy]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (trip) setBarsOpen(false); }, [trip?.building?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const sheetHeight = (st) => (st === "full" ? `calc(100dvh - ${headerBottom + (osm ? 132 : 76)}px)` : PEEK);
  // The sheet follows the finger: drag the handle (or the list, when it is
  // scrolled to the top) and it snaps open or closed on release. The
  // browser's own pull-to-refresh / bounce is switched off meanwhile, so
  // pulling the sheet down never reloads the page.
  const sheetTop = useRef(0);
  sheetTop.current = headerBottom + (osm ? 132 : 76);
  const sheetHeightRef = useRef(sheetHeight);
  sheetHeightRef.current = sheetHeight;
  useEffect(() => {
    const el = sheetRef.current;
    if (!useSheet || !el) return undefined;
    const root = document.documentElement;
    const before = [root.style.overscrollBehavior, document.body.style.overscrollBehavior];
    root.style.overscrollBehavior = "none"; document.body.style.overscrollBehavior = "none";
    let drag = null;
    const start = (e) => {
      const onHandle = Boolean(e.target.closest?.("[data-sheet-handle]"));
      if (!onHandle && el.scrollTop > 0) return;
      drag = { y: e.touches[0].clientY, h: el.getBoundingClientRect().height, onHandle, moved: false, dy: 0 };
      // On the page, not the sheet: the touched element can be redrawn (and
      // removed) mid-swipe, and its events would never reach the sheet.
      window.addEventListener("touchmove", move, { passive: false });
      window.addEventListener("touchend", end);
      window.addEventListener("touchcancel", end);
    };
    const move = (e) => {
      if (!drag) return;
      const dy = e.touches[0].clientY - drag.y;
      // From the list: upward moves scroll the list as usual.
      if (!drag.onHandle && !drag.moved && (dy < 0 || el.scrollTop > 0)) { drag = null; return; }
      if (!drag.moved && Math.abs(dy) < 4) return;
      drag.moved = true; drag.dy = dy;
      e.preventDefault();
      const max = window.innerHeight - sheetTop.current;
      const h = Math.max(30, Math.min(max, drag.h - dy));
      el.style.transition = "none";
      el.style.maxHeight = `${h}px`;
    };
    const end = () => {
      window.removeEventListener("touchmove", move); window.removeEventListener("touchend", end); window.removeEventListener("touchcancel", end);
      if (!drag) return;
      const d = drag; drag = null;
      if (!d.moved) return; // a tap: the handle's click toggles
      const max = window.innerHeight - sheetTop.current;
      const h = d.h - d.dy;
      const next = d.dy < -40 ? "full" : d.dy > 40 ? "peek" : h > max / 2 ? "full" : "peek";
      el.style.transition = "";
      el.style.maxHeight = sheetHeightRef.current(next);
      el.dataset.dragged = "1";
      setTimeout(() => { delete el.dataset.dragged; }, 400);
      setSheet(next);
    };
    el.addEventListener("touchstart", start, { passive: true });
    return () => {
      el.removeEventListener("touchstart", start);
      window.removeEventListener("touchmove", move); window.removeEventListener("touchend", end); window.removeEventListener("touchcancel", end);
      [root.style.overscrollBehavior, document.body.style.overscrollBehavior] = before;
    };
  }, [useSheet]);
  // React only re-applies the height when it changes; after a drag set it
  // directly so the sheet always matches its state.
  useEffect(() => { if (useSheet && sheetRef.current) { sheetRef.current.style.maxHeight = sheetHeight(sheet); if (sheet === "peek") sheetRef.current.scrollTop = 0; } }, [sheet, useSheet, headerBottom, osm, Boolean(peekLine), Boolean(sheetBuilding), dockH]); // eslint-disable-line react-hooks/exhaustive-deps
  // Phones: once a search is done, the two bars fold into a search button
  // (more map); tapping it opens them again.
  const barsFolded = useSheet && osm && !busy && !barsOpen;
  const overlayTop = useSheet ? (barsFolded ? 8 : osm && !busy ? 128 : 72) : 12;
  // The map centres on what the closed sheet and the search bars leave visible.
  useEffect(() => { engine.current?.setBottomInset(useSheet && sheet === "peek" && osm ? peekPx : 0, useSheet && osm ? overlayTop + 56 : 0); }, [useSheet, sheet, osm, peekPx, overlayTop]);
  // A new place has finished opening: back to the peek. (Not when more of
  // the same map streams in as it is dragged.)
  const wasBusy = useRef(false);
  useEffect(() => { if (wasBusy.current && !busy) setSheet("peek"); wasBusy.current = Boolean(busy); }, [busy]);
  // The first place opened (or the driver's location) sets the country and
  // state for search; kept on this device after that.
  const fillRegion = (cc, st) => {
    if (!cc || countryCode) return;
    setCountryCode(cc);
    if (cc === "US" && st) {
      const s2 = STATES.find((x) => x.code === st || x.name.toLowerCase() === String(st).toLowerCase());
      if (s2) setStateCode(s2.code);
    }
  };
  const locate = ({ ask = false } = {}) => {
    if (!navigator.geolocation) { setNearby({ status: "error", places: [] }); return; }
    setNearby((n) => ({ ...n, status: ask ? "asking" : "loading" }));
    navigator.geolocation.getCurrentPosition(async (pos) => {
      const at = { lat: pos.coords.latitude, lon: pos.coords.longitude };
      savePref("smartpark.location", "1");
      setHere(at);
      setNearby((n) => ({ ...n, status: "loading" }));
      if (!countryCode) regionAt(at).then((r) => r && fillRegion(r.countryCode, r.state)).catch(() => {});
      try { setNearby({ status: "done", places: await nearbyPlaces(at) }); } catch { setNearby({ status: "error", places: [] }); }
    }, (err) => {
      if (err?.code === 1) savePref("smartpark.location", "");
      setNearby({ status: err?.code === 1 ? "denied" : "error", places: [] });
    }, { timeout: 12000, maximumAge: 120000 });
  };
  // Location already allowed (or allowed here before): list what is near at once.
  useEffect(() => {
    if (!hero || nearby.status !== "idle") return;
    let gone = false;
    const go = (state) => { if (gone) return; if (state === "granted" || (state !== "denied" && pref("smartpark.location") === "1")) locate(); else if (state === "denied") setNearby({ status: "denied", places: [] }); };
    if (navigator.permissions?.query) navigator.permissions.query({ name: "geolocation" }).then((r) => go(r.state), () => go("unknown"));
    else go("unknown");
    return () => { gone = true; };
  }, [hero]); // eslint-disable-line react-hooks/exhaustive-deps

  const nearMe = () => {
    if (!navigator.geolocation) { setError("This browser can't share your location. Search for a place instead."); return; }
    setLocating(true); setError("");
    navigator.geolocation.getCurrentPosition((pos) => {
      setLocating(false);
      const { latitude: lat, longitude: lon } = pos.coords;
      // About 1.5 km around you; more loads as you drag the map.
      const dLat = 0.0068, dLon = 0.0068 / Math.max(0.2, Math.cos((lat * Math.PI) / 180));
      load({ name: "Near you", detail: "", nearMe: true, centre: { lat, lon }, bounds: { minlat: lat - dLat, maxlat: lat + dLat, minlon: lon - dLon, maxlon: lon + dLon } });
    }, (err) => {
      setLocating(false);
      setError(err?.code === 1 ? "Location access was turned off. Search for a place instead." : "Couldn't find your location. Search for a place instead.");
    }, { timeout: 10000, maximumAge: 60000 });
  };

  return (
    <div className={useSheet ? "relative flex-1" : `flex flex-1 flex-col gap-3 p-3 lg:flex-row lg:items-start lg:p-4 ${hero ? "lg:justify-center" : ""}`}>
      <aside ref={sheetRef} style={useSheet ? { maxHeight: sheetHeight(sheet) } : undefined}
        className={hero
        ? "mx-auto mt-4 flex w-full max-w-2xl flex-col gap-4 rounded-2xl border border-white/[0.08] bg-neutral-900/70 p-5 shadow-2xl sm:mt-16 sm:p-8"
        : useSheet
          ? `fixed inset-x-0 bottom-0 z-30 flex flex-col gap-3 ${sheet === "full" ? "overflow-y-auto" : "overflow-hidden"} overscroll-contain rounded-t-2xl border-t border-white/10 bg-[#0e1524] px-3 pb-[max(12px,env(safe-area-inset-bottom))] shadow-[0_-12px_40px_rgba(0,0,0,0.55)] transition-[max-height] duration-300 ${(staff && feedSetup) || gateFor || cornersFor ? "hidden" : ""}`
          : "flex min-h-0 flex-col gap-3 lg:w-[330px] lg:shrink-0"}>
        {useSheet && (
          <button type="button" aria-label={sheet === "full" ? "Show more map" : "Show more"}
            onClick={() => { const el = sheetRef.current; if (el?.dataset.dragged) { delete el.dataset.dragged; return; } setSheet((v) => (v === "full" ? "peek" : "full")); }}
            data-sheet-handle
            className="sticky top-0 z-20 touch-none -mx-3 -mb-1 flex h-[30px] shrink-0 flex-col items-center justify-center bg-[#0e1524]">
            <span className="h-1.5 w-12 rounded-full bg-white/40" />
          </button>
        )}
        {sheetLot && (
          <div ref={dockRef} className="-mt-1 shrink-0">
            <LotCard docked lot={picked} engine={engine} o={occ?.get(picked.id)} feed={feedByLot.get(picked.id)} staff={staff} active={feedByLot.get(picked.id)?.id === activeFeedId}
            onPlace={(f, patch) => onPlaceFeed?.(f, patch)} {...gateProps(feedByLot.get(picked.id))} {...cornerProps(feedByLot.get(picked.id))}
            onInside={(f) => { setInsideId(f.id); setPicked(null); }}
            onPark={picked.outer?.length > 0 && !staff ? () => parkInLot(picked) : null} parkedHere={parked?.lotId === picked.id} driveLink={null}
            onAdd={() => onAddFeed?.(osm, picked)} onBuild={onBuildLot ? (f) => onBuildLot(osm, picked, f?.id ? f : null) : null} onOpen={(f) => onOpenFeed?.(f)} onRemove={(f) => onRemoveFeed?.(f)} onClose={() => setPicked(null)} />
          </div>
        )}
        {sheetBuilding && (
          <div className="-mt-1 flex min-h-[96px] shrink-0 flex-col justify-center gap-2 border-b border-white/[0.06] pb-1">
            <div className="flex items-start gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-400/15 text-amber-300"><Building2 className="h-4.5 w-4.5" /></span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-base font-semibold text-white">{buildingTitle(sheetBuilding)}</p>
                <p className="truncate text-xs text-neutral-400">{buildingSub(sheetBuilding) || osm?.name}</p>
              </div>
              <button type="button" onClick={() => setPicked(null)} aria-label="Close" className="rounded-full p-1.5 text-neutral-400 hover:bg-white/5 hover:text-white"><X className="h-4 w-4" /></button>
            </div>
            <button type="button" onClick={() => goTo({ ...sheetBuilding, name: buildingTitle(sheetBuilding) })}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-500 py-2.5 text-sm font-semibold text-white hover:bg-brand-400"><Car className="h-4 w-4" /> Park closest to here</button>
            {gateButtons()}
          </div>
        )}
        {peekLine && (
          <div className="-mt-1 flex h-[52px] shrink-0 items-center gap-2.5">
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${peekLine.kind === "car" ? "bg-brand-500 text-white" : "bg-white/10 text-white"}`}>
              {peekLine.kind === "car" ? <Car className="h-4.5 w-4.5" /> : <span className="text-sm font-black">P</span>}
            </span>
            <button type="button" onClick={peekLine.onClick} className="min-w-0 flex-1 text-left">
              <span className="block truncate text-sm font-semibold text-white">{peekLine.title}</span>
              <span className="block truncate text-xs text-neutral-400">{peekLine.sub}{peekLine.o && <> · <FreeBadge o={peekLine.o} /></>}</span>
            </button>
            {peekLine.action}
          </div>
        )}
        {hero ? (
          <div className="order-0">
            <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">Where are you parking today?</h2>
            <p className="mt-2 text-sm text-neutral-400 sm:text-base">Find a campus, hospital or stadium and see where to park, closest to where you&apos;re going.</p>
          </div>
        ) : (
          <p className={`-mb-1 ${useSheet && osm ? "hidden" : "flex"} items-center gap-2 px-1 text-xs font-semibold text-brand-200`}><StepDot n={1} active={!osm} done={Boolean(osm)} /> Find the place</p>
        )}
        {hero && parked && <div className="order-2"><ParkedCard car={parked} here={Boolean(carHere)} onShow={findCar} onClear={leaveCar}
              onPhoto={carPhoto} onNote={(note) => setParked(updateParked({ note }) || parked)} walkLink={dirLink(parked, "walking")} /></div>}
        {hero && !parked && (
          <button type="button" onClick={parkByGps} disabled={parkingGps}
            className="order-2 -mt-1 flex items-center gap-2 self-start text-sm font-medium text-brand-300 hover:text-brand-200 disabled:opacity-60">
            {parkingGps ? <Loader2 className="h-4 w-4 animate-spin" /> : <Car className="h-4 w-4" />} Just parked? Save your spot
          </button>
        )}
        {hero && (
          <div className="order-2">
            {nearby.status === "idle" || nearby.status === "asking" ? (
              <div className="flex items-center gap-3 rounded-xl border border-brand-400/25 bg-brand-500/10 p-3">
                <LocateFixed className="h-6 w-6 shrink-0 text-brand-300" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white">See places near you</p>
                  <p className="text-xs text-neutral-400">Stores, campuses, hospitals and more around where you are.</p>
                  <p className="mt-0.5 text-[11px] text-neutral-500">Your location stays on this phone; a rounded point is sent to the map search to find places. <a href="/privacy" className="underline">Privacy</a></p>
                </div>
                <button type="button" onClick={() => locate({ ask: true })} disabled={nearby.status === "asking"}
                  className="shrink-0 rounded-lg bg-brand-500 px-3 py-2 text-sm font-semibold text-white hover:bg-brand-400 disabled:opacity-60">
                  {nearby.status === "asking" ? <Loader2 className="h-4 w-4 animate-spin" /> : "Use my location"}
                </button>
              </div>
            ) : (
              <div>
                <div className="mb-1 flex items-center justify-between px-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">Near you</p>
                  {here && (
                    <button type="button" onClick={nearMe} disabled={locating} className="flex items-center gap-1 text-xs font-medium text-brand-300 hover:text-brand-200 disabled:opacity-60">
                      {locating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MapPin className="h-3.5 w-3.5" />} Map around me
                    </button>
                  )}
                </div>
                {nearby.status === "loading" && (
                  <p className="flex items-center gap-2 px-2 py-2 text-sm text-neutral-400"><Loader2 className="h-4 w-4 animate-spin" /> Finding places near you…</p>
                )}
                {nearby.status === "denied" && (
                  <p className="px-2 py-1 text-sm text-neutral-400">Location is turned off for this site. Search for a place above, or allow location in your browser&apos;s settings.</p>
                )}
                {nearby.status === "error" && (
                  <p className="px-2 py-1 text-sm text-neutral-400">Couldn&apos;t find places near you right now. <button type="button" onClick={() => locate()} className="font-medium text-brand-300 underline">Try again</button></p>
                )}
                {nearby.status === "done" && !nearby.places.length && (
                  <p className="px-2 py-1 text-sm text-neutral-400">Nothing mapped close by. Search for a place above.</p>
                )}
                {nearby.status === "done" && nearby.places.map((p) => (
                  <button key={p.id} type="button" onClick={() => load(p)}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left hover:bg-white/[0.04]">
                    <MapPin className="h-4 w-4 shrink-0 text-brand-300" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-white">{p.name}</span>
                      <span className="block truncate text-[11px] text-neutral-400">{kindLabel(p.kind)}{p.detail ? ` · ${p.detail}` : ""}</span>
                    </span>
                    <span className="shrink-0 text-xs font-medium text-neutral-300">{fmtDistance(p.distance, p.countryCode || countryCode)}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {hero && quick.length > 0 && (
          <div className="order-2 flex flex-col gap-3">
            {myPlaces.saved.length > 0 && (
              <div>
                <p className="mb-1 px-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">Saved</p>
                {quick.filter((p) => p.starred).map((p) => placeRow(p, { onPick: load, big: true }))}
              </div>
            )}
            {quick.some((p) => !p.starred) && (
              <div>
                <p className="mb-1 px-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">Recent</p>
                {quick.filter((p) => !p.starred).map((p) => placeRow(p, { onPick: load, big: true }))}
              </div>
            )}
          </div>
        )}
        <div className={`${(useSheet && osm) || explore ? "hidden" : "flex"} gap-2 px-0.5 ${hero ? "order-3 max-w-md border-t border-white/[0.06] pt-4" : ""}`}>
          <TypePick id="sp-countries" label={hero ? "Only search in (optional)" : "Country"} placeholder="Any country" options={COUNTRIES} value={country}
            onChange={(c) => { setCountryCode(c?.code || ""); if (c?.code !== "US") setStateCode(""); typed.current = true; }} />
          {countryCode === "US" && (
            <TypePick id="sp-states" label="State" placeholder="Any state" options={STATES} value={searchState}
              onChange={(st) => { setStateCode(st?.code || ""); typed.current = true; }} />
          )}
        </div>
        <form onSubmit={search} style={useSheet ? topBar(0) : undefined} className={useSheet ? `fixed inset-x-3 z-50 ${barsFolded ? "hidden" : ""}` : `relative ${hero ? "order-1" : ""}`}>
          <Search className={`absolute top-1/2 -translate-y-1/2 text-neutral-500 ${hero || useSheet ? "left-4 h-5 w-5" : "left-2.5 h-4 w-4"}`} />
          <input
            value={query}
            onChange={(e) => { typed.current = true; setQuery(e.target.value); }}
            onFocus={() => { if (places.length || quick.length) setPlacesOpen(true); }}
            onBlur={() => setTimeout(() => setPlacesOpen(false), 150)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(places.length - 1, a + 1)); setPlacesOpen(true); }
              if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
              if (e.key === "Escape") setPlacesOpen(false);
            }}
            placeholder={where ? `Search in ${where}…` : explore ? "Search anywhere: a campus, address or place" : hero ? "Search a university, hospital, stadium or address" : "Search a university, hospital, stadium, address…"}
            aria-label="Search a place"
            className={useSheet
              ? "w-full rounded-full border border-white/10 bg-[#141c2b] py-3 pl-12 pr-10 text-base text-white shadow-[0_6px_24px_rgba(0,0,0,0.45)] placeholder:text-neutral-400 focus:border-brand-400 focus:outline-none"
              : hero
              ? "w-full rounded-2xl border border-neutral-700 bg-neutral-950/60 py-4 pl-12 pr-10 text-base text-white shadow-inner placeholder:text-neutral-500 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
              : "w-full rounded-full border border-neutral-700 bg-neutral-900 py-2.5 pl-8 pr-9 text-sm text-white shadow-sm focus:border-brand-400 focus:outline-none"}
          />
          {placesBusy && <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-neutral-400" />}
          {placesOpen && !hero && !typed.current && quick.length > 0 && (
            <div className="absolute z-30 mt-1 w-full overflow-hidden rounded-xl border border-neutral-700 bg-neutral-900 py-1 shadow-2xl">
              <p className="px-3 pb-1 pt-1.5 text-[10px] font-semibold uppercase tracking-wider text-neutral-500">Saved and recent</p>
              {quick.map((p) => placeRow(p, { onPick: load }))}
            </div>
          )}
          {placesOpen && places.length > 0 && typed.current && (
            <div className="absolute z-30 mt-1 w-full overflow-hidden rounded-xl border border-neutral-700 bg-neutral-900 shadow-2xl" role="listbox">
              {places.map((p, i) => (
                <button type="button" key={p.id} onMouseDown={(e) => e.preventDefault()} onClick={() => load(p)} onMouseEnter={() => setActive(i)}
                  className={`flex w-full items-start gap-2.5 px-3 py-2 text-left ${i === active ? "bg-white/10" : ""}`}>
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-300" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm text-white">{p.name}</span>
                    <span className="block text-[11px] leading-snug text-neutral-400">{p.detail}</span>
                    {p.kind && <span className="block text-[10px] uppercase tracking-wider text-neutral-500">{p.kind}</span>}
                  </span>
                </button>
              ))}
              <p className="border-t border-neutral-800 px-3 py-1 text-[10px] text-neutral-500">Search by Photon · © OpenStreetMap contributors</p>
            </div>
          )}
          {placesOpen && !placesBusy && query.trim().length >= 2 && places.length === 0 && typed.current && (
            <div className="absolute z-30 mt-1 w-full rounded-xl border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-400">No places found{where ? ` in ${where}` : ""}</div>
          )}
        </form>
        {busy && <p className="flex items-center gap-2 text-sm text-brand-200"><Loader2 className="h-4 w-4 animate-spin" /> {busy}</p>}
        {error && <p className="order-4 rounded-md bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{error}</p>}
        {osm?.limited && <p className="text-[11px] text-amber-200/80">This place is large: it opens on its main site. Drag the map to explore the rest; it loads as you go.</p>}
        {(!osm || busy) && !hero && (
          <section aria-disabled="true" className="rounded-xl border border-neutral-800 bg-neutral-900/40 p-3 opacity-70">
            <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-neutral-400"><StepDot n={2} /> Where are you going? <Lock className="ml-auto h-3.5 w-3.5" /></p>
            <input disabled placeholder={busy ? "Loading the place…" : "Find the place first (step 1)"} aria-label="Where are you going (find the place first)"
              className="w-full cursor-not-allowed rounded-md border border-neutral-800 bg-neutral-900 px-2.5 py-2 text-sm text-neutral-500 placeholder:text-neutral-500" />
          </section>
        )}
        {osm && !busy && (
          <section className={useSheet ? "" : "rounded-xl border border-brand-400/35 bg-brand-500/[0.07] p-3"}>
            <p className={`mb-2 items-center gap-2 text-sm font-semibold text-white ${useSheet ? "hidden" : "flex"}`}><StepDot n={2} active /> Where are you going?</p>
            <div style={useSheet ? topBar(1) : undefined} className={useSheet ? `fixed inset-x-3 z-40 ${barsFolded ? "hidden" : ""}` : "relative"}>
              {useSheet && <MapPin className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-amber-300" />}
              <input
                ref={goInputRef}
                value={goText}
                onChange={(e) => { setGoText(e.target.value); setGoOpen(true); }}
                onFocus={() => setGoOpen(true)}
                onKeyDown={(e) => { if (e.key === "Enter" && suggestions[0]) goTo(suggestions[0]); if (e.key === "Escape") setGoOpen(false); }}
                placeholder={buildingsList.length ? (useSheet ? "Where are you going?" : "Building name or address") : "No named buildings on this map"}
                className={useSheet
                  ? "w-full rounded-full border border-white/10 bg-[#141c2b] py-3 pl-12 pr-10 text-base text-white shadow-[0_6px_24px_rgba(0,0,0,0.45)] placeholder:text-neutral-400 focus:border-brand-400 focus:outline-none"
                  : "w-full rounded-md border border-neutral-700 bg-neutral-900 px-2.5 py-2 pr-8 text-sm text-white"}
              />
              {goText && <button onClick={() => { setGoText(""); setTrip(null); }} className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-white" aria-label="Clear"><X className="h-4 w-4" /></button>}
              {goOpen && suggestions.length > 0 && goText !== trip?.building?.name && (
                <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-md border border-neutral-700 bg-neutral-900 shadow-xl">
                  {suggestions.map((d) => (
                    <button key={d.id} onClick={() => goTo(d)} className="block w-full px-2.5 py-1.5 text-left text-sm text-neutral-200 hover:bg-white/10">
                      <span className="block truncate">{d.name}</span>
                      {(d.byAddress || d.inComplex === false || (d.address && d.address !== d.name)) && (
                        <span className="block truncate text-[11px] text-neutral-500">{[d.byAddress ? "Unnamed building" : d.address, d.inComplex === false ? `outside ${osm.name || "the complex"}` : ""].filter(Boolean).join(" · ")}</span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {trip && !trip.options.some((o) => o.allowed !== false && o.walkMeters <= FAR_WALK_M) && (
              <div className="mt-3 rounded-lg bg-amber-500/10 px-3 py-2.5 text-xs text-amber-100 ring-1 ring-amber-400/30">
                <p className="text-sm font-semibold">Look for street parking nearby</p>
                <p className="mt-1">No parking lot near {trip.building.name} is in the map data, so street spots close to the building are your best option.</p>
                {trip.options[0] && (
                  <p className="mt-1 text-amber-200/70">
                    The closest lot we know of is {trip.options[0].walkMeters >= 1000 ? `${(trip.options[0].walkMeters / 1000).toFixed(1)} km` : `${trip.options[0].walkMeters} m`} away (about {trip.options[0].walkMinutes} min on foot); lots are listed below if you prefer one.
                  </p>
                )}
              </div>
            )}
            {trip?.chosen && feedByLot.get(trip.chosen.lot.id)?.reading?.spaces?.length > 0 && (
              <button onClick={() => setInsideId(feedByLot.get(trip.chosen.lot.id).id)}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-brand-500 px-3 py-2.5 text-sm font-semibold text-white hover:bg-brand-400">
                <Car className="h-4 w-4" /> Full-screen guide into {trip.chosen.lot.name || "this lot"}
              </button>
            )}
            {trip && (
              <div className="mt-3 space-y-1.5">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] uppercase tracking-wider text-neutral-500">{trip.chosen || trip.options.some((o) => o.allowed !== false && o.walkMeters <= FAR_WALK_M) ? "Closest parking" : "Lots in the data (far)"}</p>
                  <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-neutral-300">
                    <input type="checkbox" checked={permit} onChange={(e) => { setPermit(e.target.checked); const v = e.target.checked ? "yes" : "no"; setPermitAsked(v); savePref("smartpark.permitAsked", v); }} className="h-3.5 w-3.5 accent-brand-500" /> I have a parking permit
                  </label>
                </div>
                <FilterChips filters={filters} onToggle={toggleFilter} />
                {filters.length > 0 && !trip.options.length && <p className="rounded-lg bg-white/[0.03] px-2.5 py-2 text-xs text-neutral-400">{filterHint(filters)}</p>}
                {shownTrip?.target && (
                  <p className="rounded-lg bg-brand-500/15 px-2.5 py-2 text-sm text-brand-50 ring-1 ring-brand-400/40">
                    Park in space <b className="text-green-300">{shownTrip.target.label}</b> in {shownTrip.chosen.lot.name || "this lot"}: the {shownTrip.target.unconfirmed ? "space" : shownTrip.target.unsure ? "probably free space" : "free space"} closest to {trip.building.name} ({shownTrip.chosen.walkMinutes} min walk). {placeFeeds.find((f) => f.id === shownTrip.target.feedId)?.demo ? "Demo: made-up cars, no camera on this lot yet." : shownTrip.target.unconfirmed ? "No camera on this lot: no driver has checked in there, but it is not confirmed free." : shownTrip.target.unsure ? `It was free at the last camera look, but SmartPark can't confirm it will still be free when you arrive (about ${Math.round((shownTrip.target.arrive || 0) * 100)}% likely).${shownTrip.target.rowFree > 1 && shownTrip.target.row ? ` Row ${shownTrip.target.row} has about ${shownTrip.target.rowFree} spaces that looked free.` : ""}` : "The camera shows it free now."}
                  </p>
                )}
                {shownTrip?.full && <p className="rounded-lg bg-red-500/10 px-2.5 py-2 text-xs text-red-100 ring-1 ring-red-400/30">{trip.chosen.lot.name || "This lot"} is full right now (live camera). Pick another lot below.</p>}
                {(shownTrip?.options || trip.options).map((o, i) => (
                  <button key={o.lot.id} onClick={() => setTrip({ ...trip, chosen: trip.options.find((x) => x.lot.id === o.lot.id) || o, fly: true, manual: true })}
                    className={`flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm ring-1 ${o.lot.id === (shownTrip?.chosen || trip.chosen)?.lot.id ? "bg-green-500/15 text-white ring-green-400/50" : "text-neutral-200 ring-white/5 hover:bg-white/5"}`}>
                    <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${o.lot.id === (shownTrip?.chosen || trip.chosen)?.lot.id ? "bg-green-500 text-white" : "bg-white/10"}`}>{i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate font-medium ${o.allowed === false ? "text-neutral-400" : ""}`}>{o.lot.name || (/multi/.test(o.lot.kind) ? "Parking structure" : "Unnamed lot")}</span>
                      <span className="block text-[11px] text-neutral-400">
                        {/multi|underground/.test(o.lot.kind) ? "Garage" : "Surface lot"}{o.lot.point ? " · mapped as a point" : ""}{o.lot.capacity ? ` · ${o.lot.capacity} spaces` : ""}{o.private ? (o.allowed ? " · permit holders" : " · private") : o.permitOnly ? " · permit only" : o.customers ? " · visitors" : o.lot.access && !/^(yes|public)$/.test(o.lot.access) ? ` · ${o.lot.access}` : ""}{o.lot.fee === "yes" ? " · paid" : ""}{featureText(o.lot) ? ` · ${featureText(o.lot)}` : ""}
                      </span>
                      {occ?.get(o.lot.id) && <FreeBadge o={occ.get(o.lot.id)} className="block text-xs" />}
                    </span>
                    <span className="shrink-0 text-right text-xs leading-tight text-amber-200"><Footprints className="ml-auto h-3.5 w-3.5" />{o.walkMinutes} min<br /><span className="text-neutral-500">{o.walkMeters} m</span></span>
                  </button>
                ))}
                {trip.chosen && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {shownTrip?.target
                      ? <button type="button" onClick={startParkHere} className="flex items-center gap-1.5 rounded-lg bg-brand-500 px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand-400"><Navigation className="h-4 w-4" /> Park here (space {shownTrip.target.label})</button>
                      : planned(trip.chosen.lot) && !near
                        ? <button type="button" onClick={startParkHere} disabled={Boolean(armed)} className="flex items-center gap-1.5 rounded-lg bg-brand-500 px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand-400 disabled:opacity-60"><Navigation className="h-4 w-4" /> {armed ? "Waiting until you're close…" : "Park here"}</button>
                        : null}
                    <button type="button" onClick={() => parkInLot(trip.chosen.lot)}
                      className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold ${parked?.lotId === trip.chosen.lot.id ? "bg-green-500/15 text-green-200 ring-1 ring-green-400/40" : "text-white ring-1 ring-white/20 hover:bg-white/5"}`}>
                      <Car className="h-4 w-4" /> {parked?.lotId === trip.chosen.lot.id ? "Parked here ✓" : "I parked here"}
                    </button>
                    <button type="button" onClick={toggleAlerts} aria-pressed={alertsOn}
                      title="While SmartPark is open, it tells you if this lot fills up before you get there (and suggests the next one)."
                      className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm ring-1 ${alertsOn ? "bg-amber-400/10 text-amber-100 ring-amber-400/40" : "text-neutral-200 ring-white/15 hover:bg-white/5"}`}>
                      {alertsOn ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />} {alertsOn ? "Alerts on" : "Alert me if it fills up"}
                    </button>
                  </div>
                )}
                <p className="pt-1 text-[11px] text-neutral-500">{occ ? `Ranked by walking distance; full lots last.${simOcc ? " Free spaces are SIMULATED (preview) except lots marked LIVE." : ""}` : "Ranked by walking distance (estimated). Free spaces appear here once the lots' cameras are connected."}</p>
              </div>
            )}
          </section>
        )}
        {osm && !busy && parked && !hero && <ParkedCard car={parked} here={Boolean(carHere)} onShow={findCar} onClear={leaveCar}
              onPhoto={carPhoto} onNote={(note) => setParked(updateParked({ note }) || parked)} walkLink={dirLink(parked, "walking")} />}
        {osm && !busy && !parked && !trip && !hero && (
          <button type="button" onClick={parkByGps} disabled={parkingGps}
            className="flex items-center gap-2 self-start px-1 text-sm font-medium text-brand-300 hover:text-brand-200 disabled:opacity-60">
            {parkingGps ? <Loader2 className="h-4 w-4 animate-spin" /> : <Car className="h-4 w-4" />} Just parked? Save your spot
          </button>
        )}
        {osm && !busy && usual && !trip && !useSheet && (
          <button type="button" onClick={() => openLot(usual.lot)} className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-left hover:bg-white/[0.06]">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-sm font-black text-white">P</span>
            <span className="min-w-0 flex-1">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-500">Your usual lot</span>
              <span className="block truncate text-sm font-semibold text-white">{lotTitle(usual.lot)}</span>
            </span>
            {usual.o ? <FreeBadge o={usual.o} className="text-sm" /> : <span className="text-xs text-neutral-500">No camera yet</span>}
          </button>
        )}
        {osm && staff && (
          <section className="rounded-xl border border-brand-500/30 bg-brand-500/[0.05] p-3 text-sm">
            <p className="flex items-center gap-2 font-semibold text-brand-100"><ShieldCheck className="h-4 w-4 text-brand-300" /> Staff: live feeds</p>
            <p className="mt-1 text-xs text-brand-100/70">Tap a parking lot on the map, then <b>+ Add live feed</b> to connect its camera. Drivers then see its free spaces.</p>
            <button type="button" onClick={() => setOverviewOpen(true)} className="mt-2 w-full rounded-lg bg-brand-500 px-3 py-2 text-xs font-semibold text-white hover:bg-brand-400">
              Overview of all lots{(() => { const n = placeFeeds.filter((f) => f.id !== "test-feed").length; return n ? ` (${n})` : ""; })()}
            </button>
            {placeFeeds.some((f) => !f.estimated) && (
              <ul className="mt-2 space-y-1">
                {placeFeeds.filter((f) => !f.estimated).map((f) => {
                  const o = feedOcc.get(f.lotId);
                  const lot = osm.parking.find((p) => p.id === f.lotId);
                  return (
                    <li key={f.id}>
                      <button onClick={() => { if (lot) openLot(lot); }} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-neutral-200 ring-1 ring-white/10 hover:bg-white/5">
                        <Video className={`h-3.5 w-3.5 shrink-0 ${f.id === activeFeedId ? "text-brand-300" : "text-neutral-500"}`} />
                        <span className="min-w-0 flex-1 truncate">{f.lotName || "Unnamed lot"}</span>
                        {o ? <FreeBadge o={o} /> : <span className="text-neutral-500">no reading yet</span>}
                      </button>
                      {gateLots.some((g) => g.id === f.id) && (
                        <button onClick={() => startGate(f)} className="mt-1 flex w-full items-center justify-center gap-1.5 rounded-md bg-amber-400 px-2 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-300">
                          <Plus className="h-3.5 w-3.5" /> Add entrance ({gatesOfFeed(f).length} now)
                        </button>
                      )}
                      {gateLots.some((g) => g.id === f.id) && <GateList count={gatesOfFeed(f).length} onRemove={(i) => removeGate(f, i)} />}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}
        {osm && (
          <>
            <section className="rounded-xl border border-neutral-800 bg-neutral-900/60 p-4">
              <p className="text-[11px] uppercase tracking-[0.18em] text-neutral-500">Complex</p>
              <p className="mt-1 flex items-start gap-2 text-lg font-semibold text-white">
                <span className="min-w-0 flex-1">{osm.name}</span>
                {current && (
                  <button type="button" onClick={() => setMyPlaces((l) => toggleSaved(l, current))} title={isSaved(myPlaces, current) ? "Saved: click to remove" : "Save this place"}
                    className={`mt-0.5 flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${isSaved(myPlaces, current) ? "bg-amber-300/10 text-amber-200 ring-amber-300/40" : "text-neutral-300 ring-white/15 hover:bg-white/5"}`}>
                    <Star className={`h-3.5 w-3.5 ${isSaved(myPlaces, current) ? "fill-amber-300 text-amber-300" : ""}`} /> {isSaved(myPlaces, current) ? "Saved" : "Save"}
                  </button>
                )}
                {current && account && (
                  <button type="button" onClick={() => saveAccount({ ...account, home: isHome ? null : { name: current.name, detail: current.detail || "", bounds: current.bounds, centre: current.centre, osm: current.osm || null } })}
                    title={isHome ? "Your home campus: click to remove" : "Open this place every time you open SmartPark"}
                    className={`mt-0.5 flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${isHome ? "bg-brand-500/15 text-brand-100 ring-brand-400/40" : "text-neutral-300 ring-white/15 hover:bg-white/5"}`}>
                    <Home className="h-3.5 w-3.5" /> {isHome ? "Home" : "Make home"}
                  </button>
                )}
              </p>
              {osm.detail && <p className="text-xs text-neutral-400">{osm.detail}</p>}
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <Stat icon={Building2} value={counts.complex} label={counts.hasOutline ? `buildings (${counts.named} named)` : "buildings in view"} />
                <Stat icon={Car} value={counts.hasOutline ? summary.onSite : summary.lots} label={counts.hasOutline ? `lots on site · ${summary.lots - summary.onSite} nearby` : `lots${summary.garages ? ` (${summary.garages} garages)` : ""}`} />
                {occTotals
                  ? <Stat icon={Activity} value={occTotals.free.toLocaleString()} label={`free of ${occTotals.total.toLocaleString()} (${simOcc ? (occTotals.live ? `${occTotals.live} live, rest simulated` : "simulated") : realLive ? `live, ${occTotals.live} lot${occTotals.live === 1 ? "" : "s"}` : "test / demo, made-up cars"})`} />
                  : <Stat value={summary.capacity ? summary.capacity.toLocaleString() : "—"} label={summary.capacity ? `spaces in ${summary.withCapacity} lots` : "capacity unknown"} />}
              </div>
              <p className="mt-3 text-xs text-neutral-500">
                {counts.hasOutline
                  ? `Buildings inside the site's outline (orange line). ${counts.around.toLocaleString()} more around it are shown lighter. `
                  : "OpenStreetMap has no outline for this place, so every building in view is counted. "}
                {simOn ? "Free spaces below are made up, to preview how the lot cameras will look." : "Parking occupancy comes from the lot cameras (not connected yet)."}
              </p>
              <button onClick={() => setSimOn((v) => !v)} role="switch" aria-checked={simOn}
                className={`mt-3 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm ring-1 transition ${simOn ? "bg-amber-400/10 text-amber-100 ring-amber-400/50" : "bg-white/[0.03] text-neutral-200 ring-white/10 hover:bg-white/[0.06]"}`}>
                <span className={`relative h-5 w-9 shrink-0 rounded-full transition ${simOn ? "bg-amber-400" : "bg-neutral-600"}`}>
                  <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${simOn ? "left-[18px]" : "left-0.5"}`} />
                </span>
                <span><span className="block font-semibold">Preview with cameras</span><span className="block text-[11px] text-neutral-400">Simulated free spaces, so you can see how it will work</span></span>
              </button>
              {mapsApp && (
                <p className="mt-2 flex items-center justify-between px-1 text-xs text-neutral-400">
                  <span>Directions open in {MAPS_APPS.find((m) => m.id === mapsApp)?.label || mapsApp}</span>
                  <button type="button" onClick={() => { savePref("smartpark.mapsApp", ""); setMapsApp(""); }} className="font-medium text-brand-300 underline">Change</button>
                </p>
              )}
            </section>
            <section style={{ maxHeight: "max(240px, calc(100vh - 470px))" }} className="min-h-0 overflow-auto rounded-xl border border-neutral-800 bg-neutral-900/60 p-2">
              <p className="px-2 py-1 text-[11px] uppercase tracking-[0.18em] text-neutral-500">Parking ({filters.length ? `${shownLots.length} of ${lots.length}` : lots.length})</p>
              <div className="px-2 pb-2"><FilterChips filters={filters} onToggle={toggleFilter} /></div>
              {filters.length > 0 && !shownLots.length && <p className="px-2 pb-2 text-xs text-neutral-400">{filterHint(filters)}</p>}
              {shownLots.map((l, i) => (
                <button key={`${l.id}-${i}`} onClick={() => openLot(l)}
                  className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-white/5 ${picked?.id === l.id ? "bg-sky-500/15 text-brand-100" : "text-neutral-200"}`}>
                  <span className="flex h-5 w-5 items-center justify-center rounded text-[11px] font-black text-white" style={{ background: occ?.get(l.id) ? LEVEL_COLOR[occupancyLevel(occ.get(l.id))] : "#0ea5e9" }}>P</span>
                  <span className="truncate">{l.name || (/multi/.test(l.kind) ? "Parking structure" : "Unnamed lot")}</span>
                  <span className="ml-auto shrink-0 text-xs text-neutral-500">
                    {occ?.get(l.id)
                      ? <><FreeBadge o={occ.get(l.id)} /><span className="text-neutral-500"> / {occ.get(l.id).total}</span></>
                      : [l.inComplex === false && counts.hasOutline ? "nearby" : "", l.capacity ? `${l.capacity} sp.` : /multi/.test(l.kind) ? "garage" : ""].filter(Boolean).join(" · ")}
                  </span>
                </button>
              ))}
            </section>
            {explore && <WorldDrafts osm={osm} staff={staff} onShow={(r) => { const lot = osm.parking.find((p) => p.id === r.sourceId); if (lot) openLot(lot); }} />}
          </>
        )}
      </aside>
      {armed && !staff && !insideTrip && (
        <div className="fixed inset-x-3 z-[60] mx-auto max-w-md rounded-2xl bg-brand-500 px-4 py-3 text-sm text-white shadow-2xl"
          style={{ top: "calc(env(safe-area-inset-top) + 76px)" }} role="status">
          <p className="font-semibold">Park here is on{armed.name ? ` · ${armed.name}` : ""}</p>
          <p className="mt-0.5 text-xs text-white/85">
            {meToLots == null ? "Turn on location so SmartPark knows when you arrive. " : `You're ${meToLots >= 1000 ? `${(meToLots / 1000).toFixed(1)} km` : `${Math.round(meToLots)} m`} away. `}
            Within {NEAR_M} m your phone gets a notification and the guide takes you straight to a free space. Keep SmartPark open on the way.
          </p>
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={() => setAtEntrance(true)} className="rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold hover:bg-white/25">Test: I'm here</button>
            <button type="button" onClick={() => setArmed(null)} className="rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold hover:bg-white/25">Cancel</button>
          </div>
        </div>
      )}
      {noGuide && !insideTrip && (
        <div className="fixed inset-x-3 z-[60] mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-amber-400 px-4 py-3 text-sm font-semibold text-amber-950 shadow-2xl"
          style={{ top: "calc(env(safe-area-inset-top) + 76px)" }} role="alert">
          <span className="flex-1">{noGuide}</span>
          <button type="button" onClick={() => setNoGuide(null)} className="shrink-0 rounded-full bg-amber-950/15 px-3 py-1.5 text-xs font-bold">OK</button>
        </div>
      )}
      {overviewOpen && osm && (
        <StaffOverview placeName={osm.name || key} feeds={placeFeeds} checkins={checkins}
          onClose={() => setOverviewOpen(false)}
          onOpenLot={(r) => { setOverviewOpen(false); const lot = osm.parking.find((p) => p.id === r.lotId); if (lot) openLot(lot); }} />
      )}
      {photoEdit && (
        <div className="fixed inset-0 z-[70] flex flex-col bg-[#0e1524] text-brand-50" role="dialog" aria-label="Edit the spaces">
          <header className="flex items-center gap-2 border-b border-white/10 px-4 py-3">
            <p className="min-w-0 flex-1 truncate font-semibold text-white">{photoEdit.fresh ? "New photo" : "Edit the spaces"} · {photoEdit.feed.lotName || "Parking lot"}</p>
            <button onClick={() => setPhotoEdit(null)} className="rounded-md px-3 py-1.5 text-sm text-brand-100 ring-1 ring-white/15 hover:bg-white/5">Cancel</button>
            <button onClick={savePhotoEdit} disabled={!photoEdit.cal?.stalls?.length} className="rounded-md bg-brand-500 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-40">Save ({photoEdit.cal?.stalls?.length || 0} spaces)</button>
          </header>
          <div className="min-h-0 flex-1 overflow-auto">
            <AerialDrop key={photoEdit.fresh ? "new" : "edit"} initial={photoEdit.fresh ? null : { blob: photoEdit.blob, calibration: photoEdit.feed.calibration }}
              onReady={(r) => setPhotoEdit((pe) => (!pe ? pe : r ? { ...pe, cal: r.calibration, ...(pe.fresh ? { blob: r.blob, geo: r.geo } : {}) } : pe.fresh ? { ...pe, cal: null } : pe))} />
          </div>
        </div>
      )}
      {leftAsk && parked && (
        <div className="fixed inset-x-3 z-[60] mx-auto flex max-w-md items-center gap-2 rounded-2xl bg-neutral-900/95 px-4 py-3 text-sm text-white shadow-2xl ring-1 ring-white/15"
          style={{ top: "calc(env(safe-area-inset-top) + 76px)" }} role="status">
          <span className="flex-1">Looks like you're driving again. Did you leave {parked.spaceLabel ? `space ${parked.spaceLabel}` : "your spot"}?</span>
          <button type="button" onClick={() => { leaveCar(); setLeftAsk(false); }} className="shrink-0 rounded-full bg-brand-500 px-3 py-1.5 text-xs font-semibold">I've left</button>
          <button type="button" onClick={() => setLeftAsk(false)} className="shrink-0 rounded-full px-3 py-1.5 text-xs ring-1 ring-white/20">No</button>
        </div>
      )}
      {cornersFor && (
        <div className="fixed inset-x-3 z-[60] mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-amber-400 px-4 py-3 text-sm font-semibold text-amber-950 shadow-2xl"
          style={{ top: "calc(env(safe-area-inset-top) + 76px)" }} role="status">
          <span className="flex-1">
            {cornersFor.a ? "Corner 1 set ✓ Now tap where the photo's TOP-RIGHT corner is on the map." : "Tap the map where your photo's TOP-LEFT corner is."}
            <span className="block text-[11px] font-medium opacity-80">The corners of the picture you uploaded (after cropping).</span>
          </span>
          <button type="button" onClick={() => setCornersFor(null)} className="shrink-0 rounded-full bg-amber-950/15 px-3 py-1.5 text-xs font-bold hover:bg-amber-950/25">Cancel</button>
        </div>
      )}
      {!cornersFor && (gateFor || gateDone) && (
        <div className="fixed inset-x-3 z-[60] mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-amber-400 px-4 py-3 text-sm font-semibold text-amber-950 shadow-2xl"
          style={{ top: "calc(env(safe-area-inset-top) + 76px)" }} role="status">
          <span className="flex-1">{gateFor ? `Tap the map where cars drive into ${placeFeeds.find((f) => f.id === gateFor)?.lotName || "the lot"}` : gateDone}</span>
          {gateFor && <button type="button" onClick={() => setGateFor(null)} className="shrink-0 rounded-full bg-amber-950/15 px-3 py-1.5 text-xs font-bold hover:bg-amber-950/25">Cancel</button>}
        </div>
      )}

      <section style={useSheet ? { top: headerBottom } : { height: "max(420px, calc(100vh - 90px))" }}
        className={`${hero ? "hidden" : useSheet ? "fixed inset-x-0 bottom-0" : `relative ${osm || busy ? "order-first" : ""} min-h-0 w-full flex-1 rounded-xl border border-white/[0.06] lg:order-none`} overflow-hidden bg-[radial-gradient(ellipse_at_center,#111a2b_0%,#0b111b_70%)]`}>
        <canvas ref={canvasRef} onPointerDown={() => { if (useSheet && osm && barsOpen && !busy) { document.activeElement?.blur?.(); setBarsOpen(false); } }} className={`block h-full w-full touch-none ${osm ? "" : "opacity-0"}`} aria-label="Map of the complex" />
        {!osm && !busy && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-neutral-300">
            <Building2 className="h-10 w-10 text-brand-300" />
            <p className="max-w-md text-sm">Find a university, hospital or stadium by name: its buildings, roads and parking lots are built in 3D from OpenStreetMap.</p>
            <button
              onClick={async () => {
                setBusy("Loading the Wayne State demo…");
                try { const r = await fetch(`${import.meta.env.BASE_URL || "/"}demo/wayne-state-osm.json`); await openFile(await r.blob(), "Wayne State University"); typed.current = false; setQuery("Wayne State University"); } catch { setError("Could not load the demo"); }
                setBusy("");
              }}
              className="rounded-md border border-brand-400/50 px-3 py-1.5 text-sm text-brand-200 hover:bg-brand-500/10">Load the Wayne State demo</button>
            <button onClick={() => fileRef.current?.click()} className="flex items-center gap-1.5 text-xs text-neutral-400 underline"><FileUp className="h-3.5 w-3.5" /> or open an OpenStreetMap (Overpass JSON) file</button>
          </div>
        )}
        <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={(e) => { openFile(e.target.files?.[0]); e.target.value = ""; }} />
        {loadingMore && (
          <p style={{ top: overlayTop }} className="pointer-events-none absolute left-1/2 flex whitespace-nowrap -translate-x-1/2 items-center gap-2 rounded-full bg-black/65 px-3 py-1 text-xs text-brand-100 ring-1 ring-white/10 backdrop-blur">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading more of the map…
          </p>
        )}
        {osm && !useSheet && (
          <p className="pointer-events-none absolute bottom-12 left-3 max-w-[80%] sm:bottom-2 sm:max-w-[60%] text-[11px] text-neutral-400">
            {touch ? "One finger: move · Two fingers: pinch to zoom, twist to turn, slide up or down to tilt" : "Drag: move · Scroll: zoom · Hold click + scroll, or right-drag: tilt and turn"}
          </p>
        )}
        {occ && !(testFeed && !simOcc && feedOcc.size === 1) /* TEST FEED: no legend box for the pretend camera alone */ && (
          <div style={{ top: overlayTop }} className={`pointer-events-none absolute ${barsFolded ? "left-[68px] max-w-[calc(100%-200px)]" : "left-3 max-w-[70%]"} rounded-xl bg-black/65 px-3 py-2 text-xs text-white ring-1 backdrop-blur ${simOcc ? "ring-amber-400/40" : "ring-brand-400/40"}`}>
            <p className={`flex items-center gap-2 font-semibold ${simOcc ? "text-amber-200" : "text-brand-200"}`}>
              <span className="relative flex h-2 w-2"><span className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${simOcc ? "bg-amber-400" : "bg-green-400"}`} /><span className={`relative inline-flex h-2 w-2 rounded-full ${simOcc ? "bg-amber-400" : "bg-green-400"}`} /></span>
              {simOcc ? `SIMULATED preview · not real camera data${feedOcc.size ? ` (except ${feedOcc.size} LIVE lot${feedOcc.size === 1 ? "" : "s"})` : ""}` : realLive === 0 ? "TEST / DEMO lots · made-up cars, no real camera yet" : `Live from ${realLive} camera${realLive === 1 ? "" : "s"}${realLive < feedOcc.size ? " (others TEST / DEMO)" : ""}`}
              {estimatedCount > 0 && !simOcc && ` · ${estimatedCount} lot${estimatedCount === 1 ? "" : "s"} estimated from the map (grey = not known; taken when a driver checks in)`}
            </p>
            <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-neutral-300">
              <span><span className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: LEVEL_COLOR.plenty }} />Plenty</span>
              <span><span className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: LEVEL_COLOR.filling }} />Filling up</span>
              <span><span className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: LEVEL_COLOR.almost }} />Almost full / full</span>
              {simOcc && <span className="text-neutral-500">updated {new Date(occAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>}
            </p>
          </div>
        )}
        {askMaps && (
          <div role="dialog" aria-label="Open directions in" style={useSheet ? { bottom: `calc(${PEEK} + 12px)` } : undefined}
            className={`absolute z-30 ${useSheet ? "inset-x-3" : "bottom-10 left-3 w-96"} rounded-2xl bg-[#0e1524]/95 p-4 text-white shadow-2xl ring-1 ring-brand-400/40 backdrop-blur`}>
            <div className="flex items-start justify-between">
              <p className="text-base font-semibold">Open directions in</p>
              <button type="button" onClick={() => setAskMaps(null)} aria-label="Close" className="text-neutral-400 hover:text-white"><X className="h-4 w-4" /></button>
            </div>
            <p className="mt-1 text-sm text-neutral-300">We&apos;ll remember your choice.</p>
            <div className="mt-3 flex flex-col gap-2">
              {MAPS_APPS.filter((m) => !m.appleOnly || walkApple).map((m) => (
                <a key={m.id} href={dirUrl(askMaps.at, askMaps.mode, m.id)} target="_blank" rel="noreferrer"
                  onClick={() => { savePref("smartpark.mapsApp", m.id); setMapsApp(m.id); setAskMaps(null); }}
                  className="flex items-center justify-between rounded-xl px-4 py-2.5 text-sm font-semibold ring-1 ring-white/15 hover:bg-white/5">
                  <span className="flex items-center gap-2"><Navigation className="h-4 w-4 text-brand-300" /> {m.label}</span>
                  {m.note && <span className="text-xs font-normal text-neutral-400">{askMaps.mode === "walking" ? "no walking: opens " + (walkApple ? "Apple Maps" : "Google Maps") : m.note}</span>}
                </a>
              ))}
            </div>
          </div>
        )}
        {askPermit && (
          <div role="dialog" aria-label="Do you have a parking permit?" style={useSheet ? { bottom: `calc(${PEEK} + 12px)` } : undefined}
            className={`absolute z-30 ${useSheet ? "inset-x-3" : "bottom-10 left-3 w-96"} rounded-2xl bg-[#0e1524]/95 p-4 text-white shadow-2xl ring-1 ring-brand-400/40 backdrop-blur`}>
            <p className="text-base font-semibold">Do you have a parking permit?</p>
            <p className="mt-1 text-sm text-neutral-300">Some lots{osm?.name ? ` at ${osm.name}` : ""} are only for permit holders. We&apos;ll remember your answer; change it any time in the parking list.</p>
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={() => answerPermit(true)} className="flex-1 rounded-xl bg-brand-500 py-2.5 text-sm font-semibold text-white hover:bg-brand-400">Yes, I have one</button>
              <button type="button" onClick={() => answerPermit(false)} className="flex-1 rounded-xl py-2.5 text-sm font-semibold text-neutral-100 ring-1 ring-white/20 hover:bg-white/5">No</button>
            </div>
          </div>
        )}
        {fullAlert && (
          <div role="alert" style={{ bottom: useSheet ? `calc(${PEEK} + 12px)` : 12 }} className="absolute inset-x-3 z-20 mx-auto max-w-md rounded-xl bg-red-950/90 p-3 text-sm text-white shadow-2xl ring-1 ring-red-400/50 backdrop-blur">
            <button onClick={() => setFullAlert(null)} aria-label="Dismiss" className="absolute right-2 top-2 text-red-200/70 hover:text-white"><X className="h-4 w-4" /></button>
            <p className="pr-6 font-semibold">{fullAlert.lot.name ? `${fullAlert.lot.name} just filled up` : "The lot you picked just filled up"}</p>
            {fullAlert.alt ? (
              <div className="mt-1.5 flex items-center gap-2">
                <p className="min-w-0 flex-1 text-xs text-red-100/90">{fullAlert.alt.lot.name || "The next closest lot"}{occ?.get(fullAlert.alt.lot.id) ? ` has ${occ.get(fullAlert.alt.lot.id).free} free` : " is the next closest"} · {fullAlert.alt.walkMinutes} min walk</p>
                <button onClick={() => { setTrip((t) => (t ? { ...t, chosen: t.options.find((x) => x.lot.id === fullAlert.alt.lot.id) || fullAlert.alt, fly: true } : t)); setFullAlert(null); }}
                  className="shrink-0 rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-red-900">Switch</button>
              </div>
            ) : <p className="mt-1 text-xs text-red-100/90">No other lot nearby has free spaces right now.</p>}
          </div>
        )}
        {barsFolded && (
          <button type="button" aria-label="Search" onClick={() => { setBarsOpen(true); setTimeout(() => goInputRef.current?.focus(), 50); }}
            className="absolute left-3 top-2 z-20 flex h-12 w-12 items-center justify-center rounded-full bg-[#141c2b] text-white shadow-[0_6px_24px_rgba(0,0,0,0.45)] ring-1 ring-white/10">
            <Search className="h-5 w-5" />
            {trip && <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full bg-amber-300 ring-2 ring-[#141c2b]" />}
          </button>
        )}
        {osm && (
          <div style={{ top: overlayTop }} className="absolute right-3 flex gap-1.5">
            <button onClick={() => engine.current?.fit()} className="rounded-lg bg-black/55 p-2 text-neutral-200 ring-1 ring-white/10 backdrop-blur" title="Whole complex"><Crosshair className="h-4 w-4" /></button>
            <button onClick={() => setFlat((f) => !f)} className="min-w-[2.25rem] rounded-lg bg-black/55 px-2 py-1.5 text-xs font-bold text-neutral-100 ring-1 ring-white/10 backdrop-blur"
              title={flat ? "Show in 3D (tilted, building heights)" : "Show in 2D (from above)"} aria-label={flat ? "Switch to 3D view" : "Switch to 2D view"}>{flat ? "3D" : "2D"}</button>
            <button onClick={() => setTheme(theme === "dark" ? "light" : "dark")} className="rounded-lg bg-black/55 p-2 text-neutral-200 ring-1 ring-white/10 backdrop-blur" title="Light / dark">{theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}</button>
          </div>
        )}
        {parked && osm && !carOpen && !picked && peekLine?.kind !== "car" && (
          <button type="button" onClick={findCar} style={useSheet ? { bottom: `calc(${PEEK} + 12px)` } : undefined}
            className={`absolute ${useSheet ? "left-3" : "bottom-10 left-3"} z-10 flex items-center gap-2 rounded-full bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white shadow-xl ring-1 ring-white/20 hover:bg-brand-400 ${fullAlert ? "hidden" : ""}`}>
            <Car className="h-4 w-4" /> Find my car
          </button>
        )}
        {confirmPark && osm && (() => {
          const c = confirmPark.cands[confirmPark.i];
          const lotName = c ? (osm.parking.find((p) => p.id === c.lot.lotId)?.name || c.lot.feed?.lotName || "") : "";
          const guided = c && confirmPark.i === 0 && confirmPark.guidedFirst;
          return (
            <div role="dialog" aria-label="Did you park here?" style={useSheet ? { bottom: `calc(${PEEK} + 12px)` } : undefined}
              className={`absolute ${useSheet ? "inset-x-3" : "bottom-10 left-1/2 w-[23rem] -translate-x-1/2"} z-30 rounded-2xl bg-black/85 p-4 text-white shadow-2xl ring-1 ring-white/10 backdrop-blur`}>
              {confirmPark.picking ? (
                <>
                  <p className="text-lg font-bold">Tap your space on the map</p>
                  <p className="mt-0.5 text-xs text-neutral-300">Zoom in if the spaces are small.</p>
                  <div className="mt-3 flex gap-2">
                    <button onClick={() => setConfirmPark((cf) => ({ ...cf, picking: false, i: 0 }))} className="flex-1 rounded-lg px-3 py-2 text-sm text-neutral-100 ring-1 ring-white/15 hover:bg-white/5">Back</button>
                    <button onClick={confirmSkip} className="flex-1 rounded-lg px-3 py-2 text-sm text-neutral-300 ring-1 ring-white/10 hover:bg-white/5">Skip</button>
                  </div>
                </>
              ) : c && (
                <>
                  <p className="text-xs font-medium uppercase tracking-wide text-yellow-300">Just parked?</p>
                  <p className="mt-0.5 text-xl font-bold">Did you park here?</p>
                  <p className="mt-1 flex items-center gap-2 text-sm">
                    <span className="rounded-lg bg-yellow-400 px-2.5 py-0.5 text-lg font-extrabold text-stone-900 ring-2 ring-stone-900">{c.space.label}</span>
                    {lotName && <span className="truncate text-neutral-200">{lotName}</span>}
                  </p>
                  <p className="mt-1.5 text-xs text-neutral-400">
                    {guided ? "The space you were guided to." : confirmPark.tapped && confirmPark.i === 0 ? "The space you tapped." : `Your phone's location is only accurate to about ${Math.max(3, Math.round(confirmPark.accuracy))} m, so check the yellow space.`}
                    {confirmPark.cands.length > 1 ? ` Guess ${confirmPark.i + 1} of ${confirmPark.cands.length}.` : ""}
                  </p>
                  <div className="mt-3 flex gap-2">
                    <button onClick={confirmYes} className="flex-[2] rounded-lg bg-green-500 px-3 py-2 text-sm font-bold text-green-950 hover:bg-green-400">Yes, that&apos;s my spot</button>
                    <button onClick={confirmNo} className="flex-1 rounded-lg px-3 py-2 text-sm font-semibold text-white ring-1 ring-white/20 hover:bg-white/5">{confirmPark.i + 1 < confirmPark.cands.length ? "No, next" : "No"}</button>
                  </div>
                  <div className="mt-2 flex justify-between text-xs">
                    <button onClick={() => setConfirmPark((cf) => ({ ...cf, picking: true }))} className="text-sky-300 hover:underline">Pick it on the map</button>
                    <button onClick={confirmSkip} className="text-neutral-400 hover:underline">{confirmPark.fallback ? "Skip, just save the lot" : "Skip"}</button>
                  </div>
                </>
              )}
            </div>
          );
        })()}
        {carOpen && parked && osm && (
          <div style={useSheet ? { bottom: `calc(${PEEK} + 12px)` } : undefined} className={`absolute ${useSheet ? "inset-x-3" : "bottom-10 left-3 w-80"} z-10 rounded-xl bg-black/80 p-3 text-sm text-white ring-1 ring-white/10 backdrop-blur`}>
            <button onClick={() => setCarOpen(false)} aria-label="Close" className="absolute right-2 top-2 text-neutral-400 hover:text-white"><X className="h-4 w-4" /></button>
            <div className="flex items-start gap-3 pr-6">
              {parked.photo
                ? <img src={parked.photo} alt="Where you parked" className="h-14 w-14 shrink-0 rounded-lg object-cover ring-1 ring-white/10" />
                : <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-500"><Car className="h-5 w-5" /></span>}
              <div className="min-w-0">
                <p className="font-semibold">Your car · {parked.lotName || "saved spot"}{parked.spaceLabel ? `, space ${parked.spaceLabel}` : ""}</p>
                <p className="text-xs text-neutral-300">Parked {parkedAgo(parked.at)}{parked.place ? ` · ${parked.place}` : ""}</p>
                {parked.note && <p className="mt-0.5 text-xs text-neutral-200">“{parked.note}”</p>}
              </div>
            </div>
            <div className="mt-2.5 flex gap-1.5">
              <a {...dirLink(parked, "walking")}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-brand-500 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-brand-400"><Navigation className="h-3.5 w-3.5" /> Walk back to my car</a>
              <button onClick={leaveCar} className="rounded-md px-2.5 py-1.5 text-xs text-neutral-200 ring-1 ring-white/15 hover:bg-white/5">I&apos;ve left</button>
            </div>
          </div>
        )}
        {picked?.building && !useSheet && (
          <div className="absolute bottom-10 left-3 max-w-[80%] rounded-xl bg-black/70 px-4 py-3 text-sm text-white ring-1 ring-white/10 backdrop-blur">
            <p className="font-semibold">{buildingTitle(picked.building)}</p>
            <p className="text-xs text-neutral-300">{buildingSub(picked.building)}</p>
            <button onClick={() => goTo({ ...picked.building, name: buildingTitle(picked.building) })}
              className="mt-2 flex items-center gap-1.5 rounded-md bg-brand-500 px-2.5 py-1 text-xs font-semibold text-white hover:bg-brand-500"><Car className="h-3.5 w-3.5" /> Park closest to here</button>
            {gateLots.length > 0 && <div className="mt-2 flex flex-col gap-1.5">{gateButtons("py-1.5 text-xs")}</div>}
          </div>
        )}
        {picked && !picked.building && !useSheet && (
          <LotCard lot={picked} engine={engine} o={occ?.get(picked.id)} feed={feedByLot.get(picked.id)} staff={staff} active={feedByLot.get(picked.id)?.id === activeFeedId}
            onPlace={(f, patch) => onPlaceFeed?.(f, patch)} {...gateProps(feedByLot.get(picked.id))} {...cornerProps(feedByLot.get(picked.id))}
            onInside={(f) => { setInsideId(f.id); setPicked(null); }}
            onPark={picked.outer?.length > 0 && !staff ? () => parkInLot(picked) : null} parkedHere={parked?.lotId === picked.id} driveLink={null}
            onAdd={() => onAddFeed?.(osm, picked)} onBuild={onBuildLot ? (f) => onBuildLot(osm, picked, f?.id ? f : null) : null} onOpen={(f) => onOpenFeed?.(f)} onRemove={(f) => onRemoveFeed?.(f)} onClose={() => setPicked(null)} />
        )}
        {staff && feedSetup && (
          <div className="absolute inset-0 z-30 flex flex-col overflow-auto bg-[#0b111b]">
            <section className="sticky top-0 z-10 border-b border-brand-500/30 bg-[#0f1d38]/95 px-4 py-3 text-sm text-brand-50 backdrop-blur">
              <div className="flex flex-wrap items-center gap-2">
                <Video className="h-4 w-4 text-brand-300" />
                <p className="font-semibold">Live feed for {feedSetup.lotName || "this parking lot"} · {feedSetup.placeName}</p>
                <div className="ml-auto flex items-center gap-2">
                  {feedSetup.stage === "aerial" ? (
                    <>
                      <button onClick={onSkipAerial} className="rounded-md px-3 py-1.5 text-xs text-brand-100 ring-1 ring-brand-400/40 hover:bg-white/5">Skip</button>
                      {onSavePhotoLot && (
                        <button onClick={() => aerial && onSavePhotoLot(aerial)} disabled={!aerial?.calibration.stalls.length}
                          className="rounded-md bg-brand-500 px-3 py-1.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40">
                          Save without a camera{aerial?.calibration.stalls.length ? ` (${aerial.calibration.stalls.length} spaces)` : ""}
                        </button>
                      )}
                      <button onClick={() => aerial && onAerialDone(aerial)} disabled={!aerial?.calibration.stalls.length}
                        className="rounded-md px-3 py-1.5 text-sm font-semibold text-brand-100 ring-1 ring-brand-400/40 hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40">
                        Next: add a camera
                      </button>
                    </>
                  ) : (
                    <button onClick={onSaveFeed} disabled={!setupSpaces}
                      className="rounded-md bg-brand-500 px-3 py-1.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40">
                      {feedSetup.aerialCal ? "Next: match the camera to the aerial picture" : "Save feed to lot"}{setupSpaces ? ` (${setupSpaces} spaces)` : ""}
                    </button>
                  )}
                  <button onClick={onCancelFeed} className="rounded-md px-3 py-1.5 text-xs text-brand-100 ring-1 ring-brand-400/40 hover:bg-white/5">Cancel</button>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                {[["aerial", "1 Aerial picture"], ["camera", "2 Camera"], ["link", "3 Match them"]].map(([k, t]) => (
                  <span key={k} className={`rounded-full px-2 py-0.5 ${feedSetup.stage === k ? "bg-brand-500 font-semibold text-white" : "bg-white/5 text-brand-100/60"}`}>{t}</span>
                ))}
              </div>
              <p className="mt-1.5 text-xs text-brand-100/80">
                {feedSetup.stage === "aerial"
                  ? <>Add an aerial picture of the lot (a drone photo is best), then press <b>Next</b>. It becomes the lot&apos;s 3D animation.</>
                  : <>Now the <b>lot&apos;s camera</b>: Webcam, Phone camera, or a photo / video of it. Map its spaces (Find spaces automatically, or draw them).{feedSetup.aerialCal ? " Next you click 4 matching points on the camera and the satellite picture, so the camera's readings land on the right spaces." : ""}</>}
              </p>
            </section>
            {feedSetup.stage === "aerial" ? <AerialDrop key={feedSetup.id} onReady={setAerial} /> : <div className="p-3">{cameraSlot}</div>}
          </div>
        )}
        {liveLots.map((l) => (
          <FeedGuide key={l.feedId} engine={engine} feed={l.feed} lot={l.plan} statuses={l.statuses} placement={l.placement} showPhoto={staff && l.feed.aligning !== false} onPhotoMissing={setPhotoMissing}
            targetId={shownTrip?.chosen?.lot.id === l.lotId ? shownTrip?.target?.spaceId : null} />
        ))}
        {insideFeed && <LiveLotView feed={insideFeed} lotName={osm?.parking.find((p) => p.id === insideFeed.lotId)?.name || insideFeed.lotName} surroundings={insideBuildings}
          trip={insideTrip} onBack={() => { const done = insideTrip && insideFeed ? { feedId: insideFeed.id, spaceId: insideTrip.targetId } : null; if (done && !parked) askWhichSpace({ at: reallyNear ? meAt : null, guided: done }); setInsideId(null); setInsideTrip(null); setAtEntrance(false); setTrip((x) => (x?.locked ? { ...x, locked: null, fly: false } : x)); if (holdNote) releaseHold(); setHoldNote(null); }} />}
        {insideFeed && insideTrip && holdNote && (
          <button type="button" onClick={() => setHoldNote(null)} className="fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-[70] mx-auto max-w-md rounded-xl bg-neutral-900/95 px-3 py-2 text-left text-xs text-neutral-100 shadow-2xl ring-1 ring-white/15">
            {holdNote} <span className="text-neutral-400">(tap to hide)</span>
          </button>
        )}
        <p style={useSheet ? { bottom: `calc(${PEEK} + 6px)` } : undefined} className="absolute bottom-2 right-3 max-w-[90%] rounded bg-black/40 px-1.5 text-right text-[10px] sm:text-[11px] text-neutral-300 lg:bg-transparent lg:px-0 lg:text-neutral-400">
          Map data <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">{ATTRIBUTION}</a>
          <span className="ml-2 text-neutral-500" title="App version">v {(() => { const v = typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "dev"; return useSheet ? v.split(" ")[0] : v; })()}</span>
        </p>
      </section>
    </div>
  );
}

function Stat({ icon: Icon, value, label }) {
  return (
    <div className="rounded-lg bg-white/[0.03] px-1 py-2">
      <p className="flex items-center justify-center gap-1 text-lg font-bold tabular-nums text-white">{Icon && <Icon className="h-4 w-4 text-brand-300" />}{value}</p>
      <p className="text-[10px] leading-tight text-neutral-500">{label}</p>
    </div>
  );
}
