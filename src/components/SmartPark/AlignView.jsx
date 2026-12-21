import React, { useMemo, useState } from "react";
import { Check, RotateCcw, X } from "lucide-react";
import { fitCorners, groundRay, localFeatures, nearbyMap, repeatedPair } from "@/lib/visualCalibration";

// This frozen image exists only for the duration of a manual match. Numbers
// refer to points picked by the driver, never to assigned parking spaces.
export default function AlignView({ shot, layout, finish }) {
  const [confirmed, confirmPair] = useState(false);
  const [matches, setMatches] = useState([]);
  const [pending, setPending] = useState(null);
  const [error, warn] = useState("");
  const { pos, pose, w, h, aspect } = shot;
  const sites = useMemo(() => localFeatures(layout, pos), [layout, pos]);
  const { map, selectable } = nearbyMap(pos, pose);
  const pair = matches.length === 2;
  const result = pair && fitCorners(matches, pos, pose);
  const repeated = result && repeatedPair(matches, sites.points);
  const pick = (e) => {
    if (pair) return;
    const node = e.currentTarget;
    const local = new DOMPoint(e.clientX, e.clientY).matrixTransform(node.getScreenCTM().inverse());
    const pixel = [local.x, local.y];
    const ray = groundRay(w, h, aspect, pose)(pixel);
    if (!ray || local.x < 0 || local.x > w || local.y < 0 || local.y > h) {
      warn("Choose a closer point where the paint or wall meets the ground.");
      return;
    }
    warn("");
    setPending({ pixel, ray });
  };
  const select = (p) => {
    if (!pending || pair) return;
    setMatches([...matches, { ...pending, map: p }]);
    setPending(null);
    warn("");
  };
  const undo = () => {
    confirmPair(false);
    warn("");
    if (pending) setPending(null);
    else if (matches.length) {
      setPending(matches.at(-1));
      setMatches(matches.slice(0, -1));
    }
  };
  const point = (p, i, r) => (
    <g key={i} transform={"translate(" + p.join(" ") + ")"} pointerEvents="none">
      <circle r={r} fill="#6af3c6" stroke="#10232e" strokeWidth={r * 0.15} />
      <text textAnchor="middle" fill="#10232e" fontSize={r * 1.3} fontWeight={800} y={r * 0.46}>
        {i + 1}
      </text>
    </g>
  );
  const title = pair
    ? result
      ? "Check your match"
      : "Points don’t match"
    : pending
      ? "Match it on the map"
      : matches.length
        ? "Pick a second corner"
        : "Pick a corner";
  const help = pair
    ? result
      ? repeated
        ? "These markings repeat. Check against a row end, building or posted space number."
        : "Use only if both numbers mark the same places in each view."
      : "Select two distinct points at least 2.4 m apart. Undo to adjust."
    : pending
      ? "Tap the corresponding dot. The map faces the same way as the photo."
      : "Tap a stripe end or the base of a building corner. Stay in the same place.";
  return (
    <div className="sf-align" role="dialog" aria-label="Align camera" aria-modal="true">
      <div className="sf-match">
        <header>
          <div>
            <span className="sf-kicker">Align view · {pair ? "Review" : matches.length + 1 + " of 2"}</span>
            <h2>{title}</h2>
          </div>
          <button className="sf-round" aria-label="Cancel alignment" onClick={() => finish(null)}>
            <X size={19} />
          </button>
        </header>
        <p role="status">{error || help}</p>
        <div className="sf-panes">
          <div data-current={!pending && !pair}>
            <svg aria-label="Still camera frame" viewBox={`0 ${h * 0.18} ${w} ${h * 0.82}`} onClick={pick}>
              <image href={shot.src} width={w} height={h} />
              {matches.concat(pending ? [pending] : []).map((m, i) => point(m.pixel, i, Math.max(w, h) * 0.029))}
            </svg>
            <span>Photo</span>
          </div>
          <div data-current={!!pending}>
            <svg viewBox="0 0 360 315" aria-label="Nearby markings">
              <path d="M180 276 L96 4 L264 4 Z" fill="#70b9ff10" stroke="#84b8e080" strokeDasharray="4 5" />
              {sites.edges.map(([a, b, k], i) => (
                <path
                  key={i}
                  d={"M" + map(a).join(" ") + " L" + map(b).join(" ")}
                  stroke={k === "wall" ? "#ffc881" : "#738994"}
                  strokeWidth={k === "wall" ? 4 : 1.4}
                />
              ))}
              <path d="M180 262 l9 23 -9 -4 -9 4 Z" fill="#88c7ff" stroke="#12304f" strokeWidth="2" />
              {sites.points.map(({ p, kind }, i) => {
                const [x, y] = map(p);
                if (!selectable(p)) return null;
                return (
                  <g
                    key={i}
                    transform={`translate(${x} ${y})`}
                    role="button"
                    tabIndex={pending ? 0 : -1}
                    aria-label={`${kind === "wall" ? "Wall" : "Stripe"} point ${i + 1}`}
                    onClick={() => select(p)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") select(p);
                    }}
                  >
                    <circle r="15" fill="transparent" />
                    <circle r={pending ? 5 : 3} fill={kind === "wall" ? "#ffbf74" : "#c9e1e8"} />
                  </g>
                );
              })}
              {matches.map((m, i) => point(map(m.map), i, 12))}
            </svg>
            <span>Lot map</span>
          </div>
        </div>
        <div className="sf-credit">© OpenStreetMap contributors · OpenFreeMap · OpenMapTiles</div>
        {repeated && (
          <label className="sf-confirm-pair">
            <input type="checkbox" checked={confirmed} onChange={(e) => confirmPair(e.target.checked)} />I checked
            the exact space against a landmark
          </label>
        )}
        <footer>
          <button className="sf-quiet" onClick={undo} disabled={!pending && !matches.length}>
            <RotateCcw size={16} />
            Undo
          </button>
          <button
            className="sf-primary"
            disabled={!result || (repeated && !confirmed)}
            onClick={() => finish(result)}
          >
            <Check size={19} />
            Use alignment
          </button>
        </footer>
      </div>
    </div>
  );
}
