/**
 * 9 Men's Morris (Daadi): a wooden board, ivory and ebony pieces that slide
 * from point to point, a golden glow on every mill, and little wooden sounds.
 * Rules live in lib/morrisRules (the server checks every move with the same
 * code). Mirrors the website's components/games/Morris.tsx.
 */
import { useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import Animated, { Easing, FadeIn, ZoomIn, ZoomOut, cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming, type SharedValue } from "react-native-reanimated";
import Svg, { Circle, Defs, Line, LinearGradient as SvgLinear, Path, RadialGradient, Rect, Stop } from "react-native-svg";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { createAudioPlayer, type AudioPlayer } from "expo-audio";
import type { Person } from "../../lib/api";
import type { Played } from "../../lib/gameKinds";
import { ADJ, DRAW_AFTER, MILLS, PIECES, POINTS, makesMill, movable, parseTurn, play, replay, slides, takeable, type MorrisState } from "../../lib/morrisRules";
import { pref } from "../../lib/prefs";
import { C } from "../../lib/theme";
import { Avatar, Button, Press, T } from "../ui";
import { Confetti } from "../Confetti";

const WOOD = "#a8672f";
const IVORY = ["#ffffff", "#f3ead4", "#c8b58e"] as const;
const EBONY = ["#77707f", "#2a2630", "#08070a"] as const;
const skin = (who: number) => (who === 0 ? IVORY : EBONY);

/** Little wooden sounds, with a mute switch the phone remembers. */
type Sound = "place" | "their" | "slide" | "mill" | "take" | "win" | "lose" | "nope";
const FILES: Record<Sound, number> = {
  place: require("../../../assets/sounds/morris-place.wav"),
  their: require("../../../assets/sounds/morris-their.wav"),
  slide: require("../../../assets/sounds/morris-slide.wav"),
  mill: require("../../../assets/sounds/morris-mill.wav"),
  take: require("../../../assets/sounds/morris-take.wav"),
  win: require("../../../assets/sounds/morris-win.wav"),
  lose: require("../../../assets/sounds/morris-lose.wav"),
  nope: require("../../../assets/sounds/morris-nope.wav"),
};
function useSounds() {
  const [on, setOn] = useState(() => pref.get("fc_sound") !== "off");
  const onRef = useRef(on);
  const players = useRef<Partial<Record<Sound, AudioPlayer>>>({});
  useEffect(() => { onRef.current = on; pref.set("fc_sound", on ? "on" : "off"); }, [on]);
  useEffect(() => {
    const ps = players.current;
    for (const k of Object.keys(FILES) as Sound[]) { try { ps[k] = createAudioPlayer(FILES[k]); ps[k]!.volume = k === "win" || k === "lose" ? 0.7 : 0.85; } catch { /* no audio */ } }
    return () => { for (const p of Object.values(ps)) { try { p?.remove(); } catch { /* gone */ } } };
  }, []);
  const play = (s: Sound) => {
    if (!onRef.current) return;
    const p = players.current[s];
    if (!p) return;
    try { p.seekTo(0).catch(() => {}); p.play(); } catch { /* no audio */ }
  };
  return { on, setOn, play };
}

/** A marble: a soft gradient ball with a shine and a little inner ring. */
function Marble({ who, size }: { who: number; size: number }) {
  return (
    <LinearGradient colors={skin(who)} start={{ x: 0.2, y: 0.1 }} end={{ x: 0.85, y: 1 }} style={{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center" }}>
      <View style={{ position: "absolute", top: size * 0.12, left: size * 0.2, width: size * 0.36, height: size * 0.22, borderRadius: size, backgroundColor: who === 0 ? "rgba(255,255,255,.95)" : "rgba(255,255,255,.22)", transform: [{ rotate: "-25deg" }] }} />
      <View style={{ width: size * 0.56, height: size * 0.56, borderRadius: size, borderWidth: 1.5, borderColor: who === 0 ? "rgba(150,120,80,.25)" : "rgba(255,255,255,.08)" }} />
    </LinearGradient>
  );
}

/** The 9 Men's Morris mark: a little wooden board with two pieces. */
export function MorrisMark({ size = 40 }: { size?: number }) {
  return (
    <LinearGradient colors={["#e0a868", WOOD]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: size, height: size, borderRadius: size * 0.32, overflow: "hidden", borderBottomWidth: size * 0.07, borderBottomColor: "rgba(0,0,0,.2)" }}>
      <Svg viewBox="0 0 40 40" width={size} height={size} style={{ position: "absolute" }}>
        <Rect x="7" y="7" width="26" height="26" rx="1" fill="none" stroke="#5b3517" strokeWidth="2.2" opacity={0.85} />
        <Rect x="14" y="14" width="12" height="12" rx="1" fill="none" stroke="#5b3517" strokeWidth="2.2" opacity={0.85} />
        <Path d="M20 7v7M20 26v7M7 20h7M26 20h7" stroke="#5b3517" strokeWidth="2.2" opacity={0.85} />
      </Svg>
      <View style={{ position: "absolute", left: size * 0.08, top: size * 0.08 }}><Marble who={0} size={size * 0.3} /></View>
      <View style={{ position: "absolute", right: size * 0.08, bottom: size * 0.01 }}><Marble who={1} size={size * 0.3} /></View>
    </LinearGradient>
  );
}

/** Its square in the Games grid. */
export function MorrisTile({ onPress }: { onPress: () => void }) {
  return (
    <Press onPress={onPress} haptic scale={0.96} style={{ flex: 1, aspectRatio: 1 }}>
      <LinearGradient colors={["#5a3418", "#b8773d"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, borderRadius: 22, padding: 12, justifyContent: "space-between", overflow: "hidden" }}>
        <MorrisMark size={34} />
        <View>
          <T numberOfLines={1} style={{ color: "#fff", fontSize: 14.5, fontWeight: "800" }}>9 Men&apos;s Morris</T>
          <T numberOfLines={1} style={{ color: "rgba(255,255,255,.75)", fontSize: 11.5 }}>1 vs 1 · Daadi</T>
        </View>
      </LinearGradient>
    </Press>
  );
}

/** The wooden board: engraved lines and sockets. */
function Wood({ size }: { size: number }) {
  const c = (v: number) => 50 + v * 100;
  const lines = MILLS.map((m) => [m[0], m[2]]);
  return (
    <Svg viewBox="0 0 700 700" width={size} height={size} style={{ position: "absolute" }}>
      <Defs>
        <SvgLinear id="mw" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#e9b878" /><Stop offset=".5" stopColor="#d29a5a" /><Stop offset="1" stopColor="#b57a3e" /></SvgLinear>
        <RadialGradient id="ms" cx=".5" cy=".42" r=".6"><Stop offset="0" stopColor="#3b2210" /><Stop offset="1" stopColor="#6e4522" /></RadialGradient>
      </Defs>
      <Rect width="700" height="700" rx="44" fill="url(#mw)" />
      {[90, 170, 260, 380, 470, 560, 640].map((y, i) => <Path key={y} d={`M0 ${y} C 180 ${y + (i % 2 ? 18 : -14)}, 420 ${y + (i % 2 ? -16 : 20)}, 700 ${y + 6}`} fill="none" stroke="#fff3dd" strokeOpacity={0.13} strokeWidth={3} />)}
      {lines.map(([a, b], i) => <Line key={`h${i}`} x1={c(POINTS[a][0])} y1={c(POINTS[a][1]) + 2} x2={c(POINTS[b][0])} y2={c(POINTS[b][1]) + 2} stroke="#f7dcae" strokeOpacity={0.55} strokeWidth={7} strokeLinecap="round" />)}
      {lines.map(([a, b], i) => <Line key={`l${i}`} x1={c(POINTS[a][0])} y1={c(POINTS[a][1])} x2={c(POINTS[b][0])} y2={c(POINTS[b][1])} stroke="#5e3716" strokeWidth={7} strokeLinecap="round" />)}
      {POINTS.map(([x, y], i) => <Circle key={i} cx={c(x)} cy={c(y)} r={15} fill="url(#ms)" stroke="#f7dcae" strokeOpacity={0.45} strokeWidth={2} />)}
    </Svg>
  );
}

/** One piece on the board: slides to its point, lifts when picked, wiggles when it can be taken. */
function Piece({ who, x, y, size, ring, lifted, wiggle, drop }: { who: number; x: number; y: number; size: number; ring: string | null; lifted: boolean; wiggle: boolean; drop: boolean }) {
  const px = useSharedValue(x), py = useSharedValue(y), lift = useSharedValue(1), rot = useSharedValue(0);
  useEffect(() => { px.value = withTiming(x, { duration: 320, easing: Easing.out(Easing.cubic) }); py.value = withTiming(y, { duration: 320, easing: Easing.out(Easing.cubic) }); }, [x, y, px, py]);
  useEffect(() => { lift.value = withTiming(lifted ? 1.14 : 1, { duration: 160 }); }, [lifted, lift]);
  useEffect(() => {
    if (wiggle) rot.value = withRepeat(withSequence(withTiming(-9, { duration: 200 }), withTiming(9, { duration: 400 }), withTiming(0, { duration: 200 })), -1);
    else { cancelAnimation(rot); rot.value = withTiming(0, { duration: 120 }); }
  }, [wiggle, rot]);
  const pos = useAnimatedStyle(() => ({ left: px.value - size / 2, top: py.value - size / 2 }));
  const look = useAnimatedStyle(() => ({ transform: [{ scale: lift.value }, { rotate: `${rot.value}deg` }] }));
  return (
    <Animated.View pointerEvents="none" entering={drop ? ZoomIn.springify().damping(11) : undefined} exiting={ZoomOut.duration(320)} style={[{ position: "absolute", width: size, height: size }, pos]}>
      <Animated.View style={[{ width: size, height: size, borderRadius: size / 2, shadowColor: "#2a1405", shadowOpacity: lifted ? 0.5 : 0.35, shadowRadius: lifted ? 7 : 3, shadowOffset: { width: 0, height: lifted ? 7 : 3 }, elevation: lifted ? 8 : 4 }, look]}>
        {ring ? <View style={{ position: "absolute", left: -4, top: -4, width: size + 8, height: size + 8, borderRadius: size, borderWidth: 3, borderColor: ring }} /> : null}
        <Marble who={who} size={size} />
      </Animated.View>
    </Animated.View>
  );
}

/** A glowing spot where you can go. */
function Target({ x, y, size, pulse }: { x: number; y: number; size: number; pulse: SharedValue<number> }) {
  const st = useAnimatedStyle(() => ({ transform: [{ scale: 0.8 + pulse.value * 0.35 }], opacity: 0.7 + pulse.value * 0.3 }));
  return <Animated.View pointerEvents="none" style={[{ position: "absolute", left: x - size / 2, top: y - size / 2, width: size, height: size, borderRadius: size, backgroundColor: "#ffd65a", borderWidth: size * 0.22, borderColor: "rgba(255,246,216,.9)" }, st]} />;
}

type Props = { g: Played; me: Person; busy: boolean; name: (id: string) => string; onMove: (move: string, at: number) => Promise<boolean>; onResign: () => void; onRematch: () => void };

export function MorrisRoom({ g, me, busy, name, onMove, onResign, onRematch }: Props) {
  const m = g.morris!;
  const sound = useSounds();
  const mine = g.players.indexOf(me.id), them = 1 - mine;
  const other = g.players[them] ?? g.createdBy;
  const person = (id: string) => g.people.find((p) => p.id === id);
  const base = replay(m.turns);
  // A move shows straight away while the server checks it.
  const [sending, setSending] = useState<string | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  // Made a mill: the piece is down, now pick one of theirs to take.
  const [pend, setPend] = useState<{ from: number | null; to: number } | null>(null);
  const [rules, setRules] = useState(false);
  const [sure, setSure] = useState(false);
  const [W, setW] = useState(0);
  const optimistic = sending ? play(base, parseTurn(sending)!, m.turns.length) : null;
  const s: MorrisState = optimistic && "s" in optimistic ? optimistic.s : base;
  const done = Boolean(m.end) || g.phase === "done";
  const myTurn = !done && !sending && m.turn === me.id && mine >= 0;
  const placing = s.hand[mine] > 0;

  const board = [...s.board], ids = [...s.ids];
  if (pend) { if (pend.from !== null) { board[pend.from] = -1; ids[pend.from] = -1; } board[pend.to] = mine; ids[pend.to] = pend.from !== null ? s.ids[pend.from] : m.turns.length; }
  const canTake = pend ? takeable(board, them) : [];
  const targets = myTurn && !pend ? (placing ? board.flatMap((v, i) => (v === -1 ? [i] : [])) : sel !== null ? slides(board, sel) : []) : [];
  const canMove = myTurn && !placing && !pend ? movable(s, mine) : [];

  const pulse = useSharedValue(0);
  const pulsing = targets.length > 0;
  useEffect(() => {
    if (pulsing) pulse.value = withRepeat(withTiming(1, { duration: 550, easing: Easing.inOut(Easing.ease) }), -1, true);
    else { cancelAnimation(pulse); pulse.value = 0; }
  }, [pulsing, pulse]);

  // Sounds and buzzes for the other player's moves and the ending (not on first open).
  const seen = useRef(m.turns.length);
  const ended = useRef(done);
  useEffect(() => {
    if (m.turns.length > seen.current) {
      const last = base.last;
      if (last && last.by !== mine) {
        sound.play(last.kind === "move" ? "slide" : "their");
        if (last.take !== null) { setTimeout(() => sound.play("take"), 260); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {}); }
        else Haptics.selectionAsync().catch(() => {});
      }
    }
    seen.current = m.turns.length;
    if (done && !ended.current) {
      setTimeout(() => sound.play(m.winner === me.id ? "win" : "lose"), 450);
      if (m.winner !== me.id) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    }
    ended.current = done;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m.turns.length, done]);

  const send = async (move: string) => {
    setSending(move); setSel(null); setPend(null);
    const ok = await onMove(move, m.turns.length);
    setSending(null);
    if (!ok) sound.play("nope");
  };
  const nope = () => { sound.play("nope"); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {}); };
  const tap = (p: number) => {
    if (!myTurn || busy) return;
    if (pend) {
      if (canTake.includes(p)) { sound.play("take"); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {}); void send(`${pend.from === null ? `p${pend.to}` : `m${pend.from}-${pend.to}`}x${p}`); }
      else if (p === pend.to) setPend(null);
      else nope();
      return;
    }
    if (placing) {
      if (board[p] !== -1) return nope();
      sound.play("place");
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      if (makesMill(s, mine, null, p)) { setPend({ from: null, to: p }); setTimeout(() => { sound.play("mill"); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); }, 120); return; }
      return void send(`p${p}`);
    }
    if (board[p] === mine) { if (canMove.includes(p)) { Haptics.selectionAsync().catch(() => {}); setSel(sel === p ? null : p); } else nope(); return; }
    if (sel !== null && board[p] === -1 && ADJ[sel].includes(p)) {
      sound.play("slide");
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      if (makesMill(s, mine, sel, p)) { setPend({ from: sel, to: p }); setSel(null); setTimeout(() => { sound.play("mill"); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); }, 200); return; }
      return void send(`m${sel}-${p}`);
    }
    nope();
  };

  const glow = pend ? MILLS.find((x) => x.includes(pend.to) && x.every((q) => board[q] === mine)) ?? null : s.last?.mill ?? null;
  const last = pend ? null : s.last;
  const onBoard = (who: number) => board.filter((v) => v === who).length;
  const won = done && m.winner === me.id;
  const themName = name(other);
  const reason = m.end === "resign" ? `${m.gaveUp === me.id ? "You" : themName} gave up` : m.end === "blocked" ? (won ? `${themName} has no moves left` : "You were boxed in: no moves left") : m.end === "pieces" ? (won ? `${themName} is down to 2 pieces` : "You're down to 2 pieces") : "";
  const status = done ? null
    : sending ? "Placing your move…"
    : pend ? `Mill! 🎉 Tap one of ${themName}'s glowing pieces to take it`
    : myTurn ? (placing ? `Your turn: place a piece (${s.hand[mine]} left)` : sel !== null ? "Now tap where it goes" : "Your turn: tap a piece to slide it")
    : `${themName} is thinking…`;

  const cell = W / 7, piece = cell * 0.77;
  const xy = (p: number) => ({ x: (POINTS[p][0] + 0.5) * cell, y: (POINTS[p][1] + 0.5) * cell });
  const newest = sending ? m.turns.length : m.turns.length - 1;
  const newestPlaced = sending ? parseTurn(sending)?.kind === "place" : s.last?.kind === "place";

  const side = (who: number) => {
    const id = g.players[who];
    const p = id ? person(id) : undefined;
    const turn = !done && m.turn === id;
    return (
      <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 18, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: turn ? "#fff" : "rgba(255,255,255,.5)", borderWidth: 2, borderColor: turn ? "#c98a4b" : "transparent" }}>
        <View>{p ? <Avatar p={p} size={34} /> : null}<View style={{ position: "absolute", right: -3, bottom: -3, borderRadius: 99, borderWidth: 2, borderColor: "#fff" }}><Marble who={who} size={14} /></View></View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <T numberOfLines={1} style={{ fontSize: 13.5, fontWeight: "600" }}>{id === me.id ? "You" : name(id)}</T>
          <View style={{ flexDirection: "row", gap: 2.5, marginTop: 3 }}>
            {Array.from({ length: PIECES }, (_, i) => {
              const inHand = i < s.hand[who], alive = i < s.hand[who] + onBoard(who);
              return inHand ? <Marble key={i} who={who} size={7} /> : <View key={i} style={{ width: 7, height: 7, borderRadius: 7, backgroundColor: alive ? "#c9a37a" : "transparent", borderWidth: alive ? 0 : 1, borderColor: "rgba(90,52,24,.25)" }} />;
            })}
          </View>
        </View>
      </View>
    );
  };

  return (
    <View style={{ paddingTop: 4 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        {side(0)}
        <T style={{ fontSize: 12, fontWeight: "900", letterSpacing: 1, color: WOOD }}>VS</T>
        {side(1)}
      </View>
      {g.stake && !done ? <View style={{ marginTop: 10, borderRadius: 14, backgroundColor: "#fff3d6", paddingHorizontal: 14, paddingVertical: 8 }}><T style={{ textAlign: "center", fontSize: 13.5, fontWeight: "500", color: "#7a5200" }}>🎁 Playing for: <T style={{ fontWeight: "700", color: "#7a5200" }}>{g.stake}</T></T></View> : null}

      {done ? (
        <View style={{ marginTop: 12 }}>
          {won ? (
            <Animated.View entering={ZoomIn.springify().damping(12)}>
              <LinearGradient colors={["#7a4a20", "#c2417a"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 24, paddingHorizontal: 20, paddingVertical: 20, alignItems: "center" }}>
                <T style={{ fontSize: 48, lineHeight: 56 }}>🏆</T>
                <T style={{ marginTop: 4, fontSize: 26, fontWeight: "800", letterSpacing: -0.6, color: "#fff" }}>You won!</T>
                <T style={{ marginTop: 2, fontSize: 14, textAlign: "center", color: "rgba(255,255,255,.85)" }}>{reason}</T>
              </LinearGradient>
              <Confetti top={44} />
            </Animated.View>
          ) : m.end === "draw" ? (
            <Animated.View entering={ZoomIn.duration(300)} style={{ borderRadius: 24, backgroundColor: "#f6ead8", paddingHorizontal: 20, paddingVertical: 20, alignItems: "center" }}>
              <T style={{ fontSize: 44, lineHeight: 52 }}>🤝</T>
              <T style={{ marginTop: 4, fontSize: 24, fontWeight: "700" }}>It&apos;s a draw</T>
              <T style={{ marginTop: 2, fontSize: 14, color: C.soft }}>{DRAW_AFTER} moves without a capture</T>
            </Animated.View>
          ) : (
            <Animated.View entering={ZoomIn.duration(300)} style={{ borderRadius: 24, backgroundColor: "#eceef3", paddingHorizontal: 20, paddingVertical: 20, alignItems: "center" }}>
              <T style={{ fontSize: 44, lineHeight: 52 }}>😔</T>
              <T style={{ marginTop: 4, fontSize: 24, fontWeight: "700" }}>You lost this one</T>
              <T style={{ marginTop: 2, fontSize: 14, textAlign: "center", color: C.soft }}>{reason}</T>
            </Animated.View>
          )}
          {g.stake && m.winner ? <View style={{ marginTop: 10, borderRadius: 14, backgroundColor: "#fff3d6", paddingHorizontal: 14, paddingVertical: 10 }}><T style={{ textAlign: "center", fontSize: 14, color: "#7a5200" }}>🎁 {won ? `${themName} owes you` : `You owe ${themName}`}: <T style={{ fontWeight: "700", color: "#7a5200" }}>{g.stake}</T></T></View> : null}
        </View>
      ) : null}

      {/* The board */}
      <View onLayout={(e) => setW(Math.min(460, e.nativeEvent.layout.width))} style={{ marginTop: 12, width: "100%", alignItems: "center" }}>
        <View style={{ width: W || "100%", aspectRatio: 1, borderRadius: 26, shadowColor: "#5a3418", shadowOpacity: 0.3, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 6 }}>
          {W > 0 ? (
            <>
              <Wood size={W} />
              {glow ? (
                <Animated.View entering={FadeIn.duration(350)} key={glow.join() + m.turns.length + (pend ? "p" : "")} pointerEvents="none" style={{ position: "absolute", width: W, height: W }}>
                  <Svg viewBox="0 0 700 700" width={W} height={W}>
                    <Line x1={50 + POINTS[glow[0]][0] * 100} y1={50 + POINTS[glow[0]][1] * 100} x2={50 + POINTS[glow[2]][0] * 100} y2={50 + POINTS[glow[2]][1] * 100} stroke="#ffd65a" strokeOpacity={0.45} strokeWidth={26} strokeLinecap="round" />
                    <Line x1={50 + POINTS[glow[0]][0] * 100} y1={50 + POINTS[glow[0]][1] * 100} x2={50 + POINTS[glow[2]][0] * 100} y2={50 + POINTS[glow[2]][1] * 100} stroke="#ffe9a3" strokeWidth={7} strokeLinecap="round" />
                  </Svg>
                </Animated.View>
              ) : null}
              {last?.from !== null && last?.from !== undefined ? <View pointerEvents="none" style={{ position: "absolute", left: xy(last.from).x - cell * 0.18, top: xy(last.from).y - cell * 0.18, width: cell * 0.36, height: cell * 0.36, borderRadius: cell, borderWidth: 2, borderColor: "rgba(255,243,221,.7)" }} /> : null}
              {targets.map((p) => <Target key={`t${p}`} x={xy(p).x} y={xy(p).y} size={cell * 0.42} pulse={pulse} />)}
              {board.map((v, p) => (v === -1 ? null : (
                <Piece
                  key={`id${ids[p]}`}
                  who={v}
                  x={xy(p).x}
                  y={xy(p).y}
                  size={piece}
                  lifted={sel === p}
                  wiggle={canTake.includes(p)}
                  drop={(ids[p] === newest && newestPlaced && !pend) || (pend !== null && pend.from === null && pend.to === p)}
                  ring={sel === p ? "#ffd65a" : canTake.includes(p) ? "#ff5d5d" : glow?.includes(p) ? "#ffd65a" : last?.to === p ? "rgba(255,243,221,.85)" : null}
                />
              )))}
              {POINTS.map((_, p) => (
                <Pressable key={`b${p}`} accessibilityLabel={`Point ${p + 1}`} onPress={() => tap(p)} disabled={!myTurn} style={{ position: "absolute", left: xy(p).x - cell * 0.5, top: xy(p).y - cell * 0.5, width: cell, height: cell, borderRadius: cell }} />
              ))}
            </>
          ) : null}
        </View>
      </View>

      {status ? (
        <View style={{ marginTop: 12, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: pend ? "#fff1c9" : myTurn ? "#f6ead8" : C.sunk }}>
          <T style={{ textAlign: "center", fontSize: 14.5, fontWeight: "600", color: pend ? "#7a5200" : myTurn ? "#6b3f17" : C.soft }}>{status}</T>
        </View>
      ) : null}
      {!done && pend ? <Press onPress={() => setPend(null)} style={{ marginTop: 6, alignItems: "center", paddingVertical: 4 }}><T style={{ fontSize: 13, fontWeight: "500", color: C.soft }}>Undo that move</T></Press> : null}
      {!done && s.hand[0] + s.hand[1] === 0 && s.quiet >= DRAW_AFTER - 20 ? <T style={{ marginTop: 8, textAlign: "center", fontSize: 12.5, color: C.faint }}>{DRAW_AFTER - s.quiet} moves left without a capture before it&apos;s a draw</T> : null}

      {done ? <Button title={won ? "Play again 🔁" : "Rematch: get your revenge 🔁"} onPress={onRematch} busy={busy} color="#7a4a20" style={{ marginTop: 16 }} /> : null}

      <View style={{ marginTop: 16, flexDirection: "row", justifyContent: "center", gap: 20 }}>
        <Press onPress={() => sound.setOn(!sound.on)}><T style={{ fontSize: 13, fontWeight: "500", color: C.soft }}>{sound.on ? "🔊 Sound on" : "🔇 Sound off"}</T></Press>
        <Press onPress={() => setRules(!rules)}><T style={{ fontSize: 13, fontWeight: "500", color: C.soft }}>📖 How to play</T></Press>
        {!done && mine >= 0 ? <Press onPress={() => { if (sure) { setSure(false); onResign(); } else { setSure(true); setTimeout(() => setSure(false), 4000); } }}><T style={{ fontSize: 13, fontWeight: "500", color: sure ? "#c0392b" : C.soft }}>{sure ? "Tap again to give up" : "🏳️ Give up"}</T></Press> : null}
      </View>
      {rules ? (
        <View style={{ marginTop: 12, borderRadius: 18, backgroundColor: "#fff", borderWidth: 1, borderColor: C.line, paddingHorizontal: 16, paddingVertical: 14, gap: 4 }}>
          <T style={{ fontSize: 13.5, lineHeight: 19, color: C.soft }}><T style={{ fontWeight: "700", color: C.ink }}>1. Place.</T> Take turns putting your 9 pieces on any empty point.</T>
          <T style={{ fontSize: 13.5, lineHeight: 19, color: C.soft }}><T style={{ fontWeight: "700", color: C.ink }}>2. Slide.</T> Then move one piece a turn along a line to the next empty point.</T>
          <T style={{ fontSize: 13.5, lineHeight: 19, color: C.soft }}><T style={{ fontWeight: "700", color: C.ink }}>Mill!</T> Three in a row on a line lets you take one of theirs. Pieces in a mill are safe, unless all of theirs are in mills.</T>
          <T style={{ fontSize: 13.5, lineHeight: 19, color: C.soft }}><T style={{ fontWeight: "700", color: C.ink }}>Win</T> when they&apos;re down to 2 pieces or can&apos;t move. {DRAW_AFTER} moves without a capture is a draw.</T>
          <T style={{ fontSize: 13.5, lineHeight: 19, color: C.soft }}>Tip: open a mill and close it again to take a piece every other turn.</T>
        </View>
      ) : null}
    </View>
  );
}
