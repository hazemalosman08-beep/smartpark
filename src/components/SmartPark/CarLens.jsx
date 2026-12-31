import React, { useEffect, useRef, useState } from "react";
import { Camera, CarFront, ChevronLeft, Compass, ScanLine, Map, MoveHorizontal, X } from "lucide-react";
import { aim, angle, cameraFix, cameraPose, geoPoint, lens } from "@/lib/finder";
import { createPortal } from "react-dom";
import { alignmentSession, corrected, sampleVideo, matchPaint, localFeatures } from "@/lib/visualCalibration";
import AlignView from "./AlignView";
import SightGuide from "./SightGuide";
import { relativeReading, referenceHeading } from "@/lib/landmarkFix";
import "./finder.css";

// All measurements and the video element stay inside this mounted view.
export default function CarLens({ car, close, toMap, alignment }) {
  const [privateSession] = useState(alignmentSession);
  const calibration = alignment || privateSession;
  const [sighting, setSighting] = useState(false);
  const [shot, setShot] = useState(null);
  const [feedback, note] = useState("");
  const controls = useRef(null);
  const video = useRef(),
    canvas = useRef(),
    stage = useRef(),
    cleanup = useRef(null);
  const [mode, setMode] = useState("intro"),
    [issue, setIssue] = useState(""),
    [status, setStatus] = useState({});
  const { label, point, layout, simulated, practiceStart } = car;
  const exit = () => {
    cleanup.current?.();
    close();
  };
  useEffect(() => {
    const key = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        cleanup.current?.();
        close();
      }
    };
    const hide = (e) => {
      if (document.hidden || e.type === "pagehide") {
        cleanup.current?.();
        calibration.clear();
        setShot(null);
        setSighting(false);
        setMode("intro");
      }
    };
    document.addEventListener("keydown", key);
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", hide);
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      cleanup.current?.();
      document.body.style.overflow = old;
      window.removeEventListener("pagehide", hide);
      document.removeEventListener("keydown", key);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [close, calibration]);
  function start(virtual = false, onSite = false) {
    cleanup.current?.();
    setIssue("");
    setShot(null);
    setSighting(false);
    note("");
    setStatus({});
    setMode("starting");
    const orientation = window.DeviceOrientationEvent;
    const el = video.current,
      box = stage.current,
      layer = canvas.current,
      ctx = layer.getContext("2d");
    let absolute = false,
      stopped = false,
      stream,
      geo,
      raf,
      timer,
      fix,
      pose,
      relative = null,
      relativeAt = -Infinity,
      seen = 0,
      heading = 0,
      offset = 0,
      baseHeading = null,
      last = 0,
      old = "",
      drag = null;
    const since = performance.now();
    const practice = (simulated && !(onSite && practiceStart)) || virtual;
    if (practiceStart) calibration.clear();
    const canAlign = !practice && layout?.geographic && layout?.rows?.length > 0;
    let lastScan = -Infinity,
      paused = false,
      disabled = false,
      previous = null;
    const usable = () => pose && performance.now() - seen < 4500;
    const location = () => cameraFix(point, fix, Date.now());
    const livePose = () => ({ ...pose, relative: performance.now() - relativeAt < 350 ? relative : null });
    controls.current = {
      begin() {
        const pos = location();
        if (!usable() || !pos || pos.accuracy > 12) return note("Wait for a better GPS and compass reading.");
        if (localFeatures(layout, pos).points.length < 3) return controls.current.freeze();
        paused = true;
        ctx.clearRect(0, 0, box.clientWidth, box.clientHeight);
        setSighting(true);
        note("");
      },
      sight() {
        const pos = location();
        if (!usable() || performance.now() - seen > 650 || !pos || pos.accuracy > 12) return null;
        return { ...livePose(), pos, time: performance.now() };
      },
      cancel() {
        paused = false;
        setSighting(false);
      },
      reset() {
        calibration.clear();
        disabled = true;
        note("Alignment reset. Automatic scanning paused.");
      },
      resume() {
        disabled = false;
        note("");
      },
      freeze() {
        const pos = location();
        if (!usable() || !pos || pos.accuracy > 12) return note("Wait for a better GPS and compass reading.");
        if (localFeatures(layout, pos).points.length < 2) return note("Try again near a mapped row or building.");
        try {
          const snap = sampleVideo(el, box.clientWidth, box.clientHeight, 960);
          if (!snap) return note("Wait for the camera to start.");
          const { image, aspect } = snap;
          setShot({
            w: image.width,
            h: image.height,
            aspect,
            pos,
            pose,
            src: image.toDataURL("image/jpeg", 0.93),
            time: performance.now(),
          });
          paused = true;
          note("");
        } catch {
          note("Could not read this frame. Try again or use the map.");
        }
      },
      finish(frame, value) {
        paused = false;
        setShot(null);
        setSighting(false);
        if (!value) return;
        const pos = location();
        if (
          !pos ||
          !usable() ||
          referenceHeading(livePose(), value) === null ||
          performance.now() - frame.time > 90000 ||
          Math.hypot(pos.x - frame.pos.x, pos.y - frame.pos.y) > 2.5
        ) {
          note("Your position changed. Hold still and try again.");
          return;
        }
        note("");
        old = "";
        disabled = false;
        calibration.remember(value, pos, performance.now());
      },
    };
    const demo = practiceStart?.position ?? { x: 0, y: 18, accuracy: 0 };
    const orient = (e) => {
      if (stopped) return;
      if (e.type === "deviceorientation") {
        relative = relativeReading(e);
        relativeAt = performance.now();
        if (absolute) return;
      }
      const reading = cameraPose(e, practice, screen.orientation?.angle ?? window.orientation ?? 0);
      if (!reading) {
        if (e.absolute || e.webkitCompassAccuracy != null) pose = null;
        return;
      }
      if (e.type === "deviceorientationabsolute" && !absolute) {
        absolute = true;
        baseHeading = null;
      }
      if (baseHeading === null) baseHeading = reading.heading;
      pose = reading;
      seen = performance.now();
    };
    const down = (e) => {
      drag = [e.clientX, offset];
      box.setPointerCapture?.(e.pointerId);
    };
    const move = (e) => {
      if (drag) offset = drag[1] + (drag[0] - e.clientX) * 0.28;
    };
    const up = () => {
      drag = null;
    };
    const stop = () => {
      if (stopped) return;
      stopped = true;
      controls.current = null;
      const pos = location();
      if (pos && calibration.active(pos, performance.now())?.source === "sights") calibration.clear();
      stream?.getTracks().forEach((t) => t.stop());
      el.srcObject = null;
      if (geo != null) navigator.geolocation.clearWatch(geo);
      clearTimeout(timer);
      cancelAnimationFrame(raf);
      window.removeEventListener("deviceorientationabsolute", orient);
      window.removeEventListener("deviceorientation", orient);
      box.removeEventListener("pointerdown", down);
      box.removeEventListener("pointermove", move);
      box.removeEventListener("pointerup", up);
      box.removeEventListener("pointercancel", up);
      ctx?.clearRect(0, 0, layer.width, layer.height);
    };
    cleanup.current = stop;
    const fail = (msg) => {
      if (!stopped) {
        stop();
        setShot(null);
        setSighting(false);
        setIssue(msg);
        setMode("intro");
      }
    };
    if (!ctx) return fail("This phone cannot display the overlay. Use the lot map instead.");
    if (!practice && (!geoPoint(point) || !navigator.geolocation || !orientation))
      return fail("Camera guidance needs a saved position, GPS and a compass. Use the lot map instead.");
    if (!virtual && (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia))
      return fail("Camera unavailable. Open SmartPark in Safari or Chrome over HTTPS.");
    const orientRequest = () => {
      try {
        return typeof orientation?.requestPermission === "function"
          ? orientation.requestPermission()
          : Promise.resolve("granted");
      } catch {
        return Promise.resolve("denied");
      }
    };
    // Ask for iOS sensor access directly in the button gesture, before awaiting video.
    orientRequest()
      .then((r) => {
        if (r !== "granted" && !practice)
          fail("Allow motion and orientation in your browser to turn toward your car.");
      })
      .catch(() => {
        if (!practice) fail("Compass access was denied. Enable motion access or use the map.");
      });
    window.addEventListener("deviceorientationabsolute", orient);
    window.addEventListener("deviceorientation", orient);
    if (practice) {
      box.addEventListener("pointerdown", down);
      box.addEventListener("pointermove", move);
      box.addEventListener("pointerup", up);
      box.addEventListener("pointercancel", up);
    } else {
      try {
        geo = navigator.geolocation.watchPosition(
          (f) => {
            fix = f;
          },
          (err) => {
            fix = null;
            if (err.code === 1) fail("Location permission was denied. Enable precise location or use the map.");
          },
          { enableHighAccuracy: true, maximumAge: 2000, timeout: 12000 },
        );
      } catch {
        return fail("This browser blocked location access. Use the map instead.");
      }
    }
    const motion = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const update = (state) => {
      const key = JSON.stringify(state);
      if (key !== old) {
        old = key;
        setStatus(state);
      }
    };
    const frame = (t) => {
      if (stopped) return;
      raf = requestAnimationFrame(frame);
      if (paused || t - last < 32) return;
      last = t;
      const w = box.clientWidth,
        h = box.clientHeight,
        dpr = Math.min(2, window.devicePixelRatio || 1);
      if (layer.width !== Math.round(w * dpr) || layer.height !== Math.round(h * dpr)) {
        layer.width = Math.round(w * dpr);
        layer.height = Math.round(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      ctx.clearRect(0, 0, w, h);
      const sensor = practice ? demo : location();
      if (!sensor || (!practice && !usable())) calibration.clear();
      if (!sensor)
        return update({
          msg: fix ? "GPS is too uncertain" : "Locating you…",
          hint: "Move outside with a clear view of the sky.",
        });
      if (onSite && Math.hypot(sensor.x, sensor.y) > 350)
        return update({ msg: "Outside the test area", hint: "At home, go back and use the simulated entrance." });
      if (!practice && !usable())
        return update({ msg: "Waiting for compass", hint: "Hold your phone upright, then turn slowly." });
      let fixVisual = canAlign ? calibration.active(sensor, performance.now()) : null;
      const sensed = livePose();
      if (fixVisual?.source === "sights" && referenceHeading(sensed, fixVisual) == null) {
        calibration.clear();
        fixVisual = null;
        note("Motion tracking changed. Align again or use the map.");
      }
      if (canAlign && !disabled && (!fixVisual || fixVisual.source === "paint") && t - lastScan >= 500) {
        lastScan = t;
        if (
          sensor.accuracy <= 12 &&
          previous &&
          Math.abs(angle(pose.heading - previous.heading)) < 4 &&
          Math.abs(pose.pitch - previous.pitch) < 4
        ) {
          try {
            const snap = sampleVideo(el, w, h);
            if (snap) {
              const { image, ctx, aspect } = snap;
              const value = matchPaint(
                ctx.getImageData(0, 0, image.width, image.height),
                aspect,
                sensor,
                pose,
                layout,
              );
              calibration.observe(value, sensor, performance.now());
              fixVisual = calibration.active(sensor, performance.now());
            }
          } catch {
            disabled = true;
            note("Automatic scan unavailable. Use the map or align manually.");
          }
        }
        previous = pose;
      }
      const { pos, pose: calibrated } = corrected(sensor, sensed, fixVisual);
      const target = practice
        ? (practiceStart?.heading ?? 0) + (pose ? angle(pose.heading - baseHeading) : 0) + offset
        : calibrated.heading;
      heading = angle(heading + angle(target - heading) * (!old || !motion ? 1 : 0.35));
      const view = {
        heading,
        pitch: practice
          ? practiceStart && usable()
            ? Math.max(-50, Math.min(50, pose.pitch))
            : -8
          : calibrated.pitch,
        roll: practice ? 0 : pose.roll,
        accuracy: practice ? 0 : pose.accuracy,
      };
      const radar = aim(pos, view);
      const registration = canAlign ? { aligned: fixVisual?.source, canAlign: true, disabled } : {};
      const distance = Math.round(radar.distance);
      const gps = practice ? practiceStart?.label || "Practice view" : "GPS ±" + Math.ceil(pos.accuracy) + " m";
      const hint =
        fixVisual?.source === "sights"
          ? fixVisual.reference == null
            ? "Compass estimate. Check the space label."
            : "Aligned estimate · Stay still and turn slowly."
          : practice
            ? practiceStart
              ? "Simulated car · Turn your phone or drag."
              : "Turn your phone or drag to look around."
            : canAlign && !fixVisual && !disabled
              ? "For a closer match, align with nearby markings."
              : "Approximate direction · Check your surroundings.";
      if (radar.near)
        return update({
          ...registration,
          msg: "Within GPS range",
          gps,
          hint: car.approximate ? "Near your pin. Check the map and look around." : "Look for space " + label + ". Use the map for the last few metres.",
        });
      const projection = lens(w, h, pos, view, el.videoWidth / el.videoHeight || w / h);
      const aimHere = projection.point([0, 0], 1.4);
      const ground = projection.point([0, 0]);
      const facing = aimHere && aimHere[0] > 48 && aimHere[0] < w - 48;
      const tilt = facing && (aimHere[1] < 135 || aimHere[1] > h - 175);
      const msg = !facing
        ? Math.abs(radar.delta) > 150
          ? "Turn around"
          : radar.delta < 0
            ? "Turn left"
            : "Turn right"
        : tilt
          ? aimHere[1] < 135
            ? "Tilt up"
            : "Tilt down"
          : radar.coarse
            ? "Approximate direction"
            : !practice && distance > 35
              ? car.approximate ? "Toward your pin" : "Toward your space"
              : "Car ahead";
      const instruction = {
        ...registration,
        msg,
        gps,
        hint,
        distance,
        turn: !facing ? Math.round(radar.delta / 5) * 5 : 0,
      };
      if ((radar.showRows || (practiceStart && practice)) && (practice || layout?.geographic)) {
        const draw = (row, main) => {
          const path = projection.polygon(row);
          if (path.length < 3) return;
          if (path.every(([x]) => x < 0) || path.every(([x]) => x > w)) return;
          ctx.beginPath();
          path.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
          ctx.closePath();
          ctx.lineWidth = main ? 3 : 1.15;
          ctx.strokeStyle = main ? "#71ffcb" : "rgba(172,249,245,.64)";
          ctx.fillStyle = main ? "rgba(63,255,187,.42)" : "rgba(67,202,215,.09)";
          ctx.fill();
          ctx.stroke();
        };
        ctx.globalAlpha = motion ? Math.min(1, (t - since) / 900) : 1;
        layout?.rows?.forEach((r, i) => {
          if (i !== layout.target) draw(r, false);
        });
        if (layout?.rows?.[layout.target]) draw(layout.rows[layout.target], true);
        ctx.globalAlpha = 1;
      }
      if (facing && !tilt) {
        const x = Math.max(72, Math.min(w - 72, aimHere[0])),
          y = Math.max(128, Math.min(h - 210, aimHere[1] - 74));
        if (!radar.coarse && ground) {
          ctx.beginPath();
          ctx.moveTo(x, y + 15);
          ctx.lineTo(...ground);
          ctx.lineWidth = 2.4;
          ctx.strokeStyle = "#65fcca";
          ctx.stroke();
          ctx.fillStyle = "#5bffbd";
          ctx.beginPath();
          ctx.arc(...ground, 6, 0, 2 * Math.PI);
          ctx.fill();
          ctx.beginPath();
          ctx.ellipse(...ground, 20 + (motion ? 5 * Math.sin(t / 295) : 0), 8, 0, 0, 2 * Math.PI);
          ctx.stroke();
        }
        Object.assign(instruction, { x: Math.round(x), y: Math.round(y), coarse: radar.coarse });
      }
      update(instruction);
    };
    const go = () => {
      if (!stopped) {
        clearTimeout(timer);
        setMode(virtual ? "virtual" : "active");
        raf = requestAnimationFrame(frame);
      }
    };
    if (virtual) {
      go();
      return;
    }
    timer = setTimeout(() => fail("Camera did not start. Check camera permissions and try again."), 25000);
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } }, audio: false })
      .then(async (s) => {
        if (stopped) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        if (s.getVideoTracks()[0]?.getSettings?.().facingMode === "user")
          return fail("A rear camera is required. Use the lot map on this device.");
        s.getVideoTracks()[0]?.addEventListener("ended", () => fail("The camera stopped. Tap to reopen."), {
          once: true,
        });
        el.srcObject = s;
        await el.play();
        go();
      })
      .catch(() => fail("Camera unavailable. Allow camera access in your browser or use the map."));
  }
  const active = mode === "active" || mode === "virtual";
  return createPortal(
    <div className="sf-lens sf" role="dialog" aria-modal="true" aria-label="Car camera">
      {shot && <AlignView shot={shot} layout={layout} finish={(value) => controls.current?.finish(shot, value)} />}
      <div className={"sf-view " + (mode === "virtual" ? "virtual" : "")} ref={stage}>
        <video ref={video} aria-hidden="true" muted playsInline autoPlay />
        <canvas ref={canvas} aria-hidden="true" />
        {active && !sighting && status.x != null && (
          <div className="sf-beacon" style={{ left: status.x, top: status.y }}>
            <CarFront size={19} />
            {status.coarse ? "Near " : ""}
            {label}
          </div>
        )}
      </div>
      {!sighting && (
        <header className="sf-head">
          <button className="sf-round" onClick={exit} aria-label="Close camera">
            <ChevronLeft />
          </button>
          <span className="sf-badge">{simulated ? "Simulation" : "Camera guide"}</span>
          {toMap ? (
            <button
              className="sf-round"
              onClick={() => {
                cleanup.current?.();
                toMap();
              }}
              aria-label="Lot map"
            >
              <Map size={19} />
            </button>
          ) : (
            <span style={{ width: 44 }} />
          )}
        </header>
      )}
      {active && sighting ? (
        <SightGuide
          layout={layout}
          controls={controls}
          close={() => controls.current?.cancel()}
          photo={() => {
            controls.current?.cancel();
            controls.current?.freeze();
          }}
        />
      ) : active ? (
        <>
          <div className="sf-aim">
            <Compass size={18} />
            {status.msg || "Starting…"}
            {status.turn ? " · " + Math.abs(status.turn) + "°" : ""}
          </div>
          <div className="sf-livecard">
            <div className="sf-row">
              <span className="sf-token">
                <CarFront size={25} />
              </span>
              <div className="sf-grow">
                <strong>{label}</strong>
                <small>{status.gps || "Waiting for sensors"}</small>
              </div>
              {status.distance != null && <b>~{status.distance} m</b>}
            </div>
            <p>{feedback && status.canAlign ? feedback : status.hint}</p>
            {status.canAlign && (
              <div className="sf-register">
                <span data-active={!!status.aligned}>
                  {status.aligned === "paint"
                    ? "Stripe heading"
                    : status.aligned === "corners"
                      ? "Corners aligned"
                      : status.aligned === "sights"
                        ? "Landmarks aligned"
                        : "GPS + compass"}
                </span>
                {status.aligned && (
                  <button className="sf-reset" onClick={() => controls.current?.reset()}>
                    Reset
                  </button>
                )}
                {status.disabled ? (
                  <button onClick={() => controls.current?.resume()}>Resume scan</button>
                ) : (
                  <button onClick={() => controls.current?.begin()}>Align view</button>
                )}
              </div>
            )}
            {layout?.rows?.length > 0 && (
              <div className="sf-credit">© OpenStreetMap contributors · OpenFreeMap · OpenMapTiles</div>
            )}
          </div>
        </>
      ) : (
        <div className="sf-intro">
          <ScanLine size={48} color="#61ecc4" strokeWidth={1.5} />
          <h2>{mode === "starting" ? "Opening camera…" : "Look for " + label}</h2>
          <p>
            {practiceStart
              ? "Your first view faces north from the selected entrance. Hold your phone upright and turn right to find the simulated car in the east lot."
              : simulated
                ? "Practice with a simulated lot and car. The marker is placed relative to your first view."
                : "Point your rear camera toward the lot. GPS and your compass estimate where to look."}
          </p>
          <p>
            Video stays on this device. Stand still while using the camera.{" "}
            {!simulated && layout?.geographic ? "SmartPark checks painted lines to improve direction." : ""}
          </p>
          {issue && <p role="alert">{issue}</p>}
          {mode === "intro" && (
            <>
              <button type="button" className="sf-primary" onClick={() => start(false)}>
                <Camera size={20} />
                {practiceStart ? "Start at entrance" : simulated ? "Try with camera" : "Enable camera guide"}
              </button>
              {practiceStart && (
                <button type="button" className="sf-quiet" onClick={() => start(false, true)}>
                  <Compass size={18} /> At the mosque? Use my GPS
                </button>
              )}
              {simulated && (
                <button type="button" className="sf-quiet" onClick={() => (practiceStart ? exit() : start(true))}>
                  <MoveHorizontal size={18} />
                  {practiceStart ? "Return to 3D lot" : "Explore without camera"}
                </button>
              )}
            </>
          )}
          {!practiceStart && (
            <button className="sf-quiet" onClick={exit}>
              <X size={16} />
              Back to finder
            </button>
          )}
        </div>
      )}
    </div>,
    document.body,
  );
}
