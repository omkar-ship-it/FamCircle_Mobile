import * as Linking from "expo-linking";
import * as Notifications from "expo-notifications";
import { Image } from "expo-image";
import { Bell, CalendarDays, Camera, Check, ChevronDown, Gamepad2, HandHeart, LogOut, Map as MapIcon, MapPinOff, Navigation, Phone, Plus, Sparkles, Users } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, Pressable, View } from "react-native";
import Animated, { Easing, FadeIn, FadeOut, SlideInUp, SlideOutUp, ZoomIn, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { API, ago, api, first, prefetch, query, upload, useAreaName, usePoll, type CircleState, type CircleSummary, type Me, type Member, type Notice, type Person } from "../lib/api";
import { feel } from "../lib/feel";
import { useKeyboard } from "../lib/keyboard";
import { backgroundState, driveHousekeeping, enableBackground, stopBackground, useSharing, type Pos } from "../lib/location";
import { pref } from "../lib/prefs";
import { startScreenSyncTask, syncScreen } from "../lib/screen";
import { clearBadge, enablePush, pushData, pushState, type PushState } from "../lib/push";
import { C, shadow } from "../lib/theme";
import { CalendarTab, TodayStrip, type Plan } from "./Calendar";
import { CircleTab } from "./CircleTab";
import { BuzzOverlay, LoveSheet } from "./Delight";
import { fromEmoji, gesture } from "../lib/gestures";
import { useInbox } from "./Inbox";
import { MapTab } from "./MapTab";
import { Space, pickPhoto } from "./Space";
import { gameWaiting, useGame } from "./Game";
import { GamesTab } from "./Games";
import { Avatar, Button, Card, Chip, Field, Label, Press, Sheet, Spinner, T, useToast, Input } from "./ui";

type Tab = "map" | "space" | "games" | "calendar" | "circle";
type Buzz = { person: Person; circleId: string | null; gesture: string; text: string | null };

/* ------------------------------------------------------------------ check in */

function CheckinSheet({ open, onClose, circleId, now, state, onDone }: { open: boolean; onClose: () => void; circleId: string; now: () => Promise<Pos | null>; state: CircleState; onDone: () => void }) {
  const [pos, setPos] = useState<Pos | null>(null);
  const [locating, setLocating] = useState(false);
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const say = useToast();
  const area = useAreaName(pos?.lat, pos?.lng);
  useEffect(() => {
    if (!open) return;
    let on = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLocating(true);
    now().then((p) => { if (on) { setPos(p); setLocating(false); } });
    return () => { on = false; };
  }, [open, now]);
  const place = pos ? state.places.find((p) => Math.hypot((p.lat - pos.lat) * 111_000, (p.lng - pos.lng) * 111_000 * Math.cos((pos.lat * Math.PI) / 180)) <= p.radius) : null;
  const where = place?.name ?? area ?? null;
  const send = async () => {
    setBusy(true);
    try {
      await api(`/api/circles/${circleId}/posts`, { body: { kind: "checkin", text: note, photoUrl: photo, lat: pos?.lat, lng: pos?.lng, placeName: where } });
      feel.done();
      say(`${state.circle.name} knows you're okay`);
      setNote(""); setPhoto(null); onClose(); onDone();
    } catch (e) { say((e as Error).message); }
    setBusy(false);
  };
  const [adding, setAdding] = useState(false);
  const addPhoto = async () => {
    try {
      const uri = await pickPhoto(true);
      if (!uri) return;
      setAdding(true);
      setPhoto(await upload(uri, "photo"));
    } catch (e) { say((e as Error).message); }
    setAdding(false);
  };
  return (
    <Sheet open={open} onClose={onClose} title="Check in">
      <Card style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 16, borderRadius: 20 }}>
        <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: C.brandSoft, alignItems: "center", justifyContent: "center" }}><HandHeart size={23} color={C.brand} /></View>
        <View style={{ flex: 1 }}>
          <T style={{ fontSize: 16, fontWeight: "600" }}>Let everyone know you&apos;re okay</T>
          <T numberOfLines={1} style={{ fontSize: 14, color: C.soft }}>{locating ? "Finding where you are…" : where ? `At ${where}` : pos ? "Your location is attached" : "Without a location"}</T>
        </View>
      </Card>
      <View style={{ marginTop: 16, flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {["Reached safely 🏠", "Leaving now", "Running a bit late", "All good here 👍", "Call me when free"].map((t) => <Chip key={t} on={note === t} onPress={() => setNote(note === t ? "" : t)} label={t} style={{ minHeight: 42 }} />)}
      </View>
      <View style={{ marginTop: 12, flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Field accessibilityLabel="Add a note" style={{ flex: 1 }} placeholder="Or say something…" value={note} maxLength={200} onChangeText={setNote} />
        <Press accessibilityLabel="Add a photo" onPress={addPhoto} style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: "#fff", overflow: "hidden", alignItems: "center", justifyContent: "center" }}>
          {adding ? <Spinner /> : photo ? <Image source={{ uri: photo }} style={{ width: 52, height: 52 }} /> : <Camera size={20} color={C.brand} />}
        </Press>
      </View>
      <Button title="Send check-in" busy={busy} disabled={locating || adding} onPress={send} style={{ marginTop: 20 }} />
    </Sheet>
  );
}

/* ------------------------------------------------------------------ you */

function MeSheet({ open, onClose, me, reload, sharing, onSignOut, onDeleteAccount, onBackground }: { open: boolean; onClose: () => void; me: Me; reload: () => void; sharing: string; onSignOut: () => void; onDeleteAccount: () => Promise<void>; onBackground: () => void }) {
  const say = useToast();
  const [name, setName] = useState(me.name ?? "");
  const [push, setPush] = useState<PushState>("off");
  const [bg, setBg] = useState<"on" | "off" | "denied">("off");
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [gone, setGone] = useState(false);
  useEffect(() => { if (open) { pushState().then(setPush); backgroundState().then(setBg); } }, [open]);
  const paused = me.pausedUntil && new Date(me.pausedUntil) > new Date();
  const patch = async (b: Record<string, unknown>, msg?: string) => { await api("/api/me", { method: "PATCH", body: b }).catch(() => {}); reload(); if (msg) say(msg); };
  const untilMorning = () => { const d = new Date(); d.setDate(d.getDate() + (d.getHours() >= 8 ? 1 : 0)); d.setHours(8, 0, 0, 0); return Math.round((d.getTime() - Date.now()) / 60e3); };
  const turnOnPush = async () => {
    setBusy(true);
    const r = await enablePush().catch(() => "unsupported" as const);
    setPush(r); setBusy(false);
    if (r === "on") say("Alerts are on");
    else if (r === "denied") Linking.openSettings();
  };
  const photo = async () => {
    try {
      const uri = await pickPhoto();
      if (!uri) return;
      say("Updating your photo…");
      patch({ photoUrl: await upload(uri, "photo", 640) }, "Photo updated");
    } catch (e) { say((e as Error).message); }
  };
  return (
    <Sheet open={open} onClose={onClose} title="You" tall>
      <Card style={{ flexDirection: "row", alignItems: "center", gap: 16, padding: 16 }}>
        <Press onPress={photo}>
          <Avatar p={me} size={64} />
          <View style={{ position: "absolute", right: -2, bottom: -2, width: 28, height: 28, borderRadius: 14, backgroundColor: C.ink, borderWidth: 3, borderColor: "#fff", alignItems: "center", justifyContent: "center" }}><Camera size={13} color="#fff" /></View>
        </Press>
        <View style={{ flex: 1 }}>
          <Input accessibilityLabel="Your name" value={name} maxLength={40} onChangeText={setName} onEndEditing={() => name.trim() && name !== me.name && patch({ name }, "Name saved")} style={{ fontSize: 20, fontWeight: "600", color: C.ink, padding: 0 }} />
          <T style={{ fontSize: 14, color: C.soft }}>{me.phone.replace(/^\+91(\d{5})(\d{5})$/, "+91 $1 $2")}</T>
        </View>
      </Card>

      <Label style={{ marginTop: 20 }}>Location</Label>
      <Card style={{ padding: 16 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: paused ? C.warm : sharing === "live" ? C.brand : C.line }} />
          <T style={{ flex: 1, fontSize: 16, fontWeight: "600" }}>{paused ? `Paused until ${new Date(me.pausedUntil!).toLocaleString("en-IN", { weekday: "short", hour: "numeric", minute: "2-digit" })}` : bg === "on" ? "Sharing, even when FamCircle is closed" : sharing === "live" ? "Sharing while FamCircle is open" : "Not sharing right now"}</T>
        </View>
        {!paused && bg !== "on" ? (
          <>
            <T style={{ marginTop: 4, fontSize: 14, color: C.soft }}>Let arrivals at Home or School reach your family by themselves, without opening the app.</T>
            <Button kind="soft" title="Share when the app is closed" icon={<Navigation size={17} color={C.brandInk} />} onPress={() => { onClose(); setTimeout(onBackground, 300); }} style={{ marginTop: 12 }} />
          </>
        ) : null}
        {bg === "on" && !paused ? <Press onPress={async () => { await stopBackground(); setBg("off"); say("Only while the app is open now"); }} style={{ marginTop: 8 }}><T style={{ fontSize: 14, fontWeight: "600", color: C.soft }}>Only share while the app is open</T></Press> : null}
        {paused ? (
          <Button title="Resume sharing" onPress={() => patch({ pauseMinutes: null }, "Sharing again")} style={{ marginTop: 16 }} />
        ) : (
          <View style={{ marginTop: 12, flexDirection: "row", gap: 8 }}>
            <Button kind="ghost" title="Pause 1 hour" icon={<MapPinOff size={17} color={C.ink} />} onPress={() => patch({ pauseMinutes: 60 }, "Paused for an hour")} style={{ flex: 1, paddingHorizontal: 8 }} textStyle={{ fontSize: 15 }} />
            <Button kind="ghost" title="Until 8 am" onPress={() => patch({ pauseMinutes: untilMorning() }, "Paused until 8 am")} style={{ flex: 1, paddingHorizontal: 8 }} textStyle={{ fontSize: 15 }} />
          </View>
        )}
      </Card>

      <Label style={{ marginTop: 20 }}>Alerts</Label>
      <Card style={{ padding: 16 }}>
        {push === "on" ? (
          <>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Check size={19} color={C.brand} /><T style={{ fontSize: 16, fontWeight: "600", color: C.brand }}>Alerts are on for this phone</T></View>
            <T style={{ marginTop: 4, fontSize: 14, color: C.soft }}>You&apos;ll hear about SOS alerts, check-ins, arrivals and new posts.</T>
            <Button kind="ghost" title="Send me a test alert" icon={<Bell size={17} color={C.ink} />} busy={busy} onPress={async () => { setBusy(true); await enablePush(false).catch(() => {}); await api("/api/push/test", { body: {} }).then(() => say("Test alert sent")).catch((e) => say(e.message)); setBusy(false); }} style={{ marginTop: 12 }} textStyle={{ fontSize: 15 }} />
          </>
        ) : push === "unsupported" ? (
          <T style={{ fontSize: 14, color: C.soft }}>Alerts need a real phone (not a simulator).</T>
        ) : (
          <>
            <T style={{ fontSize: 14, color: C.soft }}>{push === "denied" ? "Notifications are off for FamCircle. Turn them on in Settings to hear about SOS alerts and arrivals." : "Hear about SOS alerts, arrivals and new moments, even when FamCircle is closed."}</T>
            <Button title={push === "denied" ? "Open Settings" : "Turn on alerts"} icon={<Bell size={18} color="#fff" />} busy={busy} onPress={turnOnPush} style={{ marginTop: 12 }} />
          </>
        )}
      </Card>

      <Button kind="ghost" title="Sign out" icon={<LogOut size={18} color={C.sos} />} textStyle={{ color: C.sos }} onPress={onSignOut} style={{ marginTop: 24 }} />

      {deleting ? (
        <Animated.View entering={FadeIn.duration(200)} style={{ marginTop: 16, borderRadius: 22, backgroundColor: C.sosSoft, padding: 16 }}>
          <T style={{ fontSize: 16, fontWeight: "600" }}>Delete your account?</T>
          <T style={{ marginTop: 4, fontSize: 14, color: C.soft }}>Your profile, location, posts, photos, voice notes, replies and plans are deleted for good. Your circles carry on without you. This can&apos;t be undone.</T>
          <View style={{ marginTop: 12, flexDirection: "row", gap: 8 }}>
            <Button kind="ghost" title="Keep it" onPress={() => setDeleting(false)} style={{ flex: 1, backgroundColor: "#fff" }} textStyle={{ fontSize: 15 }} />
            <Button title="Delete forever" busy={gone} onPress={async () => { setGone(true); await onDeleteAccount().catch((e) => { setGone(false); say(e.message); }); }} style={{ flex: 1, backgroundColor: C.sos }} textStyle={{ fontSize: 15 }} />
          </View>
        </Animated.View>
      ) : (
        <Press onPress={() => { feel.warn(); setDeleting(true); }} style={{ marginTop: 8, paddingVertical: 12, alignItems: "center" }}>
          <T style={{ fontSize: 14.5, fontWeight: "500", color: C.soft }}>Delete account</T>
        </Press>
      )}
      <View style={{ marginTop: 6, flexDirection: "row", justifyContent: "center", gap: 18 }}>
        {[["Privacy", "privacy"], ["Terms", "terms"], ["Help", "support"]].map(([t, path]) => (
          <Press key={path} onPress={() => Linking.openURL(`${API}/${path}`)}><T style={{ fontSize: 13.5, color: C.faint }}>{t}</T></Press>
        ))}
      </View>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ background location, asked properly */

function BackgroundAsk({ open, onClose, circleName }: { open: boolean; onClose: () => void; circleName: string }) {
  const say = useToast();
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    const r = await enableBackground().catch(() => "denied" as const);
    setBusy(false);
    pref.set("fc_bg_seen", "1");
    onClose();
    if (r === "on") { feel.done(); say(`${circleName} will see you arrive, even with the app closed`); }
    else say("Choose “Allow all the time” / “Always” for FamCircle in Settings");
  };
  return (
    <Sheet open={open} onClose={() => { pref.set("fc_bg_seen", "1"); onClose(); }}>
      <View style={{ alignItems: "center", paddingTop: 8 }}>
        <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: C.brandSoft, alignItems: "center", justifyContent: "center" }}><Navigation size={32} color={C.brand} /></View>
        <T style={{ marginTop: 16, fontSize: 22, fontWeight: "600", textAlign: "center", letterSpacing: -0.4 }}>Let {circleName} know you got there</T>
        <T style={{ marginTop: 8, fontSize: 15, color: C.soft, textAlign: "center", lineHeight: 22 }}>FamCircle collects your location in the background, even when the app is closed or not in use, so your circle sees you arrive at Home, School or Work by themselves.</T>
      </View>
      <View style={{ marginTop: 20, gap: 10 }}>
        {["Only people in your circles see it", "Pause any time from your profile", "Never sold, never used for ads"].map((l) => (
          <View key={l} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}><Check size={18} color={C.brand} /><T style={{ fontSize: 15 }}>{l}</T></View>
        ))}
      </View>
      <T style={{ marginTop: 16, fontSize: 13, color: C.faint }}>Next, your phone asks. Choose “Allow all the time” on Android, or “Always” on iPhone.</T>
      <Button title="Continue" busy={busy} onPress={go} style={{ marginTop: 16 }} />
      <Button kind="plain" title="Not now" onPress={() => { pref.set("fc_bg_seen", "1"); onClose(); }} textStyle={{ color: C.soft }} />
    </Sheet>
  );
}

/* ------------------------------------------------------------------ SOS */

function SosBanner({ state, onSee, onResolve, top }: { state: CircleState; onSee: (id: string) => void; onResolve: () => void; top: number }) {
  const sos = state.sos!;
  const who = state.members.find((m) => m.id === sos.by);
  const area = useAreaName(sos.lat, sos.lng);
  return (
    <Animated.View entering={SlideInUp.springify().damping(22)} exiting={SlideOutUp} style={[{ position: "absolute", left: 12, right: 12, top, zIndex: 40, borderRadius: 24, backgroundColor: C.sos, padding: 16 }, shadow(16, 40, 0.4)]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        {who ? <Avatar p={who} size={46} ring={2} /> : null}
        <View style={{ flex: 1 }}>
          <T style={{ color: "#fff", fontSize: 17, fontWeight: "700" }}>{first(sos.name)} needs help</T>
          <T numberOfLines={1} style={{ color: "rgba(255,255,255,.85)", fontSize: 14 }}>{area ? `Near ${area} · ` : ""}{ago(sos.at)}</T>
        </View>
      </View>
      <View style={{ marginTop: 12, flexDirection: "row", gap: 8 }}>
        <Press onPress={() => onSee(sos.by)} style={{ flex: 1, borderRadius: 999, backgroundColor: "#fff", paddingVertical: 10, alignItems: "center" }}><T style={{ fontSize: 14, fontWeight: "600", color: C.sos }}>See where</T></Press>
        {who ? <Press onPress={() => Linking.openURL(`tel:${who.phone}`)} style={{ flex: 1, borderRadius: 999, backgroundColor: "rgba(255,255,255,.2)", paddingVertical: 10, flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center" }}><Phone size={15} color="#fff" /><T style={{ fontSize: 14, fontWeight: "600", color: "#fff" }}>Call</T></Press> : null}
        <Press onPress={onResolve} style={{ flex: 1, borderRadius: 999, backgroundColor: "rgba(255,255,255,.2)", paddingVertical: 10, alignItems: "center" }}><T style={{ fontSize: 14, fontWeight: "600", color: "#fff" }}>They&apos;re safe</T></Press>
      </View>
    </Animated.View>
  );
}

function MySos({ state, onResolve }: { state: CircleState; onResolve: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const p = useSharedValue(0);
  useEffect(() => { p.set(withRepeat(withTiming(1, { duration: 1400, easing: Easing.out(Easing.quad) }), -1)); }, [p]);
  const halo = useAnimatedStyle(() => ({ opacity: 0.6 * (1 - p.value), transform: [{ scale: 1 + 0.4 * p.value }] }));
  return (
    <Animated.View entering={FadeIn} exiting={FadeOut} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, zIndex: 60, backgroundColor: C.sos, alignItems: "center", justifyContent: "center", paddingHorizontal: 32 }}>
      <View style={{ width: 112, height: 112, alignItems: "center", justifyContent: "center" }}>
        <Animated.View style={[{ position: "absolute", width: 112, height: 112, borderRadius: 56, backgroundColor: "rgba(255,255,255,.35)" }, halo]} />
        <View style={{ width: 112, height: 112, borderRadius: 56, backgroundColor: "rgba(255,255,255,.15)", alignItems: "center", justifyContent: "center" }}><T style={{ color: "#fff", fontSize: 44, fontWeight: "700" }}>SOS</T></View>
      </View>
      <T style={{ marginTop: 32, color: "#fff", fontSize: 30, fontWeight: "700", textAlign: "center", letterSpacing: -0.6 }}>{state.circle.name} has been told</T>
      <T style={{ marginTop: 12, maxWidth: 340, color: "rgba(255,255,255,.9)", fontSize: 17, textAlign: "center", lineHeight: 24 }}>Everyone in your circle got an alert with where you are. They can follow you live.</T>
      <Press onPress={() => Linking.openURL("tel:112")} style={{ marginTop: 40, minHeight: 56, width: "100%", maxWidth: 340, borderRadius: 999, backgroundColor: "#fff", flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center" }}><Phone size={20} color={C.sos} /><T style={{ color: C.sos, fontSize: 18, fontWeight: "700" }}>Call 112</T></Press>
      <Press disabled={busy} onPress={async () => { setBusy(true); await onResolve(); setBusy(false); }} style={{ marginTop: 12, minHeight: 56, width: "100%", maxWidth: 340, borderRadius: 999, backgroundColor: "rgba(255,255,255,.15)", alignItems: "center", justifyContent: "center" }}><T style={{ color: "#fff", fontSize: 17, fontWeight: "600" }}>{busy ? "…" : "I'm safe now"}</T></Press>
    </Animated.View>
  );
}

/* ------------------------------------------------------------------ the nudges on the map panel */

/** "Turn on alerts": an SOS nobody hears is worth nothing. */
function AlertsNotice() {
  const say = useToast();
  const [state, setState] = useState<PushState | null>(null);
  const [gone, setGone] = useState(() => pref.get("fc_alerts_seen") === "1");
  const [busy, setBusy] = useState(false);
  useEffect(() => { pushState().then(setState); }, []);
  if (gone || state !== "off") return null;
  const on = async () => {
    setBusy(true);
    const r = await enablePush().catch(() => "unsupported" as const);
    setBusy(false); setState(r);
    if (r === "on") say("Alerts are on");
  };
  return (
    <View style={{ marginHorizontal: 8, marginBottom: 8, marginTop: 4, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 18, backgroundColor: C.ink, padding: 14 }}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,255,255,.12)", alignItems: "center", justifyContent: "center" }}><Bell size={19} color="#fff" /></View>
      <View style={{ flex: 1 }}>
        <T style={{ color: "#fff", fontSize: 15, fontWeight: "600" }}>Turn on alerts</T>
        <T style={{ color: "rgba(255,255,255,.7)", fontSize: 13 }}>SOS, check-ins and new posts, even when FamCircle is closed</T>
      </View>
      <View style={{ alignItems: "flex-end", gap: 4 }}>
        <Press disabled={busy} onPress={on} style={{ borderRadius: 999, backgroundColor: "#fff", paddingHorizontal: 16, paddingVertical: 8 }}><T style={{ fontSize: 14, fontWeight: "600" }}>{busy ? "…" : "Turn on"}</T></Press>
        <Press onPress={() => { pref.set("fc_alerts_seen", "1"); setGone(true); }}><T style={{ fontSize: 12, color: "rgba(255,255,255,.6)" }}>Not now</T></Press>
      </View>
    </View>
  );
}

function BackgroundNotice({ onAsk }: { onAsk: () => void }) {
  const [state, setState] = useState<string | null>(null);
  const [gone, setGone] = useState(() => pref.get("fc_bg_seen") === "1");
  // One ask at a time: this waits until alerts are on.
  useEffect(() => { Promise.all([backgroundState(), pushState()]).then(([b, p]) => setState(p === "on" ? b : "wait")); }, []);
  if (gone || state !== "off") return null;
  return (
    <Press onPress={onAsk} scale={0.98} style={{ marginHorizontal: 8, marginBottom: 8, marginTop: 4, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 18, backgroundColor: "#fff", padding: 14 }}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: C.brandSoft, alignItems: "center", justifyContent: "center" }}><Navigation size={19} color={C.brand} /></View>
      <View style={{ flex: 1 }}>
        <T style={{ fontSize: 15, fontWeight: "600" }}>Arrivals, by themselves</T>
        <T style={{ fontSize: 13, color: C.soft }}>Share when the app is closed, so they see you reach home</T>
      </View>
      <Press accessibilityLabel="Not now" onPress={() => { pref.set("fc_bg_seen", "1"); setGone(true); }} style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center" }}><T style={{ color: C.faint }}>✕</T></Press>
    </Press>
  );
}

/* ------------------------------------------------------------------ the app */

export function Main({ me, circles, reload, onAddCircle, onSignOut, onDeleteAccount }: { me: Me; circles: CircleSummary[]; reload: () => void; onAddCircle: () => void; onSignOut: () => void; onDeleteAccount: () => Promise<void> }) {
  const say = useToast();
  const insets = useSafeAreaInsets();
  // While typing, the tabs step aside so the text box can sit right on the keyboard.
  const typing = useKeyboard() > 0;
  const [cid, setCid] = useState<string>(() => { const saved = pref.get("fc_circle"); return saved && circles.some((c) => c.id === saved) ? saved : circles[0].id; });
  const [tab, setTab] = useState<Tab>("map");
  const [focusGame, setFocusGame] = useState<string | null>(null);
  const [focusEvent, setFocusEvent] = useState<string | null>(null);
  const [preset, setPreset] = useState<{ unlock: Date; text: string; n: number } | null>(null);
  const [sheet, setSheet] = useState<"me" | "checkin" | "switch" | "background" | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [focusPost, setFocusPost] = useState<string | null>(null);
  const [postKey, setPostKey] = useState(0);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (!circles.some((c) => c.id === cid)) setCid(circles[0].id); }, [circles, cid]);
  useEffect(() => { pref.set("fc_circle", cid); }, [cid]);

  const current = circles.find((c) => c.id === cid) ?? circles[0];
  const { data: state, refresh } = usePoll<CircleState>(`/api/circles/${current.id}`, 8000);
  const membersRef = useRef<Member[]>([]);
  useEffect(() => { membersRef.current = state?.members ?? []; }, [state?.members]);

  /** Where a notification leads: the right circle, then the post, the plan, or the person on the map. */
  const goTo = useCallback((n: { url: string | null; circleId: string | null; postId: string | null; kind: string; actor: Person | null }) => {
    const q = query(n.url);
    const c = q.c ?? n.circleId;
    if (c && circles.some((x) => x.id === c)) setCid(c);
    if (q.checkin) { setTab("map"); setSheet("checkin"); return; }
    if (q.tab === "calendar") { setTab("calendar"); setFocusEvent(q.event ?? null); return; }
    if (n.postId && n.kind !== "sos" && n.kind !== "safe") { setTab("space"); setFocusPost(n.postId); return; }
    if (q.tab === "space") { setTab("space"); return; }
    if (q.tab === "games") { setTab("games"); setFocusGame(q.game ?? null); return; }
    setTab("map");
    if (n.actor) setFocus(n.actor.id);
  }, [circles]);

  const [buzzFrom, setBuzzFrom] = useState<Buzz | null>(null);
  const [loveTo, setLoveTo] = useState<{ person: Person; circleId: string } | null>(null);
  const lastBuzz = useRef<{ key: string; at: number } | null>(null);
  const buzzOpen = useRef(false);
  useEffect(() => { buzzOpen.current = buzzFrom !== null; }, [buzzFrom]);
  /**
   * Show a buzz once, however it arrives (push while open, inbox check, or a tapped notification).
   * `asked`: someone tapped it (a notification or the bell), so show it even if it showed before;
   * only a second trigger in the same moment is skipped.
   */
  const showBuzz = useCallback((person: Person, url: string | null, circleId: string | null, asked = false) => {
    const q = query(url);
    // Newer alerts name the gesture; older ones only carry an emoji.
    const g = q.g ? gesture(q.g) : fromEmoji(q.e), text = q.m || null;
    const key = `${person.id}|${g.id}|${text ?? ""}`;
    // A tap shows it again, unless that very gesture is on screen right now (two triggers at once).
    if (lastBuzz.current && lastBuzz.current.key === key && (asked ? buzzOpen.current : Date.now() - lastBuzz.current.at < 60_000)) return;
    lastBuzz.current = { key, at: Date.now() };
    buzzOpen.current = true;
    setBuzzFrom({ person, circleId: q.c ?? circleId, gesture: g.id, text });
  }, []);
  // Tapping a gesture in the bell opens its full-screen moment (anything else goes where it points).
  const openNotice = useCallback((n: Notice) => { if (n.kind === "buzz" && n.actor) showBuzz(n.actor, n.url, n.circleId, true); else goTo(n); }, [goTo, showBuzz]);
  const inbox = useInbox(me.id, openNotice, (n) => { if (n.actor) showBuzz(n.actor, n.url, n.circleId); });
  const { data: planData, refresh: refreshPlans } = usePoll<{ plans: Plan[] }>(`/api/circles/${current.id}/events`, tab === "calendar" ? 15_000 : 60_000);

  /** Feels instant: say it's sent straight away, send in the background. */
  const buzz = (to: { id: string; name: string | null }, circleId = current.id, gid = "love", text = "") => {
    const g = gesture(gid);
    say(g.id === "love" && !text ? `${first(to.name)} will feel it ❤️` : `Sent to ${first(to.name)} ${g.emoji}`);
    api<{ again?: boolean }>(`/api/circles/${circleId}/buzz`, { body: { userId: to.id, gesture: g.id, emoji: g.emoji, text } })
      .then((r) => { if (r.again) say(`You just sent ${first(to.name)} that. Give it a moment ${g.emoji}`); })
      .catch((e) => say(e.message));
  };

  // Alerts that land while the app is open: refresh, and a buzz shows full-screen.
  const refreshInbox = inbox.refresh;
  /** The sender, as fast as possible: from the notification itself, then the circle, then the server. */
  const personFor = useCallback(async (actorId: string | null, from?: Person | null): Promise<Person | null> => {
    if (from?.id) return from;
    if (!actorId) return null;
    const m = membersRef.current.find((x) => x.id === actorId);
    if (m) return m;
    const d = await api<{ items: Notice[] }>("/api/notifications").catch(() => null);
    return d?.items.find((x) => x.actor?.id === actorId)?.actor ?? null;
  }, []);
  useEffect(() => {
    const sub = Notifications.addNotificationReceivedListener(async (n) => {
      refreshInbox();
      const d = pushData(n);
      if (d.kind === "buzz") { const p = await personFor(d.actorId ?? null, d.from); if (p) showBuzz(p, d.url ?? null, d.circleId ?? null); }
      if (d.kind === "sos") refresh();
    });
    return () => sub.remove();
  }, [refreshInbox, personFor, showBuzz, refresh]);

  // A tapped notification (also the one that opened the app).
  const last = Notifications.useLastNotificationResponse();
  const handledTap = useRef<string | null>(null);
  useEffect(() => {
    if (!last || handledTap.current === last.notification.request.identifier) return;
    handledTap.current = last.notification.request.identifier;
    const d = pushData(last.notification);
    (async () => {
      const actor = await personFor(d.actorId ?? null, d.from);
      if (d.kind === "buzz" && actor) showBuzz(actor, d.url ?? null, d.circleId ?? null, true);
      else goTo({ url: d.url ?? null, circleId: d.circleId ?? null, postId: d.postId ?? null, kind: d.kind ?? "", actor });
    })();
  }, [last, personFor, showBuzz, goTo]);

  // Load the Space feed in the background while the map is up, so the tab opens already filled.
  useEffect(() => { prefetch(`/api/circles/${current.id}/posts`); }, [current.id]);
  const [firing, setFiring] = useState(false);
  const mySos = state?.sos?.by === me.id || firing;
  const paused = Boolean(me.pausedUntil && new Date(me.pausedUntil) > new Date());
  const share = useSharing(circles.some((c) => c.sharing) && !paused, mySos);

  useEffect(() => { const t = setInterval(reload, 30_000); return () => clearInterval(t); }, [reload]);
  // This phone's alerts: keep its token on file (it can change), and clear the badge when looking.
  useEffect(() => {
    pushState().then((s) => { if (s === "on") enablePush(false).catch(() => {}); });
    clearBadge();
    // Screen time: send the latest when the app opens or comes back, then refresh the rings.
    syncScreen(true).then((sent) => sent && reload());
    startScreenSyncTask();
    driveHousekeeping();
    const sub = AppState.addEventListener("change", (s) => { if (s === "active") { clearBadge(); reload(); syncScreen().then((sent) => sent && reload()); driveHousekeeping(); } });
    return () => sub.remove();
  }, [reload]);

  const unreadElsewhere = circles.filter((c) => c.id !== current.id).reduce((n, c) => n + c.unread, 0);
  const unreadHere = tab === "space" ? 0 : current.unread;
  const { data: game } = useGame(current.id);
  const gameDot = tab !== "games" && gameWaiting(game) ? 1 : 0;

  const sos = async () => {
    setFiring(true);
    await api(`/api/circles/${current.id}/sos`, { body: { lat: share.pos?.lat, lng: share.pos?.lng } }).catch((e) => say(e.message));
    await refresh();
    setFiring(false);
    const p = await share.now();
    if (p) await api(`/api/circles/${current.id}/sos`, { body: { lat: p.lat, lng: p.lng } }).catch(() => {});
  };
  const resolve = async () => { setFiring(false); if (state?.sos) { await api(`/api/posts/${state.sos.id}/resolve`, { body: {} }).catch(() => {}); refresh(); setPostKey((k) => k + 1); } };
  const nudge = async (m: Member) => { await api(`/api/circles/${current.id}/nudge`, { body: { userId: m.id } }).then(() => say(`Asked ${first(m.name)}`)).catch((e) => say(e.message)); };
  const meMember = useMemo(() => ({ id: me.id, name: me.name, photoUrl: me.photoUrl, hue: me.hue }), [me]);
  const onShare = () => { if (share.status === "denied") Linking.openSettings(); else share.start(); };

  if (!state) return <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: C.bg }}><Spinner size="large" /></View>;
  const top = Math.max(insets.top, 14);
  const hideTop = Boolean(state.sos && !mySos);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={{ flex: 1 }}>
        <View style={{ flex: 1, display: tab === "map" ? "flex" : "none" }}>
          <MapTab
            onSharing={async (v) => { await api(`/api/circles/${current.id}/me`, { method: "PATCH", body: { sharing: v } }); await refresh(); reload(); }}
            state={state} meId={me.id} myPos={share.pos} share={share.status} onShare={onShare} onCheckin={() => setSheet("checkin")} onSos={sos} onNudge={nudge}
            focus={focus} onFocused={() => setFocus(null)} onSwitch={() => setSheet("switch")} onBuzz={(m) => buzz(m)} onLove={(m) => setLoveTo({ person: m, circleId: current.id })} top={top}
            notice={<><AlertsNotice />{state.sharing && share.status === "live" ? <BackgroundNotice onAsk={() => setSheet("background")} /> : null}<TodayStrip plans={planData?.plans ?? null} onOpen={() => setTab("calendar")} /></>}
          />
          {!hideTop ? (
            <View pointerEvents="box-none" style={{ position: "absolute", left: 16, right: 16, top, zIndex: 30, flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between" }}>
              <Press onPress={() => setSheet("switch")} style={[{ minHeight: 46, maxWidth: "62%", borderRadius: 999, backgroundColor: "rgba(255,255,255,.96)", paddingLeft: 12, paddingRight: 14, flexDirection: "row", alignItems: "center", gap: 8 }, shadow(8, 24, 0.25)]}>
                <T style={{ fontSize: 20 }}>{state.circle.emoji}</T>
                <T numberOfLines={1} style={{ flexShrink: 1, fontSize: 16, fontWeight: "600" }}>{state.circle.name}</T>
                <ChevronDown size={17} color={C.soft} />
                {unreadElsewhere > 0 ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.warm }} /> : null}
              </Press>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                {inbox.bell(true)}
                <Press accessibilityLabel="You" onPress={() => setSheet("me")} style={[{ borderRadius: 999 }, shadow(8, 24, 0.25)]}><Avatar p={me} size={46} ring={3} /></Press>
              </View>
            </View>
          ) : null}
        </View>
        {tab === "games" ? <Animated.View key="games" entering={FadeIn.duration(180)} style={{ flex: 1 }}><GamesTab state={state} me={meMember} bell={inbox.bell()} focusGame={focusGame} onFocused={() => setFocusGame(null)} /></Animated.View> : null}
        {tab === "space" ? <Animated.View key="space" entering={FadeIn.duration(180)} style={{ flex: 1 }}><Space onGames={() => setTab("games")} preset={preset} onPresetUsed={() => setPreset(null)} onCheckin={() => setSheet("checkin")} state={state} me={meMember} refreshKey={postKey} bell={inbox.bell()} focusPost={focusPost} onFocused={() => setFocusPost(null)} /></Animated.View> : null}
        {tab === "calendar" ? (
          <Animated.View key="calendar" entering={FadeIn.duration(180)} style={{ flex: 1 }}><CalendarTab
            state={state} me={meMember} plans={planData?.plans ?? null} refresh={refreshPlans} bell={inbox.bell()} focusEvent={focusEvent} onFocused={() => setFocusEvent(null)}
            onSurprise={(when, plan) => {
              // All-day: open at 8 in the morning of the day; if that's already gone, in five minutes.
              const at = new Date(when);
              if (plan.allDay) at.setHours(8, 0, 0, 0);
              const unlock = at.getTime() > Date.now() + 120_000 ? at : new Date(Date.now() + 5 * 60_000);
              setPreset({ unlock, text: `${plan.emoji} `, n: Date.now() });
              setTab("space");
            }}
          /></Animated.View>
        ) : null}
        {tab === "circle" ? <Animated.View key="circle" entering={FadeIn.duration(180)} style={{ flex: 1 }}><CircleTab bell={inbox.bell()} state={state} meId={me.id} circles={circles} myPos={share.pos} onRefresh={() => { refresh(); reload(); }} onSwitch={setCid} onAddCircle={onAddCircle} onLeft={() => { pref.set("fc_circle", null); reload(); }} /></Animated.View> : null}
        {state.sos && state.sos.by !== me.id ? <SosBanner key="sos" state={state} top={top} onSee={(id) => { setTab("map"); setFocus(id); }} onResolve={resolve} /> : null}
      </View>

      <View style={{ display: typing ? "none" : "flex", flexDirection: "row", borderTopWidth: 1, borderColor: C.line, backgroundColor: C.bg, paddingHorizontal: 8, paddingTop: 6, paddingBottom: Math.max(insets.bottom, 8) }}>
        {([["map", "Map", MapIcon, 0], ["space", "Space", Sparkles, unreadHere], ["games", "Games", Gamepad2, gameDot], ["calendar", "Calendar", CalendarDays, 0], ["circle", "Circle", Users, 0]] as const).map(([t, label, Icon, n]) => {
          const on = tab === t;
          return (
            <Pressable key={t} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={n ? `${label}, ${n} new` : label} onPress={() => { if (!on) feel.tap(); setTab(t); if (t === "space") reload(); if (t === "calendar") refreshPlans(); }} style={{ flex: 1, minHeight: 54, alignItems: "center", justifyContent: "center", gap: 2 }}>
              <View style={{ height: 32, width: 56, alignItems: "center", justifyContent: "center" }}>
                {on ? <Animated.View entering={ZoomIn.springify().damping(16).stiffness(260)} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, borderRadius: 16, backgroundColor: C.brandSoft }} /> : null}
                <Icon size={21} strokeWidth={on ? 2.4 : 2} color={on ? C.brand : C.faint} />
                {n > 0 ? <View style={{ position: "absolute", right: 8, top: 0, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: C.warm, paddingHorizontal: 4, alignItems: "center", justifyContent: "center" }}><T allowFontScaling={false} style={{ fontSize: 11, fontWeight: "700", color: "#fff" }}>{n}</T></View> : null}
              </View>
              <T allowFontScaling={false} style={{ fontSize: 12, fontWeight: "600", color: on ? C.brand : C.faint }}>{label}</T>
            </Pressable>
          );
        })}
      </View>

      <Sheet open={sheet === "switch"} onClose={() => setSheet(null)} title="Your circles">
        <Card>
          {circles.map((c, i) => (
            <Press key={c.id} scale={0.99} onPress={() => { setCid(c.id); setSheet(null); }} style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16, paddingVertical: 14, borderTopWidth: i ? 1 : 0, borderColor: C.line }}>
              <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: C.sunk, alignItems: "center", justifyContent: "center" }}><T style={{ fontSize: 22 }}>{c.emoji}</T></View>
              <View style={{ flex: 1 }}>
                <T numberOfLines={1} style={{ fontSize: 16, fontWeight: "600" }}>{c.name}</T>
                <T style={{ fontSize: 13, color: C.soft }}>{c.members} {c.members === 1 ? "person" : "people"}{c.unread && c.id !== current.id ? ` · ${c.unread} new` : ""}</T>
              </View>
              {c.id === current.id ? <Check size={20} color={C.brand} /> : null}
            </Press>
          ))}
        </Card>
        <Button kind="soft" title="Start or join a circle" icon={<Plus size={18} color={C.brandInk} />} onPress={() => { setSheet(null); onAddCircle(); }} style={{ marginTop: 12 }} />
      </Sheet>
      {inbox.ui}
      <BuzzOverlay from={buzzFrom?.person ?? null} gesture={buzzFrom?.gesture} text={buzzFrom?.text} onClose={() => setBuzzFrom(null)} onBack={(reply) => buzzFrom && buzz(buzzFrom.person, buzzFrom.circleId ?? current.id, reply)} onNote={() => buzzFrom && setTimeout(() => setLoveTo({ person: buzzFrom.person, circleId: buzzFrom.circleId ?? current.id }), 350)} />
      <LoveSheet to={loveTo?.person ?? null} onClose={() => setLoveTo(null)} onSend={(gid, text) => { feel.heartbeat(); if (loveTo) buzz(loveTo.person, loveTo.circleId, gid, text); }} />
      <MeSheet open={sheet === "me"} onClose={() => setSheet(null)} me={me} reload={reload} sharing={share.status} onSignOut={onSignOut} onDeleteAccount={onDeleteAccount} onBackground={() => setSheet("background")} />
      <BackgroundAsk open={sheet === "background"} onClose={() => setSheet(null)} circleName={state.circle.name} />
      <CheckinSheet open={sheet === "checkin"} onClose={() => setSheet(null)} circleId={current.id} now={share.now} state={state} onDone={() => { setPostKey((k) => k + 1); reload(); }} />
      {mySos ? <MySos state={state} onResolve={resolve} /> : null}
    </View>
  );
}
