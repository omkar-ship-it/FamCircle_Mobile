import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";
import * as ImageManipulator from "expo-image-manipulator";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

export const API = String(Constants.expoConfig?.extra?.apiUrl ?? "https://www.famcircle.in").replace(/\/$/, "");

/* ------------------------------------------------------------------ types (same as the web app) */

export type Me = { id: string; phone: string; name: string | null; photoUrl: string | null; hue: number; pausedUntil: string | null; screenShare?: boolean };
export type CircleSummary = { id: string; name: string; emoji: string; role: "admin" | "member"; sharing: boolean; members: number; unread: number };
export type Loc = { lat: number; lng: number; accuracy: number | null; speed: number | null; battery: number | null; charging: boolean | null; updatedAt: string };
export type PlaceKind = "home" | "school" | "work" | "gym" | "other";
export type Member = {
  id: string; name: string; nickname: string | null; photoUrl: string | null; hue: number; phone: string; role: "admin" | "member";
  sharing: boolean; paused: boolean; pausedUntil: string | null; location: Loc | null;
  place: { id: string; name: string; kind: PlaceKind; since: string } | null;
  /** Their latest day of screen time, if they share it. */
  screen?: { day: string; total: number; approx: boolean; updatedAt: string } | null;
};
export type Place = { id: string; name: string; kind: PlaceKind; lat: number; lng: number; radius: number };
export type CircleState = {
  circle: { id: string; name: string; emoji: string; speedAlert?: number | null }; role: "admin" | "member"; sharing: boolean;
  members: Member[]; places: Place[]; invite: { code: string; expiresAt: string };
  sos: { id: string; by: string; name: string | null; lat: number | null; lng: number | null; at: string } | null;
};
export type Person = { id: string; name: string | null; photoUrl: string | null; hue: number };
export type Link = { url: string; title: string | null; image: string | null; site: string };
export type Post = {
  id: string; kind: "moment" | "answer" | "checkin" | "arrived" | "left" | "sos" | "joined" | "screen";
  data?: unknown;
  text: string | null; photoUrl: string | null; audioUrl: string | null; audioSeconds: number | null; audioPeaks: string | null; prompt: string | null; placeName: string | null; lat: number | null; lng: number | null;
  resolvedAt: string | null; createdAt: string; author: Person;
  unlockAt: string | null; locked: boolean; audience: string[] | null;
  link: Link | null;
  reactions: { userId: string; emoji: string }[];
  comments: { id: string; text: string; createdAt: string; author: Person }[];
};
export type Notice = {
  id: string; kind: string; text: string; url: string | null; circleId: string | null; postId: string | null; read: boolean; createdAt: string;
  actor: Person | null; circle: { name: string; emoji: string } | null;
};

/* ------------------------------------------------------------------ the session token */

const KEY = "fc_session";
/** Readable after the first unlock, so background location can still send while the phone is locked. */
const OPTS = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK };
let token: string | null | undefined;

export async function getToken() {
  if (token === undefined) token = await SecureStore.getItemAsync(KEY, OPTS).catch(() => null);
  return token;
}
export async function setToken(t: string | null) {
  token = t;
  if (t) await SecureStore.setItemAsync(KEY, t, OPTS);
  else await SecureStore.deleteItemAsync(KEY, OPTS).catch(() => {});
}

/* ------------------------------------------------------------------ requests */

export class ApiError extends Error {
  constructor(message: string, public status = 0) { super(message); }
}

/**
 * Two addresses for the same server. On some home and mobile networks (seen on Jio) a connection
 * that has stayed open to one of them stalls for 10–60 s, while a brand-new connection works at
 * once. The phone keeps one open connection per address, so when a request stalls we move to the
 * other address, which means a fresh connection, and stay there until that one stalls in turn.
 */
const HOSTS = API.includes("famcircle.in") ? [API, "https://safefam-chi.vercel.app"] : [API];
let current = 0;
/** The address to use right now. */
export const base = () => HOSTS[current];
/** A request to `host` stalled: switch to the other address (once, even if several stall together). */
function stalled(host: string) {
  if (HOSTS.length > 1 && HOSTS[current] === host) current = (current + 1) % HOSTS.length;
}

/**
 * A raw request with a time limit, for background sends. Takes a path; uses the current address
 * and moves off it if it stalls.
 */
export async function timed(path: string, init: RequestInit = {}, ms = 20_000): Promise<Response> {
  const host = base();
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try { return await fetch(host + path, { ...init, signal: ctl.signal }); }
  catch (e) { stalled(host); throw e; }
  finally { clearTimeout(timer); }
}

/** Uploaded files on the dev server come back as "/api/files/…"; make them full addresses. */
export const abs = (u: string | null | undefined) => (u ? (u.startsWith("/") ? API + u : u) : null);

/** How long the first try waits before moving to a fresh connection, and how long the second try waits. */
const FIRST_TRY = 6_000, SECOND_TRY = 15_000;

/**
 * A request to our server. Reads (GET) are retried once on the other address if the first try
 * stalls; so are writes the caller marks `retry` (ones the server treats as safe to repeat).
 */
export async function api<T = { ok: true }>(path: string, init?: { method?: string; body?: unknown; retry?: boolean; quick?: boolean }): Promise<T> {
  const t = await getToken();
  const headers: Record<string, string> = { accept: "application/json" };
  if (t) headers.authorization = `Bearer ${t}`;
  if (init?.body !== undefined) headers["content-type"] = "application/json";
  const method = init?.method ?? (init?.body !== undefined ? "POST" : "GET");
  const body = init?.body !== undefined ? JSON.stringify(init.body) : undefined;
  const canRetry = HOSTS.length > 1 && (init?.retry ?? method === "GET");
  const attempt = async (ms: number) => {
    const host = base();
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), ms);
    try {
      return await fetch(host + path, { method, headers, body, signal: ctl.signal });
    } catch {
      // Stalled or dropped: the next request (and the retry below) goes over a fresh connection.
      stalled(host);
      throw new ApiError(ctl.signal.aborted ? "That's taking too long. Check your connection and try again." : "You're offline. Check your connection and try again.");
    } finally {
      clearTimeout(timer);
    }
  };
  let res: Response;
  if (init?.quick && canRetry) res = await hedged(path, { method, headers, body });
  else try {
    res = await attempt(canRetry ? FIRST_TRY : 20_000);
  } catch (e) {
    if (!canRetry) throw e;
    res = await attempt(SECOND_TRY);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? "Something went wrong. Try again.", res.status);
  return data as T;
}

/**
 * Game requests (a move, a board refresh): normally answered in a fraction of a second. If the
 * current address hasn't answered within 1 s, the same request also goes to the other address over
 * a fresh connection, and whichever answers first wins (moves carry their turn number, so the
 * server counts a move sent twice once). Then the phone stays on the address that answered.
 */
const HEDGE_AFTER = 1_000, HEDGE_LIMIT = 6_000;
function hedged(path: string, init: RequestInit): Promise<Response> {
  const first = base();
  const hosts = HOSTS.length > 1 ? [first, HOSTS.find((h) => h !== first)!] : [first];
  const ctls = new Map<string, AbortController>();
  return new Promise<Response>((resolve, reject) => {
    let settled = false, pending = 0, started = 0, fallback: Response | null = null;
    const finish = (r: Response | null, winner?: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(hedge); clearTimeout(limit);
      // Cancel the loser, never the winner (its answer is still being read).
      ctls.forEach((c, h) => { if (h !== winner) c.abort(); });
      if (winner !== first) stalled(first);
      if (r) resolve(r); else reject(new ApiError("That's taking too long. Check your connection and try again."));
    };
    const go = (host: string) => {
      if (settled || started >= hosts.length) return;
      started++; pending++;
      const ctl = new AbortController(); ctls.set(host, ctl);
      fetch(host + path, { ...init, signal: ctl.signal }).then((r) => {
        pending--;
        // A real answer means this connection works. A success wins at once; so does an error
        // ("not your turn") unless the other address is still being asked and might succeed.
        if (r.ok || pending === 0) return finish(r, host);
        fallback ??= r;
      }, () => {
        pending--;
        // Dropped or refused: try the other address now rather than waiting for the 1 s mark.
        if (started < hosts.length) go(hosts[started]);
        else if (pending === 0) finish(fallback, fallback ? host : undefined);
      });
    };
    const hedge = setTimeout(() => go(hosts[started]), HEDGE_AFTER);
    const limit = setTimeout(() => finish(fallback), HEDGE_LIMIT);
    go(hosts[0]);
  });
}

/** Shrinks a photo on the phone before upload: quick on mobile data, and inside the server's 4 MB limit. */
export async function shrink(uri: string, max = 1440) {
  const M = ImageManipulator.ImageManipulator;
  try {
    const original = await M.manipulate(uri).renderAsync();
    // By the longer side, and never upscaled.
    const k = Math.min(1, max / Math.max(original.width, original.height));
    const out = k < 1 ? await M.manipulate(uri).resize({ width: Math.round(original.width * k) }).renderAsync() : original;
    return (await out.saveAsync({ compress: 0.82, format: ImageManipulator.SaveFormat.JPEG })).uri;
  } catch {
    // The older one-shot API, as a fallback on phones where the new one fails.
    const r = await ImageManipulator.manipulateAsync(uri, [{ resize: { width: max } }], { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG });
    return r.uri;
  }
}

/**
 * Sends a file from the phone. Uses React Native's own uploader (XMLHttpRequest):
 * Expo's replacement `fetch` can't attach files by their path on the phone,
 * which silently broke every photo and voice-note upload.
 */
function send(form: FormData, token: string | null, onProgress?: (p: number) => void) {
  return new Promise<{ status: number; body: { url?: string; error?: string } }>((ok, fail) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", API + "/api/upload");
    if (token) xhr.setRequestHeader("authorization", `Bearer ${token}`);
    xhr.setRequestHeader("accept", "application/json");
    xhr.timeout = 90_000;
    if (onProgress) xhr.upload.onprogress = (e) => { if (e.lengthComputable && e.total) onProgress(e.loaded / e.total); };
    xhr.onload = () => {
      let body = {};
      try { body = JSON.parse(xhr.responseText || "{}"); } catch {}
      ok({ status: xhr.status, body });
    };
    xhr.onerror = () => fail(new ApiError("Upload failed. Check your connection and try again."));
    xhr.ontimeout = () => fail(new ApiError("The upload took too long. Try again on a better connection."));
    xhr.send(form);
  });
}

export async function upload(uri: string, kind: "photo" | "voice", max?: number, onProgress?: (p: number) => void): Promise<string> {
  const t = await getToken();
  const f = new FormData();
  if (kind === "photo") {
    let small: string;
    try { small = await shrink(uri, max); } catch { throw new ApiError("Couldn't prepare that photo. Try another one."); }
    f.append("file", { uri: small, name: "photo.jpg", type: "image/jpeg" } as unknown as Blob);
  } else {
    f.append("file", { uri, name: "voice.m4a", type: "audio/mp4" } as unknown as Blob);
  }
  const r = await send(f, t, onProgress);
  if (r.status < 200 || r.status >= 300 || !r.body.url) throw new ApiError(r.body.error ?? (r.status === 413 ? "That photo is too big." : `Upload failed (${r.status || "no response"}). Try again.`));
  return abs(r.body.url)!;
}

/* ------------------------------------------------------------------ polling, with a cache */

/** Last good answer per path, so a screen you come back to shows at once and refreshes quietly. */
const cache = new Map<string, unknown>();
export const clearCache = () => cache.clear();
export function prefetch(path: string) {
  if (cache.has(path)) return;
  api(path).then((d) => cache.set(path, d)).catch(() => {});
}

/** Polls a path while the app is in front; refresh() fetches now. */
/**
 * One request per path at a time: when several screens want the same thing at
 * once (they all refresh when the app comes back), they share one answer
 * instead of queueing up copies (Android sends only 5 at a time per server).
 */
const pulling = new Map<string, Promise<unknown>>();
function pullShared<T>(path: string) {
  let p = pulling.get(path) as Promise<T> | undefined;
  if (!p) { p = api<T>(path).finally(() => pulling.delete(path)); pulling.set(path, p); }
  return p;
}
/** While a game is open, the screens behind it stop refreshing (they catch up after). Returns the release. */
let held = 0;
export function holdPolls() {
  held++;
  let done = false;
  return () => { if (!done) { done = true; held--; } };
}

export function usePoll<T>(path: string | null, every: number, merge?: (fresh: T) => T) {
  // Fresh data from the server is laid under what's still on its way there.
  const mergeRef = useRef(merge);
  useEffect(() => { mergeRef.current = merge; }, [merge]);
  const [data, setDataRaw] = useState<T | null>(() => (path ? ((cache.get(path) as T) ?? null) : null));
  const [error, setError] = useState<string | null>(null);
  const live = useRef(path);
  const setData = useCallback((v: T | null | ((d: T | null) => T | null)) => {
    setDataRaw((d) => {
      const next = typeof v === "function" ? (v as (d: T | null) => T | null)(d) : v;
      if (path && next) cache.set(path, next);
      return next;
    });
  }, [path]);
  // `shared`: a background refresh may join one already on its way. A refresh asked for
  // after a change (the returned `refresh`) always fetches anew.
  const pull = useCallback(async (shared: boolean) => {
    if (!path) return;
    try {
      const fresh = shared ? await pullShared<T>(path) : await api<T>(path);
      const d = mergeRef.current ? mergeRef.current(fresh) : fresh;
      cache.set(path, d);
      if (live.current === path) { setDataRaw(d); setError(null); }
    } catch (e) {
      if (live.current === path) setError((e as Error).message);
    }
  }, [path]);
  const refresh = useCallback(() => pull(false), [pull]);
  useEffect(() => {
    live.current = path;
    if (!path) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDataRaw((cache.get(path) as T) ?? null);
    let t: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    let first = true;
    const tick = async () => {
      if (AppState.currentState === "active" && (first || !held)) await pull(true);
      first = false;
      if (!stopped) t = setTimeout(tick, every);
    };
    tick();
    const sub = AppState.addEventListener("change", (s) => { if (s === "active" && !held) pull(true); });
    return () => { stopped = true; if (t) clearTimeout(t); sub.remove(); };
  }, [path, every, pull]);
  return { data, error, refresh, setData };
}

/* ------------------------------------------------------------------ words and numbers */

export const first = (n: string | null | undefined) => (n ?? "Someone").split(" ")[0];

export function ago(iso: string | Date, now = Date.now()) {
  const s = Math.max(0, (now - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} hr ago`;
  const d = Math.floor(h / 24);
  return d === 1 ? "yesterday" : `${d} days ago`;
}
export const clock = (iso: string | Date) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
export function dayLabel(iso: string) {
  const d = new Date(iso), t = new Date();
  const y = new Date(); y.setDate(t.getDate() - 1);
  if (d.toDateString() === t.toDateString()) return "Today";
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });
}
export function metres(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371e3, r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
export const away = (m: number) => (m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} m away` : `${(m / 1000).toFixed(m < 10_000 ? 1 : 0)} km away`);

/** "?c=…&buzz=…" from a notification's address, without relying on URL support. */
export function query(url: string | null | undefined): Record<string, string> {
  const q = (url ?? "").split("?")[1]?.split("#")[0] ?? "";
  const out: Record<string, string> = {};
  for (const part of q.split("&")) {
    if (!part) continue;
    const [k, v = ""] = part.split("=");
    try { out[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, " ")); } catch { out[k] = v; }
  }
  return out;
}

/* ------------------------------------------------------------------ place names */

const MAPBOX = process.env.EXPO_PUBLIC_MAPBOX_TOKEN;
const names = new Map<string, Promise<string | null>>();
export function areaName(lat: number, lng: number): Promise<string | null> {
  if (!MAPBOX) return Promise.resolve(null);
  const key = `${lat.toFixed(3)},${lng.toFixed(3)}`;
  if (!names.has(key)) {
    names.set(
      key,
      fetch(`https://api.mapbox.com/search/geocode/v6/reverse?longitude=${lng}&latitude=${lat}&types=neighborhood,locality,place&language=en&access_token=${MAPBOX}`)
        .then((r) => r.json())
        .then((d) => {
          const f = d.features?.[0]?.properties;
          if (!f) return null;
          const ctx = f.context ?? {};
          const local = ctx.neighborhood?.name ?? ctx.locality?.name ?? f.name;
          const city = ctx.place?.name;
          return local && city && local !== city ? `${local}, ${city}` : local ?? city ?? null;
        })
        .catch(() => null)
    );
  }
  return names.get(key)!;
}
export function useAreaName(lat?: number | null, lng?: number | null) {
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    let on = true;
    if (lat == null || lng == null) return;
    areaName(lat, lng).then((n) => on && setName(n));
    return () => { on = false; };
  }, [lat, lng]);
  return lat == null ? null : name;
}
export type Found = { id: string; name: string; address: string; lat: number; lng: number };
/** Offices, schools, malls and street addresses, nearest first. */
export async function searchPlaces(q: string, near?: { lat: number; lng: number } | null): Promise<Found[]> {
  if (!MAPBOX || q.trim().length < 2) return [];
  const url = `https://api.mapbox.com/search/searchbox/v1/forward?q=${encodeURIComponent(q.trim())}&limit=6&language=en${near ? `&proximity=${near.lng},${near.lat}` : ""}&access_token=${MAPBOX}`;
  const d = await fetch(url).then((r) => r.json()).catch(() => null);
  return ((d?.features ?? []) as { properties: { mapbox_id?: string; name?: string; place_formatted?: string; full_address?: string; coordinates?: { latitude: number; longitude: number } } }[])
    .filter((f) => f.properties.coordinates)
    .map((f, i) => ({ id: f.properties.mapbox_id ?? String(i), name: f.properties.name ?? "", address: f.properties.place_formatted ?? f.properties.full_address ?? "", lat: f.properties.coordinates!.latitude, lng: f.properties.coordinates!.longitude }));
}

export const staticMap = (lat: number, lng: number) =>
  MAPBOX ? `https://api.mapbox.com/styles/v1/mapbox/light-v11/static/pin-l+1d5a45(${lng},${lat})/${lng},${lat},14.5,0/640x260@2x?access_token=${MAPBOX}` : null;

export function useNow(every = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), every); return () => clearInterval(t); }, [every]);
  return now;
}
