/**
 * Collects this phone's screen time and sends it to the family.
 * Android: exact minutes per app from Usage access.
 * iPhone: about how long, in 15-minute steps, from Apple's Screen Time milestones.
 */
import { Platform } from "react-native";
import Native, { type NativeDay } from "../../modules/screen-time/src";
import { API, getToken } from "./api";

export const screenSupported = Boolean(Native) && (Platform.OS === "android" || Platform.OS === "ios");
export type ScreenStatus = "unsupported" | "off" | "needsApps" | "denied" | "on";

export async function screenStatus(): Promise<ScreenStatus> {
  if (!Native) return "unsupported";
  const s = await Native.status().catch(() => "off");
  return (["off", "needsApps", "denied", "on"].includes(s) ? s : "off") as ScreenStatus;
}

/**
 * Turns it on. Android opens Settings → Usage access (the person flips the switch
 * and comes back). iPhone asks for Screen Time permission, then shows Apple's app picker.
 */
export async function enableScreen(): Promise<ScreenStatus> {
  if (!Native) return "unsupported";
  if (Platform.OS === "android") {
    await Native.openSettings?.();
    return "off";
  }
  const st = await screenStatus();
  if (st === "off" || st === "denied") {
    const r = await Native.requestAuth?.().catch(() => "denied");
    if (r !== "approved") return "denied";
  }
  const ok = await Native.pickApps?.().catch(() => false);
  return ok ? "on" : await screenStatus();
}

/** iPhone only: choose which apps count again. */
export const rechooseApps = () => Native?.pickApps?.().catch(() => false);

async function readDays(): Promise<NativeDay[]> {
  if (!Native) return [];
  if (Platform.OS === "android") return Native.readDays(8);
  await Native.ensure?.().catch(() => false);
  return Native.readDays();
}

let lastSent = 0;
let sending: Promise<boolean> | null = null;

/**
 * Sends the last week (today included). At most every 10 minutes unless forced;
 * called when the app opens, when it comes back to the front, and from the
 * background location task.
 */
export function syncScreen(force = false): Promise<boolean> {
  if (!Native) return Promise.resolve(false);
  if (!force && Date.now() - lastSent < 10 * 60_000) return Promise.resolve(false);
  if (sending) return sending;
  sending = (async () => {
    try {
      if ((await screenStatus()) !== "on") return false;
      const t = await getToken();
      if (!t) return false;
      const days = (await readDays()).filter((d) => d && /^\d{4}-\d{2}-\d{2}$/.test(d.day));
      if (!days.length) return false;
      const ios = Platform.OS === "ios";
      const body = { platform: ios ? "ios" : "android", days: days.map((d) => (ios ? { day: d.day, total: d.total, approx: true } : d)) };
      const res = await fetch(API + "/api/screen-time", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${t}` }, body: JSON.stringify(body) });
      if (res.ok) lastSent = Date.now();
      return res.ok;
    } catch {
      return false;
    } finally {
      sending = null;
    }
  })();
  return sending;
}
