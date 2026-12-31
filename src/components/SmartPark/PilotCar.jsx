import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Camera, Check, Crosshair, Footprints, MapPin, X } from "lucide-react";
import { clearParked, getParked, parkHere, parkedAgo, walkBackUrl } from "@/lib/parkedCar";
import { zones, toGeo, sectionAt, checkedPosition, parkingWatch } from "@/lib/mosquePilot";
import { requestBoard } from "@/hooks/useMosqueBoard";
import MosqueMap from "./MosqueMap";

const Lens = lazy(() => import("./CarLens"));
const visitKey = "smartpark.mosqueVisit.v1";
const safeCar = () => {
  try {
    return getParked();
  } catch {
    return null;
  }
};
function readVisit() {
  try {
    return JSON.parse(localStorage.getItem(visitKey));
  } catch {
    return null;
  }
}

function Report({ car, refresh, clock }) {
  const [visit, setVisit] = useState(readVisit);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const active = visit?.until > clock;
  useEffect(() => {
    const sync = () => setVisit(readVisit());
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  if (visit?.ended && visit.ended === car?.at)
    return <p role="status">Check-in ended. Your pin is still saved on this phone.</p>;
  const area = zones.find((z) => z.id === visit?.area);
  const share = async (end = false, departed = false) => {
    setPending(true);
    setError("");
    try {
      if (end) {
        await requestBoard("DELETE", { visit: visit.token, departed });
        const ended = departed && car ? { ended: car.at } : null;
        if (ended) localStorage.setItem(visitKey, JSON.stringify(ended));
        else localStorage.removeItem(visitKey);
        setVisit(ended);
      } else {
        const token = [...crypto.getRandomValues(new Uint8Array(24))]
          .map((b) => b.toString(16).padStart(2, "0"))
          .join("");
        const record = { token, area: car.mosqueArea, until: Date.now() + 3 * 3600000, pending: true };
        // Preserve the receipt before sending, including on a lost response.
        localStorage.setItem(visitKey, JSON.stringify(record));
        setVisit(record);
        const info = await requestBoard("POST", { visit: token, area: record.area });
        const saved = { ...record, until: info.until, pending: false };
        localStorage.setItem(visitKey, JSON.stringify(saved));
        setVisit(saved);
      }
      await refresh();
    } catch (e) {
      setError(e.message || "Couldn’t confirm your report.");
    } finally {
      setPending(false);
    }
  };
  if (!active && (!car?.mosqueArea || clock - car.at > 3 * 3600000)) return null;
  return (
    <div className="mp-report">
      {active ? (
        <>
          <p>
            {visit.pending ? "Report unconfirmed" : "Check-in shared"} · {area?.name}
          </p>
          <div className="mp-inline">
            {!visit.pending && (
              <button disabled={pending} onClick={() => share(true, true)}>
                I’ve left
              </button>
            )}
            <button disabled={pending} onClick={() => share(true, false)}>
              {visit.pending ? "Cancel report" : "Retract check-in"}
            </button>
          </div>
        </>
      ) : (
        <>
          <p>
            Optional check-in · Share this lot and time for up to 3 hours. Others can see counts and recent
            departures. Your pin stays private.
          </p>
          <button className="mp-text" disabled={pending} onClick={() => share()}>
            Share that I parked here
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

function SaveForm({ initial, previous, close, save }) {
  const [area, choose] = useState(initial || "front");
  const [fix, setFix] = useState(() =>
    previous?.mosqueArea
      ? {
          point: [previous.lon, previous.lat],
          source: previous.pinSource,
          accuracy: previous.accuracy,
        }
      : null,
  );
  const [message, setMessage] = useState("");
  const [locating, setLocating] = useState(false);
  const [note, setNote] = useState(previous?.mosqueArea ? previous.note : "");
  const request = useRef(0);
  const zone = zones.find((z) => z.id === area);
  const choosePoint = (point, source = "map") => {
    request.current++;
    setLocating(false);
    setFix(point && { point, source });
    setMessage("");
  };
  const gps = () => {
    const id = ++request.current;
    setLocating(true);
    setMessage("");
    setFix(null);
    const fail = () => {
      if (id !== request.current) return;
      setMessage("Location unavailable or outside the lots. Tap the map to place your pin.");
      setLocating(false);
    };
    if (!navigator.geolocation) {
      fail();
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (id !== request.current) return;
        const p = checkedPosition(position);
        const match = p && sectionAt(p.point);
        if (!match) {
          fail();
          return;
        }
        choose(match.id);
        setFix({ ...p, source: "gps" });
        setLocating(false);
      },
      fail,
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  };
  const [x, y, w, h] = zone.box;
  return (
    <section className="mp-panel">
      <div className="mp-between">
        <h2>Where did you park?</h2>
        <button aria-label="Cancel pin" onClick={close}>
          <X size={20} />
        </button>
      </div>
      <p>Tap your location in the lot, or use GPS while beside your car.</p>
      <div className="mp-inline">
        {zones.map((z) => (
          <button
            key={z.id}
            aria-pressed={z.id === area}
            onClick={() => {
              choose(z.id);
              choosePoint(null);
            }}
          >
            {z.name}
          </button>
        ))}
      </div>
      <MosqueMap active={area} pin={fix?.point} onPin={choosePoint} />
      <div className="mp-between">
        <button className="mp-text" onClick={gps} disabled={locating}>
          <Crosshair size={16} />
          {locating ? "Locating…" : "Use GPS"}
        </button>
        {fix ? (
          <p>
            {fix.source === "map"
              ? "Manual pin"
              : fix.source === "lot"
                ? "Lot center"
                : "GPS ±" + fix.accuracy + " m"}
          </p>
        ) : (
          <button className="mp-text" onClick={() => choosePoint(toGeo([x + w / 2, y + h / 2]), "lot")}>
            Use lot center
          </button>
        )}
      </div>
      {message && <p role="status">{message}</p>}
      <input
        aria-label="Parking note"
        maxLength={100}
        placeholder="Optional note, e.g. by the end tree"
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      {previous && <p>This replaces the pin you saved {parkedAgo(previous.at)}.</p>}
      <button className="mp-primary" disabled={!fix} onClick={() => save(fix, note)}>
        <MapPin size={18} />
        {previous ? "Replace saved pin" : "Save on this phone"}
      </button>
    </section>
  );
}

export default function PilotCar({ initial, refresh, clock, visible }) {
  const [car, setCar] = useState(safeCar);
  const [editing, setEditing] = useState(false);
  const [lens, setLens] = useState(false);
  const closeLens = useCallback(() => setLens(false), []);
  const [error, setError] = useState("");
  const [watch, setWatch] = useState(false);
  const saved = car?.mosqueArea;
  const save = useCallback((fix, note = "") => {
    try {
      const z = sectionAt(fix.point);
      if (!z || (fix.detected && safeCar())) return;
      const result = parkHere({
        lon: fix.point[0],
        lat: fix.point[1],
        lotName: z.name + " · Muslim Community Mosque",
        mosqueArea: z.id,
        pinSource: fix.source,
        accuracy: fix.accuracy,
        note: note.trim(),
      });
      if (!result || safeCar()?.at !== result.at) throw new Error();
      setCar(result);
      setEditing(false);
      setError("");
    } catch {
      setError("Couldn’t save on this phone. Check browser storage or save your own note.");
    }
  }, []);
  useEffect(() => {
    const sync = () => {
      setCar(safeCar());
      if (safeCar()) setWatch(false);
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  useEffect(() => {
    if (!watch || car || editing) return;
    const track = parkingWatch();
    let active = true;
    const stop = () => {
      active = false;
      setWatch(false);
    };
    const failed = () => {
      if (!active) return;
      stop();
      setError("Auto-save stopped. Save your pin by hand once parked.");
    };
    if (!navigator.geolocation) {
      failed();
      return;
    }
    const id = navigator.geolocation.watchPosition(
      (p) => {
        if (!active || document.hidden) return;
        const fix = track(p, Date.now());
        if (fix) {
          stop();
          save({ ...fix, source: "auto", detected: true });
        }
      },
      failed,
      { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 },
    );
    const timer = setTimeout(failed, 20 * 60 * 1000);
    return () => {
      active = false;
      clearTimeout(timer);
      navigator.geolocation.clearWatch(id);
    };
  }, [watch, editing, car, save]);
  useEffect(() => {
    if (!visible) closeLens();
  }, [visible, closeLens]);
  const edit = () => {
    setWatch(false);
    setError("");
    setEditing(true);
  };
  const forget = () => {
    try {
      if (!clearParked() || safeCar()) throw new Error();
      setCar(null);
      setError("");
    } catch {
      setError("Couldn’t remove this pin. Please check browser storage.");
    }
  };
  const point = React.useMemo(() => saved && [car.lon, car.lat], [car, saved]);
  if (!visible)
    return watch ? (
      <div className="mp-between mp-eyebrow">
        Auto-save active · Keep this page open<button onClick={() => setWatch(false)}>Stop</button>
      </div>
    ) : null;
  return (
    <>
      {editing ? (
        <SaveForm previous={car} initial={saved || initial} close={() => setEditing(false)} save={save} />
      ) : saved ? (
        <section className="mp-panel">
          <div className="mp-eyebrow">
            <Check size={15} />
            Saved on this phone · {parkedAgo(car.at)}
          </div>
          <h2>{zones.find((z) => z.id === saved)?.name}</h2>
          <p>
            {car.pinSource === "lot"
              ? "Lot center only"
              : car.pinSource === "map"
                ? "Manually placed pin"
                : (car.pinSource === "auto" ? "Auto-saved · " : "") + "GPS ±" + car.accuracy + " m"}
            {car.note && " · " + car.note}
          </p>
          <MosqueMap active={saved} pin={point} />
          <a
            className="mp-primary"
            target="_blank"
            rel="noreferrer"
            href={walkBackUrl(car, {
              app: /iPhone|iPad|Macintosh/.test(navigator.userAgent) ? "apple" : "google",
            })}
          >
            <Footprints size={18} />
            Walk to saved pin
          </a>
          <div className="mp-between">
            {car.pinSource !== "lot" && (
              <button className="mp-text" onClick={() => setLens(true)}>
                <Camera size={17} />
                Camera guide
              </button>
            )}
            <button className="mp-text" onClick={edit}>
              Adjust pin
            </button>
            <button className="mp-text" onClick={forget}>
              Forget
            </button>
          </div>
          {lens && (
            <Suspense fallback={<p>Opening guide…</p>}>
              <Lens
                car={{ point, label: "Saved pin", saved: true, approximate: true }}
                close={closeLens}
                toMap={closeLens}
              />
            </Suspense>
          )}
        </section>
      ) : (
        <section className="mp-panel">
          <h2>Find my car</h2>
          <p>Save a private pin once you’re parked. No account needed.</p>
          <button className="mp-primary" onClick={edit}>
            <MapPin size={18} />
            Save my car
          </button>
          {car ? (
            <Link className="mp-text" to="/find">
              View previously saved car
            </Link>
          ) : (
            <details>
              <summary>{watch ? "Auto-save active" : "Auto-save for this trip"}</summary>
              <p>
                Start before driving. Keep this page open. GPS looks for a stop followed by walking for up to 20
                minutes. Check your pin when parked. Works only if your phone reports speed.
              </p>
              <button
                className="mp-text"
                onClick={() => {
                  setError("");
                  setWatch(!watch);
                }}
              >
                {watch ? "Stop auto-save" : "Start auto-save"}
              </button>
            </details>
          )}
        </section>
      )}
      {error && <p role="alert">{error}</p>}
      <Report key={car?.at} car={car} refresh={refresh} clock={clock} />
    </>
  );
}
