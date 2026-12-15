import React, { useEffect, useMemo, useRef, useState } from "react";
import { mountSmartPark } from "@/lib/world/vendor/mountSmartPark.js";
import { READING_MAX_AGE_MS } from "@/lib/campusFeeds";
import { approve, discard, draftFromWorldLot, draftsFromWorldExport, loadStore, mergeDrafts, osmIdOf, saveStore, spaceKind, toGeoJson, visibleRecords } from "@/lib/world/lotDrafts";

// SmartPark World (public/smartpark-world, the supplied build) inside the app.
// The module runs in a same-origin frame; its events come here:
// - onLot / onSpace: the selection, shown in the panel below the map.
// - onDraft / onLayout / onExport: unverified geometry, into the review list.
//   Nothing becomes approved (with permanent ids) until staff press Approve,
//   and an approved lot is never overwritten by a later preview or restore.
// index.html named outright: a dev server would answer the bare folder with the app's own page.
const SRC = `${import.meta.env.BASE_URL || "/"}smartpark-world/index.html`;
const KIND = { mapped: "OpenStreetMap outline", traced: "traced from a photo", manual: "drawn by hand", detected: "detected" };
const SPACE_KIND = { detected: "detected paint", estimated: "estimates", manual: "manual", inferred: "inferred (hidden)" };

const countKinds = (spaces = []) => spaces.reduce((m, s) => ({ ...m, [s.kind]: (m[s.kind] || 0) + 1 }), {});
const kindsText = (spaces, includeInferred) => Object.entries(countKinds(spaces))
  .filter(([k]) => includeInferred || k !== "inferred")
  .map(([k, n]) => `${n} ${SPACE_KIND[k] || k}`).join(" · ") || "no spaces";

export default function WorldExplore({ feeds = [], staff = true }) {
  const hostRef = useRef(null);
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
    viewer.ready.then((api) => { if (gone) return; apiRef.current = api; clearTimeout(timer); setState("ready"); })
      .catch((e) => { if (!gone) { clearTimeout(timer); setState("error"); setError(e.message || "The world map could not start."); } });
    return () => { gone = true; clearTimeout(timer); apiRef.current = null; viewer.destroy(); };
  }, []);

  // Live status only from this app's own cameras, only for an approved lot
  // that is the same map lot the camera was linked to.
  const record = lot ? store.records[`smartpark-world:${lot.id}`] : null;
  const live = useMemo(() => {
    if (!lot || record?.status !== "approved") return null;
    const osmId = osmIdOf(lot.id, lot.source);
    if (!osmId) return null;
    const f = feeds.find((x) => x.camera && x.reading?.total && (x.lotId === osmId || (x.lotIds || []).includes(osmId)));
    if (!f) return null;
    return { free: f.reading.free, total: f.reading.total, stale: Date.now() - f.reading.at > READING_MAX_AGE_MS };
  }, [lot, record, feeds]);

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
      <div className="relative w-full" style={{ height: "max(480px, calc(100dvh - 96px))" }}>
        <div ref={hostRef} className="absolute inset-0" data-testid="world-host" />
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
                {live ? <span className={live.stale ? "text-amber-200" : "text-green-300"}>Live from this lot&apos;s camera: {live.free} free of {live.total}{live.stale ? " (reading is old)" : ""}</span>
                  : <span className="text-neutral-400">Occupancy unknown{!staff ? " (no live camera on this lot yet; see Live camera lots)" : record?.status === "approved" ? " (no camera linked to this lot)" : " (approve the lot first; then a camera on the same map lot can report it)"}.</span>}
              </p>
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
    </div>
  );

  function review1(l) {
    const r = draftFromWorldLot(l, { event: "selected" });
    if (!r.draft) { setNote(r.rejected); return; }
    setStore((s) => { const m = mergeDrafts(s, [r.draft]); setNote(m.keptApproved ? "Already approved: kept as it is." : `${r.draft.name || r.draft.sourceId} added for review.`); return m.store; });
  }
}
