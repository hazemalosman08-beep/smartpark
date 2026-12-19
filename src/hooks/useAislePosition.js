import { useEffect, useMemo, useRef, useState } from "react";
import { lotProjection } from "@/lib/world/mapMatching";
import { createDriverFusion, turnRate } from "@/lib/world/driverFusion";
import { openCars } from "@/lib/world/cameraAssist";

export default function useAislePosition(feed, lot, enabled, startFollowing) {
  const [following, follow] = useState(Boolean(startFollowing));
  const [state, setState] = useState({});
  const [error, setError] = useState("");
  const [motion, setMotion] = useState("off");
  const [code, pair] = useState("");
  const [link, setLink] = useState("");
  const [confirmed, confirm] = useState(null);
  const [dismissed, dismiss] = useState(null);
  const key = JSON.stringify([feed.auto, feed.placement, feed.calibration?.geo]);
  const project = useMemo(() => {
    const [auto, placement, geo] = JSON.parse(key);
    return lotProjection({ auto, placement, calibration: { geo } });
  }, [key]);
  const available = Boolean(enabled && project && lot.lanes.length && navigator.geolocation);
  const active = available && following && !confirmed;
  const camera = Boolean((feed.camera || feed.cameraLot) && !feed.demo && !feed.test);
  const route = useRef([]);
  const session = useRef(null);
  const permission = useRef(0);
  const setFollowing = (on) => {
    follow(on);
    if (!on) {
      pair("");
      setMotion("off");
      permission.current++;
    }
  };
  const toggleMotion = async () => {
    const request = ++permission.current;
    if (motion === "on") {
      setMotion("off");
      return;
    }
    const api = window.DeviceMotionEvent;
    try {
      const allowed = api && (!api.requestPermission || (await api.requestPermission()) === "granted");
      if (permission.current === request) setMotion(allowed ? "on" : "unavailable");
    } catch {
      if (permission.current === request) setMotion("unavailable");
    }
  };
  useEffect(() => {
    if (!active) return undefined;
    const tracker = createDriverFusion(lot, project);
    let stopped = false,
      previous;
    function refresh() {
      const next = tracker.read(Date.now(), route.current);
      if (
        previous &&
        next.match === previous.match &&
        next.candidate?.stall.id === previous.candidate?.stall.id &&
        next.candidate?.evidence === previous.candidate?.evidence
      )
        return;
      previous = next;
      setState(next);
      if (!next.candidate && next.match?.speed > 1.2) dismiss(null);
    }
    session.current = { tracker, refresh };
    const id = navigator.geolocation.watchPosition(
      (fix) => {
        if (stopped) return;
        const good = tracker.gpsFix(fix, Date.now());
        setError(good ? "" : "GPS uncertain");
        refresh();
      },
      (err) => {
        if (stopped) return;
        if (err.code === 1) {
          stopped = true;
          session.current = null;
          setState({});
          setError("Location denied");
        } else setError("GPS unavailable");
      },
      { enableHighAccuracy: true, maximumAge: 1500, timeout: 10000 },
    );
    const timer = setInterval(() => {
      if (!stopped) refresh();
    }, 500);
    return () => {
      stopped = true;
      clearInterval(timer);
      navigator.geolocation.clearWatch(id);
      session.current = null;
      setState({});
      setError("");
      setLink("");
    };
  }, [active, lot, project, code]);
  useEffect(() => {
    if (!active || motion !== "on" || error === "Location denied") return undefined;
    const listen = (e) => session.current?.tracker.motion(turnRate(e), Date.now());
    window.addEventListener("devicemotion", listen);
    return () => window.removeEventListener("devicemotion", listen);
  }, [active, motion, error]);
  useEffect(() => {
    const current = session.current,
      r = feed.reading;
    if (!active || !camera || !current || !r || r.online === false) return undefined;
    let gone = false;
    async function observe() {
      const cars = code ? await openCars(code, feed.id, r) : null;
      if (gone || session.current !== current) return;
      setLink(!code ? "" : cars ? "Connected" : r.assist ? "Check code or clock" : "Waiting for feed");
      current.tracker.frame({ at: r.at, spaces: r.spaces, cars: cars || [] }, Date.now());
      current.refresh();
    }
    observe();
    const timeout = code && setTimeout(() => setLink("Waiting for feed"), Math.max(0, r.at + 4500 - Date.now()));
    return () => {
      gone = true;
      clearTimeout(timeout);
    };
  }, [active, lot, project, code, camera, feed.id, feed.reading]);
  const match = active ? state.match : null;
  const candidate = active && state.candidate?.stall.id !== dismissed ? state.candidate : null;
  const message = confirmed
    ? "Parking confirmed"
    : !active
      ? "Route preview"
      : match?.source === "prediction"
        ? "Estimated position"
        : match?.source === "camera"
          ? "Camera matched"
          : match?.source === "fused"
            ? "GPS + camera"
            : match
              ? "GPS matched"
              : error || "Waiting for GPS";
  return {
    available,
    active,
    setFollowing,
    match,
    message,
    route,
    motion,
    toggleMotion,
    camera,
    code,
    pair,
    link,
    candidate,
    confirmed,
    decline: () => dismiss(candidate.stall.id),
    accept: () => {
      confirm(candidate.stall);
      setFollowing(false);
    },
  };
}
