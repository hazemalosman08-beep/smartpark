import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link2, Undo2, X } from "lucide-react";
import { staffHeaders } from "@/lib/staffAuth";
import {
  effectiveLinks,
  linkedLots,
  linkError,
  lotKey,
  mosqueLots,
  mosqueAccess,
  pairKey,
} from "@/lib/world/lotLinks";
import { distM, lotPoint } from "@/lib/world/worldHost";
import { linkedPlan } from "@/lib/world/linkedPlan";

const url = "/.netlify/functions/lot-links";
const ll = (l) => {
  const p = lotPoint(l);
  return [p.lon, p.lat];
};
const label = (l) =>
  l.name ||
  "Parking · " +
    ll(l)
      .map((v) => v.toFixed(5))
      .join(", ");
const feature = (type, coordinates, role) => ({
  type: "Feature",
  properties: { role },
  geometry: { type, coordinates },
});

export function useLotConnections() {
  const [changes, setChanges] = useState([]);
  const revision = useRef(0);
  const [editing, setEditing] = useState(null);
  const links = useMemo(() => effectiveLinks(changes), [changes]);
  useEffect(() => {
    let alive = true;
    const fetchLinks = async () => {
      const current = ++revision.current;
      try {
        const r = await fetch(url, { cache: "no-store" });
        const body = r.ok && (await r.json());
        if (alive && current === revision.current && Array.isArray(body.links)) setChanges(body.links);
      } catch {
        /* Keep the last map when offline. */
      }
    };
    fetchLinks();
    const refresh = () => {
      if (!document.hidden) fetchLinks();
    };
    document.addEventListener("visibilitychange", refresh);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  const save = useCallback(async (edge) => {
    const res = await fetch(url, {
      method: "PUT",
      headers: { "content-type": "application/json", ...staffHeaders() },
      body: JSON.stringify(edge),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body.link) throw new Error(body.error || "Unable to save this connection. Retry when online.");
    revision.current++;
    setChanges((all) => [...all.filter((l) => pairKey(l) !== pairKey(edge)), body.link]);
  }, []);
  return { links, editing, setEditing, save };
}

// The World viewer lives in a same-origin frame. Give its MapLibre instance
// native objects from that frame, and restore the overlay on a style change.
function useDrawing(map, features) {
  useEffect(() => {
    if (!map) return;
    const win = map.getContainer().ownerDocument.defaultView;
    const copy = (v) => win.JSON.parse(JSON.stringify(v));
    const source = "sp-driveways";
    const data = copy({ type: "FeatureCollection", features });
    const layers = [
      {
        id: "sp-sections",
        type: "fill",
        filter: ["==", ["geometry-type"], "Polygon"],
        paint: { "fill-color": ["match", ["get", "role"], "a", "#44efcc", "#ffb943"], "fill-opacity": 0.36 },
      },
      {
        id: "sp-stroke",
        type: "line",
        filter: ["==", ["geometry-type"], "LineString"],
        paint: { "line-color": "#073e39", "line-width": 9 },
      },
      {
        id: "sp-link",
        type: "line",
        filter: ["==", ["geometry-type"], "LineString"],
        paint: {
          "line-color": ["match", ["get", "role"], "pending", "#ffbb49", "#59ffd4"],
          "line-width": 5,
          "line-dasharray": [1.4, 0.6],
        },
      },
      {
        id: "sp-nodes",
        type: "circle",
        filter: ["==", ["geometry-type"], "Point"],
        paint: {
          "circle-color": ["match", ["get", "role"], "a", "#44efcc", "#ffb943"],
          "circle-radius": 6,
          "circle-stroke-width": 2,
          "circle-stroke-color": "#112430",
        },
      },
    ];
    let busy = false;
    function draw() {
      if (busy) return;
      busy = true;
      try {
        if (!map.getSource(source)) map.addSource(source, copy({ type: "geojson", data }));
        for (const l of layers) if (!map.getLayer(l.id)) map.addLayer(copy({ source, minzoom: 14, ...l }));
      } catch {
        /* retry on styledata */
      } finally {
        busy = false;
      }
    }
    draw();
    map.on("styledata", draw);
    return () => {
      map.off("styledata", draw);
      try {
        for (const l of layers) if (map.getLayer(l.id)) map.removeLayer(l.id);
        if (map.getSource(source)) map.removeSource(source);
      } catch {
        /* viewer disposed */
      }
    };
  }, [map, features]);
}

export default function LotConnections({ map, lots, model, staff }) {
  const { links, editing, setEditing, save } = model;
  const first = staff ? editing : null;
  const [to, choose] = useState("");
  const [path, trace] = useState([]);
  const [oneWay, setOneWay] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, notify] = useState("");
  const options = useMemo(() => {
    if (!first) return [];
    const rows = linkedLots(lots, first);
    for (const lot of mosqueLots) if (!rows.has(lot.id) && distM(ll(first), lot.pos) < 300) rows.set(lot.id, lot);
    return [...rows.values()]
      .filter((b) => lotKey(b) !== lotKey(first))
      .map((b) => ({ b, d: distM(ll(first), ll(b)) }))
      .filter((o) => o.d < 500)
      .sort((a, b) => a.d - b.d);
  }, [first, lots]);
  const second = options.find((o) => lotKey(o.b) === to)?.b;
  const from = lotKey(first);
  const existing = links.find((l) => pairKey(l) === pairKey({ from, to }));
  const reset = () => {
    trace([]);
    notify("");
    setOneWay(false);
  };
  useEffect(() => {
    choose("");
    reset();
  }, [editing]);
  const visuals = useMemo(() => {
    const data = links.map((l) => feature("LineString", l.path, "linked"));
    for (const gate of mosqueAccess) {
      data.push(feature("LineString", gate.path, "drive"), feature("Point", gate.path[0], "a"));
    }
    for (const [l, role] of [
      [first, "a"],
      [second, "b"],
    ])
      if (l) {
        data.push(
          l.ring?.length >= 4
            ? feature("Polygon", [l.ring, ...(l.holes || [])], role)
            : feature("Point", ll(l), role),
        );
      }
    if (path.length > 1) data.push(feature("LineString", path, "pending"));
    path.forEach((p, i) => data.push(feature("Point", p, i ? "b" : "a")));
    return data;
  }, [links, first, second, path]);
  useDrawing(map, visuals);
  const framing = useRef("");
  useEffect(() => {
    if (!first || !second) {
      framing.current = "";
      return;
    }
    const key = pairKey({ from, to });
    if (framing.current === key) return;
    framing.current = key;
    const pts = [...(first.ring || [ll(first)]), ...(second.ring || [ll(second)]), ...(existing?.path || [])];
    const xs = pts.map((p) => p[0]),
      ys = pts.map((p) => p[1]);
    const small = map.getContainer().clientWidth < 780;
    map.fitBounds(
      [
        [Math.min(...xs), Math.min(...ys)],
        [Math.max(...xs), Math.max(...ys)],
      ],
      {
        padding: small
          ? { top: 25, bottom: 180, left: 25, right: 40 }
          : { top: 70, bottom: 150, left: 60, right: 160 },
        maxZoom: 18,
        duration: 450,
      },
    );
  }, [map, first, second, from, to, existing]);
  useEffect(() => {
    if (!map || !second || existing) return;
    const canvas = map.getCanvas();
    const prev = canvas.style.cursor;
    canvas.style.cursor = "crosshair";
    const tap = (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      const rect = canvas.getBoundingClientRect();
      const p = map.unproject([e.clientX - rect.left, e.clientY - rect.top]);
      trace((all) => (all.length < 16 ? [...all, [p.lng, p.lat]] : all));
      notify("");
    };
    canvas.addEventListener("click", tap, true);
    return () => {
      canvas.removeEventListener("click", tap, true);
      canvas.style.cursor = prev;
    };
  }, [map, second, existing]);
  if (!first) return null;
  const error = linkError(first, second, path);
  const change = async () => {
    const edge = existing ? { from, to, disabled: true } : { from, to, path, oneWay };
    if (
      !existing &&
      first.spaces?.length >= 3 &&
      second.spaces?.length >= 3 &&
      !linkedPlan({ first, second, link: edge })
    ) {
      notify("The path misses an aisle or crosses a space. Adjust the points and try again.");
      return;
    }
    setBusy(true);
    try {
      await save(edge);
      reset();
      notify(existing ? "Disconnected." : "Connected. Saved for all devices.");
    } catch (e) {
      notify(e.message || "Connection was not saved.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <aside
      aria-label="Connect lots"
      className="absolute bottom-10 right-3 z-30 w-[min(355px,calc(100%-24px))] max-h-[48dvh] overflow-auto rounded-2xl bg-[#101c22] p-4 text-sm text-slate-100 shadow-xl ring-1 ring-white/20"
    >
      <div className="flex items-center gap-2">
        <Link2 size={19} className="text-emerald-300" />
        <strong className="grow text-base">Connect lots</strong>
        <button aria-label="Close connections" onClick={() => setEditing(null)} className="p-2">
          <X size={18} />
        </button>
      </div>
      <div className="mt-1 truncate text-emerald-300">From · {label(first)}</div>
      <select
        aria-label="Second lot"
        disabled={busy}
        className="my-2 w-full rounded-lg bg-slate-800 p-3 text-white"
        value={to}
        onChange={(e) => {
          choose(e.target.value);
          reset();
        }}
      >
        <option value="">Choose a nearby lot</option>
        {options.map(({ b, d }) => (
          <option key={lotKey(b)} value={lotKey(b)}>
            {links.some((l) => pairKey(l) === pairKey({ from, to: lotKey(b) })) ? "Linked · " : ""}
            {label(b)} · {Math.round(d)} m
          </option>
        ))}
      </select>
      {!options.length && <p>Move the map to include a second parking lot.</p>}
      {second &&
        (existing ? (
          <p>
            {existing.oneWay
              ? existing.from === from
                ? "One way to this lot"
                : "One way back to the first lot"
              : "Two-way driveway"}{" "}
            · Disconnecting keeps both layouts.
          </p>
        ) : (
          <>
            <p className="text-slate-300">
              {!path.length
                ? "Tap the first aisle in the green lot."
                : "Tap any bends, then the aisle in the amber lot. Follow a drivable path."}
            </p>
            <div className="my-2 flex items-center justify-between">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={oneWay} onChange={(e) => setOneWay(e.target.checked)} /> One way to
                second lot
              </label>
              <button
                disabled={!path.length}
                onClick={() => trace((v) => v.slice(0, -1))}
                className="flex gap-1 p-2 disabled:opacity-40"
              >
                <Undo2 size={16} />
                Undo
              </button>
            </div>
            {path.length >= 2 && error && <p className="text-amber-200">{error}</p>}
            <p className="text-xs text-slate-400">
              For the map and simulated directions. Check access, signs and the path before saving.
            </p>
          </>
        ))}
      {message && (
        <div role="status" className="mt-2 text-sm">
          {message}
        </div>
      )}
      {second && (
        <button
          disabled={busy || (!existing && !!error)}
          className="mt-3 min-h-11 w-full rounded-xl bg-emerald-300 px-3 font-bold text-emerald-950 disabled:opacity-40"
          onClick={change}
        >
          {busy ? "Saving…" : existing ? "Disconnect lots" : "Save connection"}
        </button>
      )}
    </aside>
  );
}
