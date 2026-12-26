import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { AndroidImportance, AndroidNotificationVisibility, IosAuthorizationStatus } from "expo-notifications";
import { Platform } from "react-native";
import { api, type Person } from "./api";

/**
 * Alerts on the phone. Three Android channels so people can tune them:
 * SOS (loud, urgent), "Thinking of you" (the heartbeat), and everything else.
 */
export async function setupChannels() {
  if (Platform.OS !== "android") return;
  await Promise.all([
    Notifications.setNotificationChannelAsync("sos", { name: "SOS alerts", importance: AndroidImportance.MAX, vibrationPattern: [0, 400, 150, 400, 150, 800], lightColor: "#e0453f", bypassDnd: true, lockscreenVisibility: AndroidNotificationVisibility.PUBLIC, sound: "default" }),
    Notifications.setNotificationChannelAsync("buzz", { name: "Love & gestures", importance: AndroidImportance.HIGH, vibrationPattern: [0, 90, 110, 160, 650, 90, 110, 160], lightColor: "#e2304f", sound: "default" }),
    // Reactions, RSVPs, someone leaving a place: in the shade, without a sound.
    Notifications.setNotificationChannelAsync("quiet", { name: "Quiet updates", importance: AndroidImportance.LOW, vibrationPattern: null, sound: null }),
    Notifications.setNotificationChannelAsync("default", { name: "Family updates", importance: AndroidImportance.HIGH, vibrationPattern: [0, 80], lightColor: "#1d5a45", sound: "default" }),
  ]).catch(() => {});
}

export type PushData = { kind?: string; url?: string; actorId?: string; circleId?: string; postId?: string; from?: Person | null };
const json = (v: unknown): Record<string, unknown> | null => {
  if (typeof v !== "string") return null;
  try { const o = JSON.parse(v); return o && typeof o === "object" ? o : null; } catch { return null; }
};
/**
 * What a notification carries. Android puts it in different places depending on whether
 * FamCircle was open, in the background or closed, so look in every one of them. A buzz can
 * always be told from its address (?buzz=<who sent it>) even if nothing else came through.
 */
export function pushData(n: Notifications.Notification): PushData {
  const c = n.request.content as { data?: Record<string, unknown>; dataString?: string };
  let d: Record<string, unknown> | null = c.data && Object.keys(c.data).length ? c.data : null;
  d ??= json(c.dataString);
  const rm = (n.request.trigger as { remoteMessage?: { data?: Record<string, string> } } | null)?.remoteMessage?.data;
  if (!d && rm) d = json(rm.body) ?? json(rm.dataString) ?? (Object.keys(rm).length ? rm : null);
  const out = { ...(d ?? {}) } as PushData & { from?: unknown };
  if (typeof out.from === "string") out.from = json(out.from) as Person | null;
  if (typeof out.url === "string") {
    const who = /[?&]buzz=([0-9a-f-]{36})/i.exec(out.url)?.[1];
    if (who) { out.kind ??= "buzz"; out.actorId ??= who; }
  }
  return out as PushData;
}

/** While FamCircle is open, a buzz shows full-screen in the app instead of as a banner. */
Notifications.setNotificationHandler({
  handleNotification: async (n) => {
    const kind = pushData(n).kind;
    // A buzz shows as the full-screen heart, so no banner or sound on top. It still goes in the
    // notification list: Android lowers the priority of apps whose urgent pushes never appear.
    const inApp = kind === "buzz";
    return { shouldShowBanner: !inApp, shouldShowList: true, shouldPlaySound: !inApp, shouldSetBadge: false };
  },
});

export type PushState = "on" | "off" | "denied" | "unsupported";

export async function pushState(): Promise<PushState> {
  if (!Device.isDevice) return "unsupported";
  const p = await Notifications.getPermissionsAsync().catch(() => null);
  if (!p) return "unsupported";
  if (p.granted || p.ios?.status === IosAuthorizationStatus.PROVISIONAL) return "on";
  return p.canAskAgain ? "off" : "denied";
}

let registered: string | null = null;

/** Ask (if needed), get this phone's token and tell the server. */
export async function enablePush(ask = true): Promise<PushState> {
  if (!Device.isDevice) return "unsupported";
  await setupChannels();
  let p = await Notifications.getPermissionsAsync();
  if (!p.granted && ask && p.canAskAgain) p = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowBadge: true, allowSound: true } });
  if (!p.granted) return p.canAskAgain ? "off" : "denied";
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  const { data: token } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
  if (token !== registered) {
    await api("/api/push/app", { body: { token, platform: Platform.OS } });
    registered = token;
  }
  return "on";
}

/** Signing out: this phone stops getting the family's alerts. */
export async function disablePush() {
  if (!registered) return;
  await api("/api/push/app", { method: "DELETE", body: { token: registered } }).catch(() => {});
  registered = null;
}

export const clearBadge = () => Notifications.setBadgeCountAsync(0).catch(() => {});
