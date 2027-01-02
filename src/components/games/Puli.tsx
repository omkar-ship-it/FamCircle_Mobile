/**
 * Puli Meka (tigers and goats) in the app. The server decides everything
 * (lib/puli.ts on the website) and sends the legal moves with each update, so
 * this only draws the board, shows what you can do, and sends your tap.
 * Same quiet look as 9 Men's Morris. Mirrors components/games/Puli.tsx on the website.
 */
import { memo, useEffect, useRef, useState } from "react";
import { Image, Pressable, View } from "react-native";
import Animated, { Easing, FadeOut, ZoomIn, ZoomOut, cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from "react-native-reanimated";
import Svg, { Circle, Defs, Polyline, RadialGradient, Rect, Stop } from "react-native-svg";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import type { Person } from "../../lib/api";
import type { Played } from "../../lib/gameKinds";
import { BOX, LINES, POINTS, applyMove, parseMove } from "../../lib/puliBoard";
import { C } from "../../lib/theme";
import { Avatar, Button, T } from "../ui";
import { Confetti } from "../Confetti";
import { WinParty } from "./WinParty";
import { useSounds } from "./Morris";

const PIECE = [require("../../../assets/puli/goat.png"), require("../../../assets/puli/tiger.png")];
const Piece = ({ who, size }: { who: number; size: number }) => <Image source={PIECE[who]} style={{ width: size, height: size }} fadeDuration={0} />;
const MINT = { a: "#e4f2e9", b: "#cde6d6", line: "#86a490" };

/** Its small mark in game lists: a tiger on mint. */
export function PuliMark({ size = 40 }: { size?: number }) {
  return (
    <LinearGradient colors={[MINT.a, MINT.b]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: size, height: size, borderRadius: size * 0.32, alignItems: "center", justifyContent: "center" }}>
      <Piece who={1} size={size * 0.78} />
    </LinearGradient>
  );
}

/** Its picture in the Games grid: the triangle board, a tiger at the peak (it hops now and then), goats below. */
export function PuliArt({ size }: { size: number }) {
  const sx = (x: number) => (10 + (x / BOX.w) * 80) / 100 * size, sy = (y: number) => (16 + (y / BOX.h) * 76) / 100 * size;
  const hop = useSharedValue(0);
  useEffect(() => { hop.set(withRepeat(withSequence(withDelay(2600, withTiming(1, { duration: 220, easing: Easing.out(Easing.quad) })), withTiming(0, { duration: 260, easing: Easing.in(Easing.quad) }), withTiming(0, { duration: 500 })), -1)); }, [hop]);
  const hopSt = useAnimatedStyle(() => ({ transform: [{ translateY: -hop.value * size * 0.07 }] }));
  const piece = size * 0.23;
  const at = (p: number) => ({ position: "absolute" as const, left: sx(POINTS[p].x) - piece / 2, top: sy(POINTS[p].y) - piece / 2 });
  return (
    <LinearGradient colors={[MINT.a, MINT.b]} start={{ x: 0.3, y: 0.1 }} end={{ x: 0.8, y: 1 }} style={{ width: size, height: size }}>
      <Svg width={size} height={size} style={{ position: "absolute" }}>
        {LINES.map((l, i) => <Polyline key={i} points={l.map((p) => `${sx(POINTS[p].x)},${sy(POINTS[p].y)}`).join(" ")} fill="none" stroke={MINT.line} strokeWidth={1.6} strokeLinecap="round" />)}
      </Svg>
      <Animated.View style={[at(0), hopSt]}><Piece who={1} size={piece} /></Animated.View>
      <View style={at(9)}><Piece who={0} size={piece} /></View>
      <View style={at(16)}><Piece who={0} size={piece} /></View>
      <View style={at(20)}><Piece who={0} size={piece} /></View>
    </LinearGradient>
  );
}

/** The board: pastel mint, thin sage lines, small dots. Drawn once per size. */
const Board = memo(function Board({ w, h }: { w: number; h: number }) {
  return (
    <Svg pointerEvents="none" viewBox={`0 0 ${BOX.w} ${BOX.h}`} width={w} height={h} style={{ position: "absolute" }}>
      <Defs><RadialGradient id="pm" cx=".5" cy=".55" r=".8"><Stop offset="0" stopColor={MINT.a} /><Stop offset="1" stopColor={MINT.b} /></RadialGradient></Defs>
      <Rect width={BOX.w} height={BOX.h} rx={40} fill="url(#pm)" />
      {LINES.map((l, i) => <Polyline key={i} points={l.map((p) => `${POINTS[p].x},${POINTS[p].y}`).join(" ")} fill="none" stroke={MINT.line} strokeWidth={5.5} strokeLinecap="round" strokeLinejoin="round" />)}
      {POINTS.map((p, i) => <Circle key={i} cx={p.x} cy={p.y} r={10} fill={MINT.line} />)}
    </Svg>
  );
});

/** A glowing spot where you can go (red-orange for a jump). */
const Target = memo(function Target({ x, y, size, jump }: { x: number; y: number; size: number; jump: boolean }) {
  const t = useSharedValue(0);
  useEffect(() => { t.set(withRepeat(withTiming(1, { duration: 550, easing: Easing.inOut(Easing.ease) }), -1, true)); return () => cancelAnimation(t); }, [t]);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: 0.8 + t.value * 0.35 }], opacity: 0.7 + t.value * 0.3 }));
  const c = jump ? "#e8603c" : "#f5a04a";
  return <Animated.View pointerEvents="none" style={[{ position: "absolute", left: x - size / 2, top: y - size / 2, width: size, height: size, borderRadius: size, backgroundColor: c, borderWidth: size * 0.2, borderColor: "rgba(255,243,230,.95)" }, st]} />;
});

type Props = { g: Played; me: Person; busy: boolean; name: (id: string) => string; onMove: (move: string, at: number) => Promise<boolean>; onRematch: (side: "goats" | "tigers") => void };

export function PuliRoom({ g, me, busy, name, onMove, onRematch }: Props) {
  const v = g.puli!;
  const sound = useSounds();
  const mySide = me.id === v.goat ? 0 : me.id === v.tiger ? 1 : -1;
  const other = mySide === 0 ? v.tiger : v.goat;
  const themName = name(other);
  const person = (id: string) => g.people.find((p) => p.id === id);
  const [sending, setSending] = useState<string | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const [W, setW] = useState(0);
  const done = Boolean(v.end) || g.phase === "done";
  const myTurn = !done && !sending && v.turn === me.id;
  const board = sending ? applyMove(v.board, parseMove(sending)!) : v.board;
  const legal = myTurn ? v.legal : [];
  const placing = legal.some((m) => m.startsWith("p"));
  const movable = new Set(legal.filter((m) => !m.startsWith("p")).map((m) => Number(m.slice(1).split("-")[0])));
  const targets = placing
    ? legal.map((m) => ({ to: Number(m.slice(1)), move: m, jump: false }))
    : sel !== null ? legal.filter((m) => !m.startsWith("p") && Number(m.slice(1).split("-")[0]) === sel).map((m) => ({ to: Number(m.split("-")[1]), move: m, jump: m.startsWith("j") })) : [];

  const seen = useRef(v.turns);
  const ended = useRef(done);
  useEffect(() => {
    if (v.turns > seen.current && v.last && v.turn === me.id) {
      sound.play(v.last.kind === "place" ? "their" : "slide");
      if (v.last.kind === "jump") { setTimeout(() => sound.play("take"), 240); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {}); }
      else Haptics.selectionAsync().catch(() => {});
    }
    seen.current = v.turns;
    if (done && !ended.current) {
      setTimeout(() => sound.play(v.winner === me.id ? "win" : "lose"), 450);
      Haptics.notificationAsync(v.winner === me.id ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning).catch(() => {});
    }
    ended.current = done;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v.turns, done]);

  const send = async (move: string) => {
    setSending(move); setSel(null);
    sound.play(move.startsWith("p") ? "place" : "slide");
    if (move.startsWith("j")) { setTimeout(() => sound.play("take"), 220); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {}); }
    else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const ok = await onMove(move, v.turns);
    setSending(null);
    if (!ok) sound.play("nope");
  };
  const H = W * (BOX.h / BOX.w);
  const xy = (p: number) => ({ x: (POINTS[p].x / BOX.w) * W, y: (POINTS[p].y / BOX.h) * H });
  // A tap anywhere on the board goes to the nearest point, so the closer points near the peak are easy to hit.
  const tapAt = (lx: number, ly: number) => {
    if (!myTurn || busy || !W) return;
    let best = -1, d = Infinity;
    POINTS.forEach((_, i) => { const q = xy(i); const dd = Math.hypot(q.x - lx, q.y - ly); if (dd < d) { d = dd; best = i; } });
    if (best < 0 || d > W * 0.095) return;
    const t = targets.find((x) => x.to === best);
    if (t) return void send(t.move);
    if (!placing && movable.has(best)) { Haptics.selectionAsync().catch(() => {}); setSel(sel === best ? null : best); return; }
    sound.play("nope");
  };

  const goatsOn = board.filter((x) => x === 0).length;
  const won = done && v.winner === me.id;
  const reason = v.end === "caught" ? (mySide === 1 ? `You caught ${v.need} goats!` : `The tigers caught ${v.need} goats`)
    : v.end === "trapped" ? (mySide === 0 ? "You trapped every tiger!" : "Your tigers were trapped")
    : v.end === "stuck" ? (mySide === 1 ? "The goats had nowhere to go" : "Your goats had nowhere to go") : "";
  const status = done ? null
    : sending ? "Sending your move…"
    : myTurn ? (mySide === 0 ? (placing ? `Your turn: place a goat (${v.toPlace} left)` : sel !== null ? "Now tap where it goes" : "Your turn: tap a goat to move it") : sel !== null ? "Tap where to go, or a goat to jump" : "Your turn: tap a tiger")
    : `${themName} is thinking…`;
  const piece = W * 0.105;
  const last = v.last;

  const side = (s: number) => {
    const id = s === 0 ? v.goat : v.tiger;
    const p = person(id);
    const turn = !done && v.turn === id;
    const sub = s === 0 ? (v.toPlace > 0 ? `Goats · ${v.toPlace} to place` : `Goats · ${goatsOn} left`) : `Tigers · ${v.caught} of ${v.need} caught`;
    return (
      <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 18, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: turn ? "#fff" : "rgba(255,255,255,.5)", borderWidth: 2, borderColor: turn ? "#f08a3c" : "transparent" }}>
        <View>{p ? <Avatar p={p} size={34} /> : null}<View style={{ position: "absolute", right: -6, bottom: -6 }}><Piece who={s} size={21} /></View></View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <T numberOfLines={1} style={{ fontSize: 13.5, fontWeight: "600" }}>{id === me.id ? "You" : name(id)}</T>
          <T numberOfLines={1} style={{ fontSize: 11.5, color: C.soft }}>{sub}</T>
        </View>
      </View>
    );
  };

  return (
    <View style={{ flex: 1, paddingTop: 4 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        {side(0)}
        <T style={{ fontSize: 12, fontWeight: "900", letterSpacing: 1, color: C.faint }}>VS</T>
        {side(1)}
      </View>
      {g.stake && !done ? <View style={{ marginTop: 10, borderRadius: 14, backgroundColor: "#fff3d6", paddingHorizontal: 14, paddingVertical: 8 }}><T style={{ textAlign: "center", fontSize: 13.5, fontWeight: "500", color: "#7a5200" }}>🎁 Playing for: <T style={{ fontWeight: "700", color: "#7a5200" }}>{g.stake}</T></T></View> : null}

      {done ? (
        <View style={{ marginTop: 12 }}>
          <WinParty gameId={g.id} won={won} emoji={mySide === 1 ? "🐯" : "🐐"} colors={["#f59e42", "#d9457f"]} line={reason} stake={g.stake ? `${themName} owes you: ${g.stake}` : null} again={{ label: mySide === 0 ? "Rematch as the tigers 🐯" : "Rematch as the goats 🐐", onPress: () => onRematch(mySide === 0 ? "tigers" : "goats") }} busy={busy} />
          {won ? (
            <Animated.View entering={ZoomIn.springify().damping(12)}>
              <LinearGradient colors={["#f59e42", "#e2508a"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 24, paddingHorizontal: 20, paddingVertical: 20, alignItems: "center" }}>
                <T style={{ fontSize: 48, lineHeight: 56 }}>{mySide === 1 ? "🐯" : "🐐"}</T>
                <T style={{ marginTop: 4, fontSize: 26, fontWeight: "800", letterSpacing: -0.6, color: "#fff" }}>You won!</T>
                <T style={{ marginTop: 2, fontSize: 14, textAlign: "center", color: "rgba(255,255,255,.85)" }}>{reason}</T>
              </LinearGradient>
              <Confetti top={44} />
            </Animated.View>
          ) : v.end === "draw" ? (
            <Animated.View entering={ZoomIn.duration(300)} style={{ borderRadius: 24, backgroundColor: "#eef5f0", paddingHorizontal: 20, paddingVertical: 20, alignItems: "center" }}>
              <T style={{ fontSize: 44, lineHeight: 52 }}>🤝</T>
              <T style={{ marginTop: 4, fontSize: 24, fontWeight: "700" }}>It&apos;s a draw</T>
              <T style={{ marginTop: 2, fontSize: 14, color: C.soft }}>{v.drawAfter} turns without a catch</T>
            </Animated.View>
          ) : (
            <Animated.View entering={ZoomIn.duration(300)} style={{ borderRadius: 24, backgroundColor: "#eceef3", paddingHorizontal: 20, paddingVertical: 20, alignItems: "center" }}>
              <T style={{ fontSize: 44, lineHeight: 52 }}>😔</T>
              <T style={{ marginTop: 4, fontSize: 24, fontWeight: "700" }}>You lost this one</T>
              <T style={{ marginTop: 2, fontSize: 14, textAlign: "center", color: C.soft }}>{reason}</T>
            </Animated.View>
          )}
          {g.stake && v.winner ? <View style={{ marginTop: 10, borderRadius: 14, backgroundColor: "#fff3d6", paddingHorizontal: 14, paddingVertical: 10 }}><T style={{ textAlign: "center", fontSize: 14, color: "#7a5200" }}>🎁 {won ? `${themName} owes you` : `You owe ${themName}`}: <T style={{ fontWeight: "700", color: "#7a5200" }}>{g.stake}</T></T></View> : null}
        </View>
      ) : null}

      {/* The board, as wide as the screen, in the middle of the space left */}
      <View onLayout={(e) => setW(Math.min(520, Math.round(e.nativeEvent.layout.width)))} style={{ flex: 1, justifyContent: "center", alignItems: "center", paddingVertical: 12 }}>
        {W > 0 ? (
          <Pressable onPress={(e) => tapAt(e.nativeEvent.locationX, e.nativeEvent.locationY)} style={{ width: W, height: H, borderRadius: 22, backgroundColor: MINT.b, shadowColor: "#3f6b50", shadowOpacity: 0.16, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 5 }}>
            <Board w={W} h={H} />
            {last && last.from !== null && v.turn === me.id ? <View pointerEvents="none" style={{ position: "absolute", left: xy(last.from).x - W * 0.02, top: xy(last.from).y - W * 0.02, width: W * 0.04, height: W * 0.04, borderRadius: W, borderWidth: 2, borderColor: "rgba(240,138,60,.5)" }} /> : null}
            {targets.map((t) => <Target key={`t${t.to}`} x={xy(t.to).x} y={xy(t.to).y} size={W * 0.06} jump={t.jump} />)}
            {board.map((w, p) => w === -1 ? null : (
              <Animated.View key={`p${p}-${w}`} pointerEvents="none" entering={last && last.to === p && v.turns > 0 ? ZoomIn.springify().damping(11) : undefined} exiting={w === 0 && last?.over === p ? ZoomOut.duration(320) : FadeOut.duration(120)} style={{ position: "absolute", left: xy(p).x - piece / 2, top: xy(p).y - piece / 2, width: piece, height: piece, transform: [{ scale: sel === p ? 1.15 : 1 }] }}>
                {sel === p || (movable.has(p) && sel === null && !placing) ? <View style={{ position: "absolute", left: -piece * 0.08, top: -piece * 0.08, width: piece * 1.16, height: piece * 1.16, borderRadius: piece, borderWidth: sel === p ? 3 : 2.5, borderColor: sel === p ? "#f08a3c" : "rgba(240,138,60,.35)" }} /> : null}
                <Piece who={w} size={piece} />
              </Animated.View>
            ))}
          </Pressable>
        ) : null}
      </View>

      {status ? (
        <View style={{ borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: myTurn ? "#fff1e6" : C.sunk }}>
          <T style={{ textAlign: "center", fontSize: 14.5, fontWeight: "600", color: myTurn ? "#9a4a12" : C.soft }}>{status}</T>
        </View>
      ) : null}
      {!done && v.toPlace === 0 && v.quiet >= v.drawAfter - 20 ? <T style={{ marginTop: 8, textAlign: "center", fontSize: 12.5, color: C.faint }}>{v.drawAfter - v.quiet} turns left without a catch before it&apos;s a draw</T> : null}
      {done ? <>
        <Button title={mySide === 0 ? "Rematch as the tigers 🐯" : "Rematch as the goats 🐐"} onPress={() => onRematch(mySide === 0 ? "tigers" : "goats")} busy={busy} color="#ea7a2c" style={{ marginTop: 16 }} />
        <Pressable onPress={() => onRematch(mySide === 0 ? "goats" : "tigers")} disabled={busy} style={{ marginTop: 6, paddingVertical: 10, alignItems: "center", opacity: busy ? 0.5 : 1 }}><T style={{ fontSize: 14, fontWeight: "600", color: C.soft }}>{mySide === 0 ? "Or stay the goats" : "Or stay the tigers"}</T></Pressable>
      </> : null}
    </View>
  );
}
