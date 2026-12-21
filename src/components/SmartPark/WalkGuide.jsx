import React, { useState } from "react";
import { createPortal } from "react-dom";
import { Car, Footprints, X, ArrowLeftRight } from "lucide-react";

export function WalkMap({ plan, reverse = false }) {
  const [x, y, w, h] = plan.bounds;
  const scale = Math.min(324 / w, 278 / h);
  const xy = ([a, b]) => [180 + (a - x - w / 2) * scale, 164 + (b - y - h / 2) * scale];
  const points = (p) => p.map(xy).join(" ");
  const path = reverse ? [...plan.path].reverse() : plan.path;
  const pin = ([a, b], text, last) => {
    const width = Math.max(58, text.length * 7.8 + 22),
      color = last ? "#52edc0" : "#fbfbff";
    const left = Math.max(5, Math.min(355 - width, a - width / 2));
    const top = b > 165 ? b + 15 : b - 44;
    return (
      <g>
        <circle cx={a} cy={b} r={13} fill={color} opacity=".2" />
        <circle cx={a} cy={b} r="7" fill={color} stroke="#12272c" strokeWidth={3} />
        <rect x={left} y={top} width={width} height={28} rx={10} fill={color} />
        <text x={left + width / 2} y={top + 18} textAnchor="middle" fontSize={12} fontWeight="bold" fill="#092d28">
          {text}
        </text>
      </g>
    );
  };
  const start = xy(path[0]),
    end = xy(path.at(-1));
  const car = "Car · " + plan.label;
  const building = plan.edge ? "Building edge" : "Entrance";
  return (
    <svg
      role="img"
      aria-label={reverse ? "Return route to " + plan.label : "Walking route to " + plan.name}
      className="my-3 max-h-[43dvh] w-full rounded-2xl bg-[#192e34]"
      viewBox="0 0 360 328"
    >
      {plan.stalls.map((p, i) => (
        <polygon key={i} points={points(p)} stroke="#526a72" fill="#223c44" strokeWidth=".8" />
      ))}
      {plan.footprints.map((p, i) => (
        <polygon key={i} points={points(p)} stroke="#7d929d" fill="#425763" />
      ))}
      <polyline fill="none" stroke="#10252c" strokeWidth={10} strokeLinejoin="round" points={points(path)} />
      <polyline
        fill="none"
        stroke="#52edc0"
        strokeWidth={5}
        strokeDasharray="3 9"
        strokeLinecap="round"
        points={points(path)}
      />
      {pin(start, reverse ? building : car, false)}
      {pin(end, reverse ? car : building, true)}
    </svg>
  );
}

export default function WalkGuide({ parked, onExit }) {
  const [reverse, toggle] = useState(false);
  const { plan, label, simulated, saved } = parked;
  return createPortal(
    <main className="fixed inset-0 z-[200] flex overflow-y-auto bg-[#091418] p-4 text-white">
      <div className="m-auto w-full max-w-md space-y-4 py-4">
        <header className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-emerald-300 text-emerald-950">
            {reverse ? <Car /> : <Footprints />}
          </span>
          <div className="flex-1">
            <p className="text-xs font-bold uppercase tracking-widest text-emerald-300">
              {simulated ? "Simulated · " : ""}Parked in {label}
            </p>
            <h1 className="mt-1 text-xl font-bold">
              {reverse ? "Find my car" : plan ? "Walk to " + plan.name : "Parking location"}
            </h1>
          </div>
          <button aria-label="Close walk" onClick={onExit} className="rounded-full bg-white/10 p-3">
            <X size={19} />
          </button>
        </header>
        {plan ? (
          <section className="rounded-3xl border border-white/10 bg-[#102127] p-3">
            <div className="flex items-center gap-2 px-1 pt-1">
              <strong className="text-xl">{Math.ceil(plan.meters / 78)} min</strong>
              <span className="text-slate-300">· {plan.meters} m walk</span>
              <span className="ml-auto text-xs text-emerald-200">Estimate</span>
            </div>
            <WalkMap plan={plan} reverse={reverse} />
            <p className="mb-2 px-1 text-[10px] text-slate-400">
              © OpenStreetMap contributors · OpenFreeMap · OpenMapTiles
            </p>
            <p className="px-1 pb-1 text-xs leading-5 text-slate-300">
              {plan.edge
                ? "Route estimated to the building edge. Entrance unverified. "
                : "Estimated walking route. "}
              Use marked crossings and follow posted signs.
            </p>
          </section>
        ) : (
          <p>Walking route unavailable for this layout.</p>
        )}
        <p className="text-sm text-slate-300">
          {simulated
            ? "Practice trip · Nothing saved"
            : saved
              ? "Car location saved on this device."
              : "Unable to save a car location for this space."}
        </p>
        {plan && (
          <button
            className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-300 font-semibold text-emerald-950"
            onClick={() => toggle(!reverse)}
          >
            <ArrowLeftRight size={18} />
            {reverse ? "Walk to building" : "Find my car"}
          </button>
        )}
        <button onClick={onExit} className="min-h-11 w-full text-sm">
          Back to map
        </button>
      </div>
    </main>,
    document.body,
  );
}
