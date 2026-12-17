import React, { useMemo, useState } from "react";
import { availability } from "@/lib/availability";
import { occupancyHours } from "@/lib/cameraHistory";

// Show the staff member only the space label until the independent check.
export default function CameraChecks({ feeds, now }) {
  const ids = feeds.filter(f => (f.camera || f.cameraLot) && !f.demo && !f.test).map(f => f.id).join(",");
  const minute = Math.floor(now / 60000);
  const hours = useMemo(() => occupancyHours(ids.split(",")), [ids, minute]);
  const [sample, setSample] = useState(null);
  const [checks, setChecks] = useState({});
  const [selected, setSelected] = useState(null);
  if (!ids) return null;
  const start = () => {
    const spots = [];
    for (const f of feeds) {
      if (!ids.split(",").includes(f.id) || availability(f, now).state !== "live") continue;
      const labels = new Map((f.calibration?.stalls || []).map(s => [s.id, s.label || s.id]));
      for (const [id, value] of f.reading.spaces || []) {
        if (labels.has(id) && ["o","f"].includes(value)) spots.push({ key: JSON.stringify([f.id,id]), lot: f.lotName, label: labels.get(id), value, at: f.reading.at });
      }
    }
    setChecks({});
    setSample(spots);
  };
  const answers = (sample || []).filter(x => checks[x.key]);
  const matches = answers.filter(x => x.value === checks[x.key]).length;
  const falseFree = answers.filter(x => x.value === "f" && checks[x.key] === "o").length;
  const time = at => new Date(at).toLocaleTimeString([], {hour:"numeric", minute:"2-digit"});
  return (
    <details className="mb-3 rounded-xl bg-white/5 p-3 text-xs text-slate-300">
      <summary className="cursor-pointer font-semibold text-white">Camera occupancy and accuracy checks</summary>
      <p className="mt-3">Occupancy over 24 hours · Known spaces on this camera device</p>
      <div className="mt-2 flex h-12 items-end gap-0.5">
        {hours.map(h => <button key={h.at} onClick={() => setSelected(h)}
          aria-label={time(h.at) + " · " + (h.percent == null ? "No sample" : h.percent + "% occupied")}
          className="flex h-full flex-1 items-end bg-white/5">
          {h.percent != null && <span className="block w-full rounded-t bg-[#54edc1]" style={{height: Math.max(3,h.percent)+"%"}} />}
        </button>)}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-slate-400">
        {[0,6,12,18,23].map(i => <span key={i}>{i === 23 ? "Now" : time(hours[i].at)}</span>)}
      </div>
      <p className="my-2 text-slate-400">{selected ? time(selected.at) + " · " + (selected.percent == null ? "No samples" : selected.percent+"% occupied") : "Select an hour to inspect it. Gaps mean no recent camera samples."}</p>
      <p>Compare a frozen reading with an independent view from the same time. Results cover only spaces checked here and reset when you leave the overview.</p>
      <button className="my-2 min-h-10 rounded-lg bg-[#54edc1] px-3 font-semibold text-[#0f2920]" onClick={start}>{sample ? "Restart check" : "Start accuracy check"}</button>
      {sample && <p role="status">{!sample.length ? "No live spaces to check." : answers.length ? matches+" of "+answers.length+" match ("+(matches*100/answers.length).toFixed(1)+"%) · "+falseFree+" falsely free" : "Mark what you see. Skip any uncertain spaces."}</p>}
      <div className="max-h-56 overflow-auto">
        {sample?.map(s => <div key={s.key} className="flex items-center gap-2 border-b border-white/10 py-2">
          <span className="min-w-0 flex-1">{s.lot} · {s.label}<br/>{time(s.at)}</span>
          {["f","o"].map(v => <button key={v} aria-pressed={v === checks[s.key]}
            className="min-h-10 rounded-md bg-white/10 px-2 aria-pressed:bg-teal-700"
            onClick={() => setChecks(old => ({...old,[s.key]: old[s.key] === v ? null : v}))}>{v === "f" ? "Free" : "Occupied"}</button>)}
        </div>)}
      </div>
    </details>
  );
}
