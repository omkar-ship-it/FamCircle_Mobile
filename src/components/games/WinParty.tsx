/**
 * The full-screen "You won!" moment, shared by every game. It opens once per
 * game the first time you see your win (remembered on this phone), fires
 * confetti in waves (a big burst, two cannons from the bottom corners, a rain
 * from the top, then one more burst), and closes on a tap. The win card on the
 * game screen stays underneath. Mirrors the web's WinParty.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, { Easing, FadeIn, FadeInDown, ZoomIn, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from "react-native-reanimated";
import Svg, { Polygon } from "react-native-svg";
import { feel } from "../../lib/feel";
import { Confetti, ConfettiRain } from "../Confetti";
import { T } from "../ui";

const KEY = "fc-won-party";
const seen = async (): Promise<string[]> => { try { return JSON.parse((await AsyncStorage.getItem(KEY)) ?? "[]"); } catch { return []; } };
const remember = async (id: string) => { try { await AsyncStorage.setItem(KEY, JSON.stringify([id, ...(await seen()).filter((x) => x !== id)].slice(0, 60))); } catch { /* fine */ } };

type Props = {
  gameId: string; won: boolean;
  /** Big picture in the middle (🏆, or 🐯/🐐 for the side you played). */
  emoji?: string;
  /** The game's two colours, for the background. */
  colors: [string, string];
  /** How you won, e.g. "You cracked Eswari's word in 4 guesses". */
  line: string;
  /** e.g. "Eswari owes you: ice cream". */
  stake?: string | null;
  again: { label: string; onPress: () => void }; busy?: boolean;
};

/** Light rays turning slowly behind the trophy. */
function Rays({ size }: { size: number }) {
  const r = useSharedValue(0);
  useEffect(() => { r.value = withRepeat(withTiming(360, { duration: 18000, easing: Easing.linear }), -1); }, [r]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.value}deg` }] }));
  const c = size / 2, n = 16;
  const wedges = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2, b = a + (Math.PI * 2) / n / 2.6;
    return `${c},${c} ${c + Math.cos(a) * c},${c + Math.sin(a) * c} ${c + Math.cos(b) * c},${c + Math.sin(b) * c}`;
  });
  return (
    <Animated.View pointerEvents="none" style={[{ position: "absolute", width: size, height: size, opacity: 0.55 }, style]}>
      <Svg width={size} height={size}>{wedges.map((pts, i) => <Polygon key={i} points={pts} fill="rgba(255,255,255,0.16)" />)}</Svg>
    </Animated.View>
  );
}

export function WinParty({ gameId, won, emoji = "🏆", colors, line, stake, again, busy }: Props) {
  const [open, setOpen] = useState(false);
  const [wave, setWave] = useState(0);
  const { width, height } = useWindowDimensions();
  const bob = useSharedValue(0);
  useEffect(() => {
    if (!won) return;
    let gone = false, t: ReturnType<typeof setTimeout> | undefined;
    seen().then((ids) => {
      if (gone || ids.includes(gameId)) return;
      t = setTimeout(() => {
        remember(gameId);
        setOpen(true); setWave(1);
        feel.done();
        setTimeout(() => feel.firm(), 260); setTimeout(() => feel.firm(), 520);
      }, 350);
    });
    return () => { gone = true; if (t) clearTimeout(t); };
  }, [won, gameId]);
  useEffect(() => {
    if (!open) return;
    bob.value = withDelay(800, withRepeat(withSequence(withTiming(-10, { duration: 800 }), withTiming(0, { duration: 800 })), -1));
    const ts = [setTimeout(() => setWave(2), 900), setTimeout(() => { setWave(3); feel.light(); }, 2300)];
    return () => ts.forEach(clearTimeout);
  }, [open, bob]);
  const bobStyle = useAnimatedStyle(() => ({ transform: [{ translateY: bob.value }] }));
  const close = () => setOpen(false);
  if (!open) return null;
  const mid = height * 0.36;
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={close}>
      <Pressable accessibilityRole="button" accessibilityLabel="You won! Tap to close" onPress={close} style={{ flex: 1 }}>
        <LinearGradient colors={[colors[0], colors[1], "#1a1033"]} locations={[0, 0.6, 1]} style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center", paddingHorizontal: 24, overflow: "hidden" }]}>
          <View pointerEvents="none" style={{ position: "absolute", top: mid - width * 0.9, left: -width * 0.4 }}><Rays size={width * 1.8} /></View>
          <Animated.View entering={ZoomIn.springify().damping(9)} style={bobStyle}>
            <T style={{ fontSize: 110, lineHeight: 130, textAlign: "center" }}>{emoji}</T>
          </Animated.View>
          <Animated.View entering={ZoomIn.delay(300).springify().damping(11)}>
            <T style={{ marginTop: 10, fontSize: 42, fontWeight: "900", letterSpacing: -1, color: "#fff", textAlign: "center", textShadowColor: "rgba(0,0,0,.3)", textShadowRadius: 10, textShadowOffset: { width: 0, height: 3 } }}>You won! 🎉</T>
          </Animated.View>
          <Animated.View entering={FadeInDown.delay(500)}>
            <T style={{ marginTop: 6, fontSize: 17, fontWeight: "500", color: "rgba(255,255,255,.92)", textAlign: "center", maxWidth: 320 }}>{line}</T>
          </Animated.View>
          {stake ? (
            <Animated.View entering={ZoomIn.delay(700)} style={{ marginTop: 16, borderRadius: 999, backgroundColor: "rgba(255,255,255,.2)", paddingHorizontal: 16, paddingVertical: 8 }}>
              <T style={{ fontSize: 15, fontWeight: "600", color: "#fff" }}>🎁 {stake}</T>
            </Animated.View>
          ) : null}
          <Animated.View entering={FadeIn.delay(900)} style={{ marginTop: 32, alignSelf: "stretch", alignItems: "center", gap: 6 }}>
            <Pressable disabled={busy} onPress={() => { close(); again.onPress(); }} style={({ pressed }) => ({ height: 54, alignSelf: "stretch", maxWidth: 340, width: "100%", borderRadius: 999, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", opacity: busy ? 0.6 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
              <T style={{ fontSize: 17, fontWeight: "700", color: colors[1] }}>{again.label}</T>
            </Pressable>
            <Pressable onPress={close} style={{ paddingVertical: 12, paddingHorizontal: 20 }}>
              <T style={{ fontSize: 15, fontWeight: "600", color: "rgba(255,255,255,.85)" }}>See the board</T>
            </Pressable>
          </Animated.View>
        </LinearGradient>
        {wave >= 1 ? <>
          <Confetti top={mid} count={80} power={1.3} quiet />
          <Confetti top={height} left={width * 0.04} angle={-62} spread={0.55} power={2.6} count={45} delay={0.1} quiet />
          <Confetti top={height} left={width * 0.96} angle={-118} spread={0.55} power={2.6} count={45} delay={0.1} quiet />
        </> : null}
        {wave >= 2 ? <ConfettiRain count={60} /> : null}
        {wave >= 3 ? <>
          <Confetti top={mid} count={60} power={1.2} quiet />
          <Confetti top={height} left={width * 0.04} angle={-62} spread={0.55} power={2.4} count={35} quiet />
          <Confetti top={height} left={width * 0.96} angle={-118} spread={0.55} power={2.4} count={35} quiet />
        </> : null}
      </Pressable>
    </Modal>
  );
}
