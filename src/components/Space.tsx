import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { LinearGradient } from "expo-linear-gradient";
import * as Linking from "expo-linking";
import { ArrowUp, Camera, Check, ImagePlus, Link2, Lock, MessageCircle, Mic, MoreHorizontal, Paperclip, SmilePlus, Trash2, Users, X } from "lucide-react-native";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, View, type ScrollViewInstance, type TextInputInstance } from "react-native";
import Animated, { Easing, FadeIn, FadeInDown, FadeOut, LinearTransition, ZoomIn, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { GameTeaser } from "./Game";
import { abs, ago, api, clock, dayLabel, first, staticMap, upload, useNow, usePoll, type CircleState, type Link, type Member, type Person, type Post } from "../lib/api";
import { feel } from "../lib/feel";
import { useKeyboard } from "../lib/keyboard";
import { pref } from "../lib/prefs";
import { C, WRAP, shadow } from "../lib/theme";
import { Burst, DropBanner, Ribbon, SealedDrop, audienceLabel, opensAt } from "./Delight";
import { MentionList, Rich, useMentions } from "./Mentions";
import { SnapshotCard, screenSnap } from "./Screen";
import { Avatar, Button, Card, Chip, Press, SPRING, Sheet, Spinner, T, useToast, Input } from "./ui";
import { LiveBars, MAX_SECONDS, VoiceNote, mmss, useRecorder } from "./Voice";
import { DRIVES } from "../lib/features";

const EMOJI = ["❤️", "😂", "😮", "🙏", "🔥"];
const ACTIVITY = new Set<Post["kind"]>(["arrived", "left", "joined", "sos"]);

type Feed = { posts: Post[]; prompt: string };
/** The circle, for @-tags: who can be tagged, and whose names light up in text. */
const People = createContext<Member[]>([]);
/** Whether you run this circle, and how to report a post: for the ••• menu on every post. */
const Mod = createContext<{ admin: boolean; report: (p: Post) => void }>({ admin: false, report: () => {} });

/* ------------------------------------------------------------------ photos */

export async function pickPhoto(camera = false): Promise<string | null> {
  if (camera) {
    const p = await ImagePicker.requestCameraPermissionsAsync();
    if (!p.granted) throw new Error("Allow the camera for FamCircle in Settings to take photos.");
    const r = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.7, exif: false });
    return r.canceled ? null : r.assets[0]?.uri ?? null;
  }
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.7, exif: false });
  return r.canceled ? null : r.assets[0]?.uri ?? null;
}

/* ------------------------------------------------------------------ link cards */

export function LinkCard({ link }: { link: Link }) {
  const [broken, setBroken] = useState(false);
  return (
    <Press onPress={() => Linking.openURL(link.url)} scale={0.99} style={{ marginTop: 12, borderRadius: 16, overflow: "hidden", backgroundColor: C.sunk, borderWidth: 1, borderColor: C.line }}>
      {link.image && !broken ? <Image source={{ uri: link.image }} style={{ width: "100%", aspectRatio: 1.91, backgroundColor: C.line }} contentFit="cover" onError={() => setBroken(true)} /> : null}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 12 }}>
        <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" }}><Link2 size={18} color={C.brand} /></View>
        <View style={{ flex: 1 }}>
          <T numberOfLines={2} style={{ fontSize: 15, fontWeight: "600" }}>{link.title ?? link.url.replace(/^https?:\/\/(www\.)?/, "")}</T>
          <T numberOfLines={1} style={{ fontSize: 12, color: C.soft }}>{link.site}</T>
        </View>
      </View>
    </Press>
  );
}

/* ------------------------------------------------------------------ when a surprise opens */

/** An arrival that ended a drive carries its minutes and kilometres. */
/** Shown only while driving reports are on (lib/features.ts). */
const driveOf = (p: Post) => (!DRIVES ? null : (p.data as { drive?: { min: number; km: number } } | null)?.drive ?? null);

function whenChoices(now: number) {
  const at = (h: number, m = 0, addDays = 0) => { const d = new Date(now); d.setDate(d.getDate() + addDays); d.setHours(h, m, 0, 0); return d; };
  const sunday = (() => { const d = at(10); d.setDate(d.getDate() + ((7 - d.getDay()) % 7 || 7)); return d; })();
  return {
    soon: [5, 15, 30, 60, 180].map((m) => ({ label: m < 60 ? `${m} min` : `${m / 60} hr`, t: new Date(now + m * 60_000) })),
    later: [
      ...(new Date(now).getHours() < 20 ? [{ label: "Tonight, 9 pm", t: at(21) }] : []),
      { label: "Tomorrow, 8 am", t: at(8, 0, 1) },
      { label: "This Sunday, 10 am", t: sunday },
    ],
  };
}

/** A date and then a time: Android asks in two steps, iPhone shows one picker. */
function ExactTime({ min, onPick }: { min: Date; onPick: (d: Date) => void }) {
  const [ios, setIos] = useState<Date>(new Date(min.getTime() + 60 * 60_000));
  if (Platform.OS === "android") {
    const open = () => {
      DateTimePickerAndroid.open({
        value: ios, minimumDate: min, mode: "date",
        onChange: (e, d) => {
          if (e.type !== "set" || !d) return;
          DateTimePickerAndroid.open({ value: d, mode: "time", onChange: (e2, t) => { if (e2.type === "set" && t && t.getTime() > Date.now() + 60_000) onPick(t); } });
        },
      });
    };
    return <Chip label="Pick a date and time" onPress={open} style={{ backgroundColor: C.warmSoft, alignSelf: "flex-start", marginTop: 12 }} />;
  }
  return (
    <View style={{ marginTop: 12, flexDirection: "row", alignItems: "center", gap: 8 }}>
      <T style={{ fontSize: 14, color: C.soft }}>A date and time:</T>
      <DateTimePicker value={ios} mode="datetime" display="compact" minimumDate={min} onChange={(_, d) => d && setIos(d)} accentColor={C.brand} />
      <Chip label="Set" on onPress={() => ios.getTime() > Date.now() + 60_000 && onPick(ios)} />
    </View>
  );
}

/* ------------------------------------------------------------------ composer */

export type ComposeStart = "drop" | "link" | "people" | null;

function Composer({ open, onClose, circleId, onPosted, seedText = "", seedLocal = null, meId, start = null, seedUnlock = null }: { open: boolean; onClose: () => void; circleId: string; onPosted: () => void; seedText?: string; seedLocal?: string | null; meId: string; start?: ComposeStart; seedUnlock?: Date | null }) {
  const [text, setText] = useState(seedText);
  const [photo, setPhoto] = useState<string | null>(null);
  /** What's on screen while it uploads: the photo straight from the phone. */
  const [preview, setPreview] = useState<string | null>(seedLocal);
  const [busy, setBusy] = useState<"photo" | "voice" | "post" | null>(null);
  const [err, setErr] = useState<string | null>(null);
  /** A voice note to go with it (or inside the surprise). */
  const [audio, setAudio] = useState<{ url: string; seconds: number; peaks: string } | null>(null);
  const rec = useRecorder((m) => setErr(m));
  const stopVoice = async () => {
    const r = await rec.stop();
    if (!r) { setErr("Too short. Hold on a little longer."); return; }
    setBusy("voice"); setErr(null);
    try { setAudio({ url: await upload(r.uri, "voice"), seconds: r.seconds, peaks: r.peaks }); feel.done(); }
    catch (e) { setErr((e as Error).message); }
    setBusy((b) => (b === "voice" ? null : b));
  };
  const say = useToast();
  const people = useContext(People);
  const tag = useMentions(people, meId);
  const others = people.filter((m) => m.id !== meId);
  const [who, setWho] = useState<string[] | null>(null);
  // Who sees it and when it opens are separate choices: opening one never hides the other.
  const [showWho, setShowWho] = useState(start === "people");
  const [showWhen, setShowWhen] = useState(start === "drop" && !seedUnlock);
  const box = useRef<TextInputInstance>(null);
  const linkBox = useRef<TextInputInstance>(null);
  // Focus once the sheet has slid up: focusing while it's still off-screen can leave the keyboard closed.
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => (start === "link" ? linkBox : box).current?.focus(), 450);
    return () => clearTimeout(t);
  }, [open, start]);
  const [showLink, setShowLink] = useState(start === "link");
  const [unlock, setUnlock] = useState<Date | null>(seedUnlock);
  const [linkText, setLinkText] = useState("");
  const [link, setLink] = useState<Link | null>(null);
  const [linkBusy, setLinkBusy] = useState(false);
  const clockNow = useNow(30_000);
  const choices = whenChoices(clockNow);

  // Preview a pasted link after a short pause.
  useEffect(() => {
    const raw = linkText.trim();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!raw || !/\./.test(raw)) { setLink(null); return; }
    let on = true;
    setLinkBusy(true);
    const t = setTimeout(() => {
      api<Link>(`/api/unfurl?url=${encodeURIComponent(raw)}`).then((u) => on && setLink(u)).catch(() => on && setLink(null)).finally(() => on && setLinkBusy(false));
    }, 450);
    return () => { on = false; clearTimeout(t); };
  }, [linkText]);

  const toggle = (id: string) => setWho((w) => { const next = w?.includes(id) ? w.filter((x) => x !== id) : [...(w ?? []), id]; return next.length ? next : null; });
  const send = useCallback(async (uri: string) => {
    setPreview(uri); setPhoto(null); setBusy("photo"); setErr(null);
    try { setPhoto(await upload(uri, "photo")); }
    catch (e) { setErr((e as Error).message); setPreview(null); }
    setBusy((b) => (b === "photo" ? null : b));
  }, []);
  // A photo chosen before the composer opened (Gallery or Camera in the 📎 menu) uploads now, in view.
  const seeded = useRef(false);
  useEffect(() => { if (seedLocal && !seeded.current) { seeded.current = true; send(seedLocal); } }, [seedLocal, send]);
  const pick = async () => {
    try { const uri = await pickPhoto(); if (uri) send(uri); }
    catch (e) { setErr((e as Error).message); }
  };
  const post = async () => {
    setBusy("post"); setErr(null);
    try {
      await api(`/api/circles/${circleId}/posts`, { body: { kind: "moment", text, photoUrl: photo, audioUrl: audio?.url ?? null, audioSeconds: audio?.seconds ?? null, audioPeaks: audio?.peaks ?? null, link: link?.url ?? (linkText.trim() || null), mentions: tag.ids(text), audience: who, unlockAt: unlock?.toISOString() ?? null } });
      feel.done();
      setText(""); setPhoto(null); setAudio(null); setLinkText(""); setLink(null); setBusy(null); onClose(); onPosted();
      say(unlock ? `Surprise set. It opens ${opensAt(unlock.toISOString()).toLowerCase()} 🎁` : who ? `Shared with ${who.length === 1 ? first(others.find((m) => m.id === who[0])?.name) : `${who.length} people`}` : "Shared");
    } catch (e) { setErr((e as Error).message); setBusy(null); }
  };
  const ready = Boolean((text.trim() || photo || audio || linkText.trim()) && busy === null && !rec.recording && !(showWhen && !unlock));
  const surprise = Boolean(unlock) || showWhen;

  return (
    <Sheet open={open} onClose={onClose} title={surprise ? "Surprise drop 🎁" : "New post"} tall>
      {surprise && !unlock && (
        <LinearGradient colors={["#f6b07a", "#e08a9c"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12, marginBottom: 12 }}>
          <T style={{ color: "#fff", fontSize: 14 }}>Put a note, a voice message, a photo or a link in the box. It stays wrapped with a countdown, and opens by itself at the time you pick.</T>
        </LinearGradient>
      )}
      <View style={{ zIndex: 10 }}>
        <MentionList open={tag.open} matches={tag.matches} onPick={(m) => setText(tag.pick(text, m))} />
        <Input
          accessibilityLabel="Write something"
          ref={box}
          multiline
          maxLength={1000}
          value={text}
          onChangeText={(v) => { setText(v); tag.track(v); }}
          onSelectionChange={(e) => tag.onSelection(text, e.nativeEvent.selection.end)}
          placeholder={surprise ? "Write the surprise…" : "What's happening?"}
          placeholderTextColor={C.faint}
          style={{ minHeight: 84, fontSize: 18, color: C.ink, textAlignVertical: "top" }}
        />
      </View>
      {preview ? (
        <View style={{ marginTop: 8, borderRadius: 18, overflow: "hidden" }}>
          <Image source={{ uri: preview }} style={{ width: "100%", height: 240 }} contentFit="cover" />
          {busy === "photo" ? (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,.35)", alignItems: "center", justifyContent: "center", gap: 8 }]}>
              <Spinner light /><T style={{ color: "#fff", fontSize: 14, fontWeight: "600" }}>Adding your photo…</T>
            </View>
          ) : null}
          <Press accessibilityLabel="Remove photo" onPress={() => { setPhoto(null); setPreview(null); }} style={{ position: "absolute", right: 10, top: 10, width: 32, height: 32, borderRadius: 16, backgroundColor: "rgba(0,0,0,.55)", alignItems: "center", justifyContent: "center" }}><X size={16} color="#fff" /></Press>
        </View>
      ) : null}
      {rec.recording ? (
        <Animated.View entering={FadeIn.duration(150)} style={{ marginTop: 10, flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 20, backgroundColor: "#fff", borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, paddingHorizontal: 12, paddingVertical: 8 }}>
          <Press accessibilityLabel="Discard voice note" onPress={() => rec.cancel()} style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: C.sunk }}><Trash2 size={17} color={C.soft} /></Press>
          <RecDot />
          <T style={{ width: 40, fontSize: 15, fontWeight: "600" }}>{mmss(rec.seconds)}</T>
          <LiveBars levels={rec.live} />
          <Press accessibilityLabel="Done recording" onPress={stopVoice} style={{ width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: C.brand }}><Check size={18} color="#fff" /></Press>
        </Animated.View>
      ) : busy === "voice" ? (
        <View style={{ marginTop: 10, flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 20, backgroundColor: C.sunk, paddingHorizontal: 14, paddingVertical: 12 }}><Spinner /><T style={{ fontSize: 14, color: C.soft }}>Adding your voice note…</T></View>
      ) : audio ? (
        <View style={{ marginTop: 2 }}>
          <VoiceNote src={audio.url} seconds={audio.seconds} peaks={audio.peaks} mine />
          <Press onPress={() => setAudio(null)} style={{ marginTop: 6, alignSelf: "flex-end", flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 6 }}><X size={14} color={C.soft} /><T style={{ fontSize: 13, fontWeight: "600", color: C.soft }}>Remove voice note</T></Press>
        </View>
      ) : null}
      {showLink || linkText ? (
        <View style={{ marginTop: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 14, backgroundColor: "#fff", paddingHorizontal: 12, borderWidth: 1, borderColor: C.line }}>
            <Link2 size={17} color={C.brand} />
            <Input ref={linkBox} accessibilityLabel="Link" keyboardType="url" autoCapitalize="none" autoCorrect={false} value={linkText} onChangeText={setLinkText} placeholder="Paste a link" placeholderTextColor={C.faint} style={{ flex: 1, minHeight: 46, fontSize: 16, color: C.ink }} />
            {linkBusy ? <Spinner /> : linkText ? <Press accessibilityLabel="Remove link" onPress={() => { setLinkText(""); setLink(null); }} style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: C.sunk, alignItems: "center", justifyContent: "center" }}><X size={14} color={C.ink} /></Press> : null}
          </View>
          {link ? <LinkCard link={link} /> : null}
        </View>
      ) : null}

      {/* What goes in, who sees it, and when */}
      <View style={{ marginTop: 12, flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Chip onPress={pick} icon={busy === "photo" ? <Spinner /> : <ImagePlus size={16} color={C.brand} />} label={preview ? "Change photo" : "Photo"} />
        <Chip on={Boolean(audio) || rec.recording} onPress={() => { if (rec.recording || busy === "voice") return; if (audio) { setAudio(null); } rec.start(); }} icon={<Mic size={16} color={audio || rec.recording ? "#fff" : C.brand} />} label={audio ? "Re-record" : rec.recording ? "Recording…" : "Voice"} />
        <Chip on={showLink || Boolean(linkText)} onPress={() => { if (showLink) { setShowLink(false); setLinkText(""); setLink(null); } else setShowLink(true); }} icon={<Link2 size={16} color={showLink || linkText ? "#fff" : C.ink} />} label="Link" />
        <Chip on={Boolean(who)} onPress={() => setShowWho(!showWho)} icon={who ? <Lock size={14} color="#fff" /> : <Users size={15} color={C.ink} />} label={who ? (who.length === 1 ? `Only ${first(others.find((m) => m.id === who[0])?.name)}` : `${who.length} people`) : "Everyone"} />
        {unlock ? (
          <LinearGradient colors={["#f6b07a", "#e08a9c"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ minHeight: 38, borderRadius: 999, paddingLeft: 14, paddingRight: 6, flexDirection: "row", alignItems: "center", gap: 6 }}>
            <T style={{ color: "#fff", fontSize: 14, fontWeight: "600" }}>🎁 {opensAt(unlock.toISOString())}</T>
            <Press accessibilityLabel="Change when it opens" onPress={() => { setUnlock(null); setShowWhen(true); }} style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: "rgba(255,255,255,.25)", alignItems: "center", justifyContent: "center" }}><X size={14} color="#fff" /></Press>
          </LinearGradient>
        ) : (
          <Chip on={showWhen} onPress={() => setShowWhen(!showWhen)} label="🎁 Surprise" />
        )}
      </View>
      {showWho && (
        <Animated.View entering={FadeInDown.duration(200)} style={{ marginTop: 8, borderRadius: 18, backgroundColor: "#fff", padding: 12, flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          <Chip on={!who} onPress={() => setWho(null)} icon={<Users size={14} color={who ? C.ink : "#fff"} />} label="Everyone" style={{ backgroundColor: who ? C.sunk : C.brand }} />
          {others.map((m) => {
            const on = who?.includes(m.id);
            return (
              <Press key={m.id} onPress={() => toggle(m.id)} accessibilityState={{ selected: Boolean(on) }} style={{ flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, paddingVertical: 4, paddingLeft: 4, paddingRight: 12, backgroundColor: on ? C.brand : C.sunk }}>
                <Avatar p={m} size={26} />
                <T style={{ fontSize: 14, fontWeight: "500", color: on ? "#fff" : C.ink }}>{first(m.name)}</T>
              </Press>
            );
          })}
          <T style={{ width: "100%", paddingTop: 4, fontSize: 12, color: C.faint }}>{who ? "Only they will see it, its replies, and get notified." : "Everyone in the circle sees it."}</T>
        </Animated.View>
      )}
      {showWhen && !unlock && (
        <Animated.View entering={FadeInDown.duration(200)} style={{ marginTop: 8, borderRadius: 18, backgroundColor: "#fff", padding: 12 }}>
          <T style={{ fontSize: 12, fontWeight: "600", letterSpacing: 1, textTransform: "uppercase", color: C.faint }}>Opens in</T>
          <View style={{ marginTop: 6, flexDirection: "row", gap: 6 }}>
            {choices.soon.map((x) => (
              <Press key={x.label} onPress={() => { setUnlock(x.t); setShowWhen(false); }} style={{ flex: 1, borderRadius: 12, backgroundColor: C.warmSoft, paddingVertical: 10, alignItems: "center" }}>
                <T style={{ fontSize: 14, fontWeight: "600", color: "#7a4512" }}>{x.label}</T>
              </Press>
            ))}
          </View>
          <T style={{ marginTop: 12, fontSize: 12, fontWeight: "600", letterSpacing: 1, textTransform: "uppercase", color: C.faint }}>Or on</T>
          <View style={{ marginTop: 6, flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {choices.later.map((x) => <Chip key={x.label} label={x.label} onPress={() => { setUnlock(x.t); setShowWhen(false); }} style={{ backgroundColor: C.warmSoft }} />)}
          </View>
          <ExactTime min={new Date(clockNow + 120_000)} onPick={(d) => { setUnlock(d); setShowWhen(false); }} />
        </Animated.View>
      )}
      {err ? <T style={{ marginTop: 8, fontSize: 14, color: C.sos }}>{err}</T> : null}
      <Press onPress={post} disabled={!ready} style={{ marginTop: 16 }}>
        <LinearGradient colors={unlock ? ["#f08a5d", "#e0577a"] : [C.brand, C.brand]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ minHeight: 52, borderRadius: 999, alignItems: "center", justifyContent: "center", paddingHorizontal: 20 }}>
          {busy === "post" ? <Spinner light /> : <T style={{ color: "#fff", fontSize: 16, fontWeight: "600" }}>{busy === "photo" ? "Adding your photo…" : unlock ? `Wrap it 🎁 · opens ${opensAt(unlock.toISOString()).toLowerCase()}` : showWhen ? "Pick when it opens" : "Post"}</T>}
        </LinearGradient>
      </Press>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ pieces of a card */

function Reactions({ p, meId, onReact }: { p: Post; meId: string; onReact: (e: string) => void }) {
  const [picking, setPicking] = useState(false);
  const mine = p.reactions.find((r) => r.userId === meId)?.emoji;
  const used = EMOJI.filter((e) => p.reactions.some((r) => r.emoji === e));
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, flexShrink: 1 }}>
      {used.map((e) => (
        <Press key={e} scale={1.1} accessibilityLabel={`React ${e}`} accessibilityState={{ selected: mine === e }} onPress={() => onReact(e)} style={{ height: 30, borderRadius: 15, paddingHorizontal: 9, flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: mine === e ? C.brandSoft : C.bg, borderWidth: 1, borderColor: mine === e ? "rgba(29,90,69,.35)" : "transparent" }}>
          <T allowFontScaling={false} style={{ fontSize: 14 }}>{e}</T>
          <T style={{ fontSize: 12, fontWeight: "600", color: mine === e ? C.brandInk : C.soft }}>{p.reactions.filter((r) => r.emoji === e).length}</T>
        </Press>
      ))}
      {picking ? (
        <Animated.View entering={ZoomIn.duration(160)} style={[{ height: 36, borderRadius: 18, backgroundColor: "#fff", paddingHorizontal: 4, flexDirection: "row", alignItems: "center", borderWidth: StyleSheet.hairlineWidth, borderColor: C.line }, shadow(4, 16, 0.12)]}>
          {EMOJI.map((e) => <Press key={e} scale={1.25} accessibilityLabel={`React ${e}`} onPress={() => { setPicking(false); onReact(e); }} style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center" }}><T allowFontScaling={false} style={{ fontSize: 18 }}>{e}</T></Press>)}
        </Animated.View>
      ) : (
        <Press accessibilityLabel="Add a reaction" onPress={() => { feel.tap(); setPicking(true); }} style={{ height: 30, width: 34, borderRadius: 15, alignItems: "center", justifyContent: "center" }}><SmilePlus size={18} color={C.faint} /></Press>
      )}
    </View>
  );
}

/** Photos run edge to edge across the card, like a print. */
function Photo({ src }: { src: string }) {
  const [ratio, setRatio] = useState(4 / 3);
  return <Image source={{ uri: abs(src)! }} onLoad={(e) => setRatio(Math.max(0.8, Math.min(1.9, e.source.width / e.source.height)))} style={{ marginTop: 14, marginHorizontal: -16, aspectRatio: ratio, maxHeight: 480, backgroundColor: C.sunk }} contentFit="cover" transition={250} />;
}

function Body({ p, me, clamp }: { p: Post; me: Person; clamp: boolean }) {
  const people = useContext(People);
  const clockNow = useNow(5_000);
  const mineDrop = p.unlockAt && p.author.id === me.id && new Date(p.unlockAt).getTime() > clockNow;
  const [more, setMore] = useState(false);
  const long = (p.text?.length ?? 0) > 320;
  const who = p.author.id === me.id ? "You" : first(p.author.name);
  const contents = (
    <>
      {p.text ? <Rich text={p.text} members={people} numberOfLines={clamp && long && !more ? 6 : undefined} style={{ marginTop: p.unlockAt ? 0 : 12, fontSize: 16, lineHeight: 23, color: C.ink }} /> : null}
      {clamp && long && !more ? <Press onPress={() => setMore(true)} style={{ marginTop: 4 }}><T style={{ fontSize: 14, fontWeight: "600", color: C.soft }}>Show more</T></Press> : null}
      {p.audioUrl ? <VoiceNote src={p.audioUrl} seconds={p.audioSeconds} peaks={p.audioPeaks} mine={p.author.id === me.id} /> : null}
      {p.photoUrl ? (p.unlockAt ? <Image source={{ uri: abs(p.photoUrl)! }} style={{ marginTop: 12, width: "100%", aspectRatio: 4 / 3, borderRadius: 14, backgroundColor: C.sunk }} contentFit="cover" /> : <Photo src={p.photoUrl} />) : null}
      {p.link ? <LinkCard link={p.link} /> : null}
    </>
  );
  // A surprise keeps its box: everything inside sits in the opened gift.
  if (p.unlockAt) {
    const opened = new Date(p.unlockAt).getTime() <= clockNow;
    return (
      <LinearGradient colors={WRAP} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ marginTop: 14, borderRadius: 18, padding: 1.5 }}>
        <View style={{ borderRadius: 17, backgroundColor: "#fffaf6", paddingHorizontal: 14, paddingBottom: 14, paddingTop: 11, overflow: "hidden" }}>
          <View style={{ marginBottom: 10, flexDirection: "row", alignItems: "center", gap: 7 }}>
            <T style={{ fontSize: 14 }}>🎁</T>
            <T style={{ flex: 1, fontSize: 12, fontWeight: "600", color: "#9a4434", letterSpacing: 0.1 }}>
              {mineDrop ? `Your surprise · opens for them ${opensAt(p.unlockAt).toLowerCase()}` : opened ? `Surprise from ${p.author.id === me.id ? "you" : first(p.author.name)} · opened ${clock(p.unlockAt)}` : "Surprise drop"}
            </T>
          </View>
          {mineDrop ? <View style={{ marginTop: -4, marginBottom: 8 }}><DropBanner unlockAt={p.unlockAt} /></View> : null}
          {contents}
        </View>
      </LinearGradient>
    );
  }
  const map = p.kind === "checkin" && !p.photoUrl && p.lat != null && p.lng != null ? staticMap(p.lat, p.lng) : null;
  return (
    <>
      {p.kind === "answer" && p.prompt ? <T style={{ marginTop: 12, borderLeftWidth: 3, borderColor: C.warm, paddingLeft: 12, fontSize: 14, color: C.soft }}>{p.prompt}</T> : null}
      {p.kind === "checkin" ? (
        <View style={{ marginTop: 12, alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 999, backgroundColor: C.brandSoft, paddingVertical: 5, paddingLeft: 5, paddingRight: 12 }}>
          <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: C.brand, alignItems: "center", justifyContent: "center" }}><T style={{ color: "#fff", fontSize: 11, fontWeight: "700" }}>✓</T></View>
          <T style={{ fontSize: 14, fontWeight: "600", color: C.brandInk }}>{who === "You" ? "You're" : `${who} is`} okay{p.placeName ? ` · ${p.placeName}` : ""}</T>
        </View>
      ) : null}
      {contents}
      {screenSnap(p) ? <SnapshotCard s={screenSnap(p)!} /> : null}
      {map ? <Image source={{ uri: map }} accessibilityLabel="Where they checked in" style={{ marginTop: 14, marginHorizontal: -16, height: 140, backgroundColor: C.sunk }} contentFit="cover" /> : null}
    </>
  );
}

/** Who and when, in two quiet lines. */
function Header({ p, me, onDelete }: { p: Post; me: Person; onDelete?: () => void }) {
  const aud = audienceLabel(p, me.id, useContext(People));
  const { admin, report } = useContext(Mod);
  const [menu, setMenu] = useState(false);
  const [sure, setSure] = useState<"delete" | "report" | null>(null);
  const mine = p.author.id === me.id;
  const canDelete = Boolean(onDelete) && (mine || admin);
  const canReport = !mine && Boolean(onDelete) && !p.id.startsWith("tmp-");
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 11, zIndex: 5 }}>
      <Avatar p={p.author} size={38} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <T numberOfLines={1} style={{ fontSize: 15, fontWeight: "600", letterSpacing: -0.1 }}>{mine ? "You" : p.author.name}</T>
        <View style={{ marginTop: 1, flexDirection: "row", alignItems: "center", gap: 6 }}>
          <T style={{ fontSize: 12, color: C.faint }}>{p.id.startsWith("tmp-") ? "Sending…" : ago(p.createdAt)}</T>
          {aud ? <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}><Lock size={10} color={C.faint} /><T numberOfLines={1} style={{ fontSize: 12, color: C.faint }}>{aud}</T></View> : null}
        </View>
      </View>
      {canDelete || canReport ? (
        <View>
          <Press accessibilityLabel="More" onPress={() => { setMenu(!menu); setSure(null); }} style={{ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", marginRight: -6 }}><MoreHorizontal size={19} color={C.faint} /></Press>
          {menu ? (
            <Animated.View entering={ZoomIn.duration(150)} style={[{ position: "absolute", right: 0, top: 38, width: 210, borderRadius: 14, backgroundColor: "#fff", borderWidth: StyleSheet.hairlineWidth, borderColor: C.line }, shadow(12, 32, 0.18)]}>
              {canReport ? (
                <Press onPress={() => { if (sure === "report") { setMenu(false); report(p); } else { feel.warn(); setSure("report"); } }} style={{ paddingHorizontal: 16, paddingVertical: 13 }}>
                  <T style={{ fontSize: 15, fontWeight: "500", color: C.ink }}>{sure === "report" ? "Tap again to report" : "Report post"}</T>
                </Press>
              ) : null}
              {canDelete ? (
                <Press onPress={() => { if (sure === "delete") { setMenu(false); onDelete!(); } else { feel.warn(); setSure("delete"); } }} style={{ paddingHorizontal: 16, paddingVertical: 13, borderTopWidth: canReport ? StyleSheet.hairlineWidth : 0, borderTopColor: C.line }}>
                  <T style={{ fontSize: 15, fontWeight: "500", color: C.sos }}>{sure === "delete" ? "Tap again to delete" : mine ? "Delete post" : "Delete for everyone"}</T>
                </Press>
              ) : null}
            </Animated.View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** One post: a white card on the warm page, with room around it to breathe. */
function OpenCard({ p, me, onOpen, onReact, onDelete }: { p: Post; me: Person; onOpen: () => void; onReact: (e: string) => void; onDelete: () => void }) {
  const repliers = [...new Map(p.comments.map((c) => [c.author.id, c.author])).values()].slice(-3);
  return (
    <Animated.View entering={FadeIn.duration(250)} layout={LinearTransition.springify().damping(30)}>
      <Pressable onPress={onOpen} style={({ pressed }) => [{ borderRadius: 22, backgroundColor: "#fff", paddingHorizontal: 16, paddingTop: 15, paddingBottom: 10, overflow: "hidden", borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(22,32,27,.08)", opacity: pressed ? 0.96 : 1 }, Platform.OS === "ios" ? shadow(4, 14, 0.05) : null]}>
        <Header p={p} me={me} onDelete={onDelete} />
        <Body p={p} me={me} clamp />
        <View style={{ marginTop: 12, minHeight: 34, flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Reactions p={p} meId={me.id} onReact={onReact} />
          <View style={{ flex: 1 }} />
          <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
            {repliers.length ? <View style={{ flexDirection: "row" }}>{repliers.map((a, i) => <View key={a.id} style={{ marginLeft: i ? -6 : 0 }}><Avatar p={a} size={20} ring={1.5} /></View>)}</View> : null}
            <MessageCircle size={16} color={p.comments.length ? C.brand : C.faint} />
            <T style={{ fontSize: 13, fontWeight: "600", color: p.comments.length ? C.brand : C.faint }}>{p.comments.length ? p.comments.length : "Reply"}</T>
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
}

function PostCard({ p, me, onOpen, onReact, onDelete, onUnwrap, wrapped }: { p: Post; me: Person; onOpen: () => void; onReact: (e: string) => void; onDelete: () => void; onUnwrap: () => Promise<void>; wrapped: boolean }) {
  const people = useContext(People);
  const forNames = p.audience ? p.audience.map((id) => first(people.find((m) => m.id === id)?.name)).join(", ") : null;
  // Wrapped for everyone until the moment, the writer included.
  if (p.locked || wrapped) return <SealedDrop p={p} me={me} onOpen={onUnwrap} forNames={forNames} />;
  // Still on its way to the server: shown, but not tappable for a moment.
  if (p.id.startsWith("tmp-")) return <View style={{ opacity: 0.75 }}><OpenCard p={p} me={me} onOpen={() => {}} onReact={() => {}} onDelete={() => {}} /></View>;
  return <OpenCard p={p} me={me} onOpen={onOpen} onReact={onReact} onDelete={onDelete} />;
}

/** How each kind of event looks: a tinted badge, so the row reads at a glance. */
const EVENT: Record<string, { icon: string; bg: string }> = {
  arrived: { icon: "📍", bg: C.brandSoft },
  left: { icon: "👋", bg: C.sunk },
  joined: { icon: "🎉", bg: C.warmSoft },
  sos: { icon: "🚨", bg: C.sosSoft },
};

/**
 * Arrivals, departures, joins and SOS history, gathered on one soft card:
 * lighter than a post, but with a surface of its own so it reads cleanly.
 */
function Activity({ items, me }: { items: Post[]; me: Person }) {
  return (
    <View style={{ borderRadius: 20, backgroundColor: "rgba(255,255,255,.72)", borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(22,32,27,.08)", paddingHorizontal: 14, paddingVertical: 4 }}>
      {items.map((p, i) => {
        const who = p.author.id === me.id ? "You" : first(p.author.name);
        const e = EVENT[p.kind] ?? EVENT.joined;
        const sos = p.kind === "sos";
        const line =
          p.kind === "arrived" ? <>arrived at <T style={{ fontWeight: "600", color: C.brand }}>{p.placeName}</T>{driveOf(p) ? <T style={{ color: C.soft }}>{` · ${driveOf(p)!.min} min drive`}</T> : null}</>
          : p.kind === "left" ? <>left <T style={{ fontWeight: "600" }}>{p.placeName}</T></>
          : p.kind === "joined" ? p.text ?? "joined"
          : <>sent an SOS{p.placeName ? ` near ${p.placeName}` : ""}</>;
        return (
          <View key={p.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderColor: C.line }}>
            <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: e.bg, alignItems: "center", justifyContent: "center" }}>
              <T allowFontScaling={false} style={{ fontSize: 14 }}>{e.icon}</T>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T numberOfLines={2} style={{ fontSize: 14, color: C.soft }}><T style={{ fontWeight: "600", color: C.ink }}>{who}</T> {line}</T>
              {sos ? (
                <View style={{ marginTop: 4, alignSelf: "flex-start", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: p.resolvedAt ? C.brandSoft : C.sosSoft }}>
                  <T style={{ fontSize: 12, fontWeight: "600", color: p.resolvedAt ? C.brand : C.sos }}>{p.resolvedAt ? "Safe now" : "Still open"}</T>
                </View>
              ) : null}
            </View>
            <T style={{ fontSize: 12, color: C.faint }}>{clock(p.createdAt)}</T>
          </View>
        );
      })}
    </View>
  );
}

/* ------------------------------------------------------------------ the reveal */

/** Soft light turning slowly behind the gift. */
function Rays({ dim }: { dim: boolean }) {
  const r = useSharedValue(0);
  const o = useSharedValue(1);
  useEffect(() => { r.set(withRepeat(withTiming(360, { duration: 24_000, easing: Easing.linear }), -1)); }, [r]);
  useEffect(() => { o.set(withTiming(dim ? 0.35 : 1, { duration: 600 })); }, [dim, o]);
  const st = useAnimatedStyle(() => ({ opacity: o.value, transform: [{ rotate: `${r.value}deg` }] }));
  const wedges = Array.from({ length: 15 }, (_, i) => {
    const a = (i * 24 * Math.PI) / 180, b = ((i * 24 + 9) * Math.PI) / 180;
    return `M500 500 L${500 + 700 * Math.cos(a)} ${500 + 700 * Math.sin(a)} L${500 + 700 * Math.cos(b)} ${500 + 700 * Math.sin(b)} Z`;
  });
  return (
    <Animated.View pointerEvents="none" style={[{ position: "absolute", width: 1000, height: 1000, left: "50%", top: "50%", marginLeft: -500, marginTop: -500 }, st]}>
      <Svg width={1000} height={1000}>{wedges.map((d, i) => <Path key={i} d={d} fill="rgba(255,255,255,.22)" />)}</Svg>
    </Animated.View>
  );
}

/** The gift fills the screen, shakes harder and harder, bursts, and the surprise rises. */
function Reveal({ p, me, onClose, onReact, onReply }: { p: Post | null; me: Person; onClose: () => void; onReact: (e: string) => void; onReply: () => void }) {
  const [phase, setPhase] = useState<"shake" | "burst" | "show">("shake");
  const [shaken, setShaken] = useState(false);
  const people = useContext(People);
  const insets = useSafeAreaInsets();
  const id = p?.id ?? null;
  const rot = useSharedValue(0), sc = useSharedValue(0.3), ty = useSharedValue(0), flash = useSharedValue(0), card = useSharedValue(0);

  useEffect(() => {
    if (!id) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPhase("shake"); setShaken(false);
    sc.set(0.3); rot.set(-10); ty.set(0); flash.set(0); card.set(0);
    sc.set(withSequence(withSpring(1, SPRING), withTiming(1.15, { duration: 1000, easing: Easing.in(Easing.quad) })));
    rot.set(withSequence(...[0, -4, 4, -7, 7, -10, 10, -13, 13, -15, 15, 0].map((v, i) => withTiming(v, { duration: i < 4 ? 140 : 80 }))));
    ty.set(withSequence(withTiming(-4, { duration: 200 }), withTiming(0, { duration: 150 }), withTiming(-8, { duration: 200 }), withTiming(0, { duration: 150 }), withTiming(-12, { duration: 200 }), withTiming(0, { duration: 150 })));
    // Small ticks in the hand, closer together as it shakes harder.
    const ticks = [0, 350, 620, 820, 970, 1080].map((ms) => setTimeout(() => feel.tap(), ms));
    const t = setTimeout(() => setShaken(true), 1200);
    return () => { clearTimeout(t); ticks.forEach(clearTimeout); };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const ready = Boolean(p && !p.locked);
  useEffect(() => {
    if (!shaken || !ready || phase !== "shake") return;
    feel.firm();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPhase("burst");
    sc.set(withSequence(withTiming(1.6, { duration: 250 }), withTiming(0, { duration: 250 })));
    rot.set(withTiming(40, { duration: 500 }));
    flash.set(withSequence(withTiming(0.9, { duration: 140 }), withTiming(0, { duration: 410 })));
  }, [shaken, ready, phase, sc, rot, flash]);
  useEffect(() => {
    if (phase !== "burst") return;
    const t = setTimeout(() => { setPhase("show"); feel.done(); card.set(withSpring(1, { damping: 20, stiffness: 260 })); }, 650);
    return () => clearTimeout(t);
  }, [phase, card]);

  const gift = useAnimatedStyle(() => ({ transform: [{ translateY: ty.value }, { rotate: `${rot.value}deg` }, { scale: sc.value }] }));
  const flashSt = useAnimatedStyle(() => ({ opacity: flash.value }));
  const cardSt = useAnimatedStyle(() => ({ opacity: card.value, transform: [{ perspective: 900 }, { translateY: 40 * (1 - card.value) }, { scale: 0.7 + 0.3 * card.value }, { rotateX: `${70 * (1 - card.value)}deg` }] }));
  const mine = p?.reactions.find((r) => r.userId === me.id)?.emoji ?? null;

  return (
    <Modal visible={Boolean(p)} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      {p ? (
        <LinearGradient colors={["#fff1e2", "#ffd2b8", "#f5a0a8", "#d9739f"]} locations={[0, 0.38, 0.72, 1]} style={{ flex: 1, overflow: "hidden" }}>
          <Rays dim={phase === "show"} />
          <Press accessibilityLabel="Close" onPress={onClose} style={{ position: "absolute", right: 16, top: Math.max(insets.top, 14), zIndex: 10, width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,255,255,.6)", alignItems: "center", justifyContent: "center" }}><X size={20} color={C.ink} /></Press>

          {phase !== "show" ? (
            <View style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }]}>
              <Animated.Text allowFontScaling={false} style={[{ fontSize: 150, lineHeight: 175 }, gift]}>🎁</Animated.Text>
              <Burst show={phase === "burst"} count={24} spread={110} />
              <Burst show={phase === "burst"} count={14} spread={60} />
              {phase === "shake" ? <Animated.View entering={FadeIn.delay(300)}><T style={{ marginTop: 16, fontSize: 17, fontWeight: "600", color: "#5a1d2b" }}>{p.author.id === me.id ? "Your surprise is opening…" : `A surprise from ${first(p.author.name)}…`}</T></Animated.View> : null}
            </View>
          ) : (
            <ScrollView contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 24, paddingTop: Math.max(insets.top, 14) + 8, paddingBottom: Math.max(insets.bottom, 20) }}>
              <Animated.View entering={FadeInDown.springify()} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingRight: 48 }}>
                <Avatar p={p.author} size={52} ring={3} />
                <View style={{ flex: 1 }}>
                  <T style={{ fontSize: 12, fontWeight: "600", letterSpacing: 1.5, textTransform: "uppercase", color: "#8a3346" }}>{p.author.id === me.id ? "Your surprise just opened" : "A surprise from"}</T>
                  <T numberOfLines={1} style={{ fontSize: 22, fontWeight: "700", color: "#3d0f1b" }}>{p.author.id === me.id ? "Everyone can see it now" : p.author.name}</T>
                </View>
              </Animated.View>
              <View style={{ flex: 1, justifyContent: "center", paddingVertical: 36 }}>
                <Animated.View style={[{ width: "100%", maxWidth: 420, alignSelf: "center" }, cardSt]}>
                  <LinearGradient colors={WRAP} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[{ borderRadius: 28, padding: 3 }, shadow(30, 60, 0.35)]}>
                    <View style={{ borderRadius: 25, backgroundColor: "#fffaf6", paddingHorizontal: 20, paddingBottom: 24, paddingTop: 40, overflow: "hidden" }}>
                      <LinearGradient colors={WRAP} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ position: "absolute", left: 0, right: 0, top: 0, height: 10 }} />
                      {p.text ? <Rich text={p.text} members={people} style={{ textAlign: "center", fontSize: 26, fontWeight: "600", lineHeight: 33, letterSpacing: -0.4, color: "#3d0f1b" }} /> : null}
                      {p.photoUrl ? <Image source={{ uri: abs(p.photoUrl)! }} style={{ marginTop: p.text ? 20 : 0, width: "100%", height: 320, borderRadius: 18 }} contentFit="cover" /> : null}
                      {p.audioUrl ? <VoiceNote src={p.audioUrl} seconds={p.audioSeconds} peaks={p.audioPeaks} /> : null}
                      {p.link ? <LinkCard link={p.link} /> : null}
                    </View>
                  </LinearGradient>
                  <View style={[{ position: "absolute", top: -28, alignSelf: "center", width: 56, height: 56, borderRadius: 28, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" }, shadow(8, 20, 0.3)]}><T allowFontScaling={false} style={{ fontSize: 30 }}>🎁</T></View>
                </Animated.View>
              </View>
              <View style={{ flexDirection: "row", justifyContent: "center", gap: 8 }}>
                {EMOJI.map((e) => (
                  <Press key={e} scale={1.2} accessibilityLabel={`React ${e}`} accessibilityState={{ selected: mine === e }} onPress={() => { feel.tap(); onReact(e); }} style={{ width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: mine === e ? "#fff" : "rgba(255,255,255,.55)", borderWidth: 2, borderColor: mine === e ? "#d23a57" : "transparent" }}>
                    <T allowFontScaling={false} style={{ fontSize: 24 }}>{e}</T>
                  </Press>
                ))}
              </View>
              <Button title={`Reply to ${first(p.author.name)}`} onPress={onReply} color="#3d0f1b" style={{ marginTop: 16 }} />
            </ScrollView>
          )}
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: "#fff" }, flashSt]} />
        </LinearGradient>
      ) : null}
    </Modal>
  );
}

/* ------------------------------------------------------------------ the conversation */

function Thread({ p, me, onClose, onReact, onReply, onDelete }: { p: Post | null; me: Person; onClose: () => void; onReact: (e: string) => void; onReply: (t: string, mentions: string[]) => Promise<void>; onDelete: () => void }) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const people = useContext(People);
  const tag = useMentions(people, me.id);
  const count = p?.comments.length ?? 0;
  const mine = p?.reactions.find((r) => r.userId === me.id)?.emoji ?? null;
  const send = async () => {
    const t = text.trim();
    if (!t || sending) return;
    setSending(true); setText("");
    const ids = tag.ids(t);
    tag.reset();
    await onReply(t, ids);
    setSending(false);
  };
  const footer = p ? (
    <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8, borderTopWidth: 1, borderColor: C.line, paddingHorizontal: 16, paddingTop: 10, zIndex: 10 }}>
      <MentionList open={tag.open} matches={tag.matches} onPick={(m) => setText(tag.pick(text, m))} />
      <Avatar p={me} size={36} />
      <Input accessibilityLabel="Reply" multiline value={text} maxLength={500} onChangeText={(v) => { setText(v); tag.track(v); }} onSelectionChange={(e) => tag.onSelection(text, e.nativeEvent.selection.end)} placeholder={`Reply to ${p.author.id === me.id ? "everyone" : first(p.author.name)}…`} placeholderTextColor={C.faint} style={{ flex: 1, maxHeight: 112, minHeight: 42, borderRadius: 21, backgroundColor: "#fff", borderWidth: 1, borderColor: C.line, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10, fontSize: 16, color: C.ink }} />
      <Press accessibilityLabel="Send reply" disabled={!text.trim() || sending} onPress={send} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: C.brand, alignItems: "center", justifyContent: "center" }}><ArrowUp size={20} color="#fff" /></Press>
    </View>
  ) : null;
  return (
    <Sheet open={Boolean(p)} onClose={onClose} footer={footer} tall>
      {p ? (
        <View>
          <Header p={p} me={me} onDelete={() => { onClose(); onDelete(); }} />
          <Body p={p} me={me} clamp={false} />
          <View style={{ marginTop: 16, flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {EMOJI.map((e) => {
              const n = p.reactions.filter((r) => r.emoji === e).length;
              return (
                <Press key={e} scale={1.15} accessibilityLabel={`React ${e}`} accessibilityState={{ selected: mine === e }} onPress={() => onReact(e)} style={{ height: 40, borderRadius: 999, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: mine === e ? C.brandSoft : C.card, borderWidth: 1.5, borderColor: mine === e ? C.brand : "transparent" }}>
                  <T allowFontScaling={false} style={{ fontSize: 17 }}>{e}</T>{n > 0 ? <T style={{ fontSize: 13, fontWeight: "600" }}>{n}</T> : null}
                </Press>
              );
            })}
          </View>
          <T style={{ marginTop: 24, marginBottom: 4, fontSize: 13, fontWeight: "600", letterSpacing: 1, textTransform: "uppercase", color: C.faint }}>{count ? `${count} ${count === 1 ? "reply" : "replies"}` : "No replies yet"}</T>
          {p.comments.map((c) => (
            <Animated.View key={c.id} entering={FadeInDown.duration(200)} style={{ flexDirection: "row", alignItems: "flex-start", gap: 10, paddingVertical: 8 }}>
              <Avatar p={c.author} size={32} />
              <View style={{ flex: 1 }}>
                <T style={{ fontSize: 13 }}><T style={{ fontSize: 13, fontWeight: "600" }}>{c.author.id === me.id ? "You" : c.author.name}</T><T style={{ fontSize: 13, color: C.faint }}> · {ago(c.createdAt).replace(" ago", "")}</T></T>
                <Rich text={c.text} members={people} style={{ marginTop: 2, fontSize: 16, lineHeight: 22 }} />
              </View>
            </Animated.View>
          ))}
        </View>
      ) : null}
    </Sheet>
  );
}

/* ------------------------------------------------------------------ space */

type Compose = { text: string; local?: string | null; n: number; start?: ComposeStart; unlock?: Date | null };

export function Space({ state, me, refreshKey, bell, focusPost, onFocused, onCheckin, preset, onPresetUsed, onGames }: { state: CircleState; me: Person; refreshKey: number; bell?: React.ReactNode; focusPost?: string | null; onFocused?: () => void; onCheckin?: () => void; preset?: { unlock: Date; text: string; n: number } | null; onPresetUsed?: () => void; onGames?: () => void }) {
  const say = useToast();
  const insets = useSafeAreaInsets();
  const kb = useKeyboard();
  const [compose, setComposeState] = useState<Compose>({ text: "", n: 0 });
  const [attach, setAttach] = useState(false);
  const [composing, setComposing] = useState(false);
  const setCompose = (c: Compose) => { setComposeState(c); setComposing(true); setAttach(false); };
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const scroller = useRef<ScrollViewInstance>(null);
  const toTop = () => scroller.current?.scrollTo({ y: 0, animated: true });

  // From the calendar: "Leave a surprise" arrives here with its date filled in.
  const usedPreset = useRef<number | null>(null);
  useEffect(() => {
    if (!preset || usedPreset.current === preset.n) return;
    usedPreset.current = preset.n;
    setCompose({ text: preset.text, n: Date.now(), start: "drop", unlock: preset.unlock });
    onPresetUsed?.();
  });

  // Surprises stay wrapped on each phone until that person opens them, so everyone gets the reveal.
  const [revealed, setRevealed] = useState<Set<string>>(() => { try { return new Set(JSON.parse(pref.get("fc_revealed") ?? "[]")); } catch { return new Set(); } });
  const [revealId, setRevealId] = useState<string | null>(null);
  const unrevealed = (p: Post) => Boolean(p.unlockAt && !revealed.has(p.id));
  const markRevealed = (id: string) => setRevealed((s) => { const n = new Set(s).add(id); pref.set("fc_revealed", JSON.stringify([...n].slice(-300))); return n; });

  /**
   * What you've just done, kept on screen until the server has it: new posts, your reaction,
   * your reply, a deletion. Everything answers the tap at once; the network catches up behind.
   */
  const local = useRef({ posts: [] as Post[], rx: new Map<string, { list: Post["reactions"]; until: number }>(), cm: new Map<string, Post["comments"]>(), gone: new Map<string, number>() });
  const merge = useCallback((fresh: Feed): Feed => {
    const L = local.current, now = Date.now();
    for (const [id, until] of L.gone) if (until < now) L.gone.delete(id);
    for (const [id, o] of L.rx) if (o.until < now) L.rx.delete(id);
    // A post being sent shows until the server returns it.
    L.posts = L.posts.filter((t) => !fresh.posts.some((p) => p.author.id === t.author.id && p.text === t.text && Math.abs(new Date(p.createdAt).getTime() - new Date(t.createdAt).getTime()) < 120_000));
    const posts = fresh.posts.filter((p) => !L.gone.has(p.id)).map((p) => {
      const rx = L.rx.get(p.id);
      const pending = (L.cm.get(p.id) ?? []).filter((c) => !p.comments.some((s) => s.author.id === c.author.id && s.text === c.text));
      if (pending.length) L.cm.set(p.id, pending); else L.cm.delete(p.id);
      return rx || pending.length ? { ...p, reactions: rx ? rx.list : p.reactions, comments: [...p.comments, ...pending] } : p;
    });
    return { ...fresh, posts: [...L.posts, ...posts] };
  }, []);
  const { data, refresh, setData } = usePoll<Feed>(`/api/circles/${state.circle.id}/posts`, 12_000, merge);
  const [older, setOlder] = useState<Post[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);
  const [end, setEnd] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [pulling, setPulling] = useState(false);

  useEffect(() => { if (refreshKey) refresh(); }, [refreshKey, refresh]);

  const posts = useMemo(() => [...(data?.posts ?? []), ...older.filter((o) => !data?.posts.some((p) => p.id === o.id))], [data, older]);
  const opened = posts.find((p) => p.id === open) ?? null;

  // Arriving from a notification: open that post (a surprise arrives as its reveal).
  const handled = useRef<string | null>(null);
  const fetched = useRef<string | null>(null);
  const [checked, setChecked] = useState<string | null>(null);
  useEffect(() => {
    if (!focusPost || !data || handled.current === focusPost) return;
    const hit = posts.find((p) => p.id === focusPost);
    if (hit) {
      handled.current = focusPost;
      const isSurprise = hit.unlockAt && !revealed.has(hit.id) && new Date(hit.unlockAt).getTime() <= Date.now() + 2000;
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (isSurprise) setRevealId(focusPost); else setOpen(focusPost);
      onFocused?.();
    } else if (fetched.current !== focusPost) {
      fetched.current = focusPost;
      refresh().then(() => setChecked(focusPost));
    } else if (checked === focusPost) {
      handled.current = focusPost;
      onFocused?.();
    }
  }, [focusPost, data, posts, onFocused, refresh, checked, revealed]);

  /** Apply a change to one post everywhere it lives, so the screen answers the tap instantly. */
  const edit = useCallback((id: string, f: (p: Post) => Post | null) => {
    setData((d) => (d ? { ...d, posts: d.posts.map((p) => (p.id === id ? f(p) : p)).filter(Boolean) as Post[] } : d));
    setOlder((o) => o.map((p) => (p.id === id ? f(p) : p)).filter(Boolean) as Post[]);
  }, [setData]);

  const react = useCallback(async (p: Post, emoji: string) => {
    const mine = p.reactions.find((r) => r.userId === me.id)?.emoji;
    const next = mine === emoji ? null : emoji;
    feel.tap();
    const list = [...p.reactions.filter((r) => r.userId !== me.id), ...(next ? [{ userId: me.id, emoji: next }] : [])];
    local.current.rx.set(p.id, { list, until: Date.now() + 15_000 });
    edit(p.id, (x) => ({ ...x, reactions: list }));
    // No reload: the next regular refresh confirms it, and until then yours stays put.
    await api(`/api/posts/${p.id}/react`, { body: { emoji: next } }).catch(() => { local.current.rx.delete(p.id); say("Couldn't save that"); refresh(); });
  }, [edit, me.id, refresh, say]);

  const reply = useCallback(async (p: Post, text: string, mentions: string[]) => {
    const temp = { id: `tmp-${Date.now()}`, text, createdAt: new Date().toISOString(), author: me };
    local.current.cm.set(p.id, [...(local.current.cm.get(p.id) ?? []), temp]);
    edit(p.id, (x) => ({ ...x, comments: [...x.comments, temp] }));
    const ok = await api(`/api/posts/${p.id}/comments`, { body: { text, mentions } }).then(() => true).catch(() => false);
    if (!ok) {
      local.current.cm.set(p.id, (local.current.cm.get(p.id) ?? []).filter((c) => c.id !== temp.id));
      edit(p.id, (x) => ({ ...x, comments: x.comments.filter((c) => c.id !== temp.id) }));
      say("Couldn't send that. Try again.");
      return;
    }
    refresh();
  }, [edit, me, refresh, say]);

  const remove = useCallback(async (p: Post) => {
    local.current.gone.set(p.id, Date.now() + 30_000);
    edit(p.id, () => null);
    await api(`/api/posts/${p.id}`, { method: "DELETE" }).then(() => say("Deleted")).catch(() => { local.current.gone.delete(p.id); say("Couldn't delete"); refresh(); });
  }, [edit, refresh, say]);

  /** Reporting hides it for you at once; the circle's admins are told. */
  const report = useCallback(async (p: Post) => {
    local.current.gone.set(p.id, Date.now() + 30_000);
    edit(p.id, () => null);
    setOpen(null);
    await api(`/api/posts/${p.id}/report`, { body: {} }).then(() => say("Reported. You won't see it again.")).catch(() => { local.current.gone.delete(p.id); say("Couldn't report"); refresh(); });
  }, [edit, refresh, say]);
  const mod = useMemo(() => ({ admin: state.role === "admin", report }), [state.role, report]);

  const tag = useMentions(state.members, me.id);
  /** Text-only updates go straight out from the bar, like a message. */
  const quick = async () => {
    const t = draft.trim();
    if (!t) return;
    // On screen at once, like a message; the server catches up behind it.
    const mentions = tag.ids(t);
    const temp: Post = { id: `tmp-${Date.now()}`, kind: "moment", text: t, photoUrl: null, audioUrl: null, audioSeconds: null, audioPeaks: null, prompt: null, placeName: null, lat: null, lng: null, resolvedAt: null, createdAt: new Date().toISOString(), author: me, unlockAt: null, locked: false, audience: null, link: null, reactions: [], comments: [] };
    local.current.posts = [temp, ...local.current.posts];
    setData((d) => (d ? { ...d, posts: [temp, ...d.posts] } : d));
    feel.light();
    setDraft("");
    tag.reset();
    toTop();
    try {
      await api(`/api/circles/${state.circle.id}/posts`, { body: { kind: "moment", text: t, mentions } });
      refresh();
    } catch (e) {
      local.current.posts = local.current.posts.filter((x) => x.id !== temp.id);
      setData((d) => (d ? { ...d, posts: d.posts.filter((x) => x.id !== temp.id) } : d));
      setDraft((cur) => cur || t);
      say((e as Error).message);
    }
  };
  const voice = useRecorder(say);
  const sendVoice = async () => {
    const rec = await voice.stop();
    if (!rec) { say("Too short. Hold on a little longer."); return; }
    setSending(true);
    try {
      const url = await upload(rec.uri, "voice");
      await api(`/api/circles/${state.circle.id}/posts`, { body: { kind: "moment", audioUrl: url, audioSeconds: rec.seconds, audioPeaks: rec.peaks } });
      feel.done();
      say("Voice note sent");
      await refresh();
      toTop();
    } catch (e) { say((e as Error).message); }
    setSending(false);
  };
  const photoFirst = async (camera: boolean) => {
    setAttach(false);
    try {
      const uri = await pickPhoto(camera);
      if (uri) { setCompose({ text: draft, local: uri, n: Date.now() }); setDraft(""); }
    } catch (e) { say((e as Error).message); }
  };
  // Android can close FamCircle while the camera is open (low memory); pick the photo back up when it returns.
  useEffect(() => {
    ImagePicker.getPendingResultAsync().then((r) => {
      const a = r && "assets" in r && !r.canceled ? r.assets?.[0] : null;
      if (a?.uri) setCompose({ text: "", local: a.uri, n: Date.now() });
    }).catch(() => {});
  }, []);

  const more = async () => {
    const last = posts.at(-1);
    if (!last || loadingMore) return;
    setLoadingMore(true);
    const d = await api<{ posts: Post[] }>(`/api/circles/${state.circle.id}/posts?before=${encodeURIComponent(last.createdAt)}`).catch(() => ({ posts: [] as Post[] }));
    setOlder((o) => [...o, ...d.posts]);
    if (d.posts.length < 30) setEnd(true);
    setLoadingMore(false);
  };

  // Days, and inside each day, cards with runs of quiet activity between them.
  const days = useMemo(() => {
    const out: { day: string; blocks: ({ t: "post"; p: Post } | { t: "activity"; items: Post[] })[] }[] = [];
    for (const p of posts) {
      const day = dayLabel(p.createdAt);
      if (out.at(-1)?.day !== day) out.push({ day, blocks: [] });
      const blocks = out.at(-1)!.blocks;
      if (ACTIVITY.has(p.kind)) {
        const lastBlock = blocks.at(-1);
        if (lastBlock?.t === "activity") lastBlock.items.push(p);
        else blocks.push({ t: "activity", items: [p] });
      } else blocks.push({ t: "post", p });
    }
    return out;
  }, [posts]);
  const real = posts.filter((p) => !ACTIVITY.has(p.kind)).length;

  const ATTACH = [
    { label: "Gallery", colors: ["#7b5bd6", "#7b5bd6"], icon: <ImagePlus size={24} color="#fff" />, go: () => photoFirst(false) },
    { label: "Camera", colors: ["#e05a7a", "#e05a7a"], icon: <Camera size={24} color="#fff" />, go: () => photoFirst(true) },
    { label: "Surprise", colors: ["#f6a26b", "#e0577a"], icon: <T style={{ fontSize: 24 }}>🎁</T>, go: () => setCompose({ text: draft, n: Date.now(), start: "drop" }) },
    { label: "Link", colors: ["#3b82d6", "#3b82d6"], icon: <Link2 size={24} color="#fff" />, go: () => setCompose({ text: draft, n: Date.now(), start: "link" }) },
    { label: "Check in", colors: [C.brand, C.brand], icon: <T style={{ fontSize: 22, fontWeight: "700", color: "#fff" }}>✓</T>, go: () => { setAttach(false); onCheckin?.(); } },
  ] as const;

  return (
    <People.Provider value={state.members}>
    <Mod.Provider value={mod}>
      <View style={{ flex: 1, paddingBottom: kb }}>
        <View style={{ paddingTop: Math.max(insets.top, 14) + 4, paddingHorizontal: 20, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: C.line, flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: C.bg }}>
          <View style={{ flex: 1 }}>
            <T style={{ fontSize: 28, fontWeight: "700", letterSpacing: -0.9 }}>Space</T>
            <T numberOfLines={1} style={{ marginTop: 1, fontSize: 13, color: C.soft }}>{state.circle.emoji} {state.circle.name} · {state.members.length > 1 ? `just the ${state.members.length} of you` : "just you, for now"}</T>
          </View>
          {bell}
        </View>
        <ScrollView ref={scroller} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 6, paddingBottom: 32 }} refreshControl={<RefreshControl refreshing={pulling} tintColor={C.brand} onRefresh={async () => { setPulling(true); await refresh(); setPulling(false); }} />}>
          {!data && [0, 1, 2].map((i) => (
            <Card key={i} style={{ padding: 16, marginBottom: 10, opacity: 0.7 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}><View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: C.sunk }} /><View style={{ width: 128, height: 14, borderRadius: 7, backgroundColor: C.sunk }} /></View>
              <View style={{ marginTop: 16, height: 14, width: "90%", borderRadius: 7, backgroundColor: C.sunk }} />
              <View style={{ marginTop: 10, height: 14, width: "58%", borderRadius: 7, backgroundColor: C.sunk }} />
              {i === 0 ? <View style={{ marginTop: 16, height: 160, borderRadius: 16, backgroundColor: C.sunk }} /> : null}
            </Card>
          ))}
          {onGames ? <GameTeaser state={state} onOpen={onGames} /> : null}
          {data && real === 0 ? (
            <View style={{ paddingHorizontal: 32, paddingTop: 40, paddingBottom: 8, alignItems: "center" }}>
              <T style={{ fontSize: 17, fontWeight: "600" }}>Your family&apos;s own feed</T>
              <T style={{ marginTop: 6, fontSize: 15, color: C.soft, textAlign: "center" }}>A photo from lunch, a win at school, a quick update. Arrivals and check-ins appear here by themselves.</T>
              <Button title="Share the first post" onPress={() => setCompose({ text: draft, n: Date.now() })} style={{ marginTop: 20 }} />
            </View>
          ) : null}
          {days.map((d, di) => (
            <View key={d.day} style={{ marginTop: di ? 26 : 12 }}>
              <T style={{ marginBottom: 10, paddingHorizontal: 6, fontSize: 12, fontWeight: "600", letterSpacing: 1.1, textTransform: "uppercase", color: C.faint }}>{d.day}</T>
              <View style={{ gap: 14 }}>
                {d.blocks.map((b) =>
                  b.t === "post" ? (
                    <PostCard key={b.p.id} p={b.p} me={me} onOpen={() => setOpen(b.p.id)} onReact={(e) => react(b.p, e)} onDelete={() => remove(b.p)} wrapped={unrevealed(b.p)} onUnwrap={async () => { setRevealId(b.p.id); if (b.p.locked) await refresh(); }} />
                  ) : (
                    <Activity key={b.items[0].id} items={b.items} me={me} />
                  )
                )}
              </View>
            </View>
          ))}
          {posts.length >= 30 && !end ? <Button kind="ghost" title={loadingMore ? undefined : "Show earlier"} busy={loadingMore} onPress={more} style={{ marginTop: 24 }} /> : null}
        </ScrollView>

        {/* The attachment card, WhatsApp-style, above the bar. */}
        {attach ? (
          <>
            <Pressable accessibilityLabel="Close attachments" onPress={() => setAttach(false)} style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,.08)", zIndex: 20 }]} />
            <Animated.View entering={FadeInDown.springify().damping(22)} exiting={FadeOut.duration(150)} style={[{ position: "absolute", left: 12, right: 12, bottom: 72, zIndex: 30, borderRadius: 26, backgroundColor: "#fff", paddingHorizontal: 12, paddingVertical: 20, flexDirection: "row", flexWrap: "wrap", rowGap: 20, borderWidth: 1, borderColor: C.line }, shadow(20, 50, 0.25)]}>
              {ATTACH.map((x, i) => (
                <Animated.View key={x.label} entering={FadeInDown.delay(i * 30).springify()} style={{ width: "20%", alignItems: "center" }}>
                  <Press onPress={x.go} accessibilityRole="menuitem" style={{ alignItems: "center", gap: 6 }}>
                    <LinearGradient colors={x.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[{ width: 50, height: 50, borderRadius: 25, alignItems: "center", justifyContent: "center" }, shadow(6, 14, 0.2)]}>{x.icon}</LinearGradient>
                    <T style={{ fontSize: 13, fontWeight: "500", color: C.soft }}>{x.label}</T>
                  </Press>
                </Animated.View>
              ))}
            </Animated.View>
          </>
        ) : null}

        {/* The bar at the bottom, where thumbs are. */}
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8, borderTopWidth: 1, borderColor: C.line, backgroundColor: C.bg, paddingHorizontal: 12, paddingVertical: 10, zIndex: 25 }}>
          <MentionList open={tag.open && !voice.recording} matches={tag.matches} onPick={(m) => setDraft(tag.pick(draft, m))} />
          {voice.recording ? (
            <>
              <Press accessibilityLabel="Discard voice note" onPress={() => voice.cancel()} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: "#fff", borderWidth: 1, borderColor: C.line, alignItems: "center", justifyContent: "center" }}><Trash2 size={19} color={C.soft} /></Press>
              <View accessibilityLabel="Recording" style={{ flex: 1, minHeight: 42, borderRadius: 21, backgroundColor: "#fff", borderWidth: 1, borderColor: C.line, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 10 }}>
                <RecDot />
                <T style={{ width: 40, fontSize: 15, fontWeight: "600" }}>{mmss(voice.seconds)}</T>
                <LiveBars levels={voice.live} />
                {voice.seconds >= MAX_SECONDS - 10 ? <T style={{ fontSize: 12, color: C.sos }}>{Math.max(0, MAX_SECONDS - voice.seconds)}s</T> : null}
              </View>
              <Press accessibilityLabel="Send voice note" onPress={sendVoice} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: C.brand, alignItems: "center", justifyContent: "center" }}><ArrowUp size={20} color="#fff" /></Press>
            </>
          ) : (
            <>
              <View style={{ flex: 1, minHeight: 44, borderRadius: 22, backgroundColor: "#fff", borderWidth: 1, borderColor: C.line, flexDirection: "row", alignItems: "flex-end" }}>
                <Press accessibilityLabel="Attach" accessibilityState={{ expanded: attach }} onPress={() => { feel.tap(); setAttach(!attach); }} style={{ height: 44, width: 42, alignItems: "center", justifyContent: "center", paddingLeft: 4 }}>
                  <View style={{ transform: [{ rotate: attach ? "-45deg" : "0deg" }] }}><Paperclip size={21} color={C.soft} /></View>
                </Press>
                <Input accessibilityLabel="Share with the family" multiline value={draft} maxLength={1000} onChangeText={(v) => { setDraft(v); tag.track(v); }} onSelectionChange={(e) => tag.onSelection(draft, e.nativeEvent.selection.end)} placeholder={`Share with ${state.circle.name}…`} placeholderTextColor={C.faint} style={{ flex: 1, maxHeight: 112, minHeight: 42, paddingTop: 11, paddingBottom: 11, paddingRight: 16, fontSize: 16, color: C.ink }} />
              </View>
              {draft.trim() ? (
                <Animated.View entering={ZoomIn.springify()}>
                  <Press accessibilityLabel="Post" disabled={sending} onPress={quick} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: C.brand, alignItems: "center", justifyContent: "center" }}>{sending ? <Spinner light /> : <ArrowUp size={20} color="#fff" />}</Press>
                </Animated.View>
              ) : (
                <Animated.View entering={ZoomIn.springify()}>
                  <Press accessibilityLabel="Record a voice note" scale={0.9} disabled={sending || voice.preparing} onPress={voice.start} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: C.brand, alignItems: "center", justifyContent: "center" }}>{sending || voice.preparing ? <Spinner light /> : <Mic size={20} color="#fff" />}</Press>
                </Animated.View>
              )}
            </>
          )}
        </View>
      </View>

      <Reveal p={revealId ? posts.find((x) => x.id === revealId) ?? null : null} me={me} onClose={() => { if (revealId) markRevealed(revealId); setRevealId(null); }} onReact={(e) => { const x = posts.find((y) => y.id === revealId); if (x) react(x, e); }} onReply={() => { const id = revealId; if (id) { markRevealed(id); setRevealId(null); setTimeout(() => setOpen(id), 350); } }} />
      <Thread p={opened} me={me} onClose={() => setOpen(null)} onReact={(e) => opened && react(opened, e)} onReply={(t, ids) => (opened ? reply(opened, t, ids) : Promise.resolve())} onDelete={() => opened && remove(opened)} />
      <Composer key={compose.n} meId={me.id} open={composing} onClose={() => setComposing(false)} circleId={state.circle.id} seedText={compose.text} seedLocal={compose.local ?? null} start={compose.start ?? null} seedUnlock={compose.unlock ?? null} onPosted={() => { refresh(); toTop(); }} />
    </Mod.Provider>
    </People.Provider>
  );
}

function RecDot() {
  const o = useSharedValue(1);
  useEffect(() => { o.set(withRepeat(withSequence(withTiming(0.3, { duration: 600 }), withTiming(1, { duration: 600 })), -1)); }, [o]);
  const st = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[{ width: 10, height: 10, borderRadius: 5, backgroundColor: C.sos }, st]} />;
}

export { Ribbon };
