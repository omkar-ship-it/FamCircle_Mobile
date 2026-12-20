/**
 * Spotting drives from location fixes, as plain logic (no phone APIs), so it can
 * be tested with recorded drives.
 *
 * - Two fixes in a row faster than 25 km/h: a drive has started. The phone then
 *   records closely (every few seconds) until it ends.
 * - Slower than 5 km/h for 3 minutes, or no fix for 10 minutes: the drive ended.
 */
export type Fix = { lat: number; lng: number; t: number; speed: number | null; accuracy: number | null };
/** lat, lng, km/h, unix ms: what the server takes. */
export type Pt = [number, number, number, number];
export type DriveState = { mode: "idle" | "driving"; fast: number; last: { lat: number; lng: number; t: number; kmh: number } | null; points: Pt[]; slowSince: number | null };

export const START_KMH = 25;
export const STOP_KMH = 5;
export const STOP_AFTER = 3 * 60_000;
export const GAP_ENDS = 10 * 60_000;
const MAX_POINTS = 4000;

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
  // Vague fixes (a Wi-Fi guess) don't start or shape a drive.
  if (f.accuracy != null && f.accuracy > 100) return { state: s };
  let ended: Pt[] | undefined;
  // Silent for a long time while "driving": that drive ended at its last point.
  if (s.mode === "driving" && s.last && f.t - s.last.t > GAP_ENDS) {
    ended = s.points;
    s = fresh();
  }
  const kmh = Math.min(300, kmhOf(s, f));
  const last = { lat: f.lat, lng: f.lng, t: f.t, kmh };
  if (s.mode === "idle") {
    const recent = s.last && f.t - s.last.t < 3 * 60_000;
    const fast = kmh >= START_KMH ? (recent && s.last!.kmh >= START_KMH ? s.fast + 1 : 1) : 0;
    if (fast >= 2 && s.last) {
      const prev = s.last;
      return { state: { mode: "driving", fast: 0, last, points: [[prev.lat, prev.lng, Math.round(prev.kmh), prev.t], [f.lat, f.lng, Math.round(kmh), f.t]], slowSince: null }, started: true, ended };
    }
    return { state: { ...s, fast, last }, ended };
  }
  // Driving: record, and watch for the stop.
  const points = [...s.points, [f.lat, f.lng, Math.round(kmh), f.t] as Pt];
  const slowSince = kmh < STOP_KMH ? (s.slowSince ?? f.t) : null;
  if ((slowSince != null && f.t - slowSince >= STOP_AFTER) || points.length >= MAX_POINTS) {
    return { state: { ...fresh(), last }, ended: points };
  }
  return { state: { ...s, last, points, slowSince }, ended };
}

/** No fixes coming in (phone parked and still): close a drive that's gone quiet. */
export function closeIfQuiet(s: DriveState, now: number): { state: DriveState; ended?: Pt[] } {
  if (s.mode === "driving" && s.last && now - s.last.t > GAP_ENDS) return { state: fresh(), ended: s.points };
  return { state: s };
}
