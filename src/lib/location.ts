import * as Battery from "expo-battery";
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { API, getToken } from "./api";
import { syncScreen } from "./screen";

export type Pos = { lat: number; lng: number; accuracy: number };
export type ShareStatus = "idle" | "asking" | "live" | "denied" | "unsupported";

const TASK = "fc-background-location";

async function battery() {
  try {
    const [level, state] = await Promise.all([Battery.getBatteryLevelAsync(), Battery.getBatteryStateAsync()]);
    if (level < 0) return { battery: null, charging: null };
    return { battery: Math.round(level * 100), charging: state === Battery.BatteryState.CHARGING || state === Battery.BatteryState.FULL };
  } catch {
    return { battery: null, charging: null };
  }
}

/** One point to the server. The server works out arrivals at places and tells the family. */
async function sendPoint(c: Location.LocationObjectCoords) {
  const t = await getToken();
  if (!t) return;
  const b = await battery();
  await fetch(API + "/api/location", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${t}` },
    body: JSON.stringify({ lat: c.latitude, lng: c.longitude, accuracy: c.accuracy, speed: c.speed != null && c.speed >= 0 ? c.speed : null, ...b }),
  }).catch(() => {});
}

/**
 * Where you are while FamCircle is closed. The phone wakes this when you've
 * moved, so "Riya arrived at School" reaches the family without anyone
 * opening the app.
 */
TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
  if (error || !data?.locations?.length) return;
  // Only the newest point of a batch matters.
  const latest = data.locations.reduce((a, b) => (b.timestamp > a.timestamp ? b : a));
  await sendPoint(latest.coords);
  // While we're awake anyway: keep the family's view of screen time fresh (at most every 10 minutes).
  await syncScreen().catch(() => {});
});

export async function backgroundState(): Promise<"on" | "off" | "denied"> {
  const p = await Location.getBackgroundPermissionsAsync().catch(() => null);
  if (!p) return "off";
  if (p.status === "denied" && !p.canAskAgain) return "denied";
  if (p.status !== "granted") return "off";
  return (await Location.hasStartedLocationUpdatesAsync(TASK).catch(() => false)) ? "on" : "off";
}

async function startBackground() {
  if (await Location.hasStartedLocationUpdatesAsync(TASK).catch(() => false)) return;
  await Location.startLocationUpdatesAsync(TASK, {
    accuracy: Location.Accuracy.Balanced,
    distanceInterval: 40,
    timeInterval: 60_000,
    deferredUpdatesInterval: 60_000,
    deferredUpdatesDistance: 40,
    pausesUpdatesAutomatically: false,
    activityType: Location.ActivityType.Other,
    showsBackgroundLocationIndicator: false,
    foregroundService: {
      notificationTitle: "FamCircle is sharing where you are",
      notificationBody: "Your circle sees you got there safely. Pause any time from the app.",
      notificationColor: "#1d5a45",
      killServiceOnDestroy: false,
    },
  });
}

/** Ask for "Always" and start. Foreground permission must come first. */
export async function enableBackground(): Promise<"on" | "denied"> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== "granted") return "denied";
  const bg = await Location.requestBackgroundPermissionsAsync();
  if (bg.status !== "granted") return "denied";
  await startBackground();
  return "on";
}

export async function stopBackground() {
  if (await Location.hasStartedLocationUpdatesAsync(TASK).catch(() => false)) await Location.stopLocationUpdatesAsync(TASK).catch(() => {});
}

/**
 * Shares your position while FamCircle is open (and keeps background sharing
 * in step with your settings). Throttled to what a family needs: a fresh
 * point when you've moved 25 m, or every 45 s regardless.
 */
export function useSharing(enabled: boolean, fast = false) {
  const [status, setStatus] = useState<ShareStatus>("idle");
  const [pos, setPos] = useState<Pos | null>(null);
  // Latest position for `now()`, kept in a ref so `now` stays the same function
  // (if it changed with every fix, the check-in sheet would re-locate forever).
  const posRef = useRef<Pos | null>(null);
  useEffect(() => { posRef.current = pos; }, [pos]);
  const last = useRef<{ lat: number; lng: number; at: number } | null>(null);
  const watch = useRef<Location.LocationSubscription | null>(null);
  const busy = useRef(false);
  const fastRef = useRef(fast);
  useEffect(() => { fastRef.current = fast; }, [fast]);

  const send = useCallback(async (c: Location.LocationObjectCoords, force = false) => {
    const { latitude: lat, longitude: lng } = c;
    const accuracy = c.accuracy ?? 50;
    setPos({ lat, lng, accuracy });
    const l = last.current;
    const moved = l ? Math.hypot((lat - l.lat) * 111_000, (lng - l.lng) * 111_000 * Math.cos((lat * Math.PI) / 180)) : Infinity;
    const gap = l ? Date.now() - l.at : Infinity;
    if (!force) {
      if (busy.current) return;
      if (l && accuracy > 150 && gap < 60_000) return;
      const real = moved > Math.max(25, accuracy * 0.75);
      if (gap < 8_000 || (!real && gap < (fastRef.current ? 10_000 : 45_000))) return;
    }
    last.current = { lat, lng, at: Date.now() };
    busy.current = true;
    await sendPoint(c);
    busy.current = false;
  }, []);

  const start = useCallback(async () => {
    if (watch.current) return;
    setStatus((s) => (s === "live" ? s : "asking"));
    const p = await Location.requestForegroundPermissionsAsync().catch(() => null);
    if (!p || p.status !== "granted") { setStatus("denied"); return; }
    if (watch.current) return;
    watch.current = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.High, distanceInterval: 10, timeInterval: 5_000 },
      (l) => { setStatus("live"); send(l.coords); },
    ).catch(() => null);
    if (!watch.current) setStatus("unsupported");
  }, [send]);

  const stop = useCallback(() => {
    watch.current?.remove();
    watch.current = null;
    setStatus("idle");
  }, []);

  // Start by itself only when permission was already given; otherwise wait for a tap.
  useEffect(() => {
    if (!enabled) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      stop();
      stopBackground();
      return;
    }
    Location.getForegroundPermissionsAsync().then((p) => {
      if (p.status === "granted") start();
      else if (p.status === "denied" && !p.canAskAgain) setStatus("denied");
    }).catch(() => {});
    // Background sharing was switched on before: keep it running.
    Location.getBackgroundPermissionsAsync().then((p) => { if (p.status === "granted") startBackground().catch(() => {}); }).catch(() => {});
    return () => { watch.current?.remove(); watch.current = null; };
  }, [enabled, start, stop]);

  // Coming back to the app: send a fresh point straight away.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s !== "active" || !watch.current) return;
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }).then((l) => send(l.coords, true)).catch(() => {});
    });
    return () => sub.remove();
  }, [send]);

  /** One fresh point, now. For check-ins and SOS. */
  const now = useCallback(async (): Promise<Pos | null> => {
    const p = await Location.getForegroundPermissionsAsync().catch(() => null);
    if (p?.status !== "granted") return posRef.current;
    const l = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }).catch(() => null),
      new Promise<null>((ok) => setTimeout(() => ok(null), 8_000)),
    ]);
    if (!l) return posRef.current;
    send(l.coords, true);
    return { lat: l.coords.latitude, lng: l.coords.longitude, accuracy: l.coords.accuracy ?? 50 };
  }, [send]);

  return { status, pos, start, now };
}

