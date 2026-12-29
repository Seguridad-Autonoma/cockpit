import { useEffect, useState } from "react";
import type { AppRuntime } from "../../../../../core/types/module";
import type { ConnectionService } from "../service/impl/ConnectionService";
import type { NavigationService, SnapshotData } from "../service/impl/NavigationService";
import type { NavScene } from "../liveScene";

export const NAV_LIVE_REFRESH_MS = 1000;
export interface Frame {
  snapshot: SnapshotData;
  received: number;
  latency: number;
  bytes: number;
}
export function appendFrame(previous: Frame[], frame: Frame): Frame[] {
  const last = previous.at(-1);
  if (
    last &&
    (frame.snapshot.stamp < last.snapshot.stamp ||
      frame.snapshot.frameId !== last.snapshot.frameId ||
      !!frame.snapshot.scene !== !!last.snapshot.scene)
  )
    return [frame];
  return [...previous.filter((f) => frame.received - f.received <= 30000).slice(-30), frame];
}

export function useNavLive(runtime: AppRuntime) {
  const service = runtime.getService<ConnectionService>("service.connection");
  const navigation = runtime.getService<NavigationService>("service.navigation");
  const [connection, setConnection] = useState(service.getState());
  const [frames, setFrames] = useState<Frame[]>([]);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    document.title = "Cockpit · Nav Live";
    const params = new URLSearchParams(location.search);
    const preset = params.get("preset") === "sim" ? "sim" : "real";
    navigation.stopControlHeartbeat();
    service.setClientProfile("nav-live");
    service.setPreset(preset);
    if (params.get("host")) service.setHost(params.get("host")!.trim());
    if (params.get("port")) service.setPort(params.get("port")!.trim());
    const unsubscribe = service.subscribe(setConnection);
    let active = true,
      pending = false,
      retryAt = 0,
      nextTick = 0;
    let previous: NavScene | null = null;
    let newConnection = false;
    let timer: number | undefined;
    async function refresh() {
      const start = Date.now();
      setNow(start);
      if (pending || document.visibilityState !== "visible" || start < nextTick) return;
      pending = true;
      try {
        const state = service.getState();
        if (!state.connected) {
          if (state.connecting || start < retryAt) return;
          retryAt = start + 4000;
          previous = null;
          await service.connect();
          if (!active || document.visibilityState !== "visible") return;
          newConnection = true;
        }
        const before = service.getState().rxBytes;
        const snapshot = await navigation.requestSnapshot(previous);
        if (!active) return;
        if (!snapshot.imageBase64) throw new Error("Captura vacía");
        const received = Date.now(),
          latency = received - start;
        const bytes = Math.max(0, service.getState().rxBytes - before);
        previous = snapshot.scene ?? null;
        const reduce = latency > 800 || bytes > 18000;
        nextTick = reduce ? start + 1950 : 0;
        setSlow(reduce);
        setNow(received);
        setError("");
        const reset = newConnection;
        newConnection = false;
        setFrames((history) => appendFrame(reset ? [] : history, { snapshot, received, latency, bytes }));
      } catch (err) {
        previous = null;
        if (active) {
          setError(err instanceof Error ? err.message : String(err));
          nextTick = start + 1950;
        }
      } finally {
        pending = false;
      }
    }
    function visibility() {
      window.clearInterval(timer);
      if (document.visibilityState !== "visible") return;
      nextTick = 0;
      void refresh();
      timer = window.setInterval(refresh, NAV_LIVE_REFRESH_MS);
    }
    document.addEventListener("visibilitychange", visibility);
    visibility();
    return () => {
      active = false;
      unsubscribe();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [service, navigation]);
  return { frames, connection, now, error, slow };
}
