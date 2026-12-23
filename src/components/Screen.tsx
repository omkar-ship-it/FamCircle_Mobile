/**
 * Screen time in the app: the ring around someone's face, the card on their
 * profile (tap a day to see it; ‹ for the week before; turning it on for
 * yourself), the snapshot posted in Space, and the sheet to share one.
 * Mirrors components/Screen.tsx on the website.
 */
import { useCallback, useEffect, useState } from "react";
import { AppState, Platform, Switch, View } from "react-native";
import Animated, { Easing, FadeIn, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import Svg, { Circle, Path } from "react-native-svg";
import { BookOpen, Calculator, Camera, ChevronLeft, ChevronRight, Clock, Contact, Folder, Gamepad2, Globe, Heart, Image as ImageIcon, LayoutGrid, MessageCircle, Music, Phone, Play, Settings, Share2, Smartphone, Users } from "lucide-react-native";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { ReportView, RingReport } from "../../modules/screen-time/src";
import { API, ago, api, first, upload, type Member, type Post } from "../lib/api";
import { enableScreen, rechooseApps, screenStatus, screenSupported, startScreenSyncTask, syncScreen, type ScreenStatus } from "../lib/screen";
import { appLook, fixDay, hm, isDark, localDay, ringFill, ZONES, zone, type ScreenDay } from "../lib/screenKinds";
import { C, num } from "../lib/theme";
import { Button, Field, Press, Sheet, T, useToast } from "./ui";

type Latest = { day: string; total: number; approx: boolean } | null | undefined;
type Data = { shared: boolean; share?: boolean; days: ScreenDay[] };
export type Snapshot = {
  range: "today" | "yesterday" | "week"; day: string; total: number; avg: number | null; usual: number | null;
  cats: { k: string; m: number }[] | null; apps: { n: string; c: string; m: number; p?: string }[] | null; updatedAt?: string;
  bars: { day: string; m: number }[]; pickups: number | null; longest: number | null; approx: boolean;
};

type IconT = typeof Users;
const ICONS: Record<string, IconT> = { Users, Play, Gamepad2, MessageCircle, Music, Globe, BookOpen, LayoutGrid, Phone, Contact, Camera, Image: ImageIcon, Settings, Clock, Calculator, Folder, Heart };
const EASE = Easing.bezier(0.22, 1, 0.36, 1);
const ACircle = Animated.createAnimatedComponent(Circle);

/** Today's numbers, or nothing if the latest day isn't today on this phone. */
export const today = (s: Latest) => (s && s.day === localDay() ? s : null);

/** "1h 48m" → "1h48" for the small badge under a face. */
const short = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}` : `${m}m`);

/** A ring that draws itself to `fill` (0–1). */
function Ring({ size, width, color, fill }: { size: number; width: number; color: string; fill: number }) {
  const r = (size - width) / 2, c = 2 * Math.PI * r;
  const p = useSharedValue(0);
  useEffect(() => { p.set(withTiming(fill, { duration: 900, easing: EASE })); }, [fill, p]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: c * (1 - p.value) }));
  return (
    <Svg width={size} height={size} style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}>
      <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(22,32,27,0.08)" strokeWidth={width} />
      <ACircle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeDasharray={`${c} ${c}`} animatedProps={props} />
    </Svg>
  );
}

/**
 * A coloured ring around a face. Green under 2 h, amber to 4 h, red beyond;
 * full at 6 h. `badge` adds today's time under the face.
 */
export function UsageRing({ screen, size, width = 3, gap = 2, badge = false, children }: { screen: Latest; size: number; width?: number; gap?: number; badge?: boolean; children: React.ReactNode }) {
  const t = today(screen);
  if (!t) return <>{children}</>;
  const outer = size + 2 * (width + gap);
  const color = ZONES[zone(t.total)];
  return (
    <View style={{ width: outer, height: outer, alignItems: "center", justifyContent: "center" }} accessibilityLabel={`Screen time today ${hm(t.total, t.approx)}`}>
      <Ring size={outer} width={width} color={color} fill={ringFill(t.total)} />
      {children}
      {badge ? (
        <View style={{ position: "absolute", bottom: -6, alignSelf: "center", borderRadius: 999, backgroundColor: "#fff", paddingHorizontal: 5, paddingVertical: 1, shadowColor: "#000", shadowOpacity: 0.14, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 2 }}>
          <T style={[{ fontSize: 10, fontWeight: "700", color, lineHeight: 13 }, num]}>{short(t.total)}{t.approx ? "+" : ""}</T>
        </View>
      ) : null}
    </View>
  );
}

/**
 * Your own face on your iPhone profile: Apple draws the ring and today's exact
 * time (the same numbers as your card below), the face sits inside it.
 * Only where `hasExactRing`; elsewhere callers use the usual ring.
 */
export const hasExactRing = (screen: Latest) => Boolean(RingReport && today(screen)?.approx);
export function ExactRing({ children }: { children: React.ReactNode }) {
  const Ring = RingReport;
  if (!Ring) return null;
  return (
    <View style={{ width: 200, height: 136, alignItems: "center" }}>
      <Ring mode="ring" pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, width: 200, height: 136 }} />
      <View style={{ marginTop: 9 }}>{children}</View>
    </View>
  );
}

/** An app's own mark (Chrome, WhatsApp…), a system icon (Phone, Camera…), or a coloured initial. */
export function AppIcon({ name, cat, pkg, size = 30 }: { name: string; cat: string; pkg?: string; size?: number }) {
  // The real icon, as sent by an Android phone, when we have it.
  const [real, setReal] = useState(Boolean(pkg));
  if (pkg && real) return <Image source={{ uri: `${API}/api/app-icons/${pkg}` }} onError={() => setReal(false)} style={{ width: size, height: size, borderRadius: size * 0.22 }} contentFit="contain" cachePolicy="disk" />;
  const look = appLook(name, cat);
  const dark = isDark(look.color);
  const fg = dark ? C.ink : look.color;
  const Icon = look.icon ? ICONS[look.icon] : null;
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.3, alignItems: "center", justifyContent: "center", backgroundColor: dark ? C.sunk : `${look.color}1c` }}>
      {look.brand ? (
        <Svg viewBox="0 0 24 24" width={size * 0.56} height={size * 0.56}><Path d={look.brand.p} fill={fg} /></Svg>
      ) : Icon ? (
        <Icon size={size * 0.56} color={fg} strokeWidth={2.2} />
      ) : (
        <T style={{ fontSize: 13, fontWeight: "700", color: fg }}>{look.letter}</T>
      )}
    </View>
  );
}

const usualOf = (days: ScreenDay[], day: string) => {
  const before = days.filter((d) => d.day < day).slice(0, 7);
  return before.length >= 3 ? Math.round(before.reduce((s, d) => s + d.total, 0) / before.length) : null;
};

function Diff({ total, usual }: { total: number; usual: number | null }) {
  if (usual == null || Math.abs(total - usual) < 10) return null;
  const up = total > usual;
  return (
    <View style={{ borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: up ? "#fff1e8" : C.brandSoft }}>
      <T style={{ fontSize: 12.5, fontWeight: "600", color: up ? "#c2410c" : C.brand }}>{up ? "↑" : "↓"} {hm(Math.abs(total - usual))} vs usual</T>
    </View>
  );
}

const dayName = (d: string) => {
  if (d === localDay()) return "Today";
  const y = new Date(); y.setDate(y.getDate() - 1);
  if (d === localDay(y)) return "Yesterday";
  return new Date(d + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
};

/** A bar that grows to its height. */
function Bar({ h, color, dim, delay }: { h: number; color: string; dim: boolean; delay: number }) {
  const v = useSharedValue(3);
  useEffect(() => { v.set(withDelay(delay, withTiming(h, { duration: 550, easing: EASE }))); }, [h, delay, v]);
  const style = useAnimatedStyle(() => ({ height: v.value }));
  return <Animated.View style={[{ width: "100%", borderRadius: 7, backgroundColor: color, opacity: dim ? 0.42 : 1 }, style]} />;
}

/** A strip that grows to `pct` of its row. */
function Grow({ pct, color, delay = 0, h = 6 }: { pct: number; color: string; delay?: number; h?: number }) {
  const v = useSharedValue(0);
  useEffect(() => { v.set(withDelay(delay, withTiming(pct, { duration: 600, easing: EASE }))); }, [pct, delay, v]);
  const style = useAnimatedStyle(() => ({ width: `${v.value}%` }));
  return <Animated.View style={[{ height: h, borderRadius: h / 2, backgroundColor: color }, style]} />;
}

/** Seven bars; tap one to see that day. A dashed line marks the usual day. */
function Bars({ bars, usual, selected, onPick }: { bars: { day: string; m: number }[]; usual: number | null; selected?: string; onPick?: (day: string) => void }) {
  const max = Math.max(60, usual ?? 0, ...bars.map((b) => b.m));
  const H = 64;
  return (
    <View style={{ marginTop: 8, height: 88, flexDirection: "row", alignItems: "flex-end", gap: 6 }}>
      {usual != null ? <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 22 + (usual / max) * H, borderTopWidth: 1, borderStyle: "dashed", borderColor: "rgba(154,161,156,0.6)" }} /> : null}
      {bars.map((b, i) => {
        const on = selected ? b.day === selected : i === bars.length - 1;
        return (
          <Press key={b.day} disabled={!onPick || !b.m} onPress={() => onPick?.(b.day)} accessibilityLabel={`${dayName(b.day)}: ${hm(b.m)}`} scale={0.94} style={{ flex: 1, alignItems: "center", gap: 6 }}>
            <Bar h={b.m ? Math.max(4, (b.m / max) * H) : 3} color={b.m ? ZONES[zone(b.m)] : "rgba(22,32,27,0.08)"} dim={!on && b.m > 0} delay={i * 30} />
            <T style={{ fontSize: 10.5, color: on ? C.ink : C.faint, fontWeight: on ? "700" : "400" }}>{"SMTWTFS"[new Date(b.day + "T00:00:00").getDay()]}</T>
          </Press>
        );
      })}
    </View>
  );
}

/** An app's strip in its own colour (near-black brands in the brand green). */
const barColor = (n: string, c: string) => { const col = appLook(n, c).color; return isDark(col) ? C.brand : col; };

function Apps({ apps }: { apps: { n: string; c: string; m: number; p?: string }[] }) {
  const max = apps[0]?.m || 1;
  return (
    <View style={{ marginTop: 16, gap: 10 }}>
      {apps.slice(0, 5).map((a, i) => (
        <View key={a.n} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <AppIcon name={a.n} cat={a.c} pkg={a.p} />
          <T numberOfLines={1} style={{ width: 100, fontSize: 14, fontWeight: "500" }}>{a.n}</T>
          <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: C.sunk, overflow: "hidden" }}><Grow pct={(a.m / max) * 100} color={barColor(a.n, a.c)} delay={i * 40} /></View>
          <T style={[{ width: 54, textAlign: "right", fontSize: 13, fontWeight: "500", color: C.soft }, num]}>{hm(a.m)}</T>
        </View>
      ))}
    </View>
  );
}

const card = { marginTop: 22, alignSelf: "stretch" as const, borderRadius: 22, backgroundColor: "#fff", padding: 16 };

/** Turning screen time on for yourself: what it reads and who sees it, then the phone's own permission. */
function Setup({ status, onDone }: { status: ScreenStatus; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const ios = Platform.OS === "ios";
  const go = async () => {
    setBusy(true);
    try { await enableScreen(); } finally { setBusy(false); onDone(); }
  };
  return (
    <View style={card}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: C.brandSoft, alignItems: "center", justifyContent: "center" }}><Smartphone size={19} color={C.brand} /></View>
        <T style={{ flex: 1, fontSize: 16, fontWeight: "600" }}>Share your screen time</T>
      </View>
      <T style={{ marginTop: 10, fontSize: 14, lineHeight: 20, color: C.soft }}>
        {ios
          ? "FamCircle uses Apple's Screen Time to count about how long you're on your iPhone each day. Only you see it until you choose to show it to your family. App names stay on this iPhone."
          : "FamCircle reads how long you use each app on this phone. Only you see it until you choose to show it to your family: a ring around your face, your top apps and categories. It never sees what you do inside apps."}
      </T>
      {status === "denied" ? <T style={{ marginTop: 8, fontSize: 13, color: C.sos }}>Screen Time access is off. Turn it on in Settings → Screen Time, then try again.</T> : null}
      {status === "needsApps" ? (
        <View style={{ marginTop: 10, borderRadius: 12, backgroundColor: "#fff4e5", padding: 10 }}>
          <T style={{ fontSize: 13.5, lineHeight: 19, color: "#8a4b0f" }}>No apps were chosen, so nothing can be counted. In Apple&apos;s list, tap <T style={{ fontSize: 13.5, fontWeight: "700", color: "#8a4b0f" }}>All Apps & Categories</T> at the top, then <T style={{ fontSize: 13.5, fontWeight: "700", color: "#8a4b0f" }}>Done</T>.</T>
        </View>
      ) : null}
      <Button title={ios ? (status === "needsApps" ? "Choose apps to count" : "Turn on screen time") : "Open Usage access"} busy={busy} onPress={go} style={{ marginTop: 14 }} />
      {!ios ? <T style={{ marginTop: 8, fontSize: 12.5, color: C.faint, textAlign: "center" }}>Find FamCircle in the list, switch it on, then come back.</T> : null}
    </View>
  );
}

/** Opened profiles show at once; the numbers refresh behind them. */
const cache = new Map<string, Data>();
const key = (user: string, circle: string) => `${user}:${circle}`;

/** Load everyone's screen time in this circle in one go, so tapping a person shows their card at once. */
export async function prefetchScreen(circleId: string) {
  const r = await api<{ people: Record<string, Data> }>(`/api/screen-time?circle=${circleId}&all=1`).catch(() => null);
  if (!r) return;
  for (const [id, d] of Object.entries(r.people)) cache.set(key(id, circleId), d);
}

/** The screen-time card on someone's profile. Tap a bar for that day; ‹ for the week before. */
export function ScreenCard({ m, mine, circleId, circleName }: { m: Member; mine: boolean; circleId: string; circleName: string }) {
  const [data, setData] = useState<Data | null>(() => cache.get(key(m.id, circleId)) ?? null);
  const [status, setStatus] = useState<ScreenStatus | null>(mine ? null : "on");
  const [sharing, setSharing] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [weekBack, setWeekBack] = useState(0);
  const load = useCallback(async () => {
    const get = async () => {
      const d = await api<Data>(`/api/screen-time?user=${m.id}&circle=${circleId}`).catch(() => null);
      if (d) cache.set(key(m.id, circleId), d);
      setData((x) => d ?? x ?? { shared: false, days: [] });
    };
    if (!mine) return get();
    // Your own card: show what we have now; send your latest in the background, then refresh.
    const [s] = await Promise.all([screenStatus(), get()]);
    setStatus(s);
    if (s === "on") {
      startScreenSyncTask();
      syncScreen(true).then((sent) => { if (sent) get(); });
    }
  }, [m.id, mine, circleId]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);
  // Back from Settings → Usage access: check again.
  useEffect(() => {
    if (!mine) return;
    const sub = AppState.addEventListener("change", (s) => { if (s === "active") load(); });
    return () => sub.remove();
  }, [mine, load]);

  if (!data || !status) return <View style={[card, { height: 150, backgroundColor: "rgba(255,255,255,0.6)" }]} />;
  if (mine && screenSupported && status !== "on" && status !== "unsupported") return <Setup status={status} onDone={load} />;
  // Your own iPhone: Apple's exact report, and what your family sees underneath.
  if (mine && Platform.OS === "ios" && status === "on" && ReportView) return <IosOwnCard data={data} setData={(d) => { setData(d); cache.set(key(m.id, circleId), d); }} circleId={circleId} circleName={circleName} onApps={async () => { await rechooseApps(); setTimeout(load, 1500); }} />;
  if (!data.shared || !data.days.length) {
    return (
      <View style={[card, { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "transparent", borderWidth: 1, borderStyle: "dashed", borderColor: C.line }]}>
        <Smartphone size={22} color={C.faint} />
        <T style={{ flex: 1, fontSize: 14, lineHeight: 19, color: C.soft }}>
          {mine ? (screenSupported ? (Platform.OS === "ios" ? "Counting… your first number shows after a minute or two of phone use." : "Screen time is on. Your first numbers show up here in a few minutes.") : "Update FamCircle to share your screen time.") : data.shared ? `Waiting for ${first(m.name)}'s phone to send its first numbers.` : `${first(m.name)} hasn't shared screen time yet.`}
        </T>
      </View>
    );
  }
  const days = data.days.map(fixDay);
  const by = new Map(days.map((d) => [d.day, d]));
  const end = new Date(); end.setDate(end.getDate() - 7 * weekBack);
  const week = Array.from({ length: 7 }, (_, i) => { const d = new Date(end); d.setDate(d.getDate() - 6 + i); const k = localDay(d); return { day: k, m: by.get(k)?.total ?? 0 }; });
  const fallback = [...week].reverse().find((b) => b.m > 0)?.day;
  const sel = picked && week.some((b) => b.day === picked && b.m > 0) ? picked : fallback;
  const shown = sel ? by.get(sel)! : null;
  const usual = shown ? usualOf(days, shown.day) : null;
  const facts = shown ? [shown.longest ? `Longest stretch ${hm(shown.longest)}` : null, shown.pickups ? `${shown.pickups} pickups` : null, shown.late ? `${hm(shown.late)} after 11 pm` : null].filter(Boolean) : [];
  const older = days.some((d) => d.day < week[0].day);
  const weekTotal = week.reduce((s, b) => s + b.m, 0), weekDays = week.filter((b) => b.m > 0).length;
  const setShare = async (share: boolean) => {
    const next = { ...data, share };
    setData(next); cache.set(key(m.id, circleId), next);
    await api(`/api/circles/${circleId}/me`, { method: "PATCH", body: { screenShare: share } }).catch(() => setData(data));
  };
  return (
    <View style={card}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <T style={{ fontSize: 15, fontWeight: "600" }}>Screen time</T>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <Press accessibilityLabel="Week before" disabled={!older} onPress={() => { setWeekBack(weekBack + 1); setPicked(null); }} style={{ width: 30, height: 30, alignItems: "center", justifyContent: "center", opacity: older ? 1 : 0.25 }}><ChevronLeft size={18} color={C.soft} /></Press>
          <T style={{ minWidth: 66, textAlign: "center", fontSize: 12.5, fontWeight: "500", color: C.faint }}>{weekBack ? "Last week" : "This week"}</T>
          <Press accessibilityLabel="Week after" disabled={!weekBack} onPress={() => { setWeekBack(weekBack - 1); setPicked(null); }} style={{ width: 30, height: 30, alignItems: "center", justifyContent: "center", opacity: weekBack ? 1 : 0.25 }}><ChevronRight size={18} color={C.soft} /></Press>
        </View>
      </View>
      <Animated.View key={shown?.day ?? "none"} entering={FadeIn.duration(180)}>
        {shown ? (
          <>
            <T style={{ marginTop: 2, fontSize: 12.5, fontWeight: "500", color: C.faint }}>{dayName(shown.day)}{shown.approx ? " · iPhone, at least" : ""}{shown.day === localDay() && shown.updatedAt ? ` · updated ${ago(shown.updatedAt)}` : ""}</T>
            <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
              <T style={[{ fontSize: 28, fontWeight: "700", letterSpacing: -0.5, color: ZONES[zone(shown.total)] }, num]}>{hm(shown.total, shown.approx)}</T>
              <Diff total={shown.total} usual={usual} />
            </View>
          </>
        ) : <T style={{ marginTop: 8, fontSize: 14, color: C.soft }}>Nothing recorded this week.</T>}
      </Animated.View>
      <Bars bars={week} usual={usual} selected={sel} onPick={setPicked} />
      {weekDays > 1 ? <T style={{ marginTop: 2, textAlign: "center", fontSize: 11.5, color: C.faint }}>{hm(Math.round(weekTotal / weekDays))} a day on average · tap a day</T> : null}
      {shown ? (
        <Animated.View key={`d-${shown.day}`} entering={FadeIn.duration(200)}>
                    {shown.apps ? <Apps apps={shown.apps} /> : shown.approx ? <T style={{ marginTop: 12, fontSize: 12.5, color: C.faint }}>App details stay on {mine ? "your" : `${first(m.name)}'s`} iPhone. Apple doesn&apos;t let apps share them.</T> : null}
          {facts.length ? <T style={{ marginTop: 14, paddingTop: 10, borderTopWidth: 1, borderColor: C.line, fontSize: 12.5, color: C.soft }}>{facts.join(" · ")}</T> : null}
        </Animated.View>
      ) : null}
      {mine ? (
        <>
          <View style={{ marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderColor: C.line, flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={{ flex: 1 }}>
              <T style={{ fontSize: 14, fontWeight: "500" }}>Show to {circleName}</T>
              <T style={{ fontSize: 12.5, color: C.faint }}>{data.share ? `Everyone in ${circleName} sees your ring and this card` : `Hidden from ${circleName}. Your other circles have their own switch.`}</T>
            </View>
            <Switch value={data.share === true} onValueChange={setShare} trackColor={{ true: C.brand, false: C.line }} thumbColor="#fff" />
          </View>
          <Press onPress={() => setSharing(true)} style={{ marginTop: 12, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 14, backgroundColor: C.brandSoft, paddingVertical: 11 }}>
            <Share2 size={16} color={C.brandInk} />
            <T style={{ fontSize: 14.5, fontWeight: "600", color: C.brandInk }}>Share to Space</T>
          </Press>
          {Platform.OS === "ios" ? <Press onPress={async () => { await rechooseApps(); load(); }} style={{ marginTop: 8, alignItems: "center", paddingVertical: 6 }}><T style={{ fontSize: 13, color: C.soft }}>Change which apps count</T></Press> : null}
          <ShareScreenSheet open={sharing} onClose={() => setSharing(false)} circleId={circleId} days={days} />
        </>
      ) : null}
    </View>
  );
}

/**
 * Your own iPhone: Apple's exact report (today and past days, per app, with
 * real icons), then what your family sees: the approximate total.
 */
function IosOwnCard({ data, setData, circleId, circleName, onApps }: { data: Data; setData: (d: Data) => void; circleId: string; circleName: string; onApps: () => void }) {
  const Report = ReportView!;
  const [weekBack, setWeekBack] = useState(0);
  const [sharing, setSharing] = useState(false);
  const [shot, setShot] = useState(false);
  const t = data.days.find((d) => d.day === localDay());
  const setShare = async (share: boolean) => {
    setData({ ...data, share });
    await api(`/api/circles/${circleId}/me`, { method: "PATCH", body: { screenShare: share } }).catch(() => setData(data));
  };
  return (
    <View style={card}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <T style={{ fontSize: 15, fontWeight: "600" }}>Screen time</T>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <Press accessibilityLabel="Week before" disabled={weekBack >= 3} onPress={() => setWeekBack(weekBack + 1)} style={{ width: 30, height: 30, alignItems: "center", justifyContent: "center", opacity: weekBack >= 3 ? 0.25 : 1 }}><ChevronLeft size={18} color={C.soft} /></Press>
          <T style={{ minWidth: 76, textAlign: "center", fontSize: 12.5, fontWeight: "500", color: C.faint }}>{weekBack === 0 ? "This week" : weekBack === 1 ? "Last week" : `${weekBack} weeks ago`}</T>
          <Press accessibilityLabel="Week after" disabled={!weekBack} onPress={() => setWeekBack(weekBack - 1)} style={{ width: 30, height: 30, alignItems: "center", justifyContent: "center", opacity: weekBack ? 1 : 0.25 }}><ChevronRight size={18} color={C.soft} /></Press>
        </View>
      </View>
      {data.share && !t ? (
        <Press onPress={onApps} style={{ marginTop: 10, borderRadius: 14, backgroundColor: "#fff4e5", padding: 12, gap: 4 }}>
          <T style={{ fontSize: 13.5, fontWeight: "600", color: "#8a4b0f" }}>Your family can&apos;t see your total yet</T>
          <T style={{ fontSize: 13, lineHeight: 18, color: "#8a4b0f" }}>Tap here and choose <T style={{ fontSize: 13, fontWeight: "700", color: "#8a4b0f" }}>All Apps & Categories</T> in Apple&apos;s list, then Done.</T>
        </Press>
      ) : null}
      <View style={{ marginTop: 10, borderRadius: 14, backgroundColor: C.sunk, paddingHorizontal: 12, paddingVertical: 9 }}>
        <T style={{ fontSize: 12.5, lineHeight: 17, color: C.soft }}>
          {data.share
            ? t ? <>Your family sees about <T style={[{ fontSize: 12.5, fontWeight: "600", color: C.ink }, num]}>{hm(t.total)}</T> today{t.updatedAt ? ` (updated ${ago(t.updatedAt)})` : ""}. App names stay on this iPhone.</> : "Your family sees your total once you've used your phone for a minute or two."
            : `Hidden from ${circleName}. Turn it on to show them your total.`}
        </T>
      </View>
      <View style={{ marginTop: 8, flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ flex: 1 }}>
          <T style={{ fontSize: 14, fontWeight: "500" }}>Show to {circleName}</T>
          <T style={{ fontSize: 12.5, color: C.faint }}>{data.share ? `Everyone in ${circleName} sees your ring and total` : `Hidden from ${circleName}. Your other circles have their own switch.`}</T>
        </View>
        <Switch value={data.share === true} onValueChange={setShare} trackColor={{ true: C.brand, false: C.line }} thumbColor="#fff" />
      </View>
      {/* Apple's report catches every touch on it (it can't scroll the page), so it sits below the switch. */}
      <Report weekBack={weekBack} style={{ marginTop: 12, height: 410 }} />
      <View style={{ marginTop: 12, flexDirection: "row", gap: 8 }}>
        <Press onPress={() => setShot(true)} style={{ flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, borderRadius: 14, backgroundColor: C.brandSoft, paddingVertical: 11 }}>
          <Camera size={16} color={C.brandInk} />
          <T style={{ fontSize: 14, fontWeight: "600", color: C.brandInk }}>Share a screenshot</T>
        </Press>
        <Press onPress={() => setSharing(true)} disabled={!data.days.length} style={{ flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, borderRadius: 14, backgroundColor: C.sunk, paddingVertical: 11, opacity: data.days.length ? 1 : 0.5 }}>
          <Share2 size={16} color={C.ink} />
          <T style={{ fontSize: 14, fontWeight: "600" }}>Share total</T>
        </Press>
      </View>
      <Press onPress={onApps} style={{ marginTop: 8, alignItems: "center", paddingVertical: 6 }}><T style={{ fontSize: 13, color: C.soft }}>Change which apps count</T></Press>
      <ShareScreenSheet open={sharing} onClose={() => setSharing(false)} circleId={circleId} days={data.days} />
      <ShareShotSheet open={shot} onClose={() => setShot(false)} circleId={circleId} />
    </View>
  );
}

/** Post a screenshot of your exact report to Space: you take it, we pick it up. */
function ShareShotSheet({ open, onClose, circleId }: { open: boolean; onClose: () => void; circleId: string }) {
  const [uri, setUri] = useState<string | null>(null);
  const [text, setText] = useState("My screen time today");
  const [busy, setBusy] = useState(false);
  const say = useToast();
  const pick = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85, exif: false });
    if (!r.canceled && r.assets[0]) setUri(r.assets[0].uri);
  };
  const post = async () => {
    if (!uri) return;
    setBusy(true);
    try {
      const url = await upload(uri, "photo", 1600);
      await api(`/api/circles/${circleId}/posts`, { body: { kind: "moment", text: text.trim(), photoUrl: url } });
      say("Shared to Space");
      setUri(null); onClose();
    } catch (e) { say((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Sheet open={open} onClose={() => { setUri(null); onClose(); }} title="Share a screenshot" footer={<Button title={busy ? "Posting…" : uri ? "Post to Space" : "Choose the screenshot"} busy={busy} onPress={uri ? post : pick} />}>
      {uri ? (
        <>
          <Image source={{ uri }} style={{ width: "100%", height: 360, borderRadius: 16, backgroundColor: C.sunk }} contentFit="contain" />
          <Press onPress={pick} style={{ marginTop: 8, alignItems: "center", paddingVertical: 6 }}><T style={{ fontSize: 13, color: C.soft }}>Choose a different one</T></Press>
          <Field value={text} onChangeText={setText} maxLength={300} placeholder="Add a note (optional)" style={{ marginTop: 8 }} />
        </>
      ) : (
        <View style={{ gap: 10 }}>
          <T style={{ fontSize: 15, lineHeight: 21, color: C.soft }}>Your exact numbers stay on your iPhone. To share them with your family:</T>
          <T style={{ fontSize: 15, lineHeight: 21 }}>1. Close this, and take a screenshot of your screen-time card (side button + volume up).</T>
          <T style={{ fontSize: 15, lineHeight: 21 }}>2. Come back here and tap <T style={{ fontSize: 15, fontWeight: "600" }}>Choose the screenshot</T>.</T>
        </View>
      )}
    </Sheet>
  );
}

/** What the post will look like, worked out the same way the server does. */
function preview(days: ScreenDay[], range: Snapshot["range"]): Snapshot | null {
  const prev = (d: string, n: number) => { const x = new Date(d + "T00:00:00"); x.setDate(x.getDate() - n); return localDay(x); };
  const target = range === "yesterday" ? prev(localDay(), 1) : localDay();
  const week = Array.from({ length: 7 }, (_, i) => prev(target, 6 - i));
  const by = new Map(days.map((d) => [d.day, d]));
  const bars = week.map((day) => ({ day, m: by.get(day)?.total ?? 0 }));
  if (range === "week") {
    const inWeek = week.map((d) => by.get(d)).filter((d): d is ScreenDay => Boolean(d));
    if (!inWeek.length) return null;
    const total = inWeek.reduce((s, d) => s + d.total, 0);
    return { range, day: target, total, avg: Math.round(total / inWeek.length), usual: null, cats: null, apps: null, bars, pickups: null, longest: null, approx: inWeek.some((d) => d.approx) };
  }
  const d = by.get(target);
  return d ? { range, day: target, total: d.total, avg: null, usual: usualOf(days, target), cats: d.cats, apps: d.apps?.slice(0, 5) ?? null, bars, pickups: d.pickups, longest: d.longest, approx: d.approx } : null;
}

/** Freezes a snapshot (today, yesterday or the week) into a Space post. */
export function ShareScreenSheet({ open, onClose, circleId, days }: { open: boolean; onClose: () => void; circleId: string; days: ScreenDay[] }) {
  const [range, setRange] = useState<Snapshot["range"]>("today");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const snap = preview(days, range);
  const post = async () => {
    setBusy(true); setErr(null);
    try {
      await syncScreen(true);
      await api(`/api/circles/${circleId}/posts`, { body: { kind: "screen", range, today: localDay(), text } });
      setText(""); onClose();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Sheet open={open} onClose={onClose} title="Share your screen time" footer={<Button title={busy ? "Posting…" : "Post to Space"} disabled={!snap || busy} onPress={post} />}>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {(["today", "yesterday", "week"] as const).map((r) => (
          <Press key={r} onPress={() => setRange(r)} style={{ flex: 1, borderRadius: 999, paddingVertical: 9, alignItems: "center", backgroundColor: range === r ? C.brand : C.sunk }}>
            <T style={{ fontSize: 14, fontWeight: "600", color: range === r ? "#fff" : C.ink }}>{r === "today" ? "Today so far" : r === "yesterday" ? "Yesterday" : "This week"}</T>
          </Press>
        ))}
      </View>
      {snap ? <SnapshotCard s={snap} /> : <T style={{ marginTop: 14, borderRadius: 18, backgroundColor: "#fff", padding: 16, fontSize: 14, color: C.soft }}>Nothing for {range === "week" ? "this week" : range} yet.</T>}
      <Field value={text} onChangeText={setText} maxLength={300} placeholder="Add a note (optional)" style={{ marginTop: 14 }} />
      {err ? <T style={{ marginTop: 8, fontSize: 13.5, color: C.sos }}>{err}</T> : null}
    </Sheet>
  );
}

/** The snapshot itself, in a post or a preview. */
export function SnapshotCard({ s: raw }: { s: Snapshot }) {
  const s = fixDay(raw);
  const shown = s.range === "week" ? s.avg ?? s.total : s.total;
  return (
    <View style={{ marginTop: 12, borderRadius: 18, backgroundColor: C.sunk, padding: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ width: 40, height: 40 }}><Ring size={40} width={4.5} color={ZONES[zone(shown)]} fill={ringFill(shown)} /></View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <T style={[{ fontSize: 21, fontWeight: "700", letterSpacing: -0.4 }, num]}>{hm(s.total, s.approx)}</T>
          <T style={{ fontSize: 12.5, color: C.soft }}>{s.range === "week" ? `this week · ${hm(s.avg ?? 0)} a day` : s.range === "yesterday" ? "yesterday" : "today so far"}</T>
        </View>
        {s.usual != null && s.range !== "week" ? <Diff total={s.total} usual={s.usual} /> : null}
      </View>
            <Bars bars={s.bars} usual={null} />
      {s.apps ? <Apps apps={s.apps} /> : s.approx ? <T style={{ marginTop: 10, fontSize: 12.5, color: C.faint }}>App details stay on the iPhone.</T> : null}
      {s.longest || s.pickups ? <T style={{ marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderColor: "rgba(22,32,27,0.08)", fontSize: 12.5, color: C.soft }}>{[s.longest ? `Longest stretch ${hm(s.longest)}` : null, s.pickups ? `${s.pickups} pickups` : null].filter(Boolean).join(" · ")}</T> : null}
    </View>
  );
}

export const screenSnap = (p: Post) => (p.kind === "screen" && p.data ? (p.data as Snapshot) : null);
