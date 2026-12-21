import React, { useMemo, useState } from "react";
import { Video, ArrowUpRight, ChevronDown } from "lucide-react";
import { cameraCoverage, forecast, urgency } from "@/lib/operations";
import { readingLabel } from "@/lib/driverChoices";

const time = (t) => new Date(t).toLocaleTimeString([], { hour: "numeric" });
const colors = { free: "#56dfb3", occupied: "#ef9d75", unknown: "#607683" };

function Coverage({ feed, now, checkins }) {
  const [mask, setMask] = useState(false);
  const spots = cameraCoverage(feed, checkins, now);
  const count = spots.filter((s) => s.observed).length;
  const pts = spots.flatMap((s) => s.poly || []);
  const box = pts.reduce(
    ([l, t, r, b], p) => [Math.min(l, p.x), Math.min(t, p.y), Math.max(r, p.x), Math.max(b, p.y)],
    [Infinity, Infinity, -Infinity, -Infinity],
  );
  const [l, t, r, b] = box,
    pad = Math.max(r - l, b - t) * 0.04;
  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
        <span>
          {count} of {spots.length} camera verified
        </span>
        <button
          type="button"
          aria-pressed={mask}
          onClick={() => setMask(!mask)}
          className="min-h-10 rounded-xl bg-white/5 px-3 text-emerald-200 aria-pressed:bg-teal-800"
        >
          Coverage gaps · {spots.length - count}
        </button>
      </div>
      {pad > 0 ? (
        <svg
          viewBox={[l - pad, t - pad, r - l + 2 * pad, b - t + 2 * pad].join(" ")}
          className="my-2 h-44 w-full rounded-xl bg-[#0b171b]"
          role="img"
          aria-label="Space occupancy heatmap"
        >
          {spots.map((s) => (
            <polygon
              key={s.id}
              points={s.poly?.map((p) => p.x + "," + p.y).join(" ")}
              fill={mask ? (s.observed ? "#315650" : "#ffca75") : colors[s.status]}
              stroke="#0b171b"
              strokeWidth="1.6"
              vectorEffect="non-scaling-stroke"
            >
              <title>
                {s.label} · {s.status}
                {s.observed ? "" : " · no camera reading"}
              </title>
            </polygon>
          ))}
        </svg>
      ) : (
        <p className="my-3 text-sm">No mapped space outlines.</p>
      )}
      {mask ? (
        <p className="text-xs leading-5 text-amber-200">
          Amber spaces have no current camera observation. Check obstructions and camera alignment. A gap can be
          temporary.
        </p>
      ) : (
        <div className="flex gap-4 text-xs text-slate-200">
          {Object.keys(colors).map((k) => (
            <span key={k} className="capitalize">
              <span style={{ color: colors[k] }}>● </span>
              {k} {spots.filter((s) => s.status === k).length}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
export default function Operations({ rows, feeds, history, checkins, now, onOpenLot }) {
  const [id, select] = useState("");
  const ordered = [...rows].sort((a, b) => urgency(b) - urgency(a) || b.unknown - a.unknown);
  const row =
    ordered.find((r) => r.feedId === id) || ordered.find((r) => r.health && !r.health.stale) || ordered[0];
  const forecastData = useMemo(() => forecast(history, now), [history, now]);
  const peak = Math.max(1, ...forecastData.map((h) => h.expected));
  const feed = feeds.find((f) => f.id === row?.feedId);
  if (!row || !feed)
    return (
      <p className="p-5 text-slate-300">
        No camera lots linked in this area yet. Open a lot in Staff to connect a camera.
      </p>
    );
  return (
    <div className="grid gap-3 md:grid-cols-[1.2fr_1fr]">
      <section id="sp-coverage" className="min-w-0 rounded-2xl border border-white/10 bg-[#14262c] p-4">
        <h3 className="mb-3 font-semibold">Occupancy by lot</h3>
        <p className="-mt-2 mb-3 text-xs text-slate-300">Percent of spaces with a known status</p>
        <div className="grid grid-cols-2 gap-2 sm:max-h-40 sm:grid-cols-3 sm:overflow-y-auto">
          {rows.map((r) => {
            const known = r.free + r.taken,
              occupancy = known ? Math.round((100 * r.taken) / known) : null;
            return (
              <button
                key={r.feedId}
                aria-pressed={row === r}
                onClick={() => select(r.feedId)}
                className="min-h-16 rounded-xl border border-white/10 p-2 text-left aria-pressed:border-emerald-300"
                style={{
                  background:
                    occupancy == null
                      ? "#263941"
                      : occupancy > 85
                        ? "#673832"
                        : occupancy > 60
                          ? "#59462d"
                          : "#16493f",
                }}
              >
                <span className="block truncate text-xs font-semibold">{r.name}</span>
                <strong className="text-lg">{occupancy == null ? "Unknown" : occupancy + "%"}</strong>
                {known > 0 && <small className="ml-1 text-[10px] text-white/80">occupied</small>}
              </button>
            );
          })}
        </div>
        <div className="mt-4 flex items-center justify-between">
          <b>{row.name}</b>
          <button
            className="flex min-h-10 items-center gap-1 text-xs text-emerald-200"
            onClick={() => onOpenLot(row)}
          >
            Open lot <ArrowUpRight size={14} />
          </button>
        </div>
        <p className="flex items-center gap-2 text-xs text-slate-300">
          <Video size={14} />
          {row.health ? readingLabel(row.health, now) : row.source.label}
        </p>
        <Coverage key={row.feedId} feed={feed} now={now} checkins={checkins?.[feed.id]} />
      </section>
      <div className="space-y-3">
        <section className="rounded-2xl border border-white/10 bg-[#14262c] p-4">
          <h3 className="mb-2 font-semibold">Needs attention</h3>
          <div className="max-h-52 overflow-auto">
            {ordered.filter(urgency).map((r) => (
              <button
                key={r.feedId}
                onClick={() => {
                  select(r.feedId);
                  document.getElementById("sp-coverage")?.scrollIntoView({ block: "nearest" });
                }}
                className="flex w-full items-center gap-3 border-t border-white/10 py-3 text-left"
              >
                <span
                  className={"h-2 w-2 shrink-0 rounded-full " + (urgency(r) >= 4 ? "bg-rose-400" : "bg-amber-300")}
                />
                <span className="min-w-0 flex-1">
                  <strong className="block text-sm">{r.name}</strong>
                  <span className="text-xs text-slate-300">
                    {r.health?.stale ? r.health.label : r.problems[0] || r.unknown + " spaces unverified"}
                  </span>
                </span>
                <ChevronDown size={15} className="-rotate-90" />
              </button>
            ))}
            {!ordered.some(urgency) && <p className="text-sm text-emerald-200">No current alerts</p>}
          </div>
        </section>
        <section className="rounded-2xl border border-white/10 bg-[#14262c] p-4">
          <h3 className="font-semibold">Expected check-ins</h3>
          {forecastData.some((h) => h.expected != null) ? (
            <>
              <div className="my-4 flex gap-2">
                {forecastData.map((h) => (
                  <div
                    key={h.at}
                    className="flex h-32 flex-1 flex-col items-center justify-end gap-1 text-xs"
                    title={h.samples + " matching hours"}
                  >
                    <b>{h.expected == null ? "—" : Number(h.expected.toFixed(1))}</b>
                    <div
                      style={{ height: (h.expected == null ? 0 : Math.max(3, (h.expected / peak) * 76)) + "px" }}
                      className="w-full rounded-t-md bg-emerald-300/80"
                    />
                    <span className="text-[10px] text-slate-300">{time(h.at)}</span>
                  </div>
                ))}
              </div>
              <p className="text-xs leading-5 text-slate-300">
                Average app check-ins for this weekday and hour over the last four weeks, in device time. Gaps have
                too little history.
              </p>
            </>
          ) : (
            <p className="mt-3 text-xs leading-5 text-slate-300">
              {history === null
                ? "History unavailable."
                : history === undefined
                  ? "Loading history…"
                  : "Waiting for at least two matching weekdays of check-in history."}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
