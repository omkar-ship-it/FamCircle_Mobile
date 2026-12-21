/**
 * Spotting drives from location fixes, as plain logic (no phone APIs), so it can
 * be tested with recorded drives.
 *
 * - Two fixes in a row faster than 25 km/h: a drive has started. The phone then
 *   records closely (every few seconds) until it ends.
 * - With the app closed the phone mostly gives rough fixes (Wi-Fi or cell towers,
 *   100 m – 1 km out). Those count too, carefully: ground covered since a fix at
 *   least 45 s earlier, minus both fixes' uncertainty, must still be 25 km/h.
 * - Slower than 5 km/h for 3 minutes, or no fix for 10 minutes: the drive ended.
 */
export type Fix = { lat: number; lng: number; t: number; speed: number | null; accuracy: number | null };
/** lat, lng, km/h, unix ms: what the server takes. */
export type Pt = [number, number, number, number];
type Rough = { lat: number; lng: number; t: number; acc: number };
export type DriveState = { mode: "idle" | "driving"; fast: number; last: { lat: number; lng: number; t: number; kmh: number } | null; points: Pt[]; slowSince: number | null; fastAt?: number; recent?: Rough[]; roughAt?: number };
/** The last time this drive heard from the phone (a good fix or a rough one). */
const seen = (s: DriveState) => Math.max(s.last?.t ?? 0, s.roughAt ?? 0);

export const START_KMH = 25;
export const STOP_KMH = 5;
export const STOP_AFTER = 3 * 60_000;
export const GAP_ENDS = 10 * 60_000;
const MAX_POINTS = 4000;
/** A fix this vague can't shape a drive's route, only help notice one started. */
const PRECISE = 100;
const ROUGH_MAX = 2000;
const ROUGH_MIN_GAP = 45_000, ROUGH_WINDOW = 5 * 60_000;
/** While driving, rough fixes up to this are kept (only when nothing better comes). */
const ROUGH_IN_DRIVE = 500;

export const fresh = (): DriveState => ({ mode: "idle", fast: 0, last: null, points: [], slowSince: null });

function metres(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371e3, r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** km/h for a fix: the phone's own speed when it has one, else worked out from the last fix. */
function kmhOf(s: DriveState, f: Fix) {
  if (f.speed != null && f.speed >= 0) return f.speed * 3.6;
  if (!s.last) return 0;
  const secs = (f.t - s.last.t) / 1000;
  return secs > 0 && secs < 120 ? (metres(s.last, f) / secs) * 3.6 : 0;
}

/**
 * Feeds one fix in. Returns the new state, `started` when a drive begins, and
 * `ended` (its points) when one finishes.
 */
export function step(s: DriveState, f: Fix): { state: DriveState; started?: boolean; ended?: Pt[] } {
  const acc = f.accuracy ?? 30;
  if (acc > ROUGH_MAX) return { state: s };
  const precise = acc <= PRECISE;
  let ended: Pt[] | undefined;
  // Silent for a long time while "driving": that drive ended at its last point.
  if (s.mode === "driving" && s.last && f.t - seen(s) > GAP_ENDS) {
    ended = s.points;
    s = fresh();
  }
  if (s.mode === "idle") {
    // Rough fixes from the last few minutes, to measure ground covered.
    const recent = [...(s.recent ?? []).filter((r) => f.t - r.t <= ROUGH_WINDOW && f.t > r.t), { lat: f.lat, lng: f.lng, t: f.t, acc }].slice(-20);
    const anchor = recent.find((r) => f.t - r.t >= ROUGH_MIN_GAP);
    const rough = anchor ? (Math.max(0, metres(anchor, f) - anchor.acc - acc) / ((f.t - anchor.t) / 1000)) * 3.6 : 0;
    // The phone's own speed (GPS) is trusted; without it, only the careful measure counts,
    // so one wild fix can't make the next look fast.
    const kmh = precise && f.speed != null && f.speed >= 0 ? Math.min(300, f.speed * 3.6) : 0;
    const fastNow = kmh >= START_KMH || rough >= START_KMH;
    const fast = fastNow ? (s.fastAt != null && f.t - s.fastAt < 3 * 60_000 && s.fast > 0 ? s.fast + 1 : 1) : 0;
    const last = precise ? { lat: f.lat, lng: f.lng, t: f.t, kmh } : s.last;
    if (fast >= 2) {
      const points: Pt[] = [];
      if (s.last && precise && f.t - s.last.t < 3 * 60_000) points.push([s.last.lat, s.last.lng, Math.round(s.last.kmh), s.last.t]);
      if (precise) points.push([f.lat, f.lng, Math.round(kmh), f.t]);
      return { state: { mode: "driving", fast: 0, last: { lat: f.lat, lng: f.lng, t: f.t, kmh: Math.max(kmh, rough) }, points, slowSince: null }, started: true, ended };
    }
    return { state: { ...s, fast, fastAt: fastNow ? f.t : s.fastAt, last, recent }, ended };
  }
  // Driving. Good fixes shape the route. If the phone isn't giving any (it didn't
  // switch to GPS), a rough fix every 30 s keeps the drive from coming out empty;
  // it never sets the speed or the "stopped" clock.
  if (!precise) {
    if (acc > ROUGH_IN_DRIVE || f.t - seen(s) < 30_000) return { state: s, ended };
    return { state: { ...s, roughAt: f.t, points: [...s.points, [f.lat, f.lng, 0, f.t] as Pt] }, ended };
  }
  const kmh = Math.min(300, kmhOf(s, f));
  const last = { lat: f.lat, lng: f.lng, t: f.t, kmh };
  const points = [...s.points, [f.lat, f.lng, Math.round(kmh), f.t] as Pt];
  const slowSince = kmh < STOP_KMH ? (s.slowSince ?? f.t) : null;
  if ((slowSince != null && f.t - slowSince >= STOP_AFTER) || points.length >= MAX_POINTS) {
    return { state: { ...fresh(), last }, ended: points };
  }
  return { state: { ...s, last, points, slowSince }, ended };
}

/** No fixes coming in (phone parked and still): close a drive that's gone quiet. */
export function closeIfQuiet(s: DriveState, now: number): { state: DriveState; ended?: Pt[] } {
  if (s.mode === "driving" && s.last && now - seen(s) > GAP_ENDS) return { state: fresh(), ended: s.points };
  return { state: s };
}
