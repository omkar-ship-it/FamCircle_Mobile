/**
 * Collects this phone's screen time and sends it to the family.
 * Android: exact minutes per app from Usage access.
 * iPhone: about how long, in 15-minute steps, from Apple's Screen Time milestones.
 */
import * as BackgroundTask from "expo-background-task";
import * as TaskManager from "expo-task-manager";
import { Platform } from "react-native";
import Native, { type NativeDay } from "../../modules/screen-time/src";
import { API, getToken, timed } from "./api";
import { pref } from "./prefs";

export const screenSupported = Boolean(Native) && (Platform.OS === "android" || Platform.OS === "ios");
export type ScreenStatus = "unsupported" | "off" | "needsApps" | "denied" | "on";

export async function screenStatus(): Promise<ScreenStatus> {
  if (!Native) return "unsupported";
  const s = await Native.status().catch(() => "off");
  // iPhone: Apple's picker was closed without choosing any apps, so nothing is counted.
  if (s === "on" && Platform.OS === "ios" && pref.get(APPS_KEY) === "0") return "needsApps";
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
  return (await rechooseApps()) ? "on" : "needsApps";
}

const APPS_KEY = "fc_screen_apps";
/**
 * iPhone only: Apple's app picker. Returns false if nothing was chosen (or it
 * was cancelled before anything was ever chosen), so we can ask again.
 */
export async function rechooseApps() {
  const ok = Boolean(await Native?.pickApps?.().catch(() => false));
  if (ok) pref.set(APPS_KEY, "1");
  else if (pref.get(APPS_KEY) !== "1") pref.set(APPS_KEY, "0");
  if (ok) syncScreen(true);
  return ok;
}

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
      const res = await timed(API + "/api/screen-time", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${t}` }, body: JSON.stringify(body) });
      if (res.ok) lastSent = Date.now();
      if (res.ok && !ios) await sendIcons(t, days).catch(() => {});
      return res.ok;
    } catch {
      return false;
    } finally {
      sending = null;
    }
  })();
  return sending;
}

/** Icons we've already offered the server this session, so each is checked once. */
const offered = new Set<string>();

/** Android: send the real icons of apps the server hasn't seen, so the family sees them too. */
async function sendIcons(t: string, days: NativeDay[]) {
  if (!Native?.appIcons) return;
  const pkgs = [...new Set(days.flatMap((d) => (d.apps ?? []).map((a) => a.p).filter((p): p is string => Boolean(p))))].filter((p) => !offered.has(p));
  if (!pkgs.length) return;
  pkgs.forEach((p) => offered.add(p));
  const h = { "content-type": "application/json", authorization: `Bearer ${t}` };
  const r = await timed(API + "/api/app-icons/missing", { method: "POST", headers: h, body: JSON.stringify({ pkgs }) }, 15_000);
  const { missing } = (await r.json()) as { missing: string[] };
  if (!missing?.length) return;
  const icons = await Native.appIcons(missing);
  if (Object.keys(icons).length) await timed(API + "/api/app-icons", { method: "POST", headers: h, body: JSON.stringify({ icons }) }, 30_000);
}

/**
 * Every 15 minutes or so, even with the app closed and the phone still, so the
 * family's view stays fresh. Android keeps to it; iPhone runs it when iOS allows.
 */
const TASK = "fc-screen-sync";
/** Other jobs that ride along on the ~15-minute wake-up (closing a finished drive, sending it). */
const ticks: (() => Promise<unknown>)[] = [];
export const onBackgroundTick = (fn: () => Promise<unknown>) => { ticks.push(fn); };

TaskManager.defineTask(TASK, async () => {
  try {
    await syncScreen(true).catch(() => false);
    for (const fn of ticks) await fn().catch(() => {});
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

export async function startScreenSyncTask() {
  if (await TaskManager.isTaskRegisteredAsync(TASK).catch(() => false)) return;
  await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 15 }).catch(() => {});
}
