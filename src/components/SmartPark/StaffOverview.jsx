import Operations from "./Operations";
import CameraChecks from "./CameraChecks";
import useReadingClock from "@/hooks/useReadingClock";
import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, X } from "lucide-react";
import { busyTimes, overviewRows, overviewTotals } from "@/lib/staffOverview";
import { fetchHistory } from "@/lib/checkins";

const SOURCE_STYLE = {
  camera: "bg-emerald-500/15 text-emerald-200 ring-emerald-400/30",
  photo: "bg-sky-500/15 text-sky-200 ring-sky-400/30",
  hand: "bg-violet-500/15 text-violet-200 ring-violet-400/30",
  estimated: "bg-amber-500/15 text-amber-200 ring-amber-400/30",
  other: "bg-white/10 text-brand-100 ring-white/15",
};

/**
 * Every lot of the place at a glance: spaces, what is known now, check-ins,
 * and what needs fixing. Tapping a lot opens it on the map, where the fixes are.
 */
export default function StaffOverview({ placeName, feeds, checkins, onOpenLot, onClose }) {
  const [details,setDetails] = useState(false);
  const now = useReadingClock();
  const rows = useMemo(() => overviewRows(feeds, checkins, now).map(r => {
    if (!r.health || r.health.simulated || !r.unknown || (r.health.stale && r.problems.length)) return r;
    return {...r, problems: [...r.problems, r.unknown+" spaces unverified"]};
  }), [feeds, checkins, now]);
  const totals = useMemo(() => overviewTotals(rows), [rows]);
  const [onlyProblems, setOnlyProblems] = useState(false);
  // Check-in arrivals over the last 28 days (null: no server here, e.g. a local preview).
  const ids = feeds.map((f) => f.id).filter((id) => id !== "test-feed").join(",");
  const [history, setHistory] = useState(undefined);
  useEffect(() => {
    let live = true;
    fetchHistory(ids.split(",")).then((h) => { if (live) setHistory(h); });
    return () => { live = false; };
  }, [ids]);
  const busy = useMemo(() => (history ? busyTimes(history) : null), [history]);
  const [hover, setHover] = useState(null);
  const peak = busy ? Math.max(...busy.byHour) : 0;
  const hl = (h) => `${(h % 12) || 12}${h < 12 ? "am" : "pm"}`;
  const shown = onlyProblems ? rows.filter((r) => r.problems.length) : rows;
  const tile = (value, label) => (
    <div className="rounded-xl bg-white/[0.04] px-3 py-2 ring-1 ring-white/10">
      <p className="text-xl font-bold text-white">{value.toLocaleString()}</p>
      <p className="text-[11px] text-brand-100/70">{label}</p>
    </div>
  );
  return (
    <div className="fixed inset-0 z-[70] flex items-stretch justify-center bg-[#060e14]/95 p-0 sm:p-6" role="dialog" aria-label="Lots overview">
      <div className="flex w-full max-w-5xl flex-col overflow-hidden bg-[#0d191f] text-sm text-brand-50 shadow-2xl sm:rounded-2xl sm:ring-1 sm:ring-white/10">
        <header className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs uppercase tracking-wide text-brand-200">Staff dashboard</p>
            <p className="truncate font-semibold text-white">{placeName}</p>
          </div>
          <button type="button" className="min-h-11 rounded-xl bg-white/10 px-3 text-xs font-semibold text-emerald-200" onClick={()=>setDetails(!details)}>{details?"Dashboard":"All lots"}</button>
          <button onClick={onClose} aria-label="Close" className="rounded-full p-2 text-brand-100 hover:bg-white/10"><X className="h-5 w-5" /></button>
        </header>
        <div className="grid grid-cols-3 gap-2 px-4 py-3 max-sm:[&>div:nth-child(n+4)]:hidden sm:grid-cols-5">
          {tile(totals.lots, "lots")}
          {tile(totals.spaces, "spaces")}
          {tile(totals.free, "known free now")}
          {tile(totals.checkedIn, "drivers checked in now")}
          {tile(totals.needWork, "lots with issues")}
        </div>
        {details ? <>
        <section className="mx-4 mb-3 rounded-xl bg-white/[0.03] px-3 py-2 ring-1 ring-white/10" aria-label="Arrivals by hour">
          <p className="flex flex-wrap items-baseline gap-x-2 text-xs font-semibold text-white">
            Arrivals by hour
            <span className="text-[11px] font-normal text-brand-100/70">
              {busy ? `drivers who checked in, average per day over the last ${busy.days} day${busy.days === 1 ? "" : "s"} (${busy.total} check-ins)` : history === null ? "needs the app's server (not reachable here)" : "loading…"}
            </span>
          </p>
          {busy && busy.total > 0 ? (
            <div className="relative mt-2">
              <div className="flex h-16 items-end gap-[2px]" onMouseLeave={() => setHover(null)}>
                {busy.byHour.map((v, h) => (
                  <div key={h} className="flex h-full flex-1 items-end" onMouseEnter={() => setHover(h)} onTouchStart={() => setHover(h)}
                    role="img" aria-label={`${hl(h)}: ${v.toFixed(1)} arrivals a day`}>
                    <div className={`w-full rounded-t-[4px] ${hover === h ? "bg-brand-300" : "bg-brand-400/80"}`} style={{ height: `${peak ? Math.max(v ? 4 : 0, (v / peak) * 100) : 0}%` }} />
                  </div>
                ))}
              </div>
              <div className="mt-1 flex justify-between text-[10px] text-brand-100/60"><span>12am</span><span>6am</span><span>12pm</span><span>6pm</span><span>11pm</span></div>
              {hover !== null && (
                <p className="pointer-events-none absolute -top-1 right-0 rounded bg-black/80 px-2 py-0.5 text-[11px] text-white ring-1 ring-white/15">
                  {hl(hover)}–{hl((hover + 1) % 24)}: {busy.byHour[hover].toFixed(1)} a day
                </p>
              )}
            </div>
          ) : busy && <p className="mt-1 text-[11px] text-brand-100/60">No check-ins recorded yet. Busy times show here once drivers start checking in.</p>}
        </section>
        <div className="flex flex-wrap items-center gap-2 px-4 pb-2 text-[11px] text-brand-100/80">
          {[["camera", "Camera"], ["photo", "Aerial photo"], ["hand", "Built by hand"], ["estimated", "Estimated"]].map(([k, label]) => (
            totals.bySource[k] ? <span key={k} className={`rounded-full px-2 py-0.5 ring-1 ${SOURCE_STYLE[k]}`}>{label}: {totals.bySource[k]}</span> : null
          ))}
          <label className="ml-auto flex cursor-pointer items-center gap-1.5">
            <input type="checkbox" checked={onlyProblems} onChange={(e) => setOnlyProblems(e.target.checked)} className="accent-brand-400" /> Only lots that need work
          </label>
        </div>
        <div className="min-h-0 flex-1 overflow-auto px-2 pb-3 sm:px-4">
          <CameraChecks key={ids} feeds={feeds} now={now} />
          {/* Phones: one card per lot. */}
          <ul className="space-y-1.5 sm:hidden">
            {shown.map((r) => (
              <li key={r.feedId}>
                <button type="button" onClick={() => onOpenLot(r)} className="w-full rounded-lg bg-white/[0.03] p-2.5 text-left hover:bg-white/[0.07]">
                  <div className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate font-medium text-white">{r.name}</span>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] ring-1 ${r.health?.stale ? "bg-amber-500/15 text-amber-200 ring-amber-500/25" : SOURCE_STYLE[r.source.key]}`}>{r.source.label}{r.health && " · " + r.health.label}</span>
                  </div>
                  <p className="mt-1 text-xs text-brand-100/80">
                    {r.spaces} spaces · {r.free || r.taken ? <><span className="text-green-300">{r.free} free</span> / <span className="text-red-300">{r.taken} taken</span></> : "status not known"} · {r.checkedIn} checked in
                    {busy?.perLot[r.feedId]?.busiest && <> · busiest {busy.perLot[r.feedId].busiest}</>}
                  </p>
                  {r.problems.length ? r.problems.map((p) => <p key={p} className="mt-1 flex gap-1.5 text-xs text-amber-200"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{p}</p>)
                    : <p className="mt-1 flex items-center gap-1.5 text-xs text-green-300"><CheckCircle2 className="h-3.5 w-3.5" /> OK</p>}
                </button>
              </li>
            ))}
          </ul>
          <table className="hidden w-full border-separate border-spacing-y-1 text-left sm:table">
            <thead className="sticky top-0 bg-[#0e1524] text-[11px] uppercase tracking-wide text-brand-200/80">
              <tr><th className="px-2 py-1">Lot</th><th className="px-2 py-1">Source</th><th className="px-2 py-1 text-right">Spaces</th><th className="px-2 py-1 text-right">Free / taken</th><th className="px-2 py-1 text-right">Check-ins</th><th className="px-2 py-1">Busiest</th><th className="px-2 py-1">Needs</th></tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.feedId} onClick={() => onOpenLot(r)} className="cursor-pointer bg-white/[0.03] align-top hover:bg-white/[0.07]">
                  <td className="rounded-l-lg px-2 py-2 font-medium text-white">{r.name}</td>
                  <td className="px-2 py-2"><span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] ring-1 ${r.health?.stale ? "bg-amber-500/15 text-amber-200 ring-amber-500/25" : SOURCE_STYLE[r.source.key]}`}>{r.source.label}{r.health && " · " + r.health.label}</span></td>
                  <td className="px-2 py-2 text-right tabular-nums">{r.spaces}</td>
                  <td className="whitespace-nowrap px-2 py-2 text-right tabular-nums">{r.free || r.taken ? <><span className="text-green-300">{r.free}</span> / <span className="text-red-300">{r.taken}</span></> : <span className="text-brand-100/50">not known</span>}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{r.checkedIn}</td>
                  <td className="whitespace-nowrap px-2 py-2 text-xs text-brand-100/80">{busy?.perLot[r.feedId]?.busiest || "—"}</td>
                  <td className="rounded-r-lg px-2 py-2 text-xs">
                    {r.problems.length ? r.problems.map((p) => <p key={p} className="flex gap-1.5 text-amber-200"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{p}</p>)
                      : <p className="flex items-center gap-1.5 text-green-300"><CheckCircle2 className="h-3.5 w-3.5" /> OK</p>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!shown.length && <p className="px-2 py-6 text-center text-brand-100/60">{onlyProblems ? "Every lot is OK." : "No lots yet."}</p>}
        </div>
        </> : <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
          <Operations rows={rows} feeds={feeds} history={history} now={now} checkins={checkins} onOpenLot={onOpenLot}/>
        </div>}
        <footer className="hidden border-t border-white/10 px-4 py-2 text-[11px] text-brand-100/70 sm:block">
          Counts use current camera readings and driver check-ins. Unknown spaces stay unverified.
          The forecast covers app check-ins only.
        </footer>
      </div>
    </div>
  );
}
