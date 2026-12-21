import React, { useEffect, useRef, useState } from "react";
import { CarFront, Compass, LocateFixed, MoveHorizontal, Smartphone, Scan, Route } from "lucide-react";
import { corrected } from "@/lib/visualCalibration";
import { angle, bearingToCar, cameraFix, cameraPose, inFrame } from "@/lib/finder";

// A virtual viewpoint is independent of the phone until the user opts in.
export default function VirtualLot({ alignment, car, overview, reverse, unavailable }) {
  const canvas = useRef(),
    pin = useRef(),
    turn = useRef(),
    door = useRef(),
    scene = useRef(),
    shutdown = useRef();
  const [ready, setReady] = useState(false),
    [full, setFull] = useState(!car.plan);
  const [recenter, reset] = useState(0);
  const [tracking, track] = useState(false),
    [hint, tell] = useState("");
  const state = useRef({});
  const mode = overview ? "overview" : "eye";
  const sync = () => scene.current?.update(state.current);
  useEffect(() => {
    state.current = { ...state.current, mode, recenter, full, reverse };
    sync();
  }, [mode, recenter, full, reverse]);
  useEffect(() => {
    let mounted = true;
    const el = canvas.current;
    const lost = () => {
      if (mounted) unavailable();
    };
    el.addEventListener("webglcontextlost", lost);
    import("@/lib/three/finderScene")
      .then(({ createFinderScene }) => {
        if (!mounted) return;
        scene.current = createFinderScene(el, car, { pin: pin.current, turn: turn.current, door: door.current });
        sync();
        setReady(true);
      })
      .catch(lost);
    return () => {
      mounted = false;
      el.removeEventListener("webglcontextlost", lost);
      scene.current?.dispose();
      scene.current = null;
    };
  }, [car, unavailable]);
  const stop = () => {
    shutdown.current?.();
    track(false);
    tell("");
    state.current = { ...state.current, pose: null, position: null };
    sync();
  };
  useEffect(() => {
    const hide = () => {
      if (document.hidden) stop();
    };
    document.addEventListener("visibilitychange", hide);
    if (overview) stop();
    return () => {
      shutdown.current?.();
      document.removeEventListener("visibilitychange", hide);
    };
  }, [overview]);
  function follow() {
    if (tracking) {
      stop();
      return;
    }
    const simulated = car.simulated;
    if (!window.DeviceOrientationEvent || (!simulated && (!navigator.geolocation || !car.layout.geographic))) {
      tell("Motion unavailable · Drag to look around");
      return;
    }
    track(true);
    tell(simulated ? "Hold your phone upright" : "Finding your position…");
    let absolute = false,
      gone = false,
      watch,
      interval,
      pose,
      last = 0,
      fix,
      base;
    const fail = (msg) => {
      if (!gone) {
        stop();
        tell(msg);
      }
    };
    const end = car.plan && inFrame(car.layout.frame, car.plan.path.at(-1));
    const initial =
      car.practiceStart?.heading ?? (end && Math.hypot(...end) > 4 ? bearingToCar({ x: end[0], y: end[1] }) : 0);
    const refresh = () => {
      if (gone) return;
      const gps = simulated ? null : cameraFix(car.point, fix, Date.now());
      const adjust = gps && alignment.active(gps, performance.now());
      const { pos: p, pose: adjustedPose } = corrected(gps, pose, pose && adjust);
      const usable =
        simulated ||
        (p && p.accuracy <= 10 && Math.hypot(p.x, p.y) < 300 && Math.hypot(p.x, p.y) > Math.max(3, p.accuracy));
      if (!pose || Date.now() - last > 4500 || !usable) {
        state.current = { ...state.current, pose: null, position: null };
        sync();
        tell(
          !usable
            ? p && Math.hypot(p.x, p.y) <= Math.max(3, p.accuracy)
              ? "Preview · Nearby, check the space label"
              : "Preview · Waiting for a nearby GPS fix"
            : "Preview · Hold phone upright and turn slowly",
        );
        return;
      }
      state.current = { ...state.current, pose: adjustedPose, position: p };
      sync();
      tell(
        simulated
          ? car.practiceStart
            ? "Turn your phone"
            : "Turn your phone to look around"
          : adjust
            ? "Visually aligned · Estimate"
            : "Approximate view · GPS ±" + Math.ceil(p.accuracy) + " m",
      );
    };
    const read = (e) => {
      if (e.type === "deviceorientation" && absolute) return;
      const value = cameraPose(e, simulated, screen.orientation?.angle ?? window.orientation ?? 0);
      if (!value) {
        if (e.webkitCompassAccuracy != null || e.absolute || simulated) {
          pose = null;
          refresh();
        }
        return;
      }
      if (e.type === "deviceorientationabsolute" && !absolute) {
        absolute = true;
        base = null;
      }
      if (base == null) base = value.heading;
      pose = {
        heading: simulated ? angle(initial + value.heading - base) : value.heading,
        pitch: Math.min(48, Math.max(-48, value.pitch)),
      };
      last = Date.now();
      refresh();
    };
    shutdown.current = () => {
      gone = true;
      clearInterval(interval);
      if (watch != null) navigator.geolocation.clearWatch(watch);
      window.removeEventListener("deviceorientationabsolute", read);
      window.removeEventListener("deviceorientation", read);
    };
    try {
      const request = window.DeviceOrientationEvent.requestPermission?.();
      Promise.resolve(request)
        .then((result) => {
          if (gone) return;
          if (result && result !== "granted") return fail("Motion permission denied · Drag to look around");
          window.addEventListener("deviceorientationabsolute", read);
          window.addEventListener("deviceorientation", read);
          if (!simulated)
            watch = navigator.geolocation.watchPosition(
              (f) => {
                fix = f;
                refresh();
              },
              () => fail("Location unavailable · Drag to look around"),
              { enableHighAccuracy: true, maximumAge: 1500, timeout: 14000 },
            );
          const started = Date.now();
          interval = setInterval(() => {
            if (!last && Date.now() - started > 12000) fail("Compass unavailable · Drag to look around");
            else refresh();
          }, 800);
        })
        .catch(() => fail("Motion unavailable · Drag to look around"));
    } catch {
      fail("Motion unavailable · Drag to look around");
    }
  }
  return (
    <div className="sf-world">
      <canvas ref={canvas} aria-label="3D parking lot. Drag to look around." />
      <div ref={pin} className="sf-marker">
        <CarFront size={18} />
        {car.label}
      </div>
      <div ref={door} hidden className="sf-door">
        {car.plan?.edge ? "Building edge" : "Entrance"}
      </div>
      <div ref={turn} className="sf-aim" hidden />
      {!ready && <p className="sf-loading">Opening the lot…</p>}
      {!overview ? (
        <>
          <div className="sf-tools">
            <button
              className="sf-round"
              aria-label="Center car"
              onClick={() => {
                stop();
                reset((n) => n + 1);
              }}
            >
              <LocateFixed size={21} />
            </button>
            <button
              className="sf-round sf-motion"
              aria-label="Follow phone motion"
              aria-pressed={tracking}
              onClick={follow}
            >
              <Smartphone size={16} />
              {tracking ? "Motion on" : "Motion"}
            </button>
          </div>
          <div className="sf-hint">
            <span>{tracking ? <Compass size={17} /> : <MoveHorizontal size={17} />}</span>
            {hint || (car.practiceStart ? "Tap Motion or drag" : "Drag to look around")}
          </div>
        </>
      ) : (
        car.plan && (
          <button className="sf-hint" onClick={() => setFull(!full)}>
            {full ? <Route size={17} /> : <Scan size={17} />}
            {full ? "Show route" : "Full lot"}
          </button>
        )
      )}
    </div>
  );
}
