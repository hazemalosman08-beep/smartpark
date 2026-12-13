import React, { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, X } from "lucide-react";
import { overviewRows, overviewTotals } from "@/lib/staffOverview";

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
  const rows = useMemo(() => overviewRows(feeds, checkins), [feeds, checkins]);
  const totals = useMemo(() => overviewTotals(rows), [rows]);
  const [onlyProblems, setOnlyProblems] = useState(false);
  const shown = onlyProblems ? rows.filter((r) => r.problems.length) : rows;
  const tile = (value, label) => (
    <div className="rounded-xl bg-white/[0.04] px-3 py-2 ring-1 ring-white/10">
      <p className="text-xl font-bold text-white">{value.toLocaleString()}</p>
      <p className="text-[11px] text-brand-100/70">{label}</p>
    </div>
  );
  return (
    <div className="fixed inset-0 z-[70] flex items-stretch justify-center bg-black/60 p-0 sm:p-6" role="dialog" aria-label="Lots overview">
      <div className="flex w-full max-w-5xl flex-col overflow-hidden bg-[#0e1524] text-sm text-brand-50 shadow-2xl sm:rounded-2xl sm:ring-1 sm:ring-white/10">
        <header className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs uppercase tracking-wide text-brand-200">Lots overview</p>
            <p className="truncate font-semibold text-white">{placeName}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-full p-2 text-brand-100 hover:bg-white/10"><X className="h-5 w-5" /></button>
        </header>
        <div className="grid grid-cols-2 gap-2 px-4 py-3 sm:grid-cols-5">
          {tile(totals.lots, "lots")}
          {tile(totals.spaces, "spaces")}
          {tile(totals.free, "known free now")}
          {tile(totals.checkedIn, "drivers checked in now")}
          {tile(totals.needWork, "lots need work")}
        </div>
        <div className="flex flex-wrap items-center gap-2 px-4 pb-2 text-[11px] text-brand-100/80">
          {[["camera", "Camera"], ["photo", "Aerial photo"], ["hand", "Built by hand"], ["estimated", "Estimated"]].map(([k, label]) => (
            totals.bySource[k] ? <span key={k} className={`rounded-full px-2 py-0.5 ring-1 ${SOURCE_STYLE[k]}`}>{label}: {totals.bySource[k]}</span> : null
          ))}
          <label className="ml-auto flex cursor-pointer items-center gap-1.5">
            <input type="checkbox" checked={onlyProblems} onChange={(e) => setOnlyProblems(e.target.checked)} className="accent-brand-400" /> Only lots that need work
          </label>
        </div>
        <div className="min-h-0 flex-1 overflow-auto px-2 pb-3 sm:px-4">
          {/* Phones: one card per lot. */}
          <ul className="space-y-1.5 sm:hidden">
            {shown.map((r) => (
              <li key={r.feedId}>
                <button type="button" onClick={() => onOpenLot(r)} className="w-full rounded-lg bg-white/[0.03] p-2.5 text-left hover:bg-white/[0.07]">
                  <div className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate font-medium text-white">{r.name}</span>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] ring-1 ${SOURCE_STYLE[r.source.key]}`}>{r.source.label}</span>
                  </div>
                  <p className="mt-1 text-xs text-brand-100/80">
                    {r.spaces} spaces · {r.free || r.taken ? <><span className="text-green-300">{r.free} free</span> / <span className="text-red-300">{r.taken} taken</span></> : "status not known"} · {r.checkedIn} checked in
                  </p>
                  {r.problems.length ? r.problems.map((p) => <p key={p} className="mt-1 flex gap-1.5 text-xs text-amber-200"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{p}</p>)
                    : <p className="mt-1 flex items-center gap-1.5 text-xs text-green-300"><CheckCircle2 className="h-3.5 w-3.5" /> OK</p>}
                </button>
              </li>
            ))}
          </ul>
          <table className="hidden w-full border-separate border-spacing-y-1 text-left sm:table">
            <thead className="sticky top-0 bg-[#0e1524] text-[11px] uppercase tracking-wide text-brand-200/80">
              <tr><th className="px-2 py-1">Lot</th><th className="px-2 py-1">Source</th><th className="px-2 py-1 text-right">Spaces</th><th className="px-2 py-1 text-right">Free / taken</th><th className="px-2 py-1 text-right">Check-ins</th><th className="px-2 py-1">Needs</th></tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.feedId} onClick={() => onOpenLot(r)} className="cursor-pointer bg-white/[0.03] align-top hover:bg-white/[0.07]">
                  <td className="rounded-l-lg px-2 py-2 font-medium text-white">{r.name}</td>
                  <td className="px-2 py-2"><span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] ring-1 ${SOURCE_STYLE[r.source.key]}`}>{r.source.label}</span></td>
                  <td className="px-2 py-2 text-right tabular-nums">{r.spaces}</td>
                  <td className="whitespace-nowrap px-2 py-2 text-right tabular-nums">{r.free || r.taken ? <><span className="text-green-300">{r.free}</span> / <span className="text-red-300">{r.taken}</span></> : <span className="text-brand-100/50">not known</span>}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{r.checkedIn}</td>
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
        <footer className="border-t border-white/10 px-4 py-2 text-[11px] text-brand-100/60">
          Free / taken counts only real data: cameras and drivers&apos; check-ins (never demo cars). Tap a lot to open it on the map and fix it there.
          How full lots get over the day is not recorded yet.
        </footer>
      </div>
    </div>
  );
}
