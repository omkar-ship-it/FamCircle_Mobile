import { Bell } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { SlideInUp, SlideOutUp, ZoomIn, ZoomOut, runOnJS } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ago, api, usePoll, type Notice } from "../lib/api";
import { C, shadow } from "../lib/theme";
import { Avatar, Press, Sheet, Spinner, T } from "./ui";

type Inbox = { unread: number; items: Notice[] };

/** A small mark on each face saying what happened. */
const MARK: Record<string, { icon: string; bg: string }> = {
  sos: { icon: "🚨", bg: C.sos }, safe: { icon: "✓", bg: C.brand }, checkin: { icon: "✓", bg: C.brand },
  post: { icon: "✎", bg: "#3b6fd8" }, photo: { icon: "◼", bg: "#3b6fd8" }, voice: { icon: "🎙", bg: "#3b6fd8" },
  reply: { icon: "💬", bg: "#7b5bd6" }, mention: { icon: "@", bg: "#7b5bd6" }, reaction: { icon: "❤", bg: "#e05a7a" },
  arrived: { icon: "📍", bg: C.brand }, left: { icon: "↗", bg: "#8a8f8c" }, speed: { icon: "⚠️", bg: "#d64545" }, game: { icon: "🎲", bg: "#e0577a" }, joined: { icon: "👋", bg: C.warm },
  drop: { icon: "🎁", bg: "#e0864a" }, opened: { icon: "🎁", bg: "#e0864a" }, buzz: { icon: "💛", bg: "#e8a43a" },
  plan: { icon: "📅", bg: "#3b82d6" }, nudge: { icon: "🤍", bg: C.warm }, test: { icon: "🔔", bg: "#8a8f8c" },
};

function Face({ n }: { n: Notice }) {
  const m = MARK[n.kind] ?? MARK.test;
  return (
    <View>
      {n.actor ? <Avatar p={n.actor} size={44} /> : <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.sunk, alignItems: "center", justifyContent: "center" }}><Bell size={18} color={C.ink} /></View>}
      <View style={{ position: "absolute", bottom: -2, right: -4, width: 22, height: 22, borderRadius: 11, backgroundColor: m.bg, borderWidth: 2.5, borderColor: C.bg, alignItems: "center", justifyContent: "center" }}>
        <T allowFontScaling={false} style={{ fontSize: 10, fontWeight: "700", color: "#fff" }}>{m.icon}</T>
      </View>
    </View>
  );
}

/** One line: "Ravi checked in at Home". */
function Line({ n, me, lines }: { n: Notice; me: string; lines: number }) {
  const who = n.actor?.id === me ? "You" : n.actor?.name ?? "Someone";
  if (/^Your /.test(n.text)) return <T numberOfLines={lines} style={{ fontSize: 15 }}>{n.text}</T>;
  return (
    <T numberOfLines={lines} style={{ fontSize: 15 }}>
      <T style={{ fontSize: 15, fontWeight: "600" }}>{who}</T>{n.text.startsWith("'") ? "" : " "}<T style={{ fontSize: 15, ...(n.kind === "sos" ? { fontWeight: "600", color: C.sos } : {}) }}>{n.text}</T>
    </T>
  );
}

/**
 * Notifications inside the app: the bell, the list, and a banner when
 * something new lands while you're looking at FamCircle.
 */
export function useInbox(meId: string, onGo: (n: Notice) => void, onBuzz?: (n: Notice) => void) {
  const { data, refresh, setData } = usePoll<Inbox>("/api/notifications", 8_000);
  const [open, setOpen] = useState(false);
  const [banner, setBanner] = useState<Notice | null>(null);
  const newest = useRef<string | null | undefined>(undefined);
  const insets = useSafeAreaInsets();
  const buzzRef = useRef(onBuzz);
  useEffect(() => { buzzRef.current = onBuzz; }, [onBuzz]);

  // A banner for anything new since the last look, except SOS, which has its own red banner.
  useEffect(() => {
    if (!data) return;
    const top = data.items[0];
    if (newest.current === undefined) {
      newest.current = top?.id ?? null;
      // Just opened (maybe by tapping the alert): a gesture from the last 10 minutes that hasn't been seen still gets its full-screen moment.
      if (top && !top.read && top.kind === "buzz" && Date.now() - Date.parse(top.createdAt) < 10 * 60_000) buzzRef.current?.(top);
      return;
    }
    if (top && top.id !== newest.current) {
      newest.current = top.id;
      if (!top.read && top.kind === "buzz") buzzRef.current?.(top);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      else if (!top.read && top.kind !== "sos" && !open) setBanner(top);
    }
  }, [data, open]);
  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(null), 5000);
    return () => clearTimeout(t);
  }, [banner]);

  const show = async () => {
    setOpen(true);
    setBanner(null);
    await refresh();
    setData((d) => (d ? { ...d, unread: 0 } : d));
    await api("/api/notifications", { body: {} }).catch(() => {});
  };
  const go = (n: Notice) => {
    setOpen(false);
    setBanner(null);
    if (!n.read) api("/api/notifications", { body: { id: n.id } }).then(refresh).catch(() => {});
    setTimeout(() => onGo(n), 250);
  };
  const swipe = Gesture.Pan().onEnd((e) => { if (e.translationY < -30) runOnJS(setBanner)(null); });

  const bell = (light = false) => (
    <Press accessibilityLabel={data?.unread ? `Notifications, ${data.unread} new` : "Notifications"} onPress={show} style={[{ width: 46, height: 46, borderRadius: 23, backgroundColor: light ? "rgba(255,255,255,.96)" : "#fff", alignItems: "center", justifyContent: "center" }, light ? shadow(8, 24, 0.25) : null]}>
      <Bell size={21} strokeWidth={2.1} color={C.ink} />
      {data?.unread ? (
        <Animated.View entering={ZoomIn.springify()} exiting={ZoomOut} style={{ position: "absolute", right: -2, top: -2, minWidth: 20, height: 20, borderRadius: 10, backgroundColor: C.sos, paddingHorizontal: 4, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "#fff" }}>
          <T allowFontScaling={false} style={{ fontSize: 11, fontWeight: "700", color: "#fff" }}>{data.unread > 99 ? "99+" : data.unread}</T>
        </Animated.View>
      ) : null}
    </Press>
  );

  const today = new Date().toDateString();
  const items = data?.items ?? [];
  const groups = [
    { label: "New", list: items.filter((n) => !n.read) },
    { label: "Today", list: items.filter((n) => n.read && new Date(n.createdAt).toDateString() === today) },
    { label: "Earlier", list: items.filter((n) => n.read && new Date(n.createdAt).toDateString() !== today) },
  ].filter((g) => g.list.length);

  const ui = (
    <>
      {banner ? (
        <GestureDetector gesture={swipe}>
          <Animated.View key={banner.id} entering={SlideInUp.springify().damping(22)} exiting={SlideOutUp} style={{ position: "absolute", left: 12, right: 12, top: Math.max(insets.top, 10), zIndex: 45 }}>
            <Press onPress={() => go(banner)} scale={0.98} style={[{ flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 22, backgroundColor: "rgba(255,255,255,.98)", padding: 12, borderWidth: 1, borderColor: C.line }, shadow(18, 40, 0.25)]}>
              <Face n={banner} />
              <View style={{ flex: 1 }}>
                <Line n={banner} me={meId} lines={2} />
                <T style={{ marginTop: 2, fontSize: 12, color: C.faint }}>{banner.circle ? `${banner.circle.emoji} ${banner.circle.name} · ` : ""}just now</T>
              </View>
            </Press>
          </Animated.View>
        </GestureDetector>
      ) : null}
      <Sheet open={open} onClose={() => setOpen(false)} title="Notifications" tall>
        {!data ? <View style={{ paddingVertical: 56, alignItems: "center" }}><Spinner /></View> : null}
        {data && !items.length ? (
          <View style={{ paddingHorizontal: 24, paddingVertical: 48, alignItems: "center" }}>
            <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" }}><Bell size={24} color={C.brand} /></View>
            <T style={{ marginTop: 12, fontSize: 16, fontWeight: "600" }}>Nothing yet</T>
            <T style={{ marginTop: 4, fontSize: 14, color: C.soft, textAlign: "center" }}>Check-ins, arrivals, new posts and anyone tagging you will show up here.</T>
          </View>
        ) : null}
        {groups.map((g) => (
          <View key={g.label} style={{ marginBottom: 12 }}>
            <T style={{ marginBottom: 6, paddingHorizontal: 4, fontSize: 13, fontWeight: "600", letterSpacing: 1, textTransform: "uppercase", color: C.faint }}>{g.label}</T>
            <View style={{ borderRadius: 22, backgroundColor: "#fff", overflow: "hidden" }}>
              {g.list.map((n, i) => (
                <Press key={n.id} onPress={() => go(n)} scale={0.99} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderColor: C.line, backgroundColor: n.kind === "sos" && !n.read ? C.sosSoft : undefined }}>
                  <Face n={n} />
                  <View style={{ flex: 1 }}>
                    <Line n={n} me={meId} lines={3} />
                    <T style={{ marginTop: 2, fontSize: 12, color: C.faint }}>{n.circle ? `${n.circle.emoji} ${n.circle.name} · ` : ""}{ago(n.createdAt)}</T>
                  </View>
                  {!n.read ? <View accessibilityLabel="New" style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: C.brand }} /> : null}
                </Press>
              ))}
            </View>
          </View>
        ))}
      </Sheet>
    </>
  );

  return { bell, ui, refresh };
}
