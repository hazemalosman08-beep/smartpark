import React, { useMemo, useState } from "react";
import { X } from "lucide-react";
import { buildLot, MOSQUE_PRESET } from "@/lib/vision/lotBuilder";

const field = "w-full rounded-md border border-neutral-700 bg-neutral-900 px-2.5 py-1.5 text-sm text-white focus:border-brand-400 focus:outline-none";

/**
 * "Build a lot by hand": how many rows, how many spaces in each, where the
 * building and the entrance are. A preview updates as you type; Build makes it
 * the lot plan (Lot plan and Driver tabs, with the guided route).
 */
export default function LotBuilder({ onBuild, onClose, initial = null, lotName = "" }) {
  // Lots side by side: each with its own rows; stretch spreads shorter rows over the full width.
  const [sections, setSections] = useState(() => (initial?.sections || [{ counts: [12, 12, 10], stretch: false }]).map((sec) => ({ rows: sec.counts.map(String), stretch: Boolean(sec.stretch) })));
  const [buildingSide, setBuildingSide] = useState(initial?.buildingSide || "bottom");
  const [entranceSide, setEntranceSide] = useState(initial?.entranceSide || "left");
  const [accessible, setAccessible] = useState(String(initial?.accessible ?? 2));
  const [buildingName, setBuildingName] = useState(initial?.buildingName || "Main building");
  const options = { sections: sections.map((sec) => ({ counts: sec.rows, stretch: sec.stretch })), buildingSide, entranceSide, accessible: Number(accessible) || 0, buildingName };
  const cal = useMemo(() => buildLot(options), [JSON.stringify(options)]);
  const editSection = (k, f) => setSections((all) => all.map((sec, j) => (j === k ? f(sec) : sec)));
  const setCount = (k, n) => editSection(k, (sec) => ({ ...sec, rows: Array.from({ length: n }, (_, i) => sec.rows[i] ?? sec.rows[sec.rows.length - 1] ?? "10") }));
  // Row letters run on across the lots (A, B, C in the first, D... in the next).
  const firstRow = (k) => sections.slice(0, k).reduce((t, sec) => t + sec.rows.length, 0);
  const applyPreset = (p) => {
    setSections((p.sections || [{ counts: p.counts, stretch: false }]).map((sec) => ({ rows: sec.counts.map(String), stretch: Boolean(sec.stretch) }))); setBuildingSide(p.buildingSide); setEntranceSide(p.entranceSide);
    setAccessible(String(p.accessible)); setBuildingName(p.buildingName);
  };
  const total = cal ? cal.stalls.length : 0;
  const pt = (p) => `${p.x},${p.y}`;
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4" role="dialog" aria-label="Build a lot by hand">
      <div className="max-h-[92vh] w-full max-w-3xl overflow-auto rounded-t-2xl bg-[#0e1524] p-4 text-white shadow-2xl ring-1 ring-white/10 sm:rounded-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Build a lot by hand{lotName ? <span className="font-normal text-neutral-400"> · {lotName}</span> : null}</h2>
            <p className="text-xs text-neutral-400">Count the rows of spaces and how many spaces each row has. Rows are paired back to back with a drive lane between pairs.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-1.5 text-neutral-400 hover:bg-white/5 hover:text-white"><X className="h-4 w-4" /></button>
        </div>
        <div className="mt-3 grid gap-4 md:grid-cols-[260px_minmax(0,1fr)]">
          <div className="flex flex-col gap-3 text-sm">
            <button type="button" onClick={() => applyPreset(MOSQUE_PRESET)} className="self-start rounded-full px-3 py-1 text-xs font-medium text-brand-200 ring-1 ring-brand-400/40 hover:bg-brand-500/10">Use my mosque&apos;s lots (front lot + east lot)</button>
            {sections.map((sec, k) => (
              <fieldset key={k} className="flex flex-col gap-2 rounded-lg p-2.5 ring-1 ring-white/10">
                <div className="flex items-center justify-between">
                  <legend className="text-xs font-semibold text-neutral-200">{k === 0 ? "Lot by the building" : `Lot ${k + 1} (to the ${entranceSide === "left" ? "right" : "left"})`}</legend>
                  {sections.length > 1 && <button type="button" onClick={() => setSections((all) => all.filter((_, j) => j !== k))} className="text-xs text-neutral-400 hover:text-red-300">Remove</button>}
                </div>
                <label className="flex flex-col gap-1">
                  <span className="text-xs text-neutral-400">Rows of spaces</span>
                  <input type="number" min={1} max={20} value={sec.rows.length} onChange={(e) => setCount(k, Math.max(1, Math.min(20, Number(e.target.value) || 1)))} className={field} aria-label={`Rows of spaces in lot ${k + 1}`} />
                </label>
                <span className="text-xs text-neutral-400">Spaces in each row (farthest from the building first)</span>
                {sec.rows.map((v, i) => (
                  <label key={i} className="flex items-center gap-2">
                    <span className="w-14 text-xs text-neutral-400">Row {String.fromCharCode(65 + firstRow(k) + i)}</span>
                    <input type="number" min={0} max={200} value={v} onChange={(e) => editSection(k, (s0) => ({ ...s0, rows: s0.rows.map((x, j) => (j === i ? e.target.value : x)) }))} className={field} />
                  </label>
                ))}
                <label className="flex items-center gap-2 text-xs text-neutral-300">
                  <input type="checkbox" checked={sec.stretch} onChange={(e) => editSection(k, (s0) => ({ ...s0, stretch: e.target.checked }))} />
                  Shorter rows go all the way across
                </label>
              </fieldset>
            ))}
            <button type="button" onClick={() => setSections((all) => [...all, { rows: ["20", "20"], stretch: false }])} className="self-start rounded-lg px-3 py-1.5 text-xs text-neutral-200 ring-1 ring-white/15 hover:bg-white/5">+ Add another lot next to it</button>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-xs text-neutral-400">Building is</span>
                <select value={buildingSide} onChange={(e) => setBuildingSide(e.target.value)} className={field}><option value="bottom">below the rows</option><option value="top">above the rows</option></select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs text-neutral-400">Entrance on the</span>
                <select value={entranceSide} onChange={(e) => setEntranceSide(e.target.value)} className={field}><option value="left">left</option><option value="right">right</option></select>
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-xs text-neutral-400">Building name</span>
                <input value={buildingName} onChange={(e) => setBuildingName(e.target.value)} maxLength={40} className={field} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs text-neutral-400">Accessible ♿</span>
                <input type="number" min={0} max={40} value={accessible} onChange={(e) => setAccessible(e.target.value)} className={field} />
              </label>
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <div className="overflow-hidden rounded-xl bg-[#121a27] ring-1 ring-white/10">
              {cal ? (
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ aspectRatio: String(cal.aspect) }} className="block w-full" aria-label="Preview of the lot">
                  {cal.footprints.map((f) => <polygon key={f.id} points={f.points.map(pt).join(" ")} fill="#3b4756" stroke="#93a4b8" strokeWidth="0.3" vectorEffect="non-scaling-stroke" />)}
                  {cal.lanes.map((l) => <polyline key={l.id} points={l.points.map(pt).join(" ")} fill="none" stroke="#2f76f6" strokeOpacity="0.5" strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />)}
                  {cal.stalls.map((s) => <polygon key={s.id} points={s.poly.map(pt).join(" ")} fill={s.kind === "accessible" ? "rgba(59,130,246,0.55)" : "rgba(34,197,94,0.45)"} stroke="#fff" strokeOpacity="0.8" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
                  <circle cx={cal.entrance.x} cy={cal.entrance.y} r="1.6" fill="#f8fafc" />
                  <circle cx={cal.building.x} cy={cal.building.y} r="1.6" fill="#f59e0b" />
                </svg>
              ) : <p className="p-6 text-center text-sm text-neutral-400">Give at least one row a number of spaces.</p>}
            </div>
            <p className="text-xs text-neutral-400">
              {cal ? <>{total} spaces · about {cal.handBuilt.widthM} × {cal.handBuilt.lengthM} m · <span className="text-white">white dot</span> = entrance, <span className="text-amber-300">orange</span> = {buildingName || "building"} door, <span className="text-blue-300">blue</span> = accessible</> : null}
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={onClose} className="rounded-lg px-3 py-2 text-sm text-neutral-200 ring-1 ring-white/15 hover:bg-white/5">Cancel</button>
              <button type="button" disabled={!cal} onClick={() => onBuild(cal)} className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-400 disabled:opacity-40">Build this lot</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
