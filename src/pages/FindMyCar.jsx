import React, { useEffect, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, CarFront, Loader2, Search, Box, Camera } from "lucide-react";
import { db } from "@/lib/localStore";
import { loadLotLayout } from "@/lib/lotLayout";
import { LOCATION_STATUS, formatClock, formatDuration } from "@/lib/vehicleSessions";
import FindCarMap from "@/components/SmartPark/FindCarMap";
import WalkGuide from "@/components/SmartPark/WalkGuide";
import CarLens from "@/components/SmartPark/CarLens";
const MosqueFinder = React.lazy(() => import("@/components/SmartPark/MosqueFinder"));
const FinderDemo = React.lazy(() => import("@/components/SmartPark/FinderDemo"));
import { getParked, parkedAgo, walkBackUrl, clearParked } from "@/lib/parkedCar";
import { loadMyCar } from "@/hooks/useGuidance";

// Drivers only: look up the temporary visual ID from the entry display and see
// where the car is. Nothing else about the lot is exposed here.
const normalizeId = (value) => {
  const raw = String(value || "")
    .trim()
    .toUpperCase();
  if (!raw) return "";
  if (/^SP-\d+$/.test(raw)) return raw;
  const digits = raw.replace(/\D/g, "");
  return digits ? `SP-${digits}` : raw;
};

export default function FindMyCar() {
  const [params] = useSearchParams();
  if (params.get("test") === "mosque") {
    return (
      <React.Suspense fallback={<p className="p-6">Opening the mosque practice lot…</p>}>
        <MosqueFinder />
      </React.Suspense>
    );
  }
  return <SavedCarFinder />;
}

function SavedCarFinder() {
  // The car the driver guide saw you park (on this device) is filled in.
  const [parked, setParked] = useState(() => {
    try {
      return getParked();
    } catch {
      return null;
    }
  });
  const [tracked, setTracked] = useState(loadMyCar);
  const [query, setQuery] = useState(() => tracked?.vehicle_id || "");
  const usePin = parked && (!tracked || parked.at >= Date.parse(tracked.at));
  const [view, setView] = useState(() => (usePin && parked.spaceLabel && parked.layout ? "lot" : ""));
  const close = React.useCallback(() => setView(""), []);
  const car = React.useMemo(
    () =>
      usePin
        ? {
            point: [parked.lon, parked.lat],
            lotName: parked.lotName,
            label: parked.spaceLabel,
            layout: parked.layout,
            plan: parked.walkPlan,
            saved: true,
          }
        : null,
    [parked, usePin],
  );
  const [session, setSession] = useState(null);
  const [searched, setSearched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [layout, setLayout] = useState(null);

  useEffect(() => {
    loadLotLayout()
      .then((value) => setLayout(value))
      .catch(() => setLayout(null));
  }, []);

  const search = async (event) => {
    event.preventDefault();
    const id = normalizeId(query);
    if (!id) return;
    setBusy(true);
    setError(null);
    setSearched(true);
    try {
      const page = await db.ParkingSession.filter({ vehicle_id: id }, { sort: "-entry_time", limit: 1 });
      setSession(page.items?.[0] || null);
    } catch (err) {
      setError(err?.message || "Could not look up that vehicle");
      setSession(null);
    } finally {
      setBusy(false);
    }
  };

  if (usePin && parked.mosqueArea) return <Navigate to="/mosque?view=car" replace />;
  const tone = session ? LOCATION_STATUS[session.location_status] || LOCATION_STATUS.unknown : null;
  const onSite = session?.status === "active";

  return (
    <div className="min-h-screen bg-[#0b111b] text-white">
      <div className="mx-auto max-w-3xl px-4 py-8 sm:py-12" inert={view === "camera" ? "" : undefined}>
        <Link
          to="/"
          className="mb-8 inline-flex items-center gap-1.5 text-xs text-neutral-400 transition-colors hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to the map
        </Link>

        <p className="text-[10px] font-semibold tracking-[0.28em] text-neutral-500">SMARTPARK</p>
        <h1 className="mt-2 font-heading text-3xl font-bold tracking-tight sm:text-4xl">Find my car</h1>
        {(parked || tracked?.spot_label) && (
          <section className="mt-6 rounded-2xl border border-white/10 bg-[#102529] p-5">
            <p className="text-xs font-medium text-[#54edc1]">
              Saved on this device · {parkedAgo(usePin ? parked.at : Date.parse(tracked.at))}
            </p>
            <h2 className="mt-2 text-xl font-semibold">
              {usePin
                ? [parked.lotName || "Saved location", parked.spaceLabel].filter(Boolean).join(" · ")
                : "Space " + tracked.spot_label}
            </h2>
            {car?.label && (
              <div className="mt-4 flex flex-wrap gap-2">
                {(car.layout || car.plan) && (
                  <button
                    type="button"
                    className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-[#60edc1] px-4 text-sm font-bold text-[#072922]"
                    onClick={() => setView("lot")}
                  >
                    <Box size={18} />
                    {car.layout ? "Explore 3D lot" : "Walking map"}
                  </button>
                )}
                <button
                  type="button"
                  className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-white/10 px-4 text-sm font-semibold"
                  onClick={() => setView("camera")}
                >
                  <Camera size={18} />
                  Camera
                </button>
              </div>
            )}
            {usePin && !car.label && (
              <p className="mt-3 text-sm text-slate-300">
                Only the lot was saved. Confirm a space in guidance to use the car marker.
              </p>
            )}
            {usePin && (
              <a
                className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-[#54edc1]"
                href={walkBackUrl(parked)}
                target="_blank"
                rel="noreferrer"
              >
                {parked.spaceLabel ? "Walk back to my car" : "Walk back to this lot"}
              </a>
            )}
            <button
              className="ml-3 min-h-11 text-sm text-slate-300"
              onClick={() => {
                if (usePin) {
                  clearParked();
                  setParked(null);
                } else {
                  try {
                    localStorage.removeItem("smartpark.myCar");
                  } catch {
                    /* blocked */
                  }
                  setTracked(null);
                  setQuery("");
                }
              }}
            >
              Forget
            </button>
          </section>
        )}
        {car && view === "lot" && <WalkGuide parked={car} returning onExit={close} />}
        {car && view === "camera" && <CarLens car={car} close={close} />}
        {view === "demo" && (
          <React.Suspense fallback={<p>Loading practice lot…</p>}>
            <FinderDemo onExit={close} />
          </React.Suspense>
        )}
        <button
          type="button"
          className="mt-6 flex min-h-14 w-full items-center gap-3 rounded-2xl border border-emerald-300/20 bg-emerald-300/10 px-4 py-3 text-left text-emerald-200"
          onClick={() => setView("demo")}
        >
          <Box size={25} />
          <span>
            <b className="block text-sm">Try the 3D lot</b>
            <span className="block text-xs text-slate-300">Simulated car · Look around or use your camera</span>
          </span>
        </button>
        <p className="mt-5 max-w-xl text-sm leading-relaxed text-neutral-400">
          Have a temporary vehicle ID? Enter it to check where the camera last saw your car.
        </p>

        <form onSubmit={search} className="mt-6 flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label="Temporary vehicle ID"
              placeholder="SP-1042"
              inputMode="numeric"
              className="w-full rounded-xl border border-neutral-800 bg-[#121a27] py-3 pl-10 pr-3 font-mono text-base tracking-wider text-white placeholder:text-neutral-600 focus:border-brand-500 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={busy || !query.trim()}
            className="flex items-center justify-center gap-2 rounded-xl bg-brand-500 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-brand-400 disabled:opacity-40"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CarFront className="h-4 w-4" />}
            Find
          </button>
        </form>

        {error && (
          <p className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            {error}
          </p>
        )}

        {searched && !busy && !session && !error && (
          <div className="mt-6 rounded-2xl border border-dashed border-neutral-700 px-5 py-8 text-center">
            <p className="text-sm text-neutral-300">No vehicle with that ID</p>
            <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-neutral-500">
              Check the ID on the entry display. Temporary IDs are only kept for the time a vehicle stays in the
              lot.
            </p>
          </div>
        )}

        {session && (
          <div className="mt-6 overflow-hidden rounded-2xl border border-neutral-800 bg-[#121a27]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-800 px-5 py-4">
              <div>
                <p className="font-mono text-xl font-bold text-brand-300">{session.vehicle_id}</p>
                <p className="mt-0.5 text-[11px] text-neutral-500">Temporary visual ID · not a licence plate</p>
              </div>
              <span
                className={`rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${tone.border} ${tone.bg} ${tone.text}`}
              >
                {tone.label}
              </span>
            </div>

            <div className="grid gap-4 px-5 py-4 sm:grid-cols-3">
              <div>
                <p className="text-[9px] tracking-widest text-neutral-500">LAST PARKED SPACE</p>
                <p className="mt-1 text-lg font-bold text-white">{session.spot_label || "Not parked"}</p>
                <p className="text-[11px] text-neutral-500">
                  {session.zone ? `Zone ${session.zone}` : "Zone unknown"}
                </p>
              </div>
              <div>
                <p className="text-[9px] tracking-widest text-neutral-500">LAST SEEN</p>
                <p className="mt-1 text-lg font-bold text-white">{formatClock(session.last_seen_at)}</p>
                <p className="text-[11px] text-neutral-500">
                  {onSite ? "Still in the lot" : `Left at ${formatClock(session.exit_time)}`}
                </p>
              </div>
              <div>
                <p className="text-[9px] tracking-widest text-neutral-500">CONFIDENCE</p>
                <p className="mt-1 text-lg font-bold text-white">
                  {Number.isFinite(session.confidence) && session.confidence > 0
                    ? `${Math.round(session.confidence * 100)}%`
                    : "—"}
                </p>
                <p className="text-[11px] text-neutral-500">
                  On site {formatDuration(session.entry_time, session.exit_time || Date.now())}
                </p>
              </div>
            </div>

            <div className="px-5 pb-5">
              <FindCarMap layout={layout} session={session} />
              {session.location_status !== "confirmed" && (
                <p className="mt-3 rounded-lg border border-yellow-500/30 bg-yellow-500/5 px-3 py-2 text-[11px] leading-relaxed text-yellow-200">
                  This location is estimated. A camera has not confirmed the car in this space, so treat it as a
                  guide rather than an exact spot.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
