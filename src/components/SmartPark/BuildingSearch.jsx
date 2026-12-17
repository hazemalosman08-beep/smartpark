import React, { useEffect, useMemo, useRef, useState } from "react";
import { Building2, ChevronRight, Globe2, Search, X } from "lucide-react";
import { searchPlaces } from "@/lib/osm";
import { detroitBuildings, findBuildings, mapBuildings, onlineBuildings, orchardBuildings } from "@/lib/world/buildingSearch";

const scopes = [["all", "All"], ["occ", "Orchard Ridge"], ["wsu", "Wayne State"]];
let detroit;
function localIndex() {
  if (!detroit) {
    detroit = fetch(`${import.meta.env.BASE_URL}demo/wayne-state-osm.json`)
      .then(r => r.json()).then(data => detroitBuildings(data.elements))
      .catch(error => { detroit = null; throw error; });
  }
  return detroit;
}

export default function BuildingSearch({ map, buildings, heights, onClose, onSelect }) {
  const dialog = useRef(null);
  const request = useRef(null);
  const [text, setText] = useState("");
  const [scope, setScope] = useState("all");
  const [online, setOnline] = useState([]);
  const [status, setStatus] = useState("");
  const [district, setDistrict] = useState(null);
  const [origin] = useState(() => map.getCenter().toArray());
  const [visible, setVisible] = useState(() => {
    try { return mapBuildings(map); } catch { return []; }
  });
  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    let gone = false;
    localIndex().then(rows => { if (!gone) setDistrict(rows); })
      .catch(() => { if (!gone) setDistrict([]); });
    return () => { gone = true; request.current?.abort(); el.close(); };
  }, []);

  const items = useMemo(() => [
    ...orchardBuildings(buildings, heights), ...(district || []), ...visible, ...online,
  ], [buildings, heights, district, visible, online]);
  const matches = useMemo(() => findBuildings(items, text, scope, origin), [items, text, scope, origin]);
  const reset = () => {
    request.current?.abort();
    setOnline([]);
    setStatus("");
    dialog.current?.querySelector("ul")?.scrollTo(0, 0);
  };
  const searchOnline = async () => {
    if (text.trim().length < 2) return;
    reset();
    const controller = new AbortController();
    request.current = controller;
    setStatus("Searching OpenStreetMap…");
    try {
      const places = await searchPlaces(text, { near: { lon: origin[0], lat: origin[1] }, signal: controller.signal, limit: 12 });
      if (controller.signal.aborted) return;
      const found = onlineBuildings(places);
      setOnline(found);
      setStatus(found.length ? "Online results included" : "No online buildings found. Try adding a campus or city.");
    } catch {
      if (!controller.signal.aborted) setStatus("Online search is unavailable. Local buildings still work.");
    }
  };
  return (
    <dialog ref={dialog} aria-labelledby="building-title" onCancel={onClose}
      onClick={e => { if (e.target === dialog.current) onClose(); }}
      className="m-auto w-[min(94vw,490px)] max-w-none overflow-hidden rounded-3xl bg-[#111c22] p-0 text-white shadow-2xl ring-1 ring-white/10 backdrop:bg-slate-950/60">
      <div className="flex h-[min(88dvh,630px)] flex-col p-4">
        <div className="mb-3 flex items-center gap-2">
          <Building2 className="h-5 w-5 text-emerald-300" />
          <h2 id="building-title" className="flex-1 text-lg font-semibold">Find a building</h2>
          <button type="button" onClick={onClose} aria-label="Close building search" className="grid h-10 w-10 place-items-center rounded-full bg-white/5 hover:bg-white/10"><X size={18} /></button>
        </div>
        <form className="flex min-h-12 items-center gap-2 rounded-xl bg-white/5 px-3 ring-1 ring-white/15 focus-within:ring-emerald-300"
          onSubmit={e => { e.preventDefault(); if (matches.length) onSelect(matches[0]); else if (scope === "all") searchOnline(); }}>
          <Search size={17} className="shrink-0 text-slate-400" />
          <input autoFocus type="search" aria-label="Building name or letter" placeholder="Building name or letter" value={text} maxLength={120}
            onChange={e => { reset(); setText(e.target.value); }} className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-slate-400" />
        </form>
        <div className="my-3 flex gap-1.5 text-xs font-semibold">
          {scopes.map(([key, label]) => (
            <button key={key} type="button" aria-pressed={scope === key} onClick={() => { reset(); setScope(key); }}
              className={`min-h-10 rounded-full px-2.5 sm:px-4 ${scope === key ? "bg-emerald-300 text-emerald-950" : "bg-white/5 text-slate-200 hover:bg-white/10"}`}>{label}</button>
          ))}
        </div>
        <ul className="min-h-0 flex-1 divide-y divide-white/10 overflow-y-auto overscroll-contain">
          {matches.map(b => (
            <li key={b.name + b.centre.join(",")}>
              <button type="button" onClick={() => onSelect(b)} className="flex w-full items-center gap-3 rounded-lg px-1 py-3 text-left hover:bg-white/5">
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{b.name}</span>
                  <span className="mt-0.5 block text-xs text-slate-400">{b.detail}</span>
                </span>
                <ChevronRight className="shrink-0 text-emerald-300" size={17} />
              </button>
            </li>
          ))}
          {!matches.length && <li className="py-5 text-sm text-slate-300">{!district ? "Loading buildings…" : scope === "all" ? "No local match. Add the campus or city and search online." : "No match on this campus. Try another name or select All."}</li>}
        </ul>
        <p role="status" className="text-xs text-slate-300">{status || (district?.length === 0 ? "Wayne State directory unavailable." : "")}</p>
        {scope === "all" && text.trim().length >= 2 && (
          <button type="button" onClick={searchOnline} disabled={status.startsWith("Searching")}
            className="mt-2 flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-400/10 text-sm font-semibold text-emerald-300 hover:bg-emerald-400/20">
            <Globe2 size={16} /> Search online
          </button>
        )}
        <p className="mt-3 text-[11px] text-slate-400">Choose a building for nearby parking · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">© OpenStreetMap</a></p>
      </div>
    </dialog>
  );
}
