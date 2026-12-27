/**
 * Spotting drives from location fixes, as plain logic (no phone APIs), so it can
 * be tested with recorded drives.
 *
 * - Two fixes in a row faster than 25 km/h: a drive has started. The phone then
 *   records closely (a fix every few seconds, even while standing still) until it ends.
 *   The drive begins where the phone was last sitting still (home, office) if that
 *   was in the last 30 minutes, not where the speed was first noticed.
 * - With the app closed the phone mostly gives rough fixes (Wi-Fi or cell towers,
 *   100 m – 1 km out). Those count too, carefully: ground covered since a fix at
 *   least 45 s earlier, minus both fixes' uncertainty, must still be 25 km/h.
 * - The drive ends when the phone stays within 75 m for 4 minutes (parked), at the
 *   moment it stopped. Measuring ground covered, not speed, means a red light or a
 *   crawl through a jam doesn't end it. No good fix for 10 minutes ends it too
 *   (rough fixes keep it going only while they show real movement).
 */
export type Fix = { lat: number; lng: number; t: number; speed: number | null; accuracy: number | null };
/** lat, lng, km/h, unix ms: what the server takes. */
export type Pt = [number, number, number, number];
type Rough = { lat: number; lng: number; t: number; acc: number };
type Spot = { lat: number; lng: number; t: number };
export type DriveState = {
  mode: "idle" | "driving"; fast: number; last: { lat: number; lng: number; t: number; kmh: number } | null; points: Pt[];
  /** Older saved states had this; no longer used. */
  slowSince?: number | null;
  fastAt?: number; recent?: Rough[]; roughAt?: number;
  /** Idle: where the phone was last sitting still. */
  still?: Spot;
  /** Driving: where it has stayed within 75 m since (the parked check). */
  stopAt?: Spot;
};
/** The last time this drive heard from the phone (a good fix, or a rough one that showed movement). */
const seen = (s: DriveState) => Math.max(s.last?.t ?? 0, s.roughAt ?? 0);

export const START_KMH = 25;
export const STOP_METRES = 75;
export const STOP_AFTER = 4 * 60_000;
export const GAP_ENDS = 10 * 60_000;
const MAX_POINTS = 4000;
/** A fix this vague can't shape a drive's route, only help notice one started. */
const PRECISE = 100;
const ROUGH_MAX = 2000;
const ROUGH_MIN_GAP = 45_000, ROUGH_WINDOW = 5 * 60_000;
/** While driving, rough fixes up to this are kept (only when nothing better comes). */
const ROUGH_IN_DRIVE = 500;
/** A rough fix keeps a drive going only this far from the last good fix (real movement, not a parked phone's wobble). */
const ROUGH_MOVED = 300;
/** While driving, a fix becomes a route point only this long or this far after the last one (iPhones send one a second). */
const POINT_EVERY = 8_000, POINT_METRES = 40;
/** Below this the phone is sitting still (m/s). */
const STILL_SPEED = 2;
const STILL_FRESH = 30 * 60_000, STILL_NEAR = 3000;

export const fresh = (): DriveState => ({ mode: "idle", fast: 0, last: null, points: [] });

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

/** The drive's points up to the moment it stopped (the parked minutes aren't part of it). */
const upTo = (points: Pt[], t: number) => { const kept = points.filter((p) => p[3] <= t); return kept.length >= 2 ? kept : points; };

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
    s = { ...fresh(), still: { lat: s.last.lat, lng: s.last.lng, t: s.last.t } };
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
    // Sitting still with a good fix: remember where, so a drive can start from here.
    const still = precise && !fastNow && (f.speed == null ? rough < 5 : f.speed < STILL_SPEED) ? { lat: f.lat, lng: f.lng, t: f.t } : s.still;
    if (fast >= 2) {
      const points: Pt[] = [];
      const lastT = s.last && precise && f.t - s.last.t < 3 * 60_000 ? s.last.t : null;
      // Start from where the phone was sitting (home, office), with a guess at when it left.
      if (still && f.t - still.t < STILL_FRESH && metres(still, f) < STILL_NEAR && metres(still, f) > 50) {
        const left = Math.max(still.t, f.t - (metres(still, f) / (30 / 3.6)) * 1000);
        points.push([still.lat, still.lng, 0, Math.round(Math.min(left, (lastT ?? f.t) - 1000))]);
      }
      if (lastT !== null && s.last) points.push([s.last.lat, s.last.lng, Math.round(s.last.kmh), s.last.t]);
      if (precise) points.push([f.lat, f.lng, Math.round(kmh), f.t]);
      return { state: { mode: "driving", fast: 0, last: { lat: f.lat, lng: f.lng, t: f.t, kmh: Math.max(kmh, rough) }, points }, started: true, ended };
    }
    return { state: { ...s, fast, fastAt: fastNow ? f.t : s.fastAt, last, recent, still }, ended };
  }
  // Driving. Good fixes shape the route. If the phone isn't giving any (it didn't
  // switch to GPS), a rough fix every 30 s keeps the drive from coming out empty,
  // and keeps it going only if it shows real movement.
  if (!precise) {
    if (acc > ROUGH_IN_DRIVE || f.t - seen(s) < 30_000) return { state: s, ended };
    const moved = !s.last || metres(s.last, f) > ROUGH_MOVED;
    return { state: { ...s, roughAt: moved ? f.t : s.roughAt, points: moved ? [...s.points, [f.lat, f.lng, 0, f.t] as Pt] : s.points }, ended };
  }
  const kmh = Math.min(300, kmhOf(s, f));
  const last = { lat: f.lat, lng: f.lng, t: f.t, kmh };
  // Every fix counts for speed and for noticing a stop; only some become route points (smaller to keep and send).
  const prevPt = s.points.at(-1);
  const keep = !prevPt || f.t - prevPt[3] >= POINT_EVERY || metres({ lat: prevPt[0], lng: prevPt[1] }, f) >= POINT_METRES || kmh > prevPt[2] + 15;
  const points = keep ? [...s.points, [f.lat, f.lng, Math.round(kmh), f.t] as Pt] : s.points;
  // Parked: within 75 m of the same spot for 4 minutes. The drive ends when it stopped there.
  const stopAt = s.stopAt && metres(s.stopAt, f) <= STOP_METRES ? s.stopAt : { lat: f.lat, lng: f.lng, t: f.t };
  if (f.t - stopAt.t >= STOP_AFTER) return { state: { ...fresh(), last, still: { lat: stopAt.lat, lng: stopAt.lng, t: f.t } }, ended: upTo(keep ? points : [...points, [f.lat, f.lng, Math.round(kmh), f.t] as Pt], stopAt.t) };
  if (points.length >= MAX_POINTS) return { state: { ...fresh(), last }, ended: points };
  return { state: { ...s, last, points, stopAt }, ended };
}

/** No fixes coming in (phone parked and still): close a drive that's gone quiet. */
/** While driving, the family map gets your position this often (it was every 30 s). */
export const DRIVE_MAP_EVERY = 60_000;

/** Whether a drive's state needs saving now: always when it starts or ends, else at most every 30 s. */
export const SAVE_EVERY = 30_000;

export function closeIfQuiet(s: DriveState, now: number): { state: DriveState; ended?: Pt[] } {
  if (s.mode === "driving" && s.last && now - seen(s) > GAP_ENDS) return { state: { ...fresh(), still: { lat: s.last.lat, lng: s.last.lng, t: s.last.t } }, ended: s.points };
  return { state: s };
}
