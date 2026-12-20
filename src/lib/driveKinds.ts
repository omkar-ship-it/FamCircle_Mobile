/**
 * Drive words and maths shared by the website and the app (same file in the
 * app: src/lib/driveKinds.ts).
 */
export type Trip = {
  id: string; startedAt: string; endedAt: string; from: string | null; to: string | null; toPlace: boolean;
  end: { lat: number; lng: number }; distance: number; duration: number; topSpeed: number; passenger: boolean;
  points: [number, number, number, number][];
};

/** Speed colours: under the circle's limit (or 80 km/h) green, near it amber, over it red. */
export function speedTone(kmh: number, limit: number | null) {
  const red = limit ?? 80, amber = red - 20;
  return kmh > red ? "#d64545" : kmh > amber ? "#e3a21a" : "#2f9e6e";
}

export const km = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(m < 10_000 ? 1 : 0)} km`);
export function mins(s: number) {
  const m = Math.max(1, Math.round(s / 60));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${m % 60 ? `${m % 60}m` : ""}`.trim();
}
export const route = (t: Pick<Trip, "from" | "to">) => `${t.from ?? "Somewhere"} → ${t.to ?? "somewhere"}`;

/** Seconds above `limit` km/h. */
export function secondsOver(pts: Trip["points"], limit: number) {
  let s = 0;
  for (let i = 1; i < pts.length; i++) if (pts[i][2] > limit && pts[i - 1][2] > limit) s += pts[i][3] - pts[i - 1][3];
  return s;
}

/** Google's polyline format, for the route drawn on a static map. */
function encode(pts: [number, number][]) {
  let out = "", plat = 0, plng = 0;
  const enc = (v: number) => {
    let x = v < 0 ? ~(v << 1) : v << 1, s = "";
    while (x >= 0x20) { s += String.fromCharCode((0x20 | (x & 0x1f)) + 63); x >>= 5; }
    return s + String.fromCharCode(x + 63);
  };
  for (const [lat, lng] of pts) {
    const a = Math.round(lat * 1e5), b = Math.round(lng * 1e5);
    out += enc(a - plat) + enc(b - plng);
    plat = a; plng = b;
  }
  return out;
}

/** A map image of the drive: the route, a dot where it started and a pin where it ended. */
export function routeImage(t: Trip, token: string, w = 640, h = 300) {
  const step = Math.max(1, Math.ceil(t.points.length / 90));
  const line = t.points.filter((_, i) => i % step === 0 || i === t.points.length - 1).map((p) => [p[0], p[1]] as [number, number]);
  const a = t.points[0], z = t.points[t.points.length - 1];
  const overlays = [`path-5+1d5a45-0.9(${encodeURIComponent(encode(line))})`, `pin-s+9aa19c(${a[1]},${a[0]})`, `pin-l+1d5a45(${z[1]},${z[0]})`].join(",");
  return `https://api.mapbox.com/styles/v1/mapbox/light-v11/static/${overlays}/auto/${w}x${h}@2x?padding=40&access_token=${token}`;
}

/** This week's drives (not as a passenger), summed. */
export function weekSummary(trips: Trip[], now = Date.now()) {
  const own = trips.filter((t) => !t.passenger && now - Date.parse(t.startedAt) < 7 * 864e5);
  return { count: own.length, seconds: own.reduce((s, t) => s + t.duration, 0), metres: own.reduce((s, t) => s + t.distance, 0), top: Math.max(0, ...own.map((t) => t.topSpeed)) };
}
