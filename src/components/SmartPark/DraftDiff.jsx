import React, { useEffect, useRef } from "react";
import { X } from "lucide-react";

export default function DraftDiff({ pair: { prior, next }, close }) {
  const modal = useRef();
  useEffect(() => {
    const d = modal.current;
    d.showModal();
    return () => d.close();
  }, []);
  const before = prior || { ...next, spaces: [] };
  const coords = [before, next]
    .flatMap((r) => [r.ring, ...(r.spaces || []).map((s) => s.ring)])
    .flat()
    .filter(Boolean);
  const min = [Infinity, Infinity],
    max = [-Infinity, -Infinity];
  for (const p of coords)
    for (let i = 0; i < 2; i++) {
      min[i] = Math.min(min[i], p[i]);
      max[i] = Math.max(max[i], p[i]);
    }
  const c = Math.cos((min[1] * Math.PI) / 180),
    w = (max[0] - min[0]) * c,
    h = max[1] - min[1],
    scale = 360 / Math.max(w, h * 1.4, 1e-9);
  const points = (ring) =>
    ring
      ?.map(([x, y]) => [200 + ((x - min[0]) * c - w / 2) * scale, 150 + (max[1] - y - h / 2) * scale].join(","))
      .join(" ");
  return (
    <dialog
      ref={modal}
      onCancel={close}
      aria-label="Layout comparison"
      className="m-auto max-h-[90dvh] w-[min(960px,96vw)] overflow-auto rounded-3xl border border-white/10 bg-[#112027] p-5 text-white backdrop:bg-black/70"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold">{next.name || "Lot"} · Layout comparison</h2>
        <button
          onClick={close}
          className="grid h-11 w-11 place-items-center rounded-full bg-white/10"
          aria-label="Close comparison"
        >
          <X size={18} />
        </button>
      </div>
      <p className="my-2 text-sm text-slate-300">
        {prior?.status === "approved"
          ? "The approved layout is protected."
          : prior
            ? "Previous and incoming layouts use the same scale."
            : "No previous version in this session. Showing the outline for reference."}{" "}
        Occupancy unknown.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {[before, next].map((r, i) => (
          <div key={i} className="rounded-2xl bg-black/30 p-3">
            <h3 className="font-semibold">
              {i ? (next.status === "approved" ? "Approved" : "Incoming draft") : prior ? "Before" : "Outline"} ·{" "}
              {(r.spaces || []).length} spaces
            </h3>
            <svg viewBox="0 0 400 300" className="w-full">
              <polygon points={points(r.ring)} fill="#263943" stroke="#98b1b9" />
              {(r.spaces || []).map((s, j) => (
                <polygon
                  key={j}
                  points={points(s.ring)}
                  stroke="#102229"
                  strokeWidth=".6"
                  fill={s.kind === "manual" ? "#e0bdff" : s.kind === "detected" ? "#51dbb2" : "#98a9ba"}
                >
                  <title>{s.label || s.kind}</title>
                </polygon>
              ))}
            </svg>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-3 text-xs">
        <span className="text-emerald-300">● Detected</span>
        <span className="text-violet-200">● Manual</span>
        <span className="text-slate-300">● Other / estimated, including inferred</span>
      </div>
      <p className="mt-2 text-xs text-slate-400">
        {[...new Set([before.attribution, next.attribution].filter(Boolean))].join(" · ")}
      </p>
    </dialog>
  );
}
