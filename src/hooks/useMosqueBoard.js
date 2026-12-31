import { useCallback, useEffect, useRef, useState } from "react";
import { staffHeaders } from "@/lib/staffAuth";
import { readBoard } from "@/lib/mosquePilot";

export async function requestBoard(method, body, signal) {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal?.addEventListener("abort", cancel);
  const timeout = setTimeout(cancel, 8000);
  try {
    const res = await fetch("/.netlify/functions/mosque", {
      method,
      cache: "no-store",
      signal: controller.signal,
      headers: body ? { "Content-Type": "application/json", ...(method === "PUT" ? staffHeaders() : {}) } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    const info = await res.json().catch(() => null);
    if (!res.ok || !info || (method !== "GET" && !info.ok)) {
      throw new Error(info?.error || "Couldn’t confirm the update. Try again.");
    }
    return info;
  } catch (e) {
    if (controller.signal.aborted || e instanceof TypeError) throw new Error("Can’t reach SmartPark. Try again.");
    throw e;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", cancel);
  }
}

export default function useMosqueBoard() {
  const [data, setData] = useState(null);
  const [clock, setClock] = useState(Date.now);
  const [loading, setLoading] = useState(true);
  const pending = useRef(null);
  const refresh = useCallback(async () => {
    pending.current?.abort();
    if (document.hidden) return;
    const job = new AbortController();
    pending.current = job;
    const received = Date.now();
    try {
      const info = await requestBoard("GET", null, job.signal);
      if (!Number.isFinite(info.now) || !info.sections?.front || !info.sections?.east) throw new Error();
      if (!job.signal.aborted) setData({ ...info, received });
    } catch {
      if (!job.signal.aborted) setData(null);
    } finally {
      if (!job.signal.aborted) {
        setClock(Date.now());
        setLoading(false);
      }
    }
  }, []);
  useEffect(() => {
    const invalidate = () => {
      pending.current?.abort();
      setData(null);
      setLoading(false);
    };
    const visibility = () => {
      invalidate();
      if (!document.hidden) refresh();
    };
    refresh();
    const poll = setInterval(refresh, 30000);
    const tick = setInterval(() => setClock(Date.now()), 3000);
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("offline", invalidate);
    window.addEventListener("online", refresh);
    return () => {
      clearInterval(tick);
      clearInterval(poll);
      pending.current?.abort();
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("offline", invalidate);
      window.removeEventListener("online", refresh);
    };
  }, [refresh]);
  return { ...readBoard(data, clock), loading, refresh, clock };
}
