/**
 * One-shot confetti. Plays once when mounted (no loop), runs on the UI thread,
 * and needs no native module, so it ships over the air. Mirrors the web's Confetti.
 * - Confetti: a burst from a point (or a cannon aimed at an angle) that falls and fades.
 * - ConfettiRain: pieces drifting down across the whole width, for full-screen moments.
 */
import { useEffect, useMemo } from "react";
import { StyleSheet, View, useWindowDimensions, type DimensionValue } from "react-native";
import * as Haptics from "expo-haptics";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming, type SharedValue } from "react-native-reanimated";

const COLORS = ["#ffd23f", "#ff5d8f", "#7b5cc4", "#3dd6a3", "#4cc9f0", "#ff9f1c", "#ffffff"];
const GRAVITY = 900;
// Same pieces every time, no Math.random in render.
const rnd = (i: number, k: number) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };

type P = { x0: number; vx: number; vy: number; g: number; sway: number; spin: number; w: number; h: number; round: boolean; color: string; delay: number };
const shape = (i: number) => {
  const round = rnd(i, 5) < 0.3, w = 6 + rnd(i, 4) * 6;
  return { w, h: round ? w : 10 + rnd(i, 6) * 8, round, color: COLORS[i % COLORS.length] };
};

function Piece({ p, t, ms }: { p: P; t: SharedValue<number>; ms: number }) {
  const style = useAnimatedStyle(() => {
    const s = Math.max(0, t.value - p.delay) * (ms / 1000); // seconds since this piece left
    const drag = 1 - Math.min(0.55, s * 0.35); // air slows the sideways drift
    return {
      opacity: t.value < p.delay ? 0 : 1 - Math.max(0, (t.value - 0.7) / 0.3),
      transform: [
        { translateX: p.x0 + p.vx * s * drag + Math.sin(s * 6 + p.spin) * p.sway },
        { translateY: p.vy * s + p.g * s * s * 0.5 },
        { rotate: `${p.spin * s}deg` },
        { rotateX: `${s * 540}deg` },
      ],
    };
  });
  return <Animated.View style={[{ position: "absolute", width: p.w, height: p.h, marginLeft: -p.w / 2, marginTop: -p.h / 2, borderRadius: p.round ? p.w : 2, backgroundColor: p.color }, style]} />;
}

function Play({ pieces, ms, delay, quiet, at }: { pieces: P[]; ms: number; delay: number; quiet?: boolean; at: { top: DimensionValue; left: DimensionValue } }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(delay * 1000, withTiming(1, { duration: ms, easing: Easing.linear }));
    if (!quiet) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }, [t, ms, delay, quiet]);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: "visible", zIndex: 10 }]}>
      <View style={{ position: "absolute", ...at }}>
        {pieces.map((p, i) => <Piece key={i} p={p} t={t} ms={ms} />)}
      </View>
    </View>
  );
}

type Burst = {
  /** Where it starts, inside a relatively positioned box. */
  top?: DimensionValue; left?: DimensionValue;
  /** Direction in degrees (-90 = straight up, -60 = up and right), how wide the fan is (radians), how hard it fires. */
  angle?: number; spread?: number; power?: number;
  count?: number; delay?: number;
  /** No buzz (when several go off together). */
  quiet?: boolean;
};

export function Confetti({ top = 60, left = "50%", angle = -90, spread = 1.1 * Math.PI, power = 1, count = 64, delay = 0, quiet }: Burst) {
  const pieces = useMemo(() => Array.from({ length: count }, (_, i): P => {
    const a = (angle * Math.PI) / 180 + (rnd(i, 1) - 0.5) * spread;
    const speed = (260 + rnd(i, 2) * 300) * power;
    return { x0: 0, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, g: GRAVITY, sway: 8, spin: (rnd(i, 3) - 0.5) * 1440, ...shape(i), delay: rnd(i, 7) * 0.12 };
  }), [angle, spread, power, count]);
  return <Play pieces={pieces} ms={2600 + (power - 1) * 400} delay={delay} quiet={quiet} at={{ top, left }} />;
}

/** Pieces falling across the whole box from the top, fluttering side to side. */
export function ConfettiRain({ count = 70, delay = 0, quiet = true }: { count?: number; delay?: number; quiet?: boolean }) {
  const { width } = useWindowDimensions();
  const pieces = useMemo(() => Array.from({ length: count }, (_, i): P => ({
    x0: rnd(i, 11) * width, vx: (rnd(i, 12) - 0.5) * 40, vy: 40 + rnd(i, 13) * 80, g: 120 + rnd(i, 14) * 120, sway: 14 + rnd(i, 15) * 14,
    spin: (rnd(i, 3) - 0.5) * 900, ...shape(i + 3), delay: rnd(i, 16) * 0.35,
  })), [count, width]);
  return <Play pieces={pieces} ms={4200} delay={delay} quiet={quiet} at={{ top: -20, left: 0 }} />;
}
