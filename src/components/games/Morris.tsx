/**
 * 9 Men's Morris (Daadi): a wooden board, ivory and ebony pieces that slide
 * from point to point, a golden glow on every mill, and little wooden sounds.
 * Rules live in lib/morrisRules (the server checks every move with the same
 * code). Mirrors the website's components/games/Morris.tsx.
 */
import { memo, useEffect, useRef, useState } from "react";
import { Image, Pressable, View } from "react-native";
import Animated, { Easing, FadeIn, ZoomIn, ZoomOut, cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming, type SharedValue } from "react-native-reanimated";
import Svg, { Circle, Defs, Line, Path, RadialGradient, Rect, Stop } from "react-native-svg";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { createAudioPlayer, type AudioPlayer } from "expo-audio";
import type { Person } from "../../lib/api";
import type { Played } from "../../lib/gameKinds";
import { ADJ, DRAW_AFTER, MILLS, POINTS, makesMill, movable, parseTurn, play, replay, slides, takeable, type MorrisState } from "../../lib/morrisRules";
import { pref } from "../../lib/prefs";
import { C } from "../../lib/theme";
import { Avatar, Button, Press, T } from "../ui";
import { Confetti } from "../Confetti";

/** Pearl and ruby coins, drawn once as pictures: light to show, same on every phone. */
const COIN = [require("../../../assets/morris/pearl.png"), require("../../../assets/morris/ruby.png")];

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
  // Loaded just after the game opens, not while it opens, so the sheet slides up smoothly.
  useEffect(() => {
    const ps = players.current;
    const t = setTimeout(() => { for (const k of Object.keys(FILES) as Sound[]) { try { ps[k] ??= createAudioPlayer(FILES[k]); ps[k]!.volume = k === "win" || k === "lose" ? 0.7 : 0.85; } catch { /* no audio */ } } }, 700);
    return () => { clearTimeout(t); for (const p of Object.values(ps)) { try { p?.remove(); } catch { /* gone */ } } };
  }, []);
  const play = (s: Sound) => {
    if (!onRef.current) return;
    const p = players.current[s];
    if (!p) return;
    try { p.seekTo(0).catch(() => {}); p.play(); } catch { /* no audio */ }
  };
  return { on, setOn, play };
}

function Coin({ who, size }: { who: number; size: number }) {
  return <Image source={COIN[who]} style={{ width: size, height: size }} fadeDuration={0} />;
}

/** The 9 Men's Morris mark: a little wooden board with two pieces. */
export function MorrisMark({ size = 40 }: { size?: number }) {
  return (
    <LinearGradient colors={["#1f7a62", "#0b3f33"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: size, height: size, borderRadius: size * 0.32, overflow: "hidden", borderBottomWidth: size * 0.07, borderBottomColor: "rgba(0,0,0,.2)" }}>
      <Svg viewBox="0 0 40 40" width={size} height={size} style={{ position: "absolute" }}>
        <Rect x="7" y="7" width="26" height="26" rx="1" fill="none" stroke="#e2bb6e" strokeWidth="2.2" opacity={0.9} />
        <Rect x="14" y="14" width="12" height="12" rx="1" fill="none" stroke="#e2bb6e" strokeWidth="2.2" opacity={0.9} />
        <Path d="M20 7v7M20 26v7M7 20h7M26 20h7" stroke="#e2bb6e" strokeWidth="2.2" opacity={0.9} />
      </Svg>
      <View style={{ position: "absolute", left: size * 0.04, top: size * 0.04 }}><Coin who={0} size={size * 0.38} /></View>
      <View style={{ position: "absolute", right: size * 0.04, bottom: size * 0.0 }}><Coin who={1} size={size * 0.38} /></View>
    </LinearGradient>
  );
}

/** Its picture in the Games grid: the board itself in gold on emerald, a pearl and a ruby in play (one hops now and then). */
export function MorrisArt({ size }: { size: number }) {
  const P = (v: number) => 14 + v * 12;
  const hop = useSharedValue(0);
  useEffect(() => { hop.set(withRepeat(withSequence(withDelay(2400, withTiming(1, { duration: 220, easing: Easing.out(Easing.quad) })), withTiming(0, { duration: 260, easing: Easing.in(Easing.quad) }), withTiming(0, { duration: 600 })), -1)); }, [hop]);
  const hopSt = useAnimatedStyle(() => ({ transform: [{ translateY: -hop.value * size * 0.08 }] }));
  const coin = size * 0.19;
  const at = (x: number, y: number) => ({ position: "absolute" as const, left: (P(x) / 100) * size - coin / 2, top: (P(y) / 100) * size - coin / 2 });
  return (
    <LinearGradient colors={["#2a8f72", "#146050", "#0a3a30"]} locations={[0, 0.55, 1]} start={{ x: 0.3, y: 0.1 }} end={{ x: 0.8, y: 1 }} style={{ width: size, height: size }}>
      <Svg viewBox="0 0 100 100" width={size} height={size} style={{ position: "absolute" }}>
        {[0, 1, 2].map((r) => <Rect key={r} x={P(r)} y={P(r)} width={P(6 - r) - P(r)} height={P(6 - r) - P(r)} rx={0.8} fill="none" stroke="#e2bb6e" strokeWidth={1.6} />)}
        <Path d={`M50 ${P(0)}V${P(2)}M50 ${P(4)}V${P(6)}M${P(0)} 50H${P(2)}M${P(4)} 50H${P(6)}`} stroke="#e2bb6e" strokeWidth={1.6} strokeLinecap="round" />
        {[0, 1, 2].flatMap((r) => [[r, r], [3, r], [6 - r, r], [6 - r, 3], [6 - r, 6 - r], [3, 6 - r], [r, 6 - r], [r, 3]]).map(([x, y], i) => <Circle key={i} cx={P(x)} cy={P(y)} r={2.4} fill="#e2bb6e" />)}
      </Svg>
      <View style={at(0, 0)}><Coin who={0} size={coin} /></View>
      <View style={at(3, 1)}><Coin who={1} size={coin} /></View>
      <View style={at(6, 3)}><Coin who={0} size={coin} /></View>
      <Animated.View style={[at(3, 4), hopSt]}><Coin who={1} size={coin} /></Animated.View>
    </LinearGradient>
  );
}

/** Board colours: emerald is the default; the 🎨 button cycles them (remembered on this phone). */
const THEMES = [
  { id: "emerald", name: "Emerald", a: "#1f7a62", b: "#0b3f33", line: "#d9ae5c" },
  { id: "navy", name: "Midnight", a: "#2b3f78", b: "#121b3d", line: "#d9ae5c" },
  { id: "plum", name: "Plum", a: "#5b2f63", b: "#2a1230", line: "#d9ae5c" },
  { id: "sand", name: "Sand", a: "#efd9b0", b: "#d2b07a", line: "#8a5a26" },
] as const;
type Theme = (typeof THEMES)[number];

/** The board: a soft-lit felt, gold inlay lines and recessed holes. Drawn once per size and colour, never on a refresh. */
const Board = memo(function Board({ size, t }: { size: number; t: Theme }) {
  const c = (v: number) => 50 + v * 100;
  const lines = MILLS.map((m) => [m[0], m[2]]);
  return (
    <Svg viewBox="0 0 700 700" width={size} height={size} style={{ position: "absolute" }}>
      <Defs>
        <RadialGradient id="mf" cx=".5" cy=".45" r=".75"><Stop offset="0" stopColor={t.a} /><Stop offset="1" stopColor={t.b} /></RadialGradient>
        <RadialGradient id="mh" cx=".5" cy=".38" r=".62"><Stop offset="0" stopColor="#000" stopOpacity={0.78} /><Stop offset="1" stopColor="#000" stopOpacity={0.28} /></RadialGradient>
      </Defs>
      <Rect width="700" height="700" rx="28" fill="url(#mf)" />
      <Rect x="12" y="12" width="676" height="676" rx="20" fill="none" stroke={t.line} strokeOpacity={0.35} strokeWidth={2} />
      {lines.map(([a, b], i) => <Line key={`s${i}`} x1={c(POINTS[a][0])} y1={c(POINTS[a][1]) + 2.5} x2={c(POINTS[b][0])} y2={c(POINTS[b][1]) + 2.5} stroke="#000" strokeOpacity={0.3} strokeWidth={7} strokeLinecap="round" />)}
      {lines.map(([a, b], i) => <Line key={`l${i}`} x1={c(POINTS[a][0])} y1={c(POINTS[a][1])} x2={c(POINTS[b][0])} y2={c(POINTS[b][1])} stroke={t.line} strokeWidth={5.5} strokeLinecap="round" />)}
      {POINTS.map(([x, y], i) => <Circle key={`r${i}`} cx={c(x)} cy={c(y)} r={21} fill={t.line} />)}
      {POINTS.map(([x, y], i) => <Circle key={`h${i}`} cx={c(x)} cy={c(y)} r={16.5} fill="url(#mh)" />)}
      {POINTS.map(([x, y], i) => <Path key={`g${i}`} d={`M${c(x) - 12} ${c(y) + 9} A 15 15 0 0 0 ${c(x) + 12} ${c(y) + 9}`} fill="none" stroke="#fff" strokeOpacity={0.18} strokeWidth={2} />)}
    </Svg>
  );
});

/** One piece on the board: slides to its point, lifts when picked, wiggles when it can be taken. */
const Piece = memo(function Piece({ who, x, y, size, ring, glow, lifted, wiggle, drop }: { who: number; x: number; y: number; size: number; ring: string | null; glow: boolean; lifted: boolean; wiggle: boolean; drop: boolean }) {
  const px = useSharedValue(x), py = useSharedValue(y), lift = useSharedValue(1), rot = useSharedValue(0);
  useEffect(() => { px.value = withTiming(x, { duration: 320, easing: Easing.out(Easing.cubic) }); py.value = withTiming(y, { duration: 320, easing: Easing.out(Easing.cubic) }); }, [x, y, px, py]);
  useEffect(() => { lift.value = withTiming(lifted ? 1.15 : 1, { duration: 160 }); }, [lifted, lift]);
  useEffect(() => {
    if (wiggle) rot.value = withRepeat(withSequence(withTiming(-9, { duration: 200 }), withTiming(9, { duration: 400 }), withTiming(0, { duration: 200 })), -1);
    else { cancelAnimation(rot); rot.value = withTiming(0, { duration: 120 }); }
  }, [wiggle, rot]);
  const pos = useAnimatedStyle(() => ({ left: px.value - size / 2, top: py.value - size / 2 }));
  const look = useAnimatedStyle(() => ({ transform: [{ scale: lift.value }, { rotate: `${rot.value}deg` }] }));
  const r = size * 0.08;
  return (
    <Animated.View pointerEvents="none" entering={drop ? ZoomIn.springify().damping(11) : undefined} exiting={ZoomOut.duration(320)} style={[{ position: "absolute", width: size, height: size }, pos]}>
      <Animated.View style={[{ width: size, height: size }, look]}>
        {glow ? <View style={{ position: "absolute", left: -r * 1.6, top: -r * 1.6, width: size + r * 3.2, height: size + r * 3.2, borderRadius: size, backgroundColor: "rgba(255,214,90,.32)" }} /> : null}
        {ring ? <View style={{ position: "absolute", left: -r, top: -r, width: size + r * 2, height: size + r * 2, borderRadius: size, borderWidth: lifted ? 3.5 : 3, borderColor: ring }} /> : null}
        <Coin who={who} size={size} />
      </Animated.View>
    </Animated.View>
  );
});

/** A glowing spot where you can go. */
function Target({ x, y, size, pulse }: { x: number; y: number; size: number; pulse: SharedValue<number> }) {
  const st = useAnimatedStyle(() => ({ transform: [{ scale: 0.8 + pulse.value * 0.35 }], opacity: 0.7 + pulse.value * 0.3 }));
  return <Animated.View pointerEvents="none" style={[{ position: "absolute", left: x - size / 2, top: y - size / 2, width: size, height: size, borderRadius: size, backgroundColor: "#ffd65a", borderWidth: size * 0.2, borderColor: "rgba(255,246,216,.95)", shadowColor: "#ffd65a", shadowOpacity: 0.9, shadowRadius: 8, shadowOffset: { width: 0, height: 0 } }, st]} />;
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
  const [themeId, setThemeId] = useState(() => pref.get("fc_board") ?? "emerald");
  const theme = THEMES.find((x) => x.id === themeId) ?? THEMES[0];
  const nextTheme = () => { const t = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length]; setThemeId(t.id); pref.set("fc_board", t.id); Haptics.selectionAsync().catch(() => {}); };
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
  // Gold spots only where a picked piece can slide (while placing, every empty hole is fair game).
  const targets = myTurn && !pend && !placing && sel !== null ? slides(board, sel) : [];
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

  const cell = W / 7, piece = cell * 0.875;
  const xy = (p: number) => ({ x: (POINTS[p][0] + 0.5) * cell, y: (POINTS[p][1] + 0.5) * cell });
  const newest = sending ? m.turns.length : m.turns.length - 1;
  const newestPlaced = sending ? parseTurn(sending)?.kind === "place" : s.last?.kind === "place";

  const side = (who: number) => {
    const id = g.players[who];
    const p = id ? person(id) : undefined;
    const turn = !done && m.turn === id;
    return (
      <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 18, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: turn ? "#fff" : "rgba(255,255,255,.5)", borderWidth: 2, borderColor: turn ? "#c98a4b" : "transparent" }}>
        <View>{p ? <Avatar p={p} size={34} /> : null}<View style={{ position: "absolute", right: -5, bottom: -5 }}><Coin who={who} size={19} /></View></View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <T numberOfLines={1} style={{ fontSize: 13.5, fontWeight: "600" }}>{id === me.id ? "You" : name(id)}</T>
          <T numberOfLines={1} style={{ fontSize: 11.5, color: C.soft }}>{s.hand[who] > 0 ? `${s.hand[who]} to place` : `${onBoard(who)} on board`}{s.taken[who] ? ` · lost ${s.taken[who]}` : ""}</T>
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
          {won ? (
            <Animated.View entering={ZoomIn.springify().damping(12)}>
              <LinearGradient colors={[theme.b, "#c2417a"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 24, paddingHorizontal: 20, paddingVertical: 20, alignItems: "center" }}>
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

      {/* The board: as wide as the screen, in the middle of the space left */}
      <View onLayout={(e) => setW(Math.min(560, Math.round(e.nativeEvent.layout.width)))} style={{ flex: 1, justifyContent: "center", paddingVertical: 12, marginHorizontal: -14, alignItems: "center" }}>
        <View style={{ width: W || "100%", aspectRatio: 1, borderRadius: 22, backgroundColor: theme.b, shadowColor: "#000", shadowOpacity: 0.35, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 6 }}>
          {W > 0 ? (
            <>
              <Board size={W} t={theme} />
              {glow ? (
                <Animated.View entering={FadeIn.duration(350)} key={glow.join() + m.turns.length + (pend ? "p" : "")} pointerEvents="none" style={{ position: "absolute", width: W, height: W }}>
                  <Svg viewBox="0 0 700 700" width={W} height={W}>
                    <Line x1={50 + POINTS[glow[0]][0] * 100} y1={50 + POINTS[glow[0]][1] * 100} x2={50 + POINTS[glow[2]][0] * 100} y2={50 + POINTS[glow[2]][1] * 100} stroke="#ffd65a" strokeOpacity={0.45} strokeWidth={26} strokeLinecap="round" />
                    <Line x1={50 + POINTS[glow[0]][0] * 100} y1={50 + POINTS[glow[0]][1] * 100} x2={50 + POINTS[glow[2]][0] * 100} y2={50 + POINTS[glow[2]][1] * 100} stroke="#ffe9a3" strokeWidth={7} strokeLinecap="round" />
                  </Svg>
                </Animated.View>
              ) : null}
              {last && last.by !== mine && last.from !== null ? <View pointerEvents="none" style={{ position: "absolute", left: xy(last.from).x - cell * 0.22, top: xy(last.from).y - cell * 0.22, width: cell * 0.44, height: cell * 0.44, borderRadius: cell, borderWidth: 2, borderColor: "rgba(246,220,156,.7)" }} /> : null}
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
                  ring={sel === p ? "#ffe08a" : canTake.includes(p) ? "#ffffff" : glow?.includes(p) ? "rgba(255,214,90,.55)" : last && last.by !== mine && last.to === p ? "rgba(246,220,156,.8)" : null}
                  glow={Boolean(glow?.includes(p)) && sel !== p}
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
        <View style={{ borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: pend ? "#fff1c9" : myTurn ? "#f6ead8" : C.sunk }}>
          <T style={{ textAlign: "center", fontSize: 14.5, fontWeight: "600", color: pend ? "#7a5200" : myTurn ? "#6b3f17" : C.soft }}>{status}</T>
        </View>
      ) : null}
      {!done && pend ? <Press onPress={() => setPend(null)} style={{ marginTop: 6, alignItems: "center", paddingVertical: 4 }}><T style={{ fontSize: 13, fontWeight: "500", color: C.soft }}>Undo that move</T></Press> : null}
      {!done && s.hand[0] + s.hand[1] === 0 && s.quiet >= DRAW_AFTER - 20 ? <T style={{ marginTop: 8, textAlign: "center", fontSize: 12.5, color: C.faint }}>{DRAW_AFTER - s.quiet} moves left without a capture before it&apos;s a draw</T> : null}

      {done ? <Button title={won ? "Play again 🔁" : "Rematch: get your revenge 🔁"} onPress={onRematch} busy={busy} color={theme.b} style={{ marginTop: 16 }} /> : null}

      <View style={{ marginTop: 16, flexDirection: "row", justifyContent: "center", gap: 18 }}>
        <Press onPress={() => sound.setOn(!sound.on)}><T style={{ fontSize: 13, fontWeight: "500", color: C.soft }}>{sound.on ? "🔊 Sound on" : "🔇 Sound off"}</T></Press>
        <Press onPress={nextTheme} accessibilityLabel={`Board colour: ${theme.name}`}><T style={{ fontSize: 13, fontWeight: "500", color: C.soft }}>🎨 {theme.name}</T></Press>
        <Press onPress={() => setRules(!rules)}><T style={{ fontSize: 13, fontWeight: "500", color: C.soft }}>📖 Rules</T></Press>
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
