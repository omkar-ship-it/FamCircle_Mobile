import * as Battery from "expo-battery";
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getToken, timed } from "./api";
import { DRIVE_MAP_EVERY, SAVE_EVERY, closeIfQuiet, fresh, step, type DriveState, type Pt } from "./drive";
import { onBackgroundTick, syncScreen } from "./screen";
import { DRIVES } from "./features";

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
let pointOut = false;
async function sendPoint(c: Location.LocationObjectCoords) {
  // On weak signal, don't pile points up: one at a time, and the next fix brings a fresher one anyway.
  if (pointOut) return;
  pointOut = true;
  try {
    const t = await getToken();
    if (!t) return;
    const b = await battery();
    await timed("/api/location", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${t}` },
      body: JSON.stringify({ lat: c.latitude, lng: c.longitude, accuracy: c.accuracy, speed: c.speed != null && c.speed >= 0 ? c.speed : null, ...b }),
    }, 15_000).catch(() => {});
  } finally {
    pointOut = false;
  }
}

/* ------------------------------------------------------------------ drives */

const DRIVE_KEY = "fc_drive";
const QUEUE_KEY = "fc_drive_queue";

/**
 * The drive being recorded lives in memory; the phone's storage gets a copy when a drive
 * starts or ends and otherwise at most every 30 s (rewriting a long drive on every fix
 * wasted battery and could make the app stutter). If the app is closed, it reloads from there.
 */
let cached: DriveState | null = null;
let savedAt = 0, savedMode: DriveState["mode"] | null = null;
async function loadDrive(): Promise<DriveState> {
  if (cached) return cached;
  try { cached = JSON.parse((await AsyncStorage.getItem(DRIVE_KEY)) ?? "") as DriveState; } catch { cached = fresh(); }
  savedMode = cached.mode;
  return cached;
}
async function saveDrive(s: DriveState, now = false) {
  cached = s;
  if (!now && s.mode === savedMode && Date.now() - savedAt < SAVE_EVERY) return;
  savedAt = Date.now(); savedMode = s.mode;
  await AsyncStorage.setItem(DRIVE_KEY, JSON.stringify(s)).catch(() => {});
}
// Going to the background: keep a fresh copy in case the phone closes the app.
AppState.addEventListener("change", (st) => { if (st !== "active" && cached) saveDrive(cached, true); });

/** Finished drives waiting to be sent (kept if the phone was offline). */
async function queueDrive(points: Pt[]) {
  const q = JSON.parse((await AsyncStorage.getItem(QUEUE_KEY).catch(() => null)) ?? "[]") as Pt[][];
  q.push(points);
  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(q.slice(-10))).catch(() => {});
}

export async function sendDrives() {
  const t = await getToken();
  if (!t) return;
  const q = JSON.parse((await AsyncStorage.getItem(QUEUE_KEY).catch(() => null)) ?? "[]") as Pt[][];
  const left: Pt[][] = [];
  for (const points of q) {
    const ok = await timed("/api/trips", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${t}` }, body: JSON.stringify({ points }) }, 30_000)
      .then((r) => r.ok || (r.status >= 400 && r.status < 500))
      .catch(() => false);
    if (!ok) left.push(points);
  }
  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(left)).catch(() => {});
}

let feeding: Promise<unknown> = Promise.resolve();

/** A drive ended: keep it, send it, and go back to the light, battery-friendly tracking. */
async function finishDrive(points: Pt[]) {
  await queueDrive(points);
  await setMode("normal");
  await sendDrives();
}

/** The phone parked and went quiet: close the drive (run on app open and on the ~15-minute wake-up). */
export function driveHousekeeping() {
  const run = feeding.then(async () => {
    // Driving reports paused: nothing to close or send.
    if (!DRIVES) return;
    const r = closeIfQuiet(await loadDrive(), Date.now());
    if (r.ended) { await saveDrive(r.state, true); await finishDrive(r.ended); }
    else await sendDrives();
  });
  feeding = run.catch(() => {});
  return run;
}
onBackgroundTick(driveHousekeeping);

/**
 * Fixes into the drive spotter, one batch at a time (the background task and the
 * open app both feed it, and must not overwrite each other's state).
 */
function feedDrive(fixes: Location.LocationObject[]): Promise<DriveState> {
  const run = feeding.then(async () => {
    // Driving reports paused (lib/features.ts): don't spot drives; light tracking only.
    // A phone that was mid-drive when this arrived drops it and goes back to light tracking.
    if (!DRIVES) {
      if ((await loadDrive()).mode === "driving") await saveDrive(fresh(), true);
      await setMode("normal");
      return fresh();
    }
    let s = await loadDrive();
    for (const l of fixes) {
      const r = step(s, { lat: l.coords.latitude, lng: l.coords.longitude, t: l.timestamp, speed: l.coords.speed ?? null, accuracy: l.coords.accuracy ?? null });
      s = r.state;
      if (r.ended) { await saveDrive(s, true); await finishDrive(r.ended); }
      if (r.started) { await saveDrive(s, true); await setMode("driving"); }
    }
    await saveDrive(s);
    // Keep the phone's tracking in step with the drive (a switch that failed, e.g.
    // Android refusing while the app was closed, is tried again).
    await setMode(s.mode === "driving" ? "driving" : "normal");
    return s;
  });
  feeding = run.catch(() => {});
  return run;
}

let lastSent = 0;

/**
 * Where you are while FamCircle is closed. The phone wakes this when you've
 * moved, so "Riya arrived at School" reaches the family without anyone
 * opening the app. The same fixes spot drives: faster than 25 km/h twice in a
 * row, and the phone records closely until the drive ends.
 */
TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
  if (error || !data?.locations?.length) return;
  const fixes = [...data.locations].sort((a, b) => a.timestamp - b.timestamp);
  const s = await feedDrive(fixes);
  // The family's map: every batch normally (at most once a minute); while driving, once a minute.
  const latest = fixes[fixes.length - 1];
  if (s.mode !== "driving" || Date.now() - lastSent > DRIVE_MAP_EVERY) {
    lastSent = Date.now();
    await sendPoint(latest.coords);
  }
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

type Mode = "normal" | "driving" | "driving-light";

/**
 * Light tracking most of the time; closer tracking only while driving: a fix about every
 * 10 s, handed over in batches, with the phone's ordinary high accuracy (not the extra-power
 * navigation mode). Low battery or Battery Saver / Low Power Mode: a lighter drive, a fix
 * every 30 s, so the drive is still there but costs little.
 */
function options(mode: Mode): Location.LocationTaskOptions {
  const driving = mode !== "normal", light = mode === "driving-light";
  return {
    accuracy: !driving ? Location.Accuracy.Balanced : light ? Location.Accuracy.Balanced : Location.Accuracy.High,
    // While recording, fixes keep coming even when standing still, so a parked car is noticed within minutes.
    distanceInterval: driving ? 0 : 40,
    timeInterval: !driving ? 60_000 : light ? 30_000 : 10_000,
    deferredUpdatesInterval: !driving ? 60_000 : light ? 30_000 : 15_000,
    deferredUpdatesDistance: driving ? 0 : 40,
    pausesUpdatesAutomatically: false,
    activityType: driving ? Location.ActivityType.AutomotiveNavigation : Location.ActivityType.Other,
    showsBackgroundLocationIndicator: false,
    foregroundService: {
      notificationTitle: driving ? "FamCircle is recording your drive" : "FamCircle is sharing where you are",
      notificationBody: driving ? "Your circle sees you got there safely. It stops when you park." : "Your circle sees you got there safely. Pause any time from the app.",
      notificationColor: "#1d5a45",
      killServiceOnDestroy: false,
    },
  };
}

/** Low battery (under 20% and not charging) or the phone's battery saver: record drives lightly. */
async function lowPower() {
  try {
    const p = await Battery.getPowerStateAsync();
    const charging = p.batteryState === Battery.BatteryState.CHARGING || p.batteryState === Battery.BatteryState.FULL;
    return p.lowPowerMode || (!charging && p.batteryLevel >= 0 && p.batteryLevel < 0.2);
  } catch { return false; }
}

let currentMode: Mode | null = null;
/** Whether background tracking is running (then it alone feeds the drive, not the open app too). */
let backgroundOn = false;
/** Switch between light and close tracking (restarting updates with the new settings). */
async function setMode(want: "normal" | "driving") {
  const mode: Mode = want === "driving" && (await lowPower()) ? "driving-light" : want;
  if (currentMode === mode) return;
  if (!(await Location.hasStartedLocationUpdatesAsync(TASK).catch(() => false))) return;
  currentMode = mode;
  await Location.startLocationUpdatesAsync(TASK, options(mode)).catch(() => { currentMode = null; });
}

async function startBackground() {
  if (await Location.hasStartedLocationUpdatesAsync(TASK).catch(() => false)) { backgroundOn = true; return; }
  const mode: Mode = DRIVES && (await loadDrive()).mode === "driving" ? ((await lowPower()) ? "driving-light" : "driving") : "normal";
  currentMode = mode;
  await Location.startLocationUpdatesAsync(TASK, options(mode));
  backgroundOn = true;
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
  backgroundOn = false;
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
      // The open app feeds the drive only when background tracking isn't running (one feed, not two).
      (l) => { setStatus("live"); send(l.coords); if (!backgroundOn) feedDrive([l]).catch(() => {}); },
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

