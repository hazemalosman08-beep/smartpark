import React, { useState, useCallback, useEffect } from "react";
import { createPortal } from "react-dom";
import { CarFront, Footprints, Camera, Map, X, Box, ArrowRight, ArrowLeftRight } from "lucide-react";
import CarLens from "./CarLens";
import VirtualLot from "./VirtualLot";
import { geoPoint } from "@/lib/finder";
import { alignmentSession } from "@/lib/visualCalibration";
import "./finder.css";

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

export default function WalkGuide({ parked, onExit, returning = false, practiceMap, startControl }) {
  const { plan, layout, label, simulated, saved, point, practiceStart } = parked;
  const [reverse, toggle] = useState(returning || !plan);
  const [map, showMap] = useState(!returning && !!plan);
  const [lens, openLens] = useState(false);
  const [alignment] = useState(alignmentSession);
  const [failed, setFailed] = useState(false);
  const has3d = !!layout?.rows?.[layout.target]?.length && !failed;
  const camera = simulated || geoPoint(point);
  const close = useCallback(() => openLens(false), []);
  const fallback = useCallback(() => setFailed(true), []);
  useEffect(() => {
    const overflow = document.body.style.overflow;
    const app = document.getElementById("root");
    const previous = app?.inert;
    if (app) app.inert = true;
    document.body.style.overflow = "hidden";
    const esc = (e) => {
      if (e.key === "Escape" && !document.querySelector(".sf-lens")) onExit();
    };
    const clear = () => {
      if (document.hidden) alignment.clear();
    };
    document.addEventListener("visibilitychange", clear);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("visibilitychange", clear);
      if (app) app.inert = previous;
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", esc);
    };
  }, [alignment, onExit]);
  const flip = () => {
    toggle(!reverse);
    showMap(reverse);
  };
  return createPortal(
    <main
      className="sf sf-shell"
      inert={lens ? "" : undefined}
      aria-label={reverse ? "Find my car" : "Walking guide"}
    >
      <div className="sf-stage">
        {!lens && practiceMap && (map || !has3d) ? (
          practiceMap
        ) : !lens && has3d ? (
          <VirtualLot alignment={alignment} car={parked} overview={map} reverse={reverse} unavailable={fallback} />
        ) : !lens && plan ? (
          <div className="sf-legacy">
            <WalkMap plan={plan} reverse={reverse} />
          </div>
        ) : null}
        {!has3d && !plan && !practiceMap && (
          <div className="sf-legacy">
            <CarFront size={60} />
            <p>3D layout unavailable for this space</p>
          </div>
        )}
        <header className="sf-head">
          <div>
            <span className="sf-kicker">
              {simulated ? "Simulated trip" : saved ? "Saved on this phone" : "This trip only"}
            </span>
            <h1>{reverse ? "Find my car" : "Walk to building"}</h1>
          </div>
          <button className="sf-round" onClick={onExit} aria-label="Close walk">
            <X size={22} />
          </button>
        </header>
        <div className="sf-credit">© OpenStreetMap contributors · OpenFreeMap · OpenMapTiles</div>
      </div>
      <section className="sf-dock">
        <div className="sf-wrap">
          <div className="sf-row">
            <span className="sf-token">{reverse ? <CarFront size={24} /> : <Footprints size={25} />}</span>
            <div className="sf-grow">
              <strong>{reverse ? "Space " + label : plan?.name}</strong>
              <small>{reverse ? parked.lotName || "Parked car" : "From space " + label}</small>
            </div>
            {practiceStart ? (
              <div className="sf-eta">
                <b>{practiceStart.distance} m</b>
                <small>Direct</small>
              </div>
            ) : (
              plan && (
                <div className="sf-eta">
                  <b>{plan.meters < 78 ? "< 1" : Math.ceil(plan.meters / 78)} min</b>
                  <small>~{plan.meters} m</small>
                </div>
              )
            )}
          </div>
          {plan && (
            <p className="sf-info">
              {reverse
                ? "Estimated walk from " + (plan.edge ? "the building edge" : "the entrance")
                : plan.edge
                  ? "Estimated route to the building edge · Entrance unverified"
                  : "Estimated walk to the entrance"}
              . Use marked crossings.
            </p>
          )}
          {practiceStart ? (
            <p className="sf-info">East lot · Far right end of row G</p>
          ) : (
            !plan && <p className="sf-info">Saved location only. Walking route unavailable.</p>
          )}
          {reverse ? (
            <div className="sf-tabs">
              {has3d && (
                <button aria-pressed={!map} onClick={() => showMap(false)}>
                  <Box size={18} />
                  3D lot
                </button>
              )}
              {(has3d || plan || practiceMap) && (
                <button aria-pressed={map || !has3d} onClick={() => showMap(true)}>
                  <Map size={18} />
                  Map
                </button>
              )}
              {camera && (
                <button className="sf-camtab" onClick={() => openLens(true)}>
                  <Camera size={18} />
                  Camera
                </button>
              )}
            </div>
          ) : (
            <button className="sf-primary" onClick={flip}>
              <CarFront size={20} />
              Find my car
              <ArrowRight size={19} />
            </button>
          )}
          <div className="sf-footer">
            <button onClick={onExit}>{practiceStart ? "Exit test" : "Back to map"}</button>
            {startControl ||
              (reverse && plan ? (
                <button onClick={flip}>
                  <ArrowLeftRight size={15} />
                  Walk to building
                </button>
              ) : (
                <small>{simulated ? "Nothing saved" : saved ? "Location saved" : "Location unavailable"}</small>
              ))}
          </div>
        </div>
      </section>
      {lens && (
        <CarLens
          alignment={alignment}
          car={parked}
          close={close}
          toMap={() => {
            close();
            showMap(true);
          }}
        />
      )}
    </main>,
    document.body,
  );
}
