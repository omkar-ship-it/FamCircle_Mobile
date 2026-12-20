/**
 * Screen time words, colours and maths shared by the server, the website and
 * the app. Same file in the app (src/lib/screenKinds.ts).
 */

import { BRANDS, type BrandIcon } from "./appIcons";

export const CATS = ["social", "video", "games", "messaging", "music", "browsing", "work", "other"] as const;
export type Cat = (typeof CATS)[number];

/** `icon` names a Lucide icon (lucide-react on the web, lucide-react-native in the app). */
export const CAT_INFO: Record<Cat, { label: string; emoji: string; color: string; icon: string }> = {
  social: { label: "Social", emoji: "📷", color: "#ff4f7b", icon: "Users" },
  video: { label: "Video", emoji: "▶️", color: "#ff8a2b", icon: "Play" },
  games: { label: "Games", emoji: "🎮", color: "#8b5cf6", icon: "Gamepad2" },
  messaging: { label: "Chat & calls", emoji: "💬", color: "#12b886", icon: "MessageCircle" },
  music: { label: "Music", emoji: "🎧", color: "#3b82f6", icon: "Music" },
  browsing: { label: "Browsing", emoji: "🌐", color: "#0ea5e9", icon: "Globe" },
  work: { label: "Work & study", emoji: "📚", color: "#f5a524", icon: "BookOpen" },
  other: { label: "Other", emoji: "📱", color: "#94a3b8", icon: "LayoutGrid" },
};

export type ScreenDay = {
  /** The phone's own date, YYYY-MM-DD. */
  day: string;
  /** Minutes on the phone that day. */
  total: number;
  cats: { k: string; m: number }[] | null;
  apps: { n: string; c: string; m: number; p?: string }[] | null;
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

/** 3h 20m · 45m · 0m. With `approx` (iPhone: the last milestone Apple reported, so a floor), "3h 15m+". */
export function hm(minutes: number, approx = false) {
  const h = Math.floor(minutes / 60), m = Math.round(minutes % 60);
  const s = h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
  return approx ? `${s}+` : s;
}

/** The phone's own date, YYYY-MM-DD. */
export function localDay(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** An Android package name, e.g. com.linkedin.android. */
export const PKG = /^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z0-9_]+)+$/;

export const catInfo = (k: string) => CAT_INFO[(CATS as readonly string[]).includes(k) ? (k as Cat) : "other"];

/** Phone apps that aren't brands: a Lucide icon and the category they really belong in. */
const SYSTEM: Record<string, { icon: string; c: Cat; color: string }> = {
  phone: { icon: "Phone", c: "messaging", color: "#12b886" },
  dialer: { icon: "Phone", c: "messaging", color: "#12b886" },
  contacts: { icon: "Contact", c: "messaging", color: "#12b886" },
  camera: { icon: "Camera", c: "other", color: "#64748b" },
  gallery: { icon: "Image", c: "other", color: "#ec4899" },
  settings: { icon: "Settings", c: "other", color: "#64748b" },
  clock: { icon: "Clock", c: "other", color: "#64748b" },
  calculator: { icon: "Calculator", c: "other", color: "#64748b" },
  files: { icon: "Folder", c: "other", color: "#f59e0b" },
  "files by google": { icon: "Folder", c: "other", color: "#3b82f6" },
  "my files": { icon: "Folder", c: "other", color: "#f59e0b" },
  famcircle: { icon: "Heart", c: "social", color: "#1d5a45" },
};

/** Near-black brand colours (X, Threads, Notion) are drawn in ink on a grey tile instead. */
export function isDark(hex: string) {
  const n = parseInt(hex.replace("#", ""), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 40;
}

export type AppLook = { cat: string; color: string; brand: BrandIcon | null; icon: string | null; letter: string };
/** How to draw an app: its brand mark, a system icon, or a coloured initial, and its real category. */
export function appLook(name: string, cat: string): AppLook {
  const k = name.trim().toLowerCase();
  const brand = BRANDS.find((b) => b.n.includes(k)) ?? null;
  if (brand) return { cat: brand.c, color: brand.hex, brand, icon: null, letter: "" };
  const sys = SYSTEM[k];
  if (sys) return { cat: sys.c, color: sys.color, brand: null, icon: sys.icon, letter: "" };
  return { cat, color: catInfo(cat).color, brand: null, icon: null, letter: Array.from(name.trim())[0]?.toUpperCase() ?? "?" };
}

/** A day with apps moved to their real category (the phone files "Phone" under work, say). */
export function fixDay<T extends Pick<ScreenDay, "cats" | "apps">>(d: T): T {
  if (!d.apps?.length) return d;
  const cats = new Map((d.cats ?? []).map((c) => [c.k, c.m]));
  const apps = d.apps.map((a) => {
    const look = appLook(a.n, a.c);
    if (look.cat !== a.c && cats.has(a.c)) {
      cats.set(a.c, Math.max(0, (cats.get(a.c) ?? 0) - a.m));
      cats.set(look.cat, (cats.get(look.cat) ?? 0) + a.m);
    }
    return { ...a, c: look.cat };
  });
  return { ...d, apps, cats: [...cats].map(([k, m]) => ({ k, m })).filter((c) => c.m > 0).sort((a, b) => b.m - a.m) };
}
