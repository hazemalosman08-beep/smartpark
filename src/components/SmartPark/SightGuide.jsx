import React, { useRef, useState } from "react";
import { Check, Crosshair, RotateCcw, X, ZoomIn, ZoomOut } from "lucide-react";

import { differentDirection, fitSights, sightMap } from "@/lib/landmarkFix";
import { localFeatures } from "@/lib/visualCalibration";

const distance = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
function GroundMap({ shot, layout, picks, choose, selected }) {
  const { map, selectable } = sightMap(shot.pos, shot);
  const { edges, points } = localFeatures(layout, shot.pos);
  const close = (p) => picks.some((s) => distance(s.map, p) < 1);
  const text = layout.labels;
  const extent = points.filter((m) => selectable(m.p)).map((m) => map(m.p));
  extent.push([180, 207]);
  const bounds = [0, 1].map((i) => {
    const values = extent.map((p) => p[i]);
    const low = Math.min(...values),
      high = Math.max(...values);
    const size = Math.max(155, high - low + 44);
    return [(high + low - size) / 2, size];
  });
  const view = [bounds[0][0], bounds[1][0], bounds[0][1], bounds[1][1]].join(" ");
  const scroll = useRef(null);
  const [zoom, setZoom] = useState(false);
  const toggle = () => {
    const el = scroll.current;
    const ratio = zoom ? 0.5 : 2;
    const x = (el.scrollLeft + el.clientWidth / 2) * ratio - el.clientWidth / 2;
    const y = (el.scrollTop + el.clientHeight / 2) * ratio - el.clientHeight / 2;
    setZoom(!zoom);
    requestAnimationFrame(() => el.scrollTo(x, y));
  };
  const labels =
    text &&
    layout.rows.flatMap((ring, i) => {
      const p = ring.reduce((q, t) => [q[0] + t[0] / ring.length, q[1] + t[1] / ring.length], [0, 0]);
      const [x, y] = map(p);
      if (!text[i] || !selectable(p)) return [];
      return (
        <text key={i} x={x} y={y + 2} fill="#bbcdd5" fontWeight={600} fontSize={7} textAnchor="middle">
          {String(text[i]).slice(0, 6)}
        </text>
      );
    });
  return (
    <>
      <div ref={scroll} className="sf-scroll-map">
        <svg viewBox={view} aria-label="Ground landmarks" className="sf-ground" data-zoom={zoom}>
          <path d="M180 207 L115 0 H245 Z" fill="#72adff13" />
          <path d="M180 207 V0" stroke="#82baff" strokeDasharray="4 5" />
          {edges.map(([a, b, k], i) => (
            <path
              key={i}
              d={"M" + map(a).join(" ") + " L" + map(b).join(" ")}
              stroke={k === "wall" ? "#ffc881" : "#557682"}
              strokeWidth={k === "wall" ? 3 : 1.4}
            />
          ))}
          {labels}
          <path d="M180 196 l8 19 -8 -4 -8 4 Z" fill="#88c7ff" stroke="#11243c" strokeWidth="2" />
          {points
            .filter((m) => selectable(m.p))
            .map(({ p, kind }, i) => {
              const [x, y] = map(p);
              const chosen = selected === p || (selected && distance(selected, p) < 0.05);
              const used = close(p);
              return (
                <g
                  key={i}
                  transform={`translate(${x} ${y})`}
                  role="button"
                  tabIndex={used ? -1 : 0}
                  aria-disabled={used}
                  aria-pressed={!!chosen}
                  aria-label={`${kind === "wall" ? "Building" : "Stripe"} end ${i + 1}`}
                  onClick={() => !used && choose(p)}
                  onKeyDown={(e) => {
                    if (!used && (e.key === "Enter" || e.key === " ")) {
                      e.preventDefault();
                      choose(p);
                    }
                  }}
                >
                  <circle r={10.8} fill="transparent" />
                  <circle
                    r={chosen ? 8 : 4.5}
                    stroke="#071b23"
                    strokeWidth="1.5"
                    fill={used ? "#53717a" : chosen ? "#66ffbd" : kind === "wall" ? "#ffc982" : "#ebf5ff"}
                  />
                  {chosen && <circle r="10" fill="none" stroke="#67ffbd" />}
                </g>
              );
            })}
          {picks.map((p, i) => (
            <g key={i} transform={"translate(" + map(p.map).join(" ") + ")"} pointerEvents="none">
              <circle r="7" fill="#1d584d" />
              <text y="3" fontSize="9" fontWeight="800" textAnchor="middle" fill="#9dfcda">
                {i + 1}
              </text>
            </g>
          ))}
        </svg>
      </div>
      <button className="sf-round" onClick={toggle} aria-label={zoom ? "Zoom out" : "Zoom in"}>
        {zoom ? <ZoomOut size={18} /> : <ZoomIn size={18} />}
      </button>
    </>
  );
}

export default function SightGuide({ layout, controls, close, photo }) {
  const [picks, setPicks] = useState([]);
  const [shot, setShot] = useState(null);
  const [selected, select] = useState(null);
  const [error, warn] = useState("");
  const [verified, verify] = useState(false);
  const [review, check] = useState(false);
  const n = picks.length;
  const result = review ? fitSights(picks, picks[0].pos) : null;
  function back() {
    warn("");
    verify(false);
    select(null);
    if (shot) setShot(null);
    else {
      check(false);
      setPicks(picks.slice(0, -1));
    }
  }
  function take() {
    warn("");
    const value = controls.current?.sight();
    if (!value) return warn("Wait for GPS and a steady compass. Keep the phone upright.");
    if (value.pitch >= -2 || value.pitch < -55)
      return warn("Aim slightly down at a nearby marking on the ground.");
    if (!differentDirection(picks, value))
      return warn("Turn farther and choose a point in a different direction.");
    setShot(value);
  }
  function next() {
    const points = picks.concat({ ...shot, map: selected });
    setPicks(points);
    select(null);
    setShot(null);
    check(points.length === 5);
  }
  const nearby =
    selected && layout.labels
      ? layout.rows.flatMap((ring, i) =>
          ring.some((p) => distance(selected, p) < 0.15) && layout.labels[i]
            ? [String(layout.labels[i]).slice(0, 12)]
            : [],
        )
      : [];
  const cancel = (
    <button className="sf-round" aria-label="Cancel alignment" onClick={close}>
      <X size={20} />
    </button>
  );
  const progress = (
    <span className={shot ? "sf-kicker" : "sf-badge"}>
      Line up · {review ? "Review" : Math.min(n + 1, 5) + " of 5"}
    </span>
  );
  if (shot)
    return (
      <div className="sf-align" role="dialog" aria-label="Match a landmark">
        <div className="sf-match sf-sighting">
          <header>
            <div>
              {progress}
              <h2>Find the same point</h2>
            </div>
            {cancel}
          </header>
          <p>
            {nearby.length
              ? "Next to " + nearby.join(" · ") + ". Check the row and side before saving."
              : "Tap the same stripe end or building corner. The map faces the way you aimed."}
          </p>
          <div className="sf-ground-box">
            <GroundMap {...{ shot, layout, picks, selected }} choose={select} />
          </div>
          <div className="sf-ground-key">
            <span>Stripe end</span>
            <span>Building</span>
            <span>GPS estimate</span>
          </div>
          <div className="sf-credit">© OpenStreetMap contributors · OpenFreeMap · OpenMapTiles</div>
          <footer>
            <button className="sf-quiet" onClick={back}>
              <RotateCcw size={15} />
              Retake
            </button>
            <button className="sf-primary" disabled={!selected} onClick={next}>
              <Check size={18} />
              Save point
            </button>
          </footer>
        </div>
      </div>
    );
  return (
    <div className="sf-sighting-live" role="dialog" aria-label="Line up landmarks">
      <header className="sf-head">
        {progress}
        {cancel}
      </header>
      {!review && (
        <div className="sf-reticle" aria-hidden="true">
          <svg viewBox="0 0 80 80">
            <circle cx="40" cy="40" r="28" />
            <path d="M40 2V23 M40 57V78 M2 40H23 M57 40H78" />
            <circle cx="40" cy="40" r="2" fill="currentColor" />
          </svg>
        </div>
      )}
      <section className="sf-sight-card">
        <div className="sf-ticks">
          {[0, 1, 2, 3, 4].map((i) => (
            <i key={i} data-on={i < n} />
          ))}
        </div>
        <h2>
          {review
            ? result
              ? "Check your landmarks"
              : "Try a wider angle"
            : n
              ? "Turn in place"
              : "Center a landmark"}
        </h2>
        <p role="status">
          {error ||
            (review
              ? result
                ? (result.omitted != null ? `Point ${result.omitted + 1} disagreed and was left out. ` : "") +
                  (result.reference != null
                    ? "Stay still and turn slowly. This estimate lasts up to 30 seconds."
                    : "Compass only. Distance can magnify errors. Check the space label.")
                : "The points disagree. Undo and aim in a different direction, or restart."
              : n
                ? "Keep the phone in the same place. Aim at a different stripe end or wall corner, well away from your last view."
                : "Stand safely off the driving aisle. Aim at a stripe end or the base of a building corner, about 3–12 m away.")}
        </p>
        {result && (
          <label className="sf-confirm-pair">
            <input type="checkbox" checked={verified} onChange={(e) => verify(e.target.checked)} />I checked the
            markings against a row end, sign or building.
          </label>
        )}
        {review ? (
          result ? (
            <button
              className="sf-primary"
              disabled={!verified}
              onClick={() => controls.current?.finish(picks[0], result)}
            >
              Use alignment
            </button>
          ) : (
            <button
              className="sf-primary"
              onClick={() => {
                setPicks([]);
                check(false);
                warn("");
              }}
            >
              Start over
            </button>
          )
        ) : (
          <button className="sf-primary" onClick={take}>
            <Crosshair size={18} />
            Match this point
          </button>
        )}
        <div className="sf-sight-actions">
          {n > 0 ? (
            <button className="sf-quiet" onClick={back}>
              <RotateCcw size={15} />
              Undo
            </button>
          ) : (
            <button className="sf-quiet" onClick={photo}>
              Use one photo instead
            </button>
          )}
          {n >= 3 && !review && (
            <button
              className="sf-quiet"
              onClick={() => {
                check(true);
                warn("");
              }}
            >
              Review {n} points
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
