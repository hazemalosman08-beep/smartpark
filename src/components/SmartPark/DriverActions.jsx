import React, { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Check, LockKeyhole, MapPin, Navigation, X } from "lucide-react";
import { restriction } from "@/lib/availability";
import { getParked, parkHere } from "@/lib/parkedCar";
import { lotPoint } from "@/lib/world/worldHost";

const primary = "flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#54edc1] px-3 text-sm font-semibold text-[#092724] hover:bg-[#80f4d3]";
const secondary = "flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white/[0.06] px-3 text-sm font-medium text-white ring-1 ring-inset ring-white/10 hover:bg-white/10";

export function AccessDialog({ request, onClose, onConfirm }) {
  const ref = useRef(null);
  const [remember, setRemember] = useState(false);
  const { lot, purpose } = request;
  const closed = lot.access === "no";
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog ref={ref} onCancel={onClose} aria-labelledby="access-title"
      className="m-auto w-[calc(100%-32px)] max-w-sm rounded-3xl border border-white/10 bg-[#101d22] p-5 text-white shadow-2xl backdrop:bg-[#021014]/55 backdrop:backdrop-blur-[3px]">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 text-sm font-medium text-[#ffd697]"><LockKeyhole size={16} />{restriction(lot)}</span>
        <button aria-label="Close" className="grid h-11 w-11 place-items-center rounded-xl text-slate-300" onClick={onClose}><X size={20} /></button>
      </div>
      <h2 id="access-title" className="mt-2 text-2xl font-bold tracking-tight">{lot.name || "Parking lot"}</h2>
      <p className="mt-2 text-sm leading-relaxed text-[#bfd0d5]">{closed ? "This lot is marked as closed to drivers. Choose another lot." : "Only continue if you’re allowed to park here. Check the signs when you arrive."}</p>
      {!closed && <>
        <label className="my-4 flex min-h-11 items-center gap-3 rounded-xl bg-white/5 px-3 text-sm">
          <input type="checkbox" className="h-5 w-5 accent-[#54edc1]" checked={remember} onChange={e => setRemember(e.target.checked)} />
          Remember access to this lot in this tab
        </label>
        <button className={primary + " w-full"} onClick={() => onConfirm(remember)}>I have permission{purpose === "directions" && <ArrowUpRight size={17} />}</button>
      </>}
      <button className="mt-2 min-h-11 w-full text-sm font-medium text-slate-200" onClick={onClose}>Back to the map</button>
    </dialog>
  );
}

export function ArrivalCard({ checking, armed, arrived, hint, distance, href, onDirections, onCancel, onArrive }) {
  const [saved, setSaved] = useState("");
  const pin = lotPoint(arrived);
  const remember = () => {
    try {
      const spot = parkHere({ ...pin, lotId: arrived.lotId, lotName: arrived.name });
      setSaved(spot && getParked()?.at === spot.at ? "saved" : "error");
    } catch { setSaved("error"); }
  };
  return (
    <section className="rounded-2xl border border-white/15 bg-[#0f1d22] p-4 text-white shadow-2xl" aria-label="Arrival">
      <div className="flex items-start gap-3">
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#54edc1]/10 text-[#54edc1]">
          {arrived ? <Check size={22} /> : <MapPin size={21} />}
        </div>
        <div className="min-w-0 flex-1" role="status">
          <p className="text-[11px] font-semibold uppercase tracking-[.16em] text-[#54edc1]">
            {arrived ? "Arrived" : checking ? "Checking location" : "Your destination"}
            {distance != null && " · " + (distance < 1000 ? Math.round(distance) + " m" : (distance/1000).toFixed(1) + " km")}
          </p>
          <h2 className="mt-0.5 truncate text-lg font-semibold leading-6">{armed?.name || arrived?.name || checking}</h2>
        </div>
        <button onClick={onCancel} aria-label={arrived ? "Close" : "Cancel"} className="-mr-1 grid h-11 w-11 place-items-center rounded-xl bg-white/5 text-slate-200"><X size={19} /></button>
      </div>
      {!checking && <p role="status" className="my-3 text-sm leading-5 text-[#c0d0d4]">{arrived?.text || hint}</p>}
      {armed && <div className="flex gap-2">
        {href && <a href={href} rel="noreferrer" target="_blank" onClick={onDirections} className={primary+" flex-1"}><Navigation size={16} />Directions</a>}
        <button onClick={onArrive} className={secondary+" flex-1"}>I’m here</button>
      </div>}
      {arrived && pin && <button onClick={remember} disabled={saved === "saved"} className={secondary+" w-full"}>
        {saved === "saved" ? "Lot saved in Find my car" : saved === "error" ? "Storage unavailable · Try again" : "Save this lot to Find my car"}
      </button>}
    </section>
  );
}
