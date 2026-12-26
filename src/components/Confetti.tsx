/**
 * A one-shot confetti burst: pieces shoot up and out from a point, then fall
 * and fade. Plays once when mounted (no loop), runs on the UI thread, and needs
 * no native module, so it ships over the air. Mirrors the web's Confetti.
 */
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import * as Haptics from "expo-haptics";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from "react-native-reanimated";

const COLORS = ["#ffd23f", "#ff5d8f", "#7b5cc4", "#3dd6a3", "#4cc9f0", "#ff9f1c", "#ffffff"];
const COUNT = 64;
const MS = 2600;
// Same pieces every time, no Math.random in render.
const rnd = (i: number, k: number) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
const PIECES = Array.from({ length: COUNT }, (_, i) => {
  const angle = -Math.PI / 2 + (rnd(i, 1) - 0.5) * Math.PI * 1.1; // mostly upward fan
  const speed = 260 + rnd(i, 2) * 300;
  return {
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    spin: (rnd(i, 3) - 0.5) * 1440,
    w: 6 + rnd(i, 4) * 6,
    h: rnd(i, 5) < 0.3 ? 6 + rnd(i, 4) * 6 : 10 + rnd(i, 6) * 8,
    round: rnd(i, 5) < 0.3,
    color: COLORS[i % COLORS.length],
    delay: rnd(i, 7) * 0.12,
  };
});
const GRAVITY = 900;

function Piece({ p, t }: { p: (typeof PIECES)[number]; t: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const s = Math.max(0, t.value - p.delay) * (MS / 1000); // seconds since this piece left
    const drag = 1 - Math.min(0.55, s * 0.35); // air slows the sideways drift
    return {
      opacity: t.value < p.delay ? 0 : 1 - Math.max(0, (t.value - 0.7) / 0.3),
      transform: [
        { translateX: p.vx * s * drag + Math.sin(s * 6 + p.spin) * 8 },
        { translateY: p.vy * s + GRAVITY * s * s * 0.5 },
        { rotate: `${p.spin * s}deg` },
        { rotateX: `${s * 540}deg` },
      ],
    };
  });
  return <Animated.View style={[{ position: "absolute", width: p.w, height: p.h, marginLeft: -p.w / 2, marginTop: -p.h / 2, borderRadius: p.round ? p.w : 2, backgroundColor: p.color }, style]} />;
}

/** Drop inside a relatively positioned box; `top` is where the burst starts. */
export function Confetti({ top = 60 }: { top?: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withTiming(1, { duration: MS, easing: Easing.linear });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }, [t]);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: "visible", zIndex: 10 }]}>
      <View style={{ position: "absolute", left: "50%", top }}>
        {PIECES.map((p, i) => <Piece key={i} p={p} t={t} />)}
      </View>
    </View>
  );
}
