import { Platform } from "react-native";

/** The same palette as www.famcircle.in. */
export const C = {
  bg: "#f5f3ee",
  card: "#ffffff",
  ink: "#16201b",
  soft: "#69716c",
  faint: "#9aa19c",
  line: "#e7e3da",
  sunk: "#eeebe4",
  brand: "#1d5a45",
  brandInk: "#0f3b2c",
  brandSoft: "#e2eee8",
  warm: "#f0a35e",
  warmSoft: "#fcefe2",
  sos: "#e0453f",
  sosSoft: "#fdeceb",
  love: "#e2304f",
  loveSoft: "#ffe3e8",
  link: "#2563c9",
};

/** The gift wrap of a surprise. */
export const WRAP = ["#f6b07a", "#f08f87", "#d97aa6"] as const;

export const shadow = (y = 8, blur = 24, opacity = 0.18) =>
  Platform.select({
    ios: { shadowColor: "#000", shadowOffset: { width: 0, height: y }, shadowRadius: blur / 2, shadowOpacity: opacity },
    // Elevation must be positive: a negative one draws the view underneath the map on Android.
    default: { elevation: Math.max(1, Math.round(Math.abs(y) * 0.8)) },
  });

/** Tabular figures for clocks and counts. */
export const num = { fontVariant: ["tabular-nums" as const] };

/** Figtree, the website's typeface. One face per weight: Android can't fake weights for custom fonts. */
export const F = {
  regular: "Figtree_400Regular",
  medium: "Figtree_500Medium",
  semibold: "Figtree_600SemiBold",
  bold: "Figtree_700Bold",
};
const BY_WEIGHT: Record<string, string> = { "300": F.regular, "400": F.regular, normal: F.regular, "500": F.medium, "600": F.semibold, "700": F.bold, bold: F.bold, "800": F.bold, "900": F.bold };
/** The face for a weight, and the weight reset so the system doesn't try to embolden it again. */
export const face = (weight?: string | number) => ({ fontFamily: BY_WEIGHT[String(weight ?? "400")] ?? F.regular, fontWeight: "normal" as const });
/** Text can grow with the phone's text-size setting, but only so far that layouts still hold. */
export const MAX_SCALE = 1.15;
