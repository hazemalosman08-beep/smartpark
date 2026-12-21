import React, { useEffect, useRef, useState } from "react";
import {
  Accessibility,
  ArrowUpRight,
  Bookmark,
  ChevronDown,
  Heart,
  MapPin,
  Navigation,
  PlugZap,
  Footprints,
  Video,
  X,
} from "lucide-react";
import { favoriteId, lotOffer, readingLabel } from "@/lib/driverChoices";
import { walkMin } from "@/lib/world/worldHost";
import { lotKey, mosqueAccess, front, east } from "@/lib/world/lotLinks";

export function ChoiceSettings({ choices, change, close, pick }) {
  const dialog = useRef();
  useEffect(() => {
    const d = dialog.current;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      className="m-auto w-[min(400px,94vw)] rounded-3xl bg-[#101f25] p-5 text-white backdrop:bg-black/65"
      ref={dialog}
      onCancel={close}
    >
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-xl font-bold tracking-tight">Parking preferences</h2>
        <button
          className="grid h-11 w-11 place-items-center rounded-full bg-white/5"
          aria-label="Close preferences"
          onClick={close}
        >
          <X size={18} />
        </button>
      </div>
      {[
        [Accessibility, "accessible", "Accessible spaces only"],
        [PlugZap, "ev", "EV charging only"],
      ].map(([Icon, id, label]) => (
        <label key={id} className="flex min-h-14 items-center gap-3 border-b border-white/10 text-sm font-medium">
          <Icon size={19} className="text-emerald-300" />
          {label}
          <input
            type="checkbox"
            checked={choices[id]}
            onChange={(e) => change({ ...choices, [id]: e.target.checked })}
            className="ml-auto h-5 w-5 accent-[#56e8bc]"
          />
        </label>
      ))}
      <p className="mt-3 text-xs leading-5 text-slate-300">
        Applies to live recommendations. Check posted signs and eligibility. Charger operation is unverified.
      </p>
      <h3 className="mb-1 mt-6 text-sm font-semibold text-emerald-300">Favorite destinations</h3>
      {choices.favorites.length ? (
        choices.favorites.map((b) => (
          <div className="flex items-center gap-2" key={favoriteId(b)}>
            <button
              className="flex min-h-12 flex-1 items-center gap-2 text-left text-sm"
              onClick={() => {
                close();
                pick(b);
              }}
            >
              <MapPin size={16} />
              {b.name}
            </button>
            <button
              aria-label={"Remove " + b.name}
              className="grid h-11 w-11 place-items-center"
              onClick={() =>
                change({ ...choices, favorites: choices.favorites.filter((x) => favoriteId(x) !== favoriteId(b)) })
              }
            >
              <X size={15} />
            </button>
          </div>
        ))
      ) : (
        <p className="py-2 text-sm text-slate-300">
          Choose a building and tap the heart to save it here on this device.
        </p>
      )}
      <button
        onClick={close}
        className="mt-6 min-h-12 w-full rounded-xl bg-[#61edc4] font-semibold text-[#082e25]"
      >
        Done
      </button>
    </dialog>
  );
}

const nameOf = (lot) => ({ [front]: "Front lot", [east]: "East lot" })[lotKey(lot)] || lot.name || "Parking lot";
export function ParkingChoice({
  dest,
  nearby,
  liveMap,
  now,
  choices,
  change,
  settings,
  start,
  route,
  close,
  select,
  demo,
  empty,
}) {
  const [more, setMore] = useState(false);
  const favorite = choices.favorites.some((x) => favoriteId(x) === favoriteId(dest));
  const toggle = () =>
    change({
      ...choices,
      favorites: favorite
        ? choices.favorites.filter((x) => favoriteId(x) !== favoriteId(dest))
        : [dest, ...choices.favorites].slice(0, 20),
    });
  const [{ lot, d } = {}] = nearby,
    info = liveMap.get(lot?.id);
  const open = lotOffer(info, choices);
  const gate = mosqueAccess.find((g) => g.id === lotKey(lot));
  const filter = [choices.accessible && "Accessible", choices.ev && "EV charging"].filter(Boolean).join(" + ");
  const button = "grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/5";
  const valid = open > 0;
  return (
    <>
      <div className="flex items-center gap-1">
        <MapPin size={16} className="shrink-0 text-emerald-300" />
        <span className="line-clamp-2 min-w-0 flex-1 pl-1 text-sm font-semibold text-slate-200">{dest.name}</span>
        <button
          aria-label={favorite ? "Remove favorite" : "Save favorite"}
          aria-pressed={favorite}
          className={button}
          onClick={toggle}
        >
          <Heart size={18} className={favorite ? "fill-emerald-300 text-emerald-300" : ""} />
        </button>
        <button onClick={close} aria-label="Close" className={button}>
          <X size={18} />
        </button>
      </div>
      {lot ? (
        <>
          <div className="mt-2 flex items-center gap-2 border-t border-white/10 pt-3">
            <button
              onClick={() => select(lot)}
              className="flex min-h-10 min-w-0 flex-1 items-center gap-1 text-left text-[25px] font-bold leading-tight tracking-tight text-white"
            >
              <span className="truncate">{nameOf(lot)}</span>
              <ArrowUpRight size={15} className="shrink-0 text-slate-400" />
            </button>
            <span
              className={
                "rounded-lg px-2.5 py-1.5 text-xs font-semibold " +
                (valid ? "bg-emerald-300/15 text-emerald-200" : "bg-white/10 text-slate-200")
              }
            >
              {open == null ? "Unverified" : valid ? open + " open" : "None available"}
            </span>
          </div>
          <p className="mt-2 flex items-center gap-2 text-sm text-white">
            <Footprints className="shrink-0 text-emerald-300" size={16} />
            {gate && gate.label + " · "}
            {d > 0 ? "~" + walkMin(d) + " min walk · " + Math.round(d) + " m straight-line" : "At destination"}
          </p>
          <p className="mt-2 flex items-center gap-2 text-xs text-slate-300">
            <Video className="shrink-0" size={16} />
            {readingLabel(info, now)}
            {!valid ? (filter ? " · No verified match" : " · Check signs on arrival") : ""}
          </p>
          <button
            onClick={() => (valid ? start(lot) : route(lot))}
            className={
              "mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl font-semibold text-[#072b23] " +
              (valid ? "bg-[#61edc4]" : "bg-[#e3ebea]")
            }
          >
            <Navigation size={17} />
            {valid ? "Start guidance" : gate ? "Route to entrance" : "Directions to lot"}
          </button>
          <div className="flex items-center justify-between gap-3">
            {nearby.length > 1 && (
              <button
                aria-expanded={more}
                className="flex min-h-11 items-center gap-1 text-xs font-semibold text-emerald-200"
                onClick={() => setMore(!more)}
              >
                Other lots ({nearby.length - 1})<ChevronDown size={15} />
              </button>
            )}
            <button className="ml-auto flex min-h-11 items-center gap-1 text-xs text-slate-300" onClick={settings}>
              <Bookmark size={14} />
              {filter || "Preferences"}
            </button>
          </div>
          {more &&
            nearby.slice(1).map(({ lot: l, d: dist }) => (
              <button
                key={l.id}
                onClick={() => select(l)}
                className="flex min-h-12 w-full items-center justify-between border-t border-white/10 text-left text-sm"
              >
                {nameOf(l)}
                <span className="shrink-0 pl-2 text-xs text-slate-300">
                  {lotOffer(liveMap.get(l.id), choices) != null
                    ? lotOffer(liveMap.get(l.id), choices) + " open"
                    : "Unverified"}{" "}
                  · ~{walkMin(dist)} min
                </span>
              </button>
            ))}
        </>
      ) : (
        <div>
          <p className="my-3 text-sm text-slate-300">{empty}</p>
          <button onClick={settings} className="min-h-11 text-emerald-200">
            Parking preferences
          </button>
        </div>
      )}
      {demo && (
        <button
          className="min-h-10 w-full rounded-xl bg-violet-200/5 text-xs font-medium text-violet-200"
          onClick={demo}
        >
          Test directions · simulated cars
        </button>
      )}
    </>
  );
}
