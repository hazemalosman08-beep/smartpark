import React, { useEffect, useMemo, useRef, useState } from "react";
import { approve, discard, draftsFromGeoJson, draftsFromOsm, loadStore, mergeDrafts, parkingPoints, saveStore, toGeoJson, visibleRecords } from "@/lib/world/lotDrafts";

const KIND_LABEL = { mapped: "Mapped (OpenStreetMap)", detected: "Detected", inferred: "Inferred", manual: "Drawn by hand" };

/**
 * SmartPark World: the place's parking lot outlines as reviewable drafts.
 * Staff add the map's lots as drafts, check each on the map, then approve it
 * (which gives it a permanent id). Occupancy stays unknown here: live status
 * comes only from a lot's own cameras or check-ins in the rest of the app.
 */
export default function WorldDrafts({ osm, onShow, staff = false }) {
  const [store, setStore] = useState(() => loadStore());
  const [showInferred, setShowInferred] = useState(false);
  const [note, setNote] = useState("");
  const fileRef = useRef(null);
  useEffect(() => { saveStore(store); }, [store]);
  useEffect(() => { setNote(""); }, [osm?.name]);

  const drafts = useMemo(() => draftsFromOsm(osm), [osm]);
  const points = useMemo(() => parkingPoints(osm), [osm]);
  const place = osm?.name || "";
  const records = useMemo(() => visibleRecords(store, { includeInferred: showInferred, place }), [store, showInferred, place]);
  const others = useMemo(() => visibleRecords(store, { includeInferred: true }).length - visibleRecords(store, { includeInferred: true, place }).length, [store, place]);
  const pending = drafts.filter((d) => !store.records[d.key]).length;

  const addDrafts = () => {
    const r = mergeDrafts(store, drafts);
    setStore(r.store);
    setNote(`${r.added} new draft${r.added === 1 ? "" : "s"}, ${r.updated} refreshed${r.keptApproved ? `, ${r.keptApproved} approved kept as they are` : ""}.`);
  };
  const exportFile = () => {
    const blob = new Blob([JSON.stringify(toGeoJson(store, { includeInferred: showInferred, place }), null, 1)], { type: "application/geo+json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${(place || "smartpark").replace(/[^\w-]+/g, "-").toLowerCase()}-lots.geojson`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const importFile = async (file) => {
    if (!file) return;
    let json = null;
    try { json = JSON.parse(await file.text()); } catch { setNote("That file is not JSON."); return; }
    const { drafts: incoming, rejected } = draftsFromGeoJson(json, { fileName: file.name });
    const r = mergeDrafts(store, incoming.map((d) => ({ ...d, place: d.place || place })));
    setStore(r.store);
    setNote(`Imported as drafts: ${r.added} new, ${r.updated} refreshed${r.keptApproved ? `, ${r.keptApproved} approved kept` : ""}.${rejected.length ? ` Not imported (${rejected.length}): ${rejected.slice(0, 3).join("; ")}${rejected.length > 3 ? "…" : ""}` : ""}`);
  };

  if (!osm) return null;
  return (
    <section className="rounded-xl border border-neutral-800 bg-neutral-900/60 p-2 text-sm" aria-label="Parking lot drafts">
      <p className="px-2 py-1 text-[11px] uppercase tracking-[0.18em] text-neutral-500">Lot outlines for review</p>
      <p className="px-2 pb-2 text-xs text-neutral-400">
        {drafts.length} lot outline{drafts.length === 1 ? "" : "s"} mapped on this site{points.length ? `; ${points.length} more parking place${points.length === 1 ? " is" : "s are"} mapped only as a point (not listed)` : ""}.
        Occupancy is unknown until a camera or check-ins report it.
      </p>
      {staff && (
        <div className="flex flex-wrap gap-1.5 px-2 pb-2">
          <button type="button" onClick={addDrafts} disabled={!pending && !drafts.length}
            className="rounded-md bg-brand-500 px-2.5 py-1 text-xs font-semibold text-white hover:bg-brand-400 disabled:opacity-40">
            {pending ? `Add ${pending} as drafts` : "Refresh drafts"}
          </button>
          <button type="button" onClick={exportFile} disabled={!records.length} className="rounded-md px-2.5 py-1 text-xs text-neutral-200 ring-1 ring-white/15 hover:bg-white/5 disabled:opacity-40">Export GeoJSON</button>
          <button type="button" onClick={() => fileRef.current?.click()} className="rounded-md px-2.5 py-1 text-xs text-neutral-200 ring-1 ring-white/15 hover:bg-white/5">Import GeoJSON</button>
          <input ref={fileRef} type="file" accept=".geojson,.json,application/geo+json,application/json" className="hidden" aria-label="Import GeoJSON"
            onChange={(e) => { importFile(e.target.files?.[0]); e.target.value = ""; }} />
          <label className="ml-auto flex items-center gap-1 text-xs text-neutral-400">
            <input type="checkbox" checked={showInferred} onChange={(e) => setShowInferred(e.target.checked)} /> Show inferred
          </label>
        </div>
      )}
      {note && <p className="mx-2 mb-2 rounded bg-white/5 px-2 py-1 text-xs text-neutral-300" role="status">{note}</p>}
      {records.map((r) => (
        <div key={r.key} className="flex items-center gap-2 rounded px-2 py-1.5 hover:bg-white/5">
          <button type="button" onClick={() => onShow?.(r)} className="min-w-0 flex-1 text-left">
            <span className="block truncate text-neutral-200">{r.name || "Unnamed lot"}</span>
            <span className="block truncate text-[11px] text-neutral-500">
              {r.status === "approved" ? `Approved · ${r.id}` : "Draft"} · {KIND_LABEL[r.geometryKind] || r.geometryKind}
              {r.geometryConfidence != null ? ` · geometry ${Math.round(r.geometryConfidence * 100)}%` : ""}
              {" · "}{r.capacity != null ? `${r.capacity} spaces (source)` : "capacity not mapped"}
              {r.accessible != null ? ` · ${r.accessible || "no"} accessible (source)` : ""}
              {" · occupancy unknown"}
            </span>
          </button>
          {staff && r.status === "draft" && (
            <>
              <button type="button" onClick={() => setStore((s) => approve(s, r.key))} className="shrink-0 rounded bg-green-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-green-500" title="I checked this outline on the map">Approve</button>
              <button type="button" onClick={() => setStore((s) => discard(s, r.key))} className="shrink-0 rounded px-1.5 py-0.5 text-[11px] text-neutral-400 ring-1 ring-white/10 hover:bg-white/5" aria-label={`Remove draft ${r.name || ""}`}>✕</button>
            </>
          )}
        </div>
      ))}
      {!records.length && <p className="px-2 pb-1 text-xs text-neutral-500">{staff ? "No drafts yet for this place." : "No reviewed lot outlines here yet."}</p>}
      {others > 0 && <p className="px-2 pt-1 text-[11px] text-neutral-500">{others} more saved for other places.</p>}
    </section>
  );
}
