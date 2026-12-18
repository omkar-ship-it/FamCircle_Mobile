/**
 * Screen time words, colours and maths shared by the server, the website and
 * the app. Same file in the app (src/lib/screenKinds.ts).
 */

export const CATS = ["social", "video", "games", "messaging", "music", "browsing", "work", "other"] as const;
export type Cat = (typeof CATS)[number];

export const CAT_INFO: Record<Cat, { label: string; emoji: string; color: string }> = {
  social: { label: "Social", emoji: "📷", color: "#e0567a" },
  video: { label: "Video", emoji: "▶️", color: "#e8833a" },
  games: { label: "Games", emoji: "🎮", color: "#8a63d2" },
  messaging: { label: "Messaging", emoji: "💬", color: "#2f9e6e" },
  music: { label: "Music", emoji: "🎧", color: "#3a8fd8" },
  browsing: { label: "Browsing", emoji: "🌐", color: "#5b7083" },
  work: { label: "Work & study", emoji: "📚", color: "#c2a23a" },
  other: { label: "Other", emoji: "📱", color: "#a3a8a0" },
};

export type ScreenDay = {
  /** The phone's own date, YYYY-MM-DD. */
  day: string;
  /** Minutes on the phone that day. */
  total: number;
  cats: { k: string; m: number }[] | null;
  apps: { n: string; c: string; m: number }[] | null;
  pickups: number | null;
  /** Longest stretch without putting the phone down, in minutes. */
  longest: number | null;
  /** Minutes between 11 pm and 5 am. */
  late: number | null;
  /** iPhone totals come in 15-minute steps. */
  approx: boolean;
  updatedAt?: string;
  platform?: string;
};

/** The same scale for everyone in the family: under 2 h green, 2–4 h amber, 4 h and over red. */
export const ZONES = { green: "#2f9e6e", amber: "#e3a21a", red: "#d64545" } as const;
export function zone(minutes: number): keyof typeof ZONES {
  return minutes < 120 ? "green" : minutes < 240 ? "amber" : "red";
}
/** How far round the ring goes: full at 6 hours. */
export const ringFill = (minutes: number) => Math.max(0.04, Math.min(1, minutes / 360));

/** 3h 20m · 45m · 0m. With `approx`, "about 3h 15m". */
export function hm(minutes: number, approx = false) {
  const h = Math.floor(minutes / 60), m = Math.round(minutes % 60);
  const s = h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
  return approx ? `about ${s}` : s;
}

/** The phone's own date, YYYY-MM-DD. */
export function localDay(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export const catInfo = (k: string) => CAT_INFO[(CATS as readonly string[]).includes(k) ? (k as Cat) : "other"];
