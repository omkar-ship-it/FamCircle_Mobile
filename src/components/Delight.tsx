import { LinearGradient } from "expo-linear-gradient";
import { Heart, Lock } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import Animated, { Easing, FadeIn, FadeOut, ZoomIn, cancelAnimation, interpolate, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle } from "react-native-svg";
import { first, type Member, type Person, type Post } from "../lib/api";
import { feel } from "../lib/feel";
import { C, WRAP, face, num, shadow } from "../lib/theme";
import { Avatar, Press, SPRING, Sheet, T, Input } from "./ui";
import { MORE, TONES, TOP, faceInside, gesture, seasonal } from "../lib/gestures";
import { Confetti } from "./Confetti";

/* ------------------------------------------------------------------ time */

/** Ticks once a second while mounted. */
export function useTick(on = true) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [on]);
  return now;
}

/** "2d 4h", "03:12:45", "00:00:09". */
export function countdown(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  if (d >= 1) return `${d}d ${h}h`;
  return [h, m, sec].map((x) => String(x).padStart(2, "0")).join(":");
}

export function opensAt(iso: string) {
  const d = new Date(iso), now = new Date();
  const tomorrow = new Date(); tomorrow.setDate(now.getDate() + 1);
  const time = d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  if (d.toDateString() === now.toDateString()) return `${d.getHours() >= 17 ? "Tonight" : "Today"} at ${time}`;
  if (d.toDateString() === tomorrow.toDateString()) return `Tomorrow at ${time}`;
  return d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }) + ` at ${time}`;
}

/* ------------------------------------------------------------------ audience */

export function audienceLabel(p: Post, meId: string, members: Member[]) {
  if (!p.audience) return null;
  if (p.author.id === meId) {
    const names = p.audience.map((id) => first(members.find((m) => m.id === id)?.name)).filter(Boolean);
    return names.length <= 2 ? names.join(" & ") : `${names[0]}, ${names[1]} +${names.length - 2}`;
  }
  return p.audience.length === 1 ? "Just for you" : `You + ${p.audience.length - 1}`;
}

export function AudienceTag({ label }: { label: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: C.sunk, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, marginLeft: 6 }}>
      <Lock size={11} color={C.soft} />
      <T style={{ fontSize: 12, fontWeight: "500", color: C.soft }}>{label}</T>
    </View>
  );
}

/* ------------------------------------------------------------------ the gift */

/** The 🎁 that shakes, bobs or pops depending on the moment. */
function Gift({ mode, size = 54 }: { mode: "idle" | "final" | "ready" | "opening" | "poke"; size?: number }) {
  const r = useSharedValue(0), s = useSharedValue(1), y = useSharedValue(0);
  useEffect(() => {
    cancelAnimation(r); cancelAnimation(s); cancelAnimation(y);
    r.set(0); s.set(1); y.set(0);
    if (mode === "final") {
      r.set(withRepeat(withSequence(withTiming(-10, { duration: 80 }), withTiming(10, { duration: 80 }), withTiming(-10, { duration: 80 }), withTiming(10, { duration: 80 }), withTiming(0, { duration: 80 }), withTiming(0, { duration: 500 })), -1));
      s.set(withRepeat(withSequence(withTiming(1.08, { duration: 250 }), withTiming(1, { duration: 250 }), withTiming(1, { duration: 500 })), -1));
    } else if (mode === "ready") {
      y.set(withRepeat(withSequence(withTiming(-6, { duration: 600 }), withTiming(0, { duration: 600 }), withTiming(0, { duration: 600 })), -1));
      r.set(withRepeat(withSequence(withTiming(-4, { duration: 300 }), withTiming(4, { duration: 600 }), withTiming(0, { duration: 300 }), withTiming(0, { duration: 600 })), -1));
    } else if (mode === "opening") {
      s.set(withSequence(withTiming(1.3, { duration: 160 }), withTiming(1.1, { duration: 240 })));
      r.set(withSequence(withTiming(12, { duration: 160 }), withTiming(-8, { duration: 240 })));
    } else if (mode === "poke") {
      r.set(withSequence(withTiming(-6, { duration: 80 }), withTiming(6, { duration: 100 }), withTiming(-4, { duration: 100 }), withTiming(4, { duration: 100 }), withTiming(0, { duration: 100 })));
    }
  }, [mode, r, s, y]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }, { rotate: `${r.value}deg` }, { scale: s.value }] }));
  return <Animated.Text allowFontScaling={false} style={[{ fontSize: size, lineHeight: size * 1.15 }, st]}>🎁</Animated.Text>;
}

/** The ribbon across a wrapped box. */
export function Ribbon({ width = 20 }: { width?: number }) {
  return (
    <>
      <View pointerEvents="none" style={{ position: "absolute", top: 0, bottom: 0, left: "62%", width, backgroundColor: "rgba(255,255,255,.25)" }} />
      <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: "44%", height: width, backgroundColor: "rgba(255,255,255,.25)" }} />
    </>
  );
}

/**
 * A sealed surprise: wrapped, with the sender and a countdown. When the
 * moment comes it says "Tap to open", and opening starts the reveal.
 * Wrapped for the writer too. No peeking.
 */
export function SealedDrop({ p, me, onOpen, forNames }: { p: Post; me: Person; onOpen: () => Promise<void>; forNames?: string | null }) {
  const now = useTick();
  const left = new Date(p.unlockAt!).getTime() - now;
  const ready = left <= 0;
  const final = !ready && left <= 10_000;
  const [opening, setOpening] = useState(false);
  const [poke, setPoke] = useState(0);
  const [hint, setHint] = useState(false);
  const mine = p.author.id === me.id;
  const forMe = p.audience?.length === 1 && p.audience[0] === me.id;
  const secs = Math.ceil(left / 1000);
  // The last ten seconds: a tick you can feel.
  useEffect(() => { if (final) feel.tap(); }, [final, secs]);
  useEffect(() => { if (!hint) return; const t = setTimeout(() => setHint(false), 1800); return () => clearTimeout(t); }, [hint]);
  const pulse = useSharedValue(1);
  useEffect(() => { pulse.set(ready ? withRepeat(withSequence(withTiming(1.06, { duration: 550 }), withTiming(1, { duration: 550 })), -1) : 1); }, [ready, pulse]);
  const pill = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));

  const tap = async () => {
    if (!ready) { feel.light(); setPoke((n) => n + 1); setHint(true); return; }
    setOpening(true);
    feel.firm();
    await onOpen();
    setOpening(false);
  };

  return (
    <Pressable onPress={tap} accessibilityRole="button" accessibilityLabel={ready ? "Surprise drop. Tap to open" : `Surprise drop. Opens in ${countdown(left)}`}>
      <Animated.View entering={FadeIn.duration(300)}>
        <LinearGradient colors={WRAP} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 24, padding: 20, overflow: "hidden" }}>
          <Ribbon />
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Avatar p={p.author} size={40} ring={2} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <T style={{ fontSize: 13, fontWeight: "600", letterSpacing: 1.2, textTransform: "uppercase", color: "rgba(255,255,255,.82)" }}>{mine ? "Your surprise" : "Surprise drop"}</T>
              <T numberOfLines={1} style={{ fontSize: 17, fontWeight: "600", color: "#fff" }}>{mine ? `For ${forNames ?? "everyone"}` : `From ${first(p.author.name)}${forMe ? ", just for you" : ""}`}</T>
            </View>
          </View>
          <View style={{ marginTop: 22, flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 12 }}>
            <Gift key={poke} mode={opening ? "opening" : ready ? "ready" : final ? "final" : poke ? "poke" : "idle"} />
            <View style={{ alignItems: "flex-end" }}>
              {ready ? (
                <Animated.View style={[{ backgroundColor: "#fff", borderRadius: 999, paddingHorizontal: 16, paddingVertical: 9 }, shadow(4, 10, 0.15), pill]}>
                  <T style={{ fontSize: 15, fontWeight: "700", color: "#c8566f" }}>{opening ? "Opening…" : "Tap to open"}</T>
                </Animated.View>
              ) : (
                <>
                  <Animated.Text key={final ? secs : "n"} entering={final ? ZoomIn.springify() : undefined} allowFontScaling={false} style={[{ color: "#fff", fontSize: final ? 44 : 30, letterSpacing: -0.5 }, face("700"), num]}>{final ? secs : countdown(left)}</Animated.Text>
                  <T style={{ marginTop: 2, fontSize: 13, color: "rgba(255,255,255,.88)" }}>{final ? "Get ready…" : `Opens ${opensAt(p.unlockAt!).replace(/^T/, "t")}`}</T>
                </>
              )}
            </View>
          </View>
          {hint && (
            <Animated.View entering={FadeIn} exiting={FadeOut} pointerEvents="none" style={{ position: "absolute", top: 12, alignSelf: "center", backgroundColor: "rgba(0,0,0,.35)", borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 }}>
              <T style={{ color: "#fff", fontSize: 13, fontWeight: "500" }}>{mine ? "Wrapped till then. No peeking, even for you 🤫" : "Not yet. No peeking 🤫"}</T>
            </Animated.View>
          )}
        </LinearGradient>
      </Animated.View>
    </Pressable>
  );
}

/** For the writer once it's opened for others: when it opens for them. */
export function DropBanner({ unlockAt }: { unlockAt: string }) {
  const now = useTick();
  const left = new Date(unlockAt).getTime() - now;
  if (left <= 0) return null;
  return (
    <LinearGradient colors={WRAP} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 999, paddingVertical: 4, paddingLeft: 4, paddingRight: 12, marginTop: 10 }}>
      <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: "rgba(255,255,255,.25)", alignItems: "center", justifyContent: "center" }}><T style={{ fontSize: 13 }}>🎁</T></View>
      <T style={{ color: "#fff", fontSize: 13, fontWeight: "600" }}>Opens for them in <T style={[{ color: "#fff", fontSize: 13, fontWeight: "600" }, num]}>{countdown(left)}</T></T>
    </LinearGradient>
  );
}

/* ------------------------------------------------------------------ bursts */

const BITS = ["💛", "✨", "🎉", "💖", "✨", "🌸", "💛", "🎊"];

function Bit({ i, n, go, spread }: { i: number; n: number; go: boolean; spread: number }) {
  const t = useSharedValue(0);
  useEffect(() => { if (go) { t.set(0); t.set(withDelay((i % 4) * 25, withTiming(1, { duration: 1300, easing: Easing.out(Easing.cubic) }))); } }, [go, i, t]);
  const a = (i / n) * Math.PI * 2;
  const r = spread + (i % 3) * 40;
  const st = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0, 0.7, 1], [1, 0.8, 0]),
    transform: [{ translateX: Math.cos(a) * r * t.value }, { translateY: Math.sin(a) * r * t.value - 30 * t.value }, { scale: 0.4 + 0.8 * t.value }, { rotate: `${(i % 2 ? 1 : -1) * 90 * t.value}deg` }],
  }));
  return <Animated.Text allowFontScaling={false} style={[{ position: "absolute", fontSize: 22 }, st]}>{BITS[i % BITS.length]}</Animated.Text>;
}

/** A shower of hearts and sparkles, from the middle of whatever holds it. */
export function Burst({ show, count = 18, spread = 90 }: { show: boolean; count?: number; spread?: number }) {
  if (!show) return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }]}>
      {Array.from({ length: count }, (_, i) => <Bit key={i} i={i} n={count} go={show} spread={spread} />)}
    </View>
  );
}

/** A heart that floats up from where you held. */
export function FloatHeart({ show, emoji = "❤️" }: { show: boolean; emoji?: string }) {
  if (!show) return null;
  return <FloatOnce emoji={emoji} />;
}
function FloatOnce({ emoji }: { emoji: string }) {
  const t = useSharedValue(0);
  useEffect(() => { t.set(withTiming(1, { duration: 1100, easing: Easing.out(Easing.quad) })); }, [t]);
  const st = useAnimatedStyle(() => ({ opacity: 1 - t.value, transform: [{ translateY: -70 * t.value }, { scale: 0.6 + 0.8 * t.value }] }));
  return <Animated.Text pointerEvents="none" allowFontScaling={false} style={[{ position: "absolute", top: -10, alignSelf: "center", fontSize: 30, zIndex: 20 }, st]}>{emoji}</Animated.Text>;
}

/* ------------------------------------------------------------------ thinking of you */

const ACircle = Animated.createAnimatedComponent(Circle);

/** The big "hold to send" heart in someone's card. */
export function HoldHeart({ name, onSend, onNote }: { name: string; onSend: () => void; onNote: () => void }) {
  const [sent, setSent] = useState(false);
  const [holding, setHolding] = useState(false);
  const ring = useSharedValue(0);
  const beat = useSharedValue(1);
  const R = 43, L = 2 * Math.PI * R;
  const ringProps = useAnimatedProps(() => ({ strokeDashoffset: L * (1 - ring.value) }));
  const heart = useAnimatedStyle(() => ({ transform: [{ scale: beat.value }] }));
  const fire = () => {
    feel.heartbeat();
    setSent(true); setHolding(false); onSend();
    beat.set(withSequence(withTiming(1.4, { duration: 180 }), withSpring(1, SPRING)));
    ring.set(withTiming(0, { duration: 200 }));
    setTimeout(() => setSent(false), 1600);
  };
  return (
    <View style={{ marginTop: 20, alignItems: "center" }}>
      <Pressable
        accessibilityLabel={`Hold to tell ${name} you're thinking of them`}
        delayLongPress={450}
        onPressIn={() => { setHolding(true); feel.light(); ring.set(withTiming(1, { duration: 450, easing: Easing.linear })); beat.set(withSequence(withTiming(1.18, { duration: 200 }), withTiming(1.05, { duration: 150 }), withTiming(1.22, { duration: 150 }))); }}
        onPressOut={() => { if (holding) { setHolding(false); ring.set(withTiming(0, { duration: 200 })); beat.set(withTiming(1)); } }}
        onLongPress={fire}
        style={{ width: 92, height: 92, alignItems: "center", justifyContent: "center" }}
      >
        <Svg width={92} height={92} style={{ position: "absolute" }}>
          <ACircle cx={46} cy={46} r={R} stroke={C.love} strokeWidth={4} fill="none" strokeLinecap="round" strokeDasharray={L} animatedProps={ringProps} transform="rotate(-90 46 46)" />
        </Svg>
        <LinearGradient colors={["#ff7a8f", C.love]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[{ width: 80, height: 80, borderRadius: 40, alignItems: "center", justifyContent: "center" }, shadow(10, 24, 0.35)]}>
          <Animated.View style={heart}><Heart size={34} color="#fff" fill="#fff" /></Animated.View>
        </LinearGradient>
        <FloatHeart show={sent} />
      </Pressable>
      <T style={{ marginTop: 8, fontSize: 14, fontWeight: "500", color: C.soft }}>{sent ? `${name} will feel it ❤️` : "Hold to send love"}</T>
      <Press onPress={onNote} style={{ paddingVertical: 6 }}><T style={{ fontSize: 14, fontWeight: "600", color: "#d23a57" }}>🤗 😘 👊 💐 More ways to send love</T></Press>
    </View>
  );
}

function Ripple({ delay }: { delay: number }) {
  const t = useSharedValue(0);
  useEffect(() => { t.set(withDelay(delay, withRepeat(withTiming(1, { duration: 2200, easing: Easing.out(Easing.quad) }), -1))); }, [delay, t]);
  const st = useAnimatedStyle(() => ({ opacity: 0.8 * (1 - t.value), transform: [{ scale: 0.6 + 0.9 * t.value }] }));
  return <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: 999, borderWidth: 2, borderColor: "rgba(255,255,255,.6)" }, st]} />;
}

/** Bits that shower down (flowers, confetti) or stream up (kisses, thanks) behind the gesture. */
function ShowerBit({ e, i, up, H }: { e: string; i: number; up: boolean; H: number }) {
  const t = useSharedValue(0);
  const dur = 3200 + (i % 4) * 500, size = 24 + ((i * 7) % 18), x = ((i * 37) % 100) / 100;
  useEffect(() => { t.set(withDelay((i % 5) * 450, withRepeat(withTiming(1, { duration: dur, easing: up ? Easing.out(Easing.quad) : Easing.linear }), -1))); }, [t, i, dur, up]);
  const st = useAnimatedStyle(() => ({
    transform: [
      { translateY: up ? H + 40 - t.value * (H + 120) : -60 + t.value * (H + 120) },
      { translateX: Math.sin(t.value * Math.PI * 2) * 22 * (i % 2 ? 1 : -1) },
      { rotate: `${t.value * 40 * (i % 2 ? 1 : -1)}deg` },
    ],
  }));
  return <Animated.Text allowFontScaling={false} style={[{ position: "absolute", top: 0, left: `${x * 100}%`, fontSize: size }, st]}>{e}</Animated.Text>;
}
function Shower({ bits, up }: { bits: string[]; up: boolean }) {
  const [H, setH] = useState(0);
  return (
    <View pointerEvents="none" onLayout={(e) => setH(e.nativeEvent.layout.height)} style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}>
      {H > 0 ? Array.from({ length: 14 }, (_, i) => <ShowerBit key={i} i={i} e={bits[i % bits.length]} up={up} H={H} />) : null}
    </View>
  );
}

/** Drops flying out from the middle (a splash), again and again. */
function Drop({ e, i }: { e: string; i: number }) {
  const t = useSharedValue(0);
  const a = (i / 12) * Math.PI * 2, r = 130 + (i % 3) * 30;
  useEffect(() => { t.set(withDelay((i % 4) * 50, withRepeat(withSequence(withTiming(1, { duration: 1100, easing: Easing.out(Easing.quad) }), withTiming(1, { duration: 500 })), -1))); }, [t, i]);
  const st = useAnimatedStyle(() => ({ opacity: t.value < 0.15 ? t.value / 0.15 : Math.max(0, 1 - (t.value - 0.15) / 0.85), transform: [{ translateX: Math.cos(a) * r * t.value }, { translateY: (Math.sin(a) * r + 40) * t.value }, { scale: 0.4 + 0.6 * t.value }] }));
  return <Animated.Text allowFontScaling={false} style={[{ position: "absolute", fontSize: 26 + (i % 3) * 6 }, st]}>{e}</Animated.Text>;
}
function Splash({ bits }: { bits: string[] }) {
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }]}>{Array.from({ length: 12 }, (_, i) => <Drop key={i} i={i} e={bits[i % bits.length]} />)}</View>;
}

/** What arrives: the gesture, moving the way it feels (a heartbeat, a squeeze, a punch, flowers falling), their words, and a reply in one tap. */
/** Confetti from the middle of the moment, then once more a moment later. */
function Bursts() {
  const [n, setN] = useState(0);
  useEffect(() => { const t = setTimeout(() => setN(1), 2300); return () => clearTimeout(t); }, []);
  return <Confetti key={n} top={112} />;
}

export function BuzzOverlay({ from, gesture: gid, text, onClose, onBack, onNote }: { from: Person | null; gesture?: string; text?: string | null; onClose: () => void; onBack: (reply: string) => void; onNote: () => void }) {
  const [back, setBack] = useState(false);
  const g = gesture(gid);
  const tone = TONES[g.tone];
  const scale = useSharedValue(1), rot = useSharedValue(0), shake = useSharedValue(0), bob = useSharedValue(0), slide = useSharedValue(0), ring = useSharedValue(0);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);
  useEffect(() => {
    if (!from) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setBack(false);
    feel.gesture(g.motion, g.vibrate);
    [scale, rot, shake, bob, slide, ring].forEach((v) => cancelAnimation(v));
    rot.set(0); shake.set(0); bob.set(0); slide.set(0); ring.set(0);
    if (g.motion === "beat") { scale.set(1); scale.set(withRepeat(withSequence(withTiming(1.12, { duration: 170 }), withTiming(1, { duration: 250 }), withTiming(1.16, { duration: 170 }), withTiming(1, { duration: 810 })), -1)); }
    else if (g.motion === "squeeze") {
      scale.set(1);
      scale.set(withRepeat(withSequence(withTiming(1.28, { duration: 900, easing: Easing.inOut(Easing.quad) }), withTiming(1.22, { duration: 300 }), withTiming(1, { duration: 1000, easing: Easing.inOut(Easing.quad) })), -1));
      rot.set(withRepeat(withSequence(withTiming(-4, { duration: 700 }), withTiming(4, { duration: 1400 }), withTiming(0, { duration: 700 })), -1));
    } else if (g.motion === "punch") {
      scale.set(4);
      scale.set(withSequence(withTiming(0.85, { duration: 200, easing: Easing.in(Easing.quad) }), withSpring(1, { damping: 8, stiffness: 220 })));
      shake.set(withDelay(180, withSequence(withTiming(-16, { duration: 50 }), withTiming(14, { duration: 60 }), withTiming(-10, { duration: 60 }), withTiming(7, { duration: 60 }), withTiming(-3, { duration: 50 }), withTiming(0, { duration: 50 }))));
    } else if (g.motion === "jab") {
      // A finger pokes in from the side twice; the screen nudges when it lands.
      scale.set(1);
      slide.set(260);
      slide.set(withRepeat(withSequence(withTiming(-14, { duration: 240, easing: Easing.out(Easing.quad) }), withTiming(0, { duration: 150 }), withTiming(0, { duration: 430 }), withTiming(90, { duration: 200 }), withTiming(-10, { duration: 180 }), withTiming(0, { duration: 150 }), withTiming(0, { duration: 900 }), withTiming(260, { duration: 1 })), -1));
      shake.set(withDelay(240, withSequence(withTiming(-10, { duration: 70 }), withTiming(0, { duration: 120 }))));
    } else if (g.motion === "wiggle") {
      scale.set(0.3);
      scale.set(withSpring(1, SPRING));
      rot.set(withRepeat(withSequence(withTiming(-14, { duration: 90 }), withTiming(14, { duration: 90 }), withTiming(-12, { duration: 90 }), withTiming(12, { duration: 90 }), withTiming(-8, { duration: 90 }), withTiming(8, { duration: 90 }), withTiming(0, { duration: 80 }), withTiming(0, { duration: 350 })), -1));
    } else if (g.motion === "clap") {
      // Slaps in big, settles, again; a white ring bursts each time.
      scale.set(2.6);
      scale.set(withRepeat(withSequence(withTiming(0.9, { duration: 220, easing: Easing.in(Easing.quad) }), withSpring(1.1, { damping: 8 }), withTiming(1, { duration: 150 }), withTiming(1, { duration: 900 }), withTiming(2.6, { duration: 1 })), -1));
      ring.set(withRepeat(withSequence(withTiming(0, { duration: 220 }), withTiming(1, { duration: 520, easing: Easing.out(Easing.quad) }), withTiming(1, { duration: 860 })), -1));
    } else {
      scale.set(0.3);
      scale.set(withSpring(1, SPRING));
      bob.set(withRepeat(withSequence(withTiming(-10, { duration: 1200, easing: Easing.inOut(Easing.quad) }), withTiming(0, { duration: 1200, easing: Easing.inOut(Easing.quad) })), -1));
    }
    const t = setTimeout(() => closeRef.current(), text ? 11000 : 7000);
    return () => clearTimeout(t);
  }, [from, text, g, scale, rot, shake, bob, slide, ring]);
  const big = useAnimatedStyle(() => ({ transform: [{ translateX: slide.value }, { translateY: bob.value }, { scale: scale.value }, { rotate: `${rot.value}deg` }] }));
  const burstRing = useAnimatedStyle(() => ({ opacity: ring.value > 0 && ring.value < 1 ? 1 - ring.value : 0, transform: [{ scale: 0.4 + ring.value * 1.2 }] }));
  const shaken = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));
  const ripples = g.motion === "beat" || g.motion === "squeeze";
  return (
    <Modal visible={Boolean(from)} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      {from && (
        <Pressable onPress={onClose} style={{ flex: 1 }}>
          <LinearGradient colors={[`${tone.bg[0]}fa`, `${tone.bg[1]}fa`, `${tone.bg[2]}fa`]} locations={[0, 0.55, 1]} style={{ flex: 1 }}>
            {(g.motion === "rain" || g.motion === "rise") && g.bits ? <Shower bits={g.bits} up={g.motion === "rise"} /> : null}
            {g.motion === "burst" && g.bits ? <Splash bits={g.bits} /> : null}
            <Animated.View style={[{ flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32 }, shaken]}>
              <View style={{ width: 224, height: 224, alignItems: "center", justifyContent: "center" }}>
                {g.confetti ? <Bursts /> : null}
                {ripples ? [0, 700, 1400].map((d) => <Ripple key={d} delay={d} />) : null}
                {g.motion === "clap" ? <Animated.View style={[{ position: "absolute", width: 200, height: 200, borderRadius: 100, borderWidth: 5, borderColor: "rgba(255,255,255,.8)" }, burstRing]} /> : null}
                <Animated.Text allowFontScaling={false} style={[{ position: "absolute", fontSize: 170, lineHeight: 200 }, big]}>{g.emoji}</Animated.Text>
                {faceInside(g)
                  ? <Animated.View entering={ZoomIn.delay(150).springify()} style={{ marginTop: 8 }}><Avatar p={from} size={84} ring={4} /></Animated.View>
                  : <Animated.View entering={ZoomIn.delay(350).springify()} style={{ position: "absolute", right: -12, bottom: -12 }}><Avatar p={from} size={64} ring={4} /></Animated.View>}
              </View>
              <Animated.View entering={FadeIn.delay(200)}>
                <T style={{ marginTop: 24, fontSize: 28, fontWeight: "700", letterSpacing: -0.5, color: tone.ink, textAlign: "center" }}>{g.line(first(from.name))}</T>
              </Animated.View>
              {text ? (
                <Animated.View entering={FadeIn.delay(300)} style={{ marginTop: 12, maxWidth: 320, borderRadius: 22, backgroundColor: "rgba(255,255,255,.85)", paddingHorizontal: 20, paddingVertical: 14 }}>
                  <T style={{ fontSize: 19, fontWeight: "500", color: "#2a1a1f", textAlign: "center" }}>“{text}”</T>
                </Animated.View>
              ) : null}
              {g.reply ? (
                <Animated.View entering={FadeIn.delay(350)}>
                  <Press onPress={() => { if (!back && g.reply) { setBack(true); feel.done(); onBack(g.reply.id); setTimeout(onClose, 1100); } }} style={[{ marginTop: 28, minHeight: 54, borderRadius: 999, backgroundColor: "#fff", paddingHorizontal: 28, alignItems: "center", justifyContent: "center" }, shadow(8, 20, 0.2)]}>
                    <T style={{ fontSize: 17, fontWeight: "700", color: tone.button }}>{back ? `Sent ${gesture(g.reply.id).emoji}` : g.reply.label}</T>
                  </Press>
                </Animated.View>
              ) : null}
              <Press onPress={() => { onClose(); onNote(); }} style={{ marginTop: 12, padding: 6 }}><T style={{ fontSize: 15, fontWeight: "600", color: tone.ink, opacity: 0.8 }}>Reply with something else</T></Press>
              <T style={{ marginTop: 20, fontSize: 13, color: tone.ink, opacity: 0.6 }}>Tap anywhere to close</T>
            </Animated.View>
          </LinearGradient>
        </Pressable>
      )}
    </Modal>
  );
}

/* ------------------------------------------------------------------ send love */

/** Send Love: the six everyday gestures big, the rest one glance below, a few words if you like. */
export function LoveSheet({ to, onClose, onSend }: { to: Person | null; onClose: () => void; onSend: (gesture: string, text: string) => void }) {
  const [pick, setPick] = useState("love");
  const [text, setText] = useState("");
  const g = gesture(pick);
  const choose = (id: string) => { feel.tap(); setPick(id); };
  const send = () => { onSend(pick, text.trim()); setText(""); setPick("love"); onClose(); };
  const insets = useSafeAreaInsets();
  return (
    <Sheet open={Boolean(to)} onClose={onClose} tall>
      {to && (
        <View style={{ paddingBottom: Math.max(0, 8 - insets.bottom) }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 4 }}>
            <View><Avatar p={to} size={48} /><Animated.Text key={pick} entering={ZoomIn.springify()} allowFontScaling={false} style={{ position: "absolute", right: -7, bottom: -7, fontSize: 22 }}>{g.emoji}</Animated.Text></View>
            <View style={{ flex: 1 }}>
              <T style={{ fontSize: 19, fontWeight: "600" }}>Send to {first(to.name)}</T>
              <T numberOfLines={1} style={{ fontSize: 13, color: C.soft }}>{g.label} · {g.body}</T>
            </View>
          </View>
          {/* In season (e.g. New Year): one big button first. */}
          {seasonal().map((x) => (
            <Press key={x.id} scale={0.97} accessibilityLabel={x.label} accessibilityState={{ selected: pick === x.id }} onPress={() => choose(x.id)} style={{ marginTop: 16, borderRadius: 20, overflow: "hidden", borderWidth: 3, borderColor: pick === x.id ? "#ffd36b" : "transparent" }}>
              <LinearGradient colors={[TONES[x.tone].bg[1], TONES[x.tone].bg[2]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ paddingVertical: 14, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12 }}>
                <T allowFontScaling={false} style={{ fontSize: 30, lineHeight: 36 }}>{x.emoji}</T>
                <T style={{ fontSize: 17, fontWeight: "700", color: "#fff" }}>{x.label}</T>
                <T allowFontScaling={false} style={{ fontSize: 22, lineHeight: 28 }}>✨</T>
              </LinearGradient>
            </Press>
          ))}
          <View style={{ marginTop: 16, flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {TOP.map((x) => {
              const on = pick === x.id;
              return (
                <Press key={x.id} scale={0.94} accessibilityLabel={x.label} accessibilityState={{ selected: on }} onPress={() => choose(x.id)} style={[{ width: "31.5%", paddingVertical: 12, borderRadius: 18, alignItems: "center", gap: 4, backgroundColor: on ? C.loveSoft : C.card, borderWidth: 2, borderColor: on ? C.love : "transparent" }, on ? null : shadow(1, 2, 0.05)]}>
                  <T allowFontScaling={false} style={{ fontSize: 30, lineHeight: 36 }}>{x.emoji}</T>
                  <T style={{ fontSize: 13.5, fontWeight: "600" }}>{x.label}</T>
                </Press>
              );
            })}
          </View>
          {MORE.map((sec) => (
            <View key={sec.name} style={{ marginTop: 14 }}>
              <T style={{ paddingHorizontal: 4, fontSize: 11.5, fontWeight: "600", letterSpacing: 0.9, color: C.faint }}>{sec.name.toUpperCase()}</T>
              <View style={{ marginTop: 6, flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {sec.items.map((x) => {
                  const on = pick === x.id;
                  return (
                    <Press key={x.id} accessibilityLabel={x.label} accessibilityState={{ selected: on }} onPress={() => choose(x.id)} style={{ flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: on ? C.love : C.card }}>
                      <T allowFontScaling={false} style={{ fontSize: 16 }}>{x.emoji}</T>
                      <T style={{ fontSize: 13.5, fontWeight: "500", color: on ? "#fff" : C.ink }}>{x.label}</T>
                    </Press>
                  );
                })}
              </View>
            </View>
          ))}
          <View style={{ marginTop: 16, flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Input accessibilityLabel="Add a few words" value={text} maxLength={80} onChangeText={setText} onSubmitEditing={send} returnKeyType="send" placeholder="Add a few words (optional)" placeholderTextColor={C.faint} style={{ flex: 1, minHeight: 50, borderRadius: 16, backgroundColor: C.card, borderWidth: 1.5, borderColor: C.line, paddingHorizontal: 16, fontSize: 16, color: C.ink }} />
            <Press onPress={send}>
              <LinearGradient colors={["#ff6f86", C.love]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ minHeight: 50, borderRadius: 999, paddingHorizontal: 20, alignItems: "center", justifyContent: "center" }}>
                <T style={{ color: "#fff", fontSize: 16, fontWeight: "700" }}>Send {g.emoji}</T>
              </LinearGradient>
            </Press>
          </View>
          <T style={[{ marginTop: 8, textAlign: "right", fontSize: 12, color: C.faint }, num]}>{text.length}/80</T>
        </View>
      )}
    </Sheet>
  );
}
