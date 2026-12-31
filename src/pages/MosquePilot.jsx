import React, { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowUpRight, CarFront, Check, MapPinned, Navigation, QrCode, RefreshCw, Users } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { directionsUrl } from "@/lib/parkedCar";
import { labels, describe } from "@/lib/mosquePilot";
import useMosqueBoard, { requestBoard } from "@/hooks/useMosqueBoard";
import MosqueMap from "@/components/SmartPark/MosqueMap";
import PilotCar from "@/components/SmartPark/PilotCar";
import "./mosquePilot.css";

function Summary({ area }) {
  return (
    <div className="mp-label">
      <strong>{area.name}</strong>
      <span className={"mp-badge " + (area.status || "")}>{labels[area.status] || "Unknown"}</span>
      <small>{describe(area)}</small>
    </div>
  );
}

function Staff({ board }) {
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const submit = async (z, status) => {
    setSaving(true);
    setMessage("");
    try {
      await requestBoard("PUT", { area: z.id, status });
      setMessage(z.name + " · " + (labels[status] || "Report cleared"));
      await board.refresh();
    } catch (e) {
      setMessage(e.message);
    } finally {
      setSaving(false);
    }
  };
  const url = location.origin + "/mosque";
  return (
    <>
      <p>Tap the current condition for each lot. Reports expire after 15 minutes. Tap again to renew.</p>
      {board.areas.map((z) => (
        <section className="mp-panel" key={z.id} aria-label={z.name}>
          <div className="mp-between">
            <Summary area={z} />
            <button className="mp-text" disabled={saving || !z.status} onClick={() => submit(z, null)}>
              Clear
            </button>
          </div>
          <div className="mp-inline">
            {Object.entries(labels).map(([status, label]) => (
              <button
                key={status}
                className={status}
                aria-pressed={status === z.status}
                disabled={saving}
                onClick={() => submit(z, status)}
              >
                {label}
              </button>
            ))}
          </div>
          {board.fresh && (
            <p>
              {z.parked} active check-ins · {z.arrivals} in the last 10 min
            </p>
          )}
        </section>
      ))}
      <div role="status" className="mp-eyebrow">
        {saving ? "Sending update…" : message}
      </div>
      <section className="mp-panel mp-share">
        <h2>
          <QrCode size={20} />
          Driver link
        </h2>
        <p>Scan to check the lots or save your car. No download needed.</p>
        <QRCodeSVG value={url} size={178} marginSize={4} title="Open the mosque parking guide" />
        <a href={url}>{url}</a>
        <button className="mp-text" onClick={() => window.print()}>
          Print driver sign
        </button>
      </section>
    </>
  );
}

function Driver({ board, selected, select }) {
  const { areas, best, fresh } = board;
  const chosen = areas.find((z) => z.id === selected && z.status !== "full") || best;
  const [lon, lat] = chosen?.gate.path[0] || [];
  const link =
    chosen &&
    directionsUrl({ lon, lat }, { app: /iPhone|iPad|Macintosh/.test(navigator.userAgent) ? "apple" : "google" });
  const full = areas.find((z) => z.status === "full");
  const status = !chosen
    ? "Both lots reported full"
    : chosen.status === "available"
      ? "Try the " + chosen.name.toLowerCase()
      : chosen.status === "filling"
        ? chosen.name + " is filling up"
        : chosen.name + " entrance";
  return (
    <>
      <MosqueMap
        active={chosen?.id}
        onSelect={(id) => {
          if (areas.find((a) => a.id === id)?.status !== "full") select(id);
        }}
      />
      <div className="mp-choices" role="group" aria-label="Choose a parking area">
        {areas.map((z) => (
          <button
            key={z.id}
            disabled={z.status === "full"}
            onClick={() => select(z.id)}
            aria-pressed={chosen?.id === z.id}
          >
            <Summary area={z} />
            {chosen?.id === z.id && (
              <span className="mp-check">
                <Check size={13} strokeWidth={3} />
              </span>
            )}
          </button>
        ))}
      </div>
      <div className="mp-guidance" aria-live="polite">
        <h2>{status}</h2>
        <p>
          {!chosen
            ? "Wait for an update or ask staff about overflow parking."
            : (full ? full.name + " reported full. " : "") +
              (chosen.status
                ? "Check signs and follow staff directions. No space is reserved."
                : "Availability unknown. Follow signs and check on arrival.")}
        </p>
        {chosen?.usual && !chosen.status && (
          <p>Estimate based on {chosen.usual.days} previous weeks at this time.</p>
        )}
        {chosen && fresh && (chosen.parked > 0 || chosen.recentExit) && (
          <p className="mp-signal">
            {chosen.parked > 0 && (
              <span>
                <Users size={15} />
                {chosen.parked} checked in{chosen.arrivals >= 3 ? " · Recent rush in check-ins" : ""}
              </span>
            )}
            {chosen.recentExit && <span>Someone left recently · Space unverified</span>}
          </p>
        )}
      </div>
      {board.loading ? (
        <button disabled className="mp-primary">
          Checking reports…
        </button>
      ) : (
        chosen && (
          <a className="mp-primary" href={link} target="_blank" rel="noreferrer">
            <Navigation size={18} fill="currentColor" />
            Directions to {chosen.gate.label.toLowerCase()}
            <ArrowUpRight size={17} />
          </a>
        )
      )}
    </>
  );
}

export default function MosquePilot({ staff = false }) {
  const [query, setQuery] = useSearchParams();
  const isCar = !staff && query.get("view") === "car";
  const board = useMosqueBoard();
  const [selected, select] = useState("");
  React.useEffect(() => {
    if (board.areas.some((a) => a.id === selected && a.status === "full")) select("");
  }, [board.areas, selected]);
  const initial = board.areas.find((z) => z.id === selected && z.status !== "full")?.id || board.best?.id;
  return (
    <main className="mp">
      <div className="mp-body">
        <header className="mp-between">
          <Link to="/" className="mp-logo">
            <b>P</b> SmartPark
          </Link>
          <span>{staff ? "Staff" : "Farmington Hills, MI"}</span>
        </header>
        <h1>Muslim Community Mosque</h1>
        {staff ? (
          <Link to="/mosque" className="mp-text">
            Open driver view <ArrowUpRight size={16} />
          </Link>
        ) : (
          <nav aria-label="Parking tools">
            <button aria-pressed={!isCar} onClick={() => setQuery({})}>
              <MapPinned size={17} />
              Parking
            </button>
            <button aria-pressed={isCar} onClick={() => setQuery({ view: "car" })}>
              <CarFront size={18} />
              My car
            </button>
          </nav>
        )}
        {!isCar && !board.fresh && !board.loading && (
          <div className="mp-between mp-offline" role="status">
            Updates unavailable
            <button onClick={board.refresh}>
              <RefreshCw size={15} />
              Retry
            </button>
          </div>
        )}
        {staff ? (
          <Staff board={board} />
        ) : (
          <PilotCar initial={initial} refresh={board.refresh} clock={board.clock} visible={isCar} />
        )}
        {!staff && !isCar && (
          <>
            <Driver board={board} selected={selected} select={select} />
            <button className="mp-secondary" onClick={() => setQuery({ view: "car" })}>
              <CarFront size={18} />
              Save or find my car
            </button>
          </>
        )}
        <footer>
          <Link to="/">World map</Link>
          <Link to="/privacy">Privacy</Link>
          <Link to={staff ? "/explore" : "/mosque/staff"}>{staff ? "Staff tools" : "Staff"}</Link>
        </footer>
      </div>
    </main>
  );
}
