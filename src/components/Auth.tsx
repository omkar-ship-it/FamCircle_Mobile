import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { ArrowLeft, ArrowRight, Camera, Check, KeyRound, Lock, MapPinOff, ShieldCheck } from "lucide-react-native";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, ScrollView, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance, type TextInputInstance } from "react-native";
import Animated, { Easing, FadeIn, FadeInDown, FadeInRight, FadeOutLeft, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api, setToken, upload, type Me } from "../lib/api";
import { feel } from "../lib/feel";
import { useKeyboard } from "../lib/keyboard";
import { pref } from "../lib/prefs";
import { C, WRAP, num, shadow } from "../lib/theme";
import { countdown, useTick } from "./Delight";
import { pickPhoto } from "./Space";
import { Avatar, Button, Field, Press, SPRING, Spinner, T, Input } from "./ui";

const ICON = require("../../assets/splash-icon.png");

function Screen({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  const insets = useSafeAreaInsets();
  const kb = useKeyboard();
  const pad = { paddingHorizontal: 24, paddingTop: Math.max(insets.top, 20) + 4, paddingBottom: kb > 0 ? kb + 16 : Math.max(insets.bottom, 24) };
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {scroll ? <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[{ flexGrow: 1 }, pad]}>{children}</ScrollView> : <View style={[{ flex: 1 }, pad]}>{children}</View>}
    </View>
  );
}

function Back({ onPress }: { onPress: () => void }) {
  return <Press accessibilityLabel="Back" onPress={onPress} style={{ marginLeft: -8, width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" }}><ArrowLeft size={22} color={C.ink} /></Press>;
}

const H1 = ({ children }: { children: ReactNode }) => <T style={{ marginTop: 24, fontSize: 30, fontWeight: "600", letterSpacing: -0.9, lineHeight: 36 }}>{children}</T>;
const Sub = ({ children }: { children: ReactNode }) => <T style={{ marginTop: 8, fontSize: 16, color: C.soft, lineHeight: 22 }}>{children}</T>;

/* ---------------------------------------------------------------- the welcome */

const FAMILY = [
  { name: "Amma", hue: 12, bubble: "Reached home 🏠", x: -96, y: -78, d: 250 },
  { name: "Papa", hue: 200, bubble: "💛", x: 104, y: -54, d: 400 },
  { name: "Riya", hue: 292, bubble: "🎙 0:12", x: -88, y: 86, d: 550 },
  { name: "Arjun", hue: 148, bubble: "📸 New photo", x: 92, y: 92, d: 700 },
];

function Face({ name, hue, size = 46 }: { name: string; hue: number; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: `hsl(${hue}, 45%, 50%)`, borderWidth: 3, borderColor: "#fff", alignItems: "center", justifyContent: "center" }}>
      <T allowFontScaling={false} style={{ color: "#fff", fontWeight: "600", fontSize: size * 0.36 }}>{name[0]}</T>
    </View>
  );
}

function Floater({ f }: { f: (typeof FAMILY)[number] }) {
  const t = useSharedValue(0), bob = useSharedValue(0);
  useEffect(() => {
    t.set(withDelay(f.d, withSpring(1, { damping: 14, stiffness: 120 })));
    bob.set(withDelay(f.d, withRepeat(withSequence(withTiming(-5, { duration: 1500 + f.d, easing: Easing.inOut(Easing.quad) }), withTiming(0, { duration: 1500 + f.d, easing: Easing.inOut(Easing.quad) })), -1)));
  }, [f.d, t, bob]);
  const st = useAnimatedStyle(() => ({ opacity: Math.min(1, t.value), transform: [{ translateX: f.x * t.value }, { translateY: f.y * t.value + bob.value }, { scale: 0.4 + 0.6 * t.value }] }));
  return (
    <Animated.View style={[{ position: "absolute", alignItems: "center" }, st]}>
      <Animated.View entering={FadeIn.delay(f.d + 600)} style={[{ position: "absolute", top: -32, borderRadius: 999, backgroundColor: "#fff", paddingHorizontal: 10, paddingVertical: 4, [f.x < 0 ? "left" : "right"]: -8 } as object, shadow(6, 16, 0.2)]}>
        <T numberOfLines={1} style={{ fontSize: 12, fontWeight: "600" }}>{f.bubble}</T>
      </Animated.View>
      <Face name={f.name} hue={f.hue} />
    </Animated.View>
  );
}

function Orbit({ r, i }: { r: number; i: number }) {
  const rot = useSharedValue(0);
  useEffect(() => { rot.set(withRepeat(withTiming(i ? -360 : 360, { duration: (90 + i * 30) * 1000, easing: Easing.linear }), -1)); }, [i, rot]);
  const st = useAnimatedStyle(() => ({ transform: [{ rotate: `${rot.value}deg` }] }));
  return <Animated.View style={[{ position: "absolute", width: r * 2, height: r * 2, borderRadius: r, borderWidth: 1.5, borderStyle: "dashed", borderColor: `rgba(29,90,69,${0.16 + i * 0.1})` }, st]} />;
}

function Hero() {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ height: 290, alignItems: "center", justifyContent: "center", marginTop: 8 }}>
      {[130, 92].map((r, i) => <Orbit key={r} r={r} i={i} />)}
      <Animated.View entering={FadeIn.delay(100).springify()} style={[{ width: 92, height: 92, borderRadius: 28 }, shadow(18, 40, 0.35)]}>
        <Image source={ICON} style={{ width: 92, height: 92, borderRadius: 28 }} />
      </Animated.View>
      {FAMILY.map((f) => <Floater key={f.name} f={f} />)}
    </View>
  );
}

/* the cards that explain it */

function DropMini() {
  const now = useTick();
  const [target] = useState(() => Date.now() + (2 * 3600 + 14 * 60 + 9) * 1000);
  return (
    <LinearGradient colors={WRAP} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ height: 150, borderRadius: 18, padding: 16, overflow: "hidden" }}>
      <View style={{ position: "absolute", top: 0, bottom: 0, left: "62%", width: 16, backgroundColor: "rgba(255,255,255,.25)" }} />
      <View style={{ position: "absolute", left: 0, right: 0, top: "44%", height: 16, backgroundColor: "rgba(255,255,255,.25)" }} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Face name="Papa" hue={200} size={26} />
        <View><T style={{ fontSize: 10, fontWeight: "600", letterSpacing: 1, color: "rgba(255,255,255,.8)" }}>SURPRISE DROP</T><T style={{ fontSize: 12, fontWeight: "700", color: "#fff" }}>From Papa, just for you</T></View>
      </View>
      <View style={{ marginTop: 16, flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" }}>
        <T style={{ fontSize: 44 }}>🎁</T>
        <View style={{ alignItems: "flex-end" }}>
          <T style={[{ fontSize: 24, fontWeight: "700", color: "#fff" }, num]}>{countdown(target - now)}</T>
          <T style={{ fontSize: 11, color: "rgba(255,255,255,.85)" }}>Opens on your birthday</T>
        </View>
      </View>
    </LinearGradient>
  );
}

function MapMini() {
  return (
    <View style={{ height: 150, borderRadius: 18, backgroundColor: "#eef1ec", overflow: "hidden", justifyContent: "flex-end", padding: 12 }}>
      <View style={{ position: "absolute", left: "30%", top: 14, width: 84, height: 84, borderRadius: 42, borderWidth: 1.5, borderStyle: "dashed", borderColor: "rgba(29,90,69,.5)", backgroundColor: "rgba(29,90,69,.1)", alignItems: "center", justifyContent: "center" }}>
        <Face name="Riya" hue={292} size={30} />
      </View>
      <View style={{ position: "absolute", right: "14%", top: 70 }}><Face name="Papa" hue={200} size={30} /></View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 12, backgroundColor: "rgba(255,255,255,.95)", paddingHorizontal: 12, paddingVertical: 8 }}>
        <T style={{ fontSize: 12 }}>📍</T><T style={{ fontSize: 12 }}><T style={{ fontSize: 12, fontWeight: "700" }}>Riya</T> arrived at School · 8:12 am</T>
      </View>
    </View>
  );
}

function MomentMini() {
  return (
    <View style={{ height: 150, borderRadius: 18, backgroundColor: "#fff", padding: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Face name="Amma" hue={12} size={26} /><T style={{ fontSize: 12, fontWeight: "700" }}>Amma</T><T style={{ fontSize: 12, color: C.faint }}>· 2m</T></View>
      <T style={{ marginTop: 6, fontSize: 13 }}>Made your favourite payasam 😋 Come home early!</T>
      <View style={{ marginTop: 8, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 12, backgroundColor: C.brandSoft, paddingHorizontal: 8, paddingVertical: 6 }}>
        <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: C.brand, alignItems: "center", justifyContent: "center" }}><T style={{ fontSize: 10, color: "#fff" }}>▶</T></View>
        <View style={{ flex: 1, height: 16, flexDirection: "row", alignItems: "center", gap: 2 }}>{[30, 60, 90, 50, 70, 100, 40, 80, 55, 30, 75, 45, 90, 35, 60, 25].map((h, i) => <View key={i} style={{ flex: 1, height: `${h}%`, borderRadius: 2, backgroundColor: "rgba(29,90,69,.6)" }} />)}</View>
        <T style={{ fontSize: 11, color: C.soft }}>0:12</T>
      </View>
      <View style={{ marginTop: 8, flexDirection: "row", gap: 6 }}>
        <T style={{ fontSize: 12, backgroundColor: C.sunk, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, overflow: "hidden" }}>❤️ 3</T>
        <T style={{ fontSize: 12, backgroundColor: C.sunk, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, overflow: "hidden" }}>😂 1</T>
        <View style={{ flex: 1 }} /><T style={{ fontSize: 12, fontWeight: "600", color: C.brand }}>2 replies</T>
      </View>
    </View>
  );
}

function BuzzMini() {
  const s = useSharedValue(1);
  useEffect(() => { s.set(withRepeat(withSequence(withTiming(1.12, { duration: 170 }), withTiming(1, { duration: 250 }), withTiming(1.16, { duration: 170 }), withTiming(1, { duration: 810 })), -1)); }, [s]);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <LinearGradient colors={["#ffe0a8", "#f6a878", "#e58ca6"]} style={{ height: 150, borderRadius: 18, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
      <Animated.Text allowFontScaling={false} style={[{ position: "absolute", fontSize: 86 }, st]}>💛</Animated.Text>
      <Face name="Arjun" hue={148} size={40} />
      <View style={{ position: "absolute", bottom: 10, borderRadius: 999, backgroundColor: "rgba(255,255,255,.9)", paddingHorizontal: 12, paddingVertical: 4 }}><T style={{ fontSize: 12, fontWeight: "600", color: "#7a2f3a" }}>Arjun is thinking of you</T></View>
    </LinearGradient>
  );
}

function SafeMini() {
  return (
    <View style={{ height: 150, borderRadius: 18, backgroundColor: "#fff", padding: 16, flexDirection: "row", alignItems: "center", gap: 16 }}>
      <View style={{ width: 70, height: 70, borderRadius: 35, backgroundColor: C.sos, alignItems: "center", justifyContent: "center" }}><T style={{ color: "#fff", fontSize: 16, fontWeight: "700" }}>SOS</T></View>
      <View style={{ flex: 1, gap: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 12, backgroundColor: C.brandSoft, paddingHorizontal: 10, paddingVertical: 8 }}><View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: C.brand, alignItems: "center", justifyContent: "center" }}><T style={{ fontSize: 10, color: "#fff" }}>✓</T></View><T style={{ fontSize: 12, fontWeight: "600", color: C.brandInk }}>Riya is okay · Home</T></View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 12, backgroundColor: C.sunk, paddingHorizontal: 10, paddingVertical: 8 }}><T style={{ fontSize: 12 }}>🤍 <T style={{ fontSize: 12, fontWeight: "700" }}>Papa</T> is checking on you</T></View>
      </View>
    </View>
  );
}

const CARDS = [
  { title: "Know they're safe", line: "See everyone on one map, and get told when they reach home, school or work. Even when the app is closed.", visual: <MapMini />, tint: "#e6f0eb" },
  { title: "Share the little moments", line: "A private feed for your family: photos, voice notes and quick updates, with replies and reactions.", visual: <MomentMini />, tint: "#fdf1e6" },
  { title: "Surprise drops", line: "Leave a note, photo or link for later. It stays wrapped with a countdown, and opens right on time.", visual: <DropMini />, tint: "#fbe9ea" },
  { title: "Thinking of you", line: "Hold someone's face and their phone beats like a heart. Love, without having to find the words.", visual: <BuzzMini />, tint: "#fff3df" },
  { title: "Help in one press", line: "Hold SOS and your family sees where you are, right away. Or one tap to say “I'm okay”.", visual: <SafeMini />, tint: "#fde9e8" },
];

/** Swipeable, and it turns its own pages until you touch it. */
function Cards() {
  const { width } = useWindowDimensions();
  const w = Math.round((width - 48) * 0.92);
  const rail = useRef<ScrollViewInstance>(null);
  const [at, setAt] = useState(0);
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (touched) return;
    const t = setInterval(() => setAt((a) => { const n = (a + 1) % CARDS.length; rail.current?.scrollTo({ x: n * (w + 12), animated: true }); return n; }), 4200);
    return () => clearInterval(t);
  }, [touched, w]);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => setAt(Math.round(e.nativeEvent.contentOffset.x / (w + 12)));
  return (
    <View style={{ marginTop: 24 }}>
      <ScrollView ref={rail} horizontal showsHorizontalScrollIndicator={false} snapToInterval={w + 12} decelerationRate="fast" onScrollBeginDrag={() => setTouched(true)} onMomentumScrollEnd={onScroll} style={{ marginHorizontal: -24 }} contentContainerStyle={{ paddingHorizontal: 24, gap: 12 }}>
        {CARDS.map((c, i) => (
          <View key={c.title} accessibilityLabel={`${i + 1} of ${CARDS.length}: ${c.title}. ${c.line}`} style={{ width: w, borderRadius: 26, padding: 14, backgroundColor: c.tint }}>
            {c.visual}
            <T style={{ marginTop: 14, paddingHorizontal: 4, fontSize: 19, fontWeight: "600", letterSpacing: -0.3 }}>{c.title}</T>
            <T style={{ marginTop: 4, paddingHorizontal: 4, paddingBottom: 4, fontSize: 14, color: C.soft, lineHeight: 20 }}>{c.line}</T>
          </View>
        ))}
      </ScrollView>
      <View style={{ marginTop: 12, flexDirection: "row", justifyContent: "center", gap: 6 }}>
        {CARDS.map((c, i) => <View key={c.title} style={{ height: 6, borderRadius: 3, width: i === at ? 18 : 6, backgroundColor: i === at ? C.brand : C.line }} />)}
      </View>
    </View>
  );
}

function Landing({ joining, onStart, onCode }: { joining: { name: string; emoji: string } | null; onStart: () => void; onCode: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingTop: Math.max(insets.top, 20), paddingBottom: 170 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Image source={ICON} style={{ width: 28, height: 28, borderRadius: 9 }} /><T style={{ fontSize: 17, fontWeight: "600", color: C.brand }}>FamCircle</T></View>
          <Press onPress={onStart} style={{ paddingHorizontal: 12, paddingVertical: 6 }}><T style={{ fontSize: 15, fontWeight: "600", color: C.brand }}>Sign in</T></Press>
        </View>
        <Hero />
        <T style={{ textAlign: "center", fontSize: 36, fontWeight: "600", lineHeight: 40, letterSpacing: -1.2 }}>{joining ? `You're invited to\n${joining.emoji} ${joining.name}` : "Bringing families\ncloser."}</T>
        <T style={{ marginTop: 12, textAlign: "center", fontSize: 16, lineHeight: 24, color: C.soft }}>One private space for your family: know everyone got home, share the little moments, and feel close from anywhere.</T>
        <Cards />
        <T style={{ marginTop: 32, paddingHorizontal: 4, fontSize: 13, fontWeight: "600", letterSpacing: 1, textTransform: "uppercase", color: C.faint }}>Start in a minute</T>
        <View style={{ marginTop: 10, borderRadius: 22, backgroundColor: "#fff", overflow: "hidden" }}>
          {[
            { icon: "📱", title: "Sign in with your phone number", line: "A 6-digit code by SMS. No passwords." },
            { icon: "🏡", title: joining ? `Join ${joining.name}` : "Start your family circle", line: joining ? "Your invite is waiting." : "Name it, pick an emoji. Add places like Home and School." },
            { icon: "🔑", title: joining ? "Say hello" : "Invite your family", line: joining ? "Share a moment, or just check in." : "Send them a link or a 6-letter code." },
          ].map((s, i) => (
            <View key={s.title} style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16, paddingVertical: 14, borderTopWidth: i ? 1 : 0, borderColor: C.line }}>
              <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: C.brandSoft, alignItems: "center", justifyContent: "center" }}><T style={{ fontSize: 20 }}>{s.icon}</T></View>
              <View style={{ flex: 1 }}><T style={{ fontSize: 15, fontWeight: "600" }}>{s.title}</T><T style={{ fontSize: 13, color: C.soft }}>{s.line}</T></View>
              <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: C.sunk, alignItems: "center", justifyContent: "center" }}><T style={{ fontSize: 12, fontWeight: "600", color: C.soft }}>{i + 1}</T></View>
            </View>
          ))}
        </View>
        <View style={{ marginTop: 24, flexDirection: "row", gap: 8 }}>
          {[{ Icon: Lock, line: "Only your circle sees you" }, { Icon: MapPinOff, line: "Pause location any time" }, { Icon: ShieldCheck, line: "No ads. Ever." }].map(({ Icon, line }) => (
            <View key={line} style={{ flex: 1, borderRadius: 18, backgroundColor: "#fff", paddingHorizontal: 8, paddingVertical: 14, alignItems: "center" }}>
              <Icon size={20} color={C.brand} />
              <T style={{ marginTop: 6, fontSize: 12, fontWeight: "500", textAlign: "center" }}>{line}</T>
            </View>
          ))}
        </View>
      </ScrollView>
      <LinearGradient colors={["rgba(245,243,238,0)", C.bg, C.bg]} locations={[0, 0.3, 1]} style={{ position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 24, paddingTop: 28, paddingBottom: Math.max(insets.bottom, 16) }}>
        <Button title={joining ? `Join ${joining.name}` : "Get started, it's free"} icon={null} onPress={onStart} style={shadow(14, 30, 0.3)} />
        {!joining ? (
          <Press onPress={onCode} style={{ marginTop: 8, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 8 }}>
            <KeyRound size={16} color={C.brand} /><T style={{ fontSize: 14, fontWeight: "600", color: C.brand }}>I have an invite code</T>
          </Press>
        ) : null}
      </LinearGradient>
    </View>
  );
}

/* ---------------------------------------------------------------- phone and code */

export function Welcome({ onDone, joining }: { onDone: () => void; joining: { name: string; emoji: string } | null }) {
  const [step, setStep] = useState<"hello" | "phone" | "code">("hello");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [hint, setHint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const codeRef = useRef<TextInputInstance>(null);
  const digits = phone.replace(/\D/g, "");

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const send = async () => {
    setBusy(true); setErr(null);
    try {
      const r = await api<{ testCode?: string }>("/api/auth/request", { body: { phone: digits } });
      setHint(r.testCode ?? null);
      setStep("code"); setCode(""); setWait(30);
      setTimeout(() => codeRef.current?.focus(), 350);
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  const verify = async (c = code) => {
    if (c.length !== 6) return;
    setBusy(true); setErr(null);
    try {
      const r = await api<{ token?: string }>("/api/auth/verify", { body: { phone: digits, code: c, app: true } });
      if (!r.token) throw new Error("Please update FamCircle and try again.");
      await setToken(r.token);
      feel.done();
      onDone();
    } catch (e) { feel.warn(); setErr((e as Error).message); setCode(""); setBusy(false); }
  };

  if (step === "hello") return <Landing joining={joining} onStart={() => setStep("phone")} onCode={() => { pref.set("fc_want_code", "1"); setStep("phone"); }} />;

  if (step === "phone") return (
    <Screen>
      <Animated.View key="phone" entering={FadeInRight.springify().damping(24)} exiting={FadeOutLeft} style={{ flex: 1 }}>
        <Back onPress={() => setStep("hello")} />
        <H1>What&apos;s your number?</H1>
        <Sub>We&apos;ll text you a code. Your family finds you by name, never by number.</Sub>
        <View style={{ marginTop: 32, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 18, borderWidth: 1.5, borderColor: C.brand, backgroundColor: "#fff", paddingHorizontal: 16 }}>
          <T style={{ fontSize: 19, fontWeight: "500", color: C.soft }}>+91</T>
          <Input accessibilityLabel="Mobile number" autoFocus keyboardType="number-pad" textContentType="telephoneNumber" autoComplete="tel-national" value={phone} onChangeText={(v) => setPhone(v.replace(/[^\d ]/g, "").slice(0, 11))} onSubmitEditing={() => digits.length === 10 && send()} placeholder="98765 43210" placeholderTextColor={C.faint} style={[{ flex: 1, minHeight: 60, fontSize: 20, letterSpacing: 1, color: C.ink }, num]} />
        </View>
        {err ? <T style={{ marginTop: 12, fontSize: 14, color: C.sos }}>{err}</T> : null}
        <Button title="Send code" busy={busy} disabled={digits.length !== 10} onPress={send} style={{ marginTop: 24 }} />
      </Animated.View>
    </Screen>
  );

  return (
    <Screen>
      <Animated.View key="code" entering={FadeInRight.springify().damping(24)} style={{ flex: 1 }}>
        <Back onPress={() => setStep("phone")} />
        <H1>Enter the code</H1>
        <Sub>Sent to <T style={[{ fontSize: 16, fontWeight: "500" }, num]}>+91 {digits.slice(0, 5)} {digits.slice(5)}</T></Sub>
        {hint ? (
          <Press onPress={() => { setCode(hint); verify(hint); }} style={{ marginTop: 20, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 16, backgroundColor: C.warmSoft, paddingHorizontal: 16, paddingVertical: 12 }}>
            <T style={{ flex: 1, fontSize: 14 }}><T style={{ fontSize: 14, fontWeight: "600" }}>Test mode.</T> SMS isn&apos;t switched on yet, so here&apos;s your code: <T style={[{ fontSize: 14, fontWeight: "600", letterSpacing: 2 }, num]}>{hint}</T></T>
            <T style={{ fontSize: 14, fontWeight: "600", color: C.brand }}>Use it</T>
          </Press>
        ) : null}
        <Pressable onPress={() => codeRef.current?.focus()} style={{ marginTop: 32 }}>
          <Input ref={codeRef} accessibilityLabel="6-digit code" keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="sms-otp" maxLength={6} value={code} onChangeText={(v) => { const c = v.replace(/\D/g, "").slice(0, 6); setCode(c); if (c.length === 6) verify(c); }} caretHidden style={{ position: "absolute", opacity: 0.02, width: "100%", height: 62, color: "transparent" }} />
          <View pointerEvents="none" style={{ flexDirection: "row", gap: 8 }}>
            {Array.from({ length: 6 }, (_, i) => (
              <View key={i} style={{ flex: 1, height: 62, borderRadius: 16, borderWidth: 1.5, backgroundColor: "#fff", borderColor: i === code.length ? C.brand : C.line, alignItems: "center", justifyContent: "center" }}>
                <T style={[{ fontSize: 26, fontWeight: "600" }, num]}>{code[i] ?? ""}</T>
              </View>
            ))}
          </View>
        </Pressable>
        {err ? <T style={{ marginTop: 12, fontSize: 14, color: C.sos }}>{err}</T> : null}
        <View style={{ marginTop: 24, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          {busy ? <Spinner /> : <View />}
          <Press disabled={wait > 0 || busy} onPress={send}><T style={[{ fontSize: 15, fontWeight: "600", color: C.brand }, num]}>{wait > 0 ? `Resend in ${wait}s` : "Resend code"}</T></Press>
        </View>
      </Animated.View>
    </Screen>
  );
}

/* ---------------------------------------------------------------- who's joining */

export function Profile({ me, onDone }: { me: Me; onDone: () => void }) {
  const [name, setName] = useState(me.name ?? "");
  const [photo, setPhoto] = useState<string | null>(me.photoUrl);
  const [busy, setBusy] = useState<"photo" | "save" | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const pick = async () => {
    let uri: string | null = null;
    try { uri = await pickPhoto(); } catch (e) { setErr((e as Error).message); return; }
    if (!uri) return;
    setBusy("photo"); setErr(null);
    try { setPhoto(await upload(uri, "photo", 640)); } catch (e) { setErr((e as Error).message); }
    setBusy(null);
  };
  const save = async () => {
    setBusy("save"); setErr(null);
    try { await api("/api/me", { method: "PATCH", body: { name, photoUrl: photo } }); onDone(); }
    catch (e) { setErr((e as Error).message); setBusy(null); }
  };
  return (
    <Screen>
      <Animated.View entering={FadeInRight.springify().damping(24)} style={{ flex: 1 }}>
        <T style={{ fontSize: 30, fontWeight: "600", letterSpacing: -0.9 }}>Who&apos;s joining?</T>
        <Sub>A name and a face, so your family knows it&apos;s you on the map.</Sub>
        <Press onPress={pick} style={{ alignSelf: "center", marginTop: 40 }}>
          <Avatar p={{ name: name || "?", photoUrl: photo, hue: me.hue }} size={128} />
          <View style={{ position: "absolute", right: 4, bottom: 4, width: 40, height: 40, borderRadius: 20, backgroundColor: C.ink, borderWidth: 4, borderColor: C.bg, alignItems: "center", justifyContent: "center" }}>{busy === "photo" ? <Spinner light /> : <Camera size={18} color="#fff" />}</View>
        </Press>
        <T style={{ marginTop: 12, textAlign: "center", fontSize: 14, color: C.faint }}>{photo ? "Looking good" : "Add a photo (optional)"}</T>
        <Field accessibilityLabel="Your name" style={{ marginTop: 32, textAlign: "center", fontSize: 20 }} placeholder="Your name" value={name} maxLength={40} onChangeText={setName} onSubmitEditing={() => name.trim() && save()} returnKeyType="done" textContentType="name" autoComplete="name" />
        {err ? <T style={{ marginTop: 12, textAlign: "center", fontSize: 14, color: C.sos }}>{err}</T> : null}
        <View style={{ flex: 1, minHeight: 32 }} />
        <Button title={<View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><T style={{ color: "#fff", fontSize: 16, fontWeight: "600" }}>Continue</T><ArrowRight size={19} color="#fff" /></View>} busy={busy === "save"} disabled={!name.trim() || busy !== null} onPress={save} />
      </Animated.View>
    </Screen>
  );
}

/* ---------------------------------------------------------------- start or join a circle */

const EMOJI = ["🏡", "💛", "🌿", "👨‍👩‍👧", "🦁", "🌸", "⭐", "🏖️", "🐘", "☕"];

export function CircleSetup({ me, onDone, onBack, presetCode, startWithCode = false }: { me: Me; onDone: (id: string) => void; onBack?: () => void; presetCode?: string | null; startWithCode?: boolean }) {
  const [mode, setMode] = useState<"pick" | "make" | "join">(presetCode || startWithCode ? "join" : "pick");
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("🏡");
  const [code, setCode] = useState(presetCode ?? "");
  const [peek, setPeek] = useState<{ name: string; emoji: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);

  useEffect(() => {
    let on = true;
    if (clean.length !== 6) return;
    api<{ circle: { name: string; emoji: string } }>(`/api/circles/join?code=${clean}`)
      .then((r) => { if (on) { setPeek(r.circle); setErr(null); feel.tap(); } })
      .catch((e) => {
        if (!on) return;
        setPeek(null);
        // A remembered invite (not one typed just now) that has since expired: no error, just start fresh.
        if (presetCode && clean === presetCode.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6)) { setCode(""); setMode("pick"); return; }
        setErr(e.message);
      });
    return () => { on = false; };
  }, [clean, presetCode]);

  const make = async () => {
    setBusy(true); setErr(null);
    try { feel.done(); onDone((await api<{ id: string }>("/api/circles", { body: { name, emoji } })).id); }
    catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  const join = async () => {
    setBusy(true); setErr(null);
    try { feel.done(); onDone((await api<{ id: string }>("/api/circles/join", { body: { code: clean } })).id); }
    catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  const surname = (me.name ?? "").trim().split(" ").slice(1).join(" ");

  if (mode === "pick") return (
    <Screen>
      <Animated.View entering={FadeInRight.springify().damping(24)} style={{ flex: 1 }}>
        {onBack ? <Back onPress={onBack} /> : <View style={{ height: 44 }} />}
        <T style={{ marginTop: 16, fontSize: 30, fontWeight: "600", letterSpacing: -0.9, lineHeight: 36 }}>{onBack ? "Add a circle" : `Hi ${(me.name ?? "").split(" ")[0]}. Who are your people?`}</T>
        <Sub>A circle is a small group who look out for each other. Your family, your parents, your flatmates.</Sub>
        <View style={{ marginTop: 32, gap: 12 }}>
          <Press onPress={() => setMode("make")} scale={0.98} style={{ flexDirection: "row", alignItems: "center", gap: 16, borderRadius: 22, backgroundColor: C.brand, padding: 20 }}>
            <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: "rgba(255,255,255,.15)", alignItems: "center", justifyContent: "center" }}><T style={{ fontSize: 26 }}>🏡</T></View>
            <View style={{ flex: 1 }}><T style={{ color: "#fff", fontSize: 18, fontWeight: "600" }}>Start a circle</T><T style={{ color: "rgba(255,255,255,.75)", fontSize: 14 }}>Then invite them with a code</T></View>
            <ArrowRight size={20} color="#fff" />
          </Press>
          <Press onPress={() => setMode("join")} scale={0.98} style={{ flexDirection: "row", alignItems: "center", gap: 16, borderRadius: 22, backgroundColor: "#fff", padding: 20 }}>
            <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: C.brandSoft, alignItems: "center", justifyContent: "center" }}><T style={{ fontSize: 26 }}>🔑</T></View>
            <View style={{ flex: 1 }}><T style={{ fontSize: 18, fontWeight: "600" }}>I have a code</T><T style={{ fontSize: 14, color: C.soft }}>Someone invited you</T></View>
            <ArrowRight size={20} color={C.soft} />
          </Press>
        </View>
      </Animated.View>
    </Screen>
  );

  if (mode === "make") return (
    <Screen>
      <Animated.View entering={FadeInRight.springify().damping(24)} style={{ flex: 1 }}>
        <Back onPress={() => setMode("pick")} />
        <H1>Name your circle</H1>
        <View style={{ marginTop: 32, flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={{ width: 60, height: 60, borderRadius: 20, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" }}><T style={{ fontSize: 32 }}>{emoji}</T></View>
          <Field accessibilityLabel="Circle name" autoFocus style={{ flex: 1, minHeight: 60, fontSize: 19 }} placeholder={surname ? `The ${surname} family` : "Family"} maxLength={40} value={name} onChangeText={setName} />
        </View>
        <View style={{ marginTop: 16, flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {EMOJI.map((e) => (
            <Press key={e} accessibilityLabel={`Use ${e}`} onPress={() => { feel.tap(); setEmoji(e); }} style={{ width: 48, height: 48, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: e === emoji ? C.brandSoft : "transparent", borderWidth: 2, borderColor: e === emoji ? C.brand : "transparent" }}>
              <T allowFontScaling={false} style={{ fontSize: 24 }}>{e}</T>
            </Press>
          ))}
        </View>
        <View style={{ marginTop: 24, flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {["Family", "Parents", "Siblings", "Flatmates"].map((s) => <Press key={s} onPress={() => setName(s)} style={{ borderRadius: 999, backgroundColor: C.sunk, paddingHorizontal: 16, paddingVertical: 8 }}><T style={{ fontSize: 14 }}>{s}</T></Press>)}
        </View>
        {err ? <T style={{ marginTop: 16, fontSize: 14, color: C.sos }}>{err}</T> : null}
        <View style={{ flex: 1, minHeight: 32 }} />
        <Button title="Create circle" busy={busy} disabled={!name.trim()} onPress={make} />
      </Animated.View>
    </Screen>
  );

  return (
    <Screen>
      <Animated.View entering={FadeInRight.springify().damping(24)} style={{ flex: 1 }}>
        <Back onPress={() => setMode("pick")} />
        <H1>Enter your invite code</H1>
        <Sub>Six letters and numbers, from whoever invited you.</Sub>
        <Field accessibilityLabel="Invite code" autoFocus autoCapitalize="characters" autoCorrect={false} style={[{ marginTop: 32, minHeight: 64, textAlign: "center", fontSize: 28, fontWeight: "600", letterSpacing: 8 }, num]} placeholder="ABC234" value={clean} onChangeText={setCode} />
        {peek && clean.length === 6 ? (
          <Animated.View entering={FadeInDown.springify()} style={{ marginTop: 20, flexDirection: "row", alignItems: "center", gap: 16, borderRadius: 20, backgroundColor: "#fff", padding: 16 }}>
            <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: C.brandSoft, alignItems: "center", justifyContent: "center" }}><T style={{ fontSize: 26 }}>{peek.emoji}</T></View>
            <View style={{ flex: 1 }}><T style={{ fontSize: 17, fontWeight: "600" }}>{peek.name}</T><T style={{ fontSize: 14, color: C.soft }}>is waiting for you</T></View>
            <Check size={22} color={C.brand} />
          </Animated.View>
        ) : null}
        {err && clean.length === 6 ? <T style={{ marginTop: 16, fontSize: 14, color: C.sos }}>{err}</T> : null}
        <View style={{ flex: 1, minHeight: 32 }} />
        <Button title={peek ? `Join ${peek.name}` : "Join"} busy={busy} disabled={!peek || clean.length !== 6} onPress={join} />
      </Animated.View>
    </Screen>
  );
}

export { SPRING };
