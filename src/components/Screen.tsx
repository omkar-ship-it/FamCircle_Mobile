/**
 * Screen time in the app: the ring around someone's face, the card on their
 * profile (with turning it on for yourself), the snapshot posted in Space,
 * and the sheet to share one. Mirrors components/Screen.tsx on the website.
 */
import { useCallback, useEffect, useState } from "react";
import { AppState, Platform, Switch, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { Share2, Smartphone } from "lucide-react-native";
import { api, first, type Member, type Post } from "../lib/api";
import { enableScreen, rechooseApps, screenStatus, screenSupported, syncScreen, type ScreenStatus } from "../lib/screen";
import { catInfo, hm, localDay, ringFill, ZONES, zone, type ScreenDay } from "../lib/screenKinds";
import { C, num } from "../lib/theme";
import { Button, Field, Press, Sheet, T } from "./ui";

type Latest = { day: string; total: number; approx: boolean } | null | undefined;
export type Snapshot = {
  range: "today" | "yesterday" | "week"; day: string; total: number; avg: number | null; usual: number | null;
  cats: { k: string; m: number }[] | null; apps: { n: string; c: string; m: number }[] | null;
  bars: { day: string; m: number }[]; pickups: number | null; longest: number | null; approx: boolean;
};

/** Today's numbers, or nothing if the latest day isn't today on this phone. */
export const today = (s: Latest) => (s && s.day === localDay() ? s : null);

/** A coloured ring around a face. Green under 2 h, amber to 4 h, red beyond; full at 6 h. */
export function UsageRing({ screen, size, width = 3, gap = 2, children }: { screen: Latest; size: number; width?: number; gap?: number; children: React.ReactNode }) {
  const t = today(screen);
  if (!t) return <>{children}</>;
  const outer = size + 2 * (width + gap);
  const r = (outer - width) / 2, c = 2 * Math.PI * r;
  return (
    <View style={{ width: outer, height: outer, alignItems: "center", justifyContent: "center" }} accessibilityLabel={`Screen time today ${hm(t.total, t.approx)}`}>
      <Svg width={outer} height={outer} style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}>
        <Circle cx={outer / 2} cy={outer / 2} r={r} fill="none" stroke="rgba(22,32,27,0.09)" strokeWidth={width} />
        <Circle cx={outer / 2} cy={outer / 2} r={r} fill="none" stroke={ZONES[zone(t.total)]} strokeWidth={width} strokeLinecap="round" strokeDasharray={`${c * ringFill(t.total)} ${c}`} />
      </Svg>
      {children}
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
  return <T style={{ fontSize: 13, fontWeight: "500", color: up ? "#b4532a" : C.brand }}>{up ? "↑" : "↓"} {hm(Math.abs(total - usual))} vs usual</T>;
}

function Bars({ bars, usual }: { bars: { day: string; m: number }[]; usual: number | null }) {
  const max = Math.max(60, usual ?? 0, ...bars.map((b) => b.m));
  const H = 62;
  return (
    <View style={{ marginTop: 6, height: 80, flexDirection: "row", alignItems: "flex-end", gap: 7 }}>
      {usual != null ? <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 18 + (usual / max) * H, borderTopWidth: 1, borderStyle: "dashed", borderColor: "rgba(154,161,156,0.7)" }} /> : null}
      {bars.map((b, i) => (
        <View key={b.day} style={{ flex: 1, alignItems: "center", gap: 4 }}>
          <View style={{ width: "100%", height: Math.max(3, (b.m / max) * H), borderRadius: 6, backgroundColor: i === bars.length - 1 ? ZONES[zone(b.m)] : "rgba(22,32,27,0.14)" }} />
          <T style={{ fontSize: 10.5, color: C.faint }}>{"SMTWTFS"[new Date(b.day + "T00:00:00").getDay()]}</T>
        </View>
      ))}
    </View>
  );
}

function CatBar({ cats }: { cats: { k: string; m: number }[] }) {
  const sum = cats.reduce((s, c) => s + c.m, 0) || 1;
  return (
    <>
      <View style={{ marginTop: 12, height: 12, borderRadius: 6, overflow: "hidden", flexDirection: "row", backgroundColor: C.sunk }}>
        {cats.map((c) => <View key={c.k} style={{ width: `${(c.m / sum) * 100}%`, backgroundColor: catInfo(c.k).color }} />)}
      </View>
      <View style={{ marginTop: 8, flexDirection: "row", flexWrap: "wrap", columnGap: 12, rowGap: 4 }}>
        {cats.slice(0, 4).map((c) => (
          <View key={c.k} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: catInfo(c.k).color }} />
            <T style={{ fontSize: 12.5, color: C.soft }}>{catInfo(c.k).label} {hm(c.m)}</T>
          </View>
        ))}
      </View>
    </>
  );
}

function Apps({ apps }: { apps: { n: string; c: string; m: number }[] }) {
  const max = apps[0]?.m || 1;
  return (
    <View style={{ marginTop: 12, gap: 9 }}>
      {apps.slice(0, 5).map((a) => (
        <View key={a.n} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={{ width: 28, height: 28, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: catInfo(a.c).color + "22" }}><T style={{ fontSize: 14 }}>{catInfo(a.c).emoji}</T></View>
          <T numberOfLines={1} style={{ width: 104, fontSize: 14, fontWeight: "500" }}>{a.n}</T>
          <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: C.sunk, overflow: "hidden" }}><View style={{ width: `${(a.m / max) * 100}%`, height: 6, borderRadius: 3, backgroundColor: catInfo(a.c).color }} /></View>
          <T style={[{ width: 56, textAlign: "right", fontSize: 13, color: C.soft }, num]}>{hm(a.m)}</T>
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
      <Button title={ios ? (status === "needsApps" ? "Choose apps to count" : "Turn on screen time") : "Open Usage access"} busy={busy} onPress={go} style={{ marginTop: 14 }} />
      {!ios ? <T style={{ marginTop: 8, fontSize: 12.5, color: C.faint, textAlign: "center" }}>Find FamCircle in the list, switch it on, then come back.</T> : null}
    </View>
  );
}

/** The screen-time card on someone's profile. */
export function ScreenCard({ m, mine, circleId }: { m: Member; mine: boolean; circleId: string }) {
  const [data, setData] = useState<{ shared: boolean; share?: boolean; days: ScreenDay[] } | null>(null);
  const [status, setStatus] = useState<ScreenStatus | null>(mine ? null : "on");
  const [sharing, setSharing] = useState(false);
  const load = useCallback(async () => {
    if (mine) {
      const s = await screenStatus();
      setStatus(s);
      if (s === "on") await syncScreen(true);
    }
    const d = await api<{ shared: boolean; share?: boolean; days: ScreenDay[] }>(`/api/screen-time?user=${m.id}`).catch(() => ({ shared: false, days: [] as ScreenDay[] }));
    setData(d);
  }, [m.id, mine]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);
  // Back from Settings → Usage access: check again.
  useEffect(() => {
    if (!mine) return;
    const sub = AppState.addEventListener("change", (s) => { if (s === "active") load(); });
    return () => sub.remove();
  }, [mine, load]);

  if (!data || !status) return <View style={[card, { height: 110, backgroundColor: "rgba(255,255,255,0.6)" }]} />;
  if (mine && screenSupported && status !== "on" && status !== "unsupported") return <Setup status={status} onDone={load} />;
  const t = data.days.find((d) => d.day === localDay());
  if (!data.shared || !data.days.length) {
    return (
      <View style={[card, { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "transparent", borderWidth: 1, borderStyle: "dashed", borderColor: C.line }]}>
        <Smartphone size={22} color={C.faint} />
        <T style={{ flex: 1, fontSize: 14, lineHeight: 19, color: C.soft }}>
          {mine ? (screenSupported ? "Screen time is on. Your first numbers show up here in a few minutes." : "Update FamCircle to share your screen time.") : `${first(m.name)} hasn't shared screen time yet.`}
        </T>
      </View>
    );
  }
  const shown = t ?? data.days[0];
  const week = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); const k = localDay(d); return { day: k, m: data.days.find((x) => x.day === k)?.total ?? 0 }; });
  const usual = usualOf(data.days, shown.day);
  const facts = [shown.longest ? `Longest stretch ${hm(shown.longest)}` : null, shown.pickups ? `${shown.pickups} pickups` : null, shown.late ? `${hm(shown.late)} after 11 pm` : null].filter(Boolean);
  const setShare = async (share: boolean) => {
    setData({ ...data, share });
    await api("/api/me", { method: "PATCH", body: { screenShare: share } }).catch(() => setData({ ...data }));
  };
  return (
    <View style={card}>
      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }}>
        <T style={{ fontSize: 15, fontWeight: "600" }}>Screen time</T>
        <T style={{ fontSize: 12.5, color: C.faint }}>{t ? "Today" : "Latest"}{shown.approx ? " · iPhone, approximate" : ""}</T>
      </View>
      <View style={{ marginTop: 2, flexDirection: "row", alignItems: "baseline", gap: 8 }}>
        <T style={[{ fontSize: 26, fontWeight: "700", letterSpacing: -0.5, color: ZONES[zone(shown.total)] }, num]}>{hm(shown.total, shown.approx)}</T>
        <Diff total={shown.total} usual={usual} />
      </View>
      <Bars bars={week} usual={usual} />
      {shown.cats ? <CatBar cats={shown.cats} /> : null}
      {shown.apps ? <Apps apps={shown.apps} /> : shown.approx ? <T style={{ marginTop: 10, fontSize: 12.5, color: C.faint }}>App details stay on {mine ? "your" : `${first(m.name)}'s`} iPhone. Apple doesn&apos;t let apps share them.</T> : null}
      {facts.length ? <T style={{ marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderColor: C.line, fontSize: 12.5, color: C.soft }}>{facts.join(" · ")}</T> : null}
      {mine ? (
        <>
          <View style={{ marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderColor: C.line, flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={{ flex: 1 }}>
              <T style={{ fontSize: 14, fontWeight: "500" }}>Show to my family</T>
              <T style={{ fontSize: 12.5, color: C.faint }}>{data.share ? "Everyone in your circles sees your ring and this card" : "Only you can see this. Turn on to share it."}</T>
            </View>
            <Switch value={data.share === true} onValueChange={setShare} trackColor={{ true: C.brand, false: C.line }} thumbColor="#fff" />
          </View>
          <Press onPress={() => setSharing(true)} style={{ marginTop: 12, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 14, backgroundColor: C.brandSoft, paddingVertical: 11 }}>
            <Share2 size={16} color={C.brandInk} />
            <T style={{ fontSize: 14.5, fontWeight: "600", color: C.brandInk }}>Share to Space</T>
          </Press>
          {Platform.OS === "ios" ? <Press onPress={async () => { await rechooseApps(); load(); }} style={{ marginTop: 8, alignItems: "center", paddingVertical: 6 }}><T style={{ fontSize: 13, color: C.soft }}>Change which apps count</T></Press> : null}
          <ShareScreenSheet open={sharing} onClose={() => setSharing(false)} circleId={circleId} days={data.days} />
        </>
      ) : null}
    </View>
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
  return d ? { range, day: target, total: d.total, avg: null, usual: usualOf(days, target), cats: d.cats, apps: d.apps?.slice(0, 3) ?? null, bars, pickups: d.pickups, longest: d.longest, approx: d.approx } : null;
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
export function SnapshotCard({ s }: { s: Snapshot }) {
  const shown = s.range === "week" ? s.avg ?? s.total : s.total;
  const r = 15, c = 2 * Math.PI * r;
  return (
    <View style={{ marginTop: 12, borderRadius: 18, backgroundColor: C.sunk, padding: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Svg width={40} height={40} style={{ transform: [{ rotate: "-90deg" }] }}>
          <Circle cx={20} cy={20} r={r} fill="none" stroke="rgba(22,32,27,0.1)" strokeWidth={4.5} />
          <Circle cx={20} cy={20} r={r} fill="none" stroke={ZONES[zone(shown)]} strokeWidth={4.5} strokeLinecap="round" strokeDasharray={`${c * ringFill(shown)} ${c}`} />
        </Svg>
        <View style={{ flex: 1, minWidth: 0 }}>
          <T style={[{ fontSize: 21, fontWeight: "700", letterSpacing: -0.4 }, num]}>{hm(s.total, s.approx)}</T>
          <T style={{ fontSize: 12.5, color: C.soft }}>{s.range === "week" ? `this week · ${hm(s.avg ?? 0)} a day` : s.range === "yesterday" ? "yesterday" : "today so far"}</T>
        </View>
        {s.usual != null && s.range !== "week" ? <Diff total={s.total} usual={s.usual} /> : null}
      </View>
      {s.cats ? <CatBar cats={s.cats} /> : null}
      {s.apps ? <T style={{ marginTop: 8, fontSize: 13, color: C.soft }}>{s.apps.slice(0, 3).map((a) => `${catInfo(a.c).emoji} ${a.n} ${hm(a.m)}`).join(" · ")}</T> : null}
      <Bars bars={s.bars} usual={null} />
    </View>
  );
}

export const screenSnap = (p: Post) => (p.kind === "screen" && p.data ? (p.data as Snapshot) : null);
