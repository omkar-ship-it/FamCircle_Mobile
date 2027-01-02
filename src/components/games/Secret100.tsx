/**
 * Secret100: lock a number from 1 to 100, then take turns guessing the other's
 * with higher/lower hints. Kept plain on purpose: no looping animations (the
 * win confetti plays once), so the
 * room stays quick on any phone. Each game lives in its own file like this one.
 */
import { useEffect, useState } from "react";
import { TextInput, View } from "react-native";
import Animated, { Easing, ZoomIn, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from "react-native-reanimated";
import { LinearGradient } from "expo-linear-gradient";
import type { Person } from "../../lib/api";
import { secretRange, type Played } from "../../lib/gameKinds";
import { C } from "../../lib/theme";
import { Avatar, Button, Press, T } from "../ui";
import { Confetti } from "../Confetti";
import { WinParty } from "./WinParty";

const PURPLE = "#7b5cc4";
const DEEP = ["#8b5cf6", "#4c2a99"] as const;
const Label = ({ children, style }: { children: React.ReactNode; style?: object }) => <T style={[{ fontSize: 12, fontWeight: "600", letterSpacing: 0.9, color: C.faint }, style]}>{children}</T>;

/** The Secret100 mark: a purple square with a big question mark. */
export function SecretMark({ size = 40 }: { size?: number }) {
  return (
    <LinearGradient colors={DEEP} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: size, height: size, borderRadius: size * 0.32, alignItems: "center", justifyContent: "center", borderBottomWidth: size * 0.07, borderBottomColor: "rgba(0,0,0,.22)" }}>
      <T style={{ color: "#fff", fontSize: size * 0.6, lineHeight: size * 0.72, fontWeight: "900" }}>?</T>
    </LinearGradient>
  );
}

/** One floating number card: drifts up and down, gently tilting. */
function FloatNum({ n, bg, ink, tilt, phase, size, style }: { n: string; bg: string; ink: string; tilt: number; phase: number; size: number; style: object }) {
  const t = useSharedValue(0);
  useEffect(() => { t.set(withDelay(phase, withRepeat(withTiming(1, { duration: 1700, easing: Easing.inOut(Easing.quad) }), -1, true))); }, [t, phase]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateY: -t.value * size * 0.07 }, { rotate: `${tilt + t.value * (tilt > 0 ? -5 : 5)}deg` }] }));
  return (
    <Animated.View style={[{ position: "absolute", borderRadius: size * 0.11, backgroundColor: bg, paddingHorizontal: size * 0.08, paddingVertical: size * 0.01, shadowColor: "#14083c", shadowOpacity: 0.45, shadowRadius: 7, shadowOffset: { width: 0, height: 5 }, elevation: 6 }, style, st]}>
      <T allowFontScaling={false} style={{ fontSize: size * 0.3, lineHeight: size * 0.38, fontWeight: "900", letterSpacing: -1, color: ink }}>{n}</T>
    </Animated.View>
  );
}

/** Its picture in the Games grid: two secret numbers floating on a violet night, little question marks around. */
export function SecretArt({ size }: { size: number }) {
  return (
    <LinearGradient colors={["#a487ff", "#6a45e0", "#2c1a72"]} locations={[0, 0.45, 1]} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={{ width: size, height: size }}>
      {([[0.12, 0.6, 0.13, 0.25], [0.7, 0.12, 0.11, 0.3], [0.8, 0.7, 0.15, 0.2], [0.42, 0.4, 0.1, 0.18]] as const).map(([x, y, f, o], i) => (
        <T key={i} allowFontScaling={false} style={{ position: "absolute", left: x * size, top: y * size, fontSize: f * size, fontWeight: "900", color: "#fff", opacity: o }}>?</T>
      ))}
      <FloatNum n="27" bg="#fff" ink="#5b36c9" tilt={-9} phase={0} size={size} style={{ left: size * 0.09, top: size * 0.13 }} />
      <FloatNum n="84" bg="#ffd65a" ink="#4a2a99" tilt={8} phase={800} size={size} style={{ right: size * 0.08, bottom: size * 0.12 }} />
    </LinearGradient>
  );
}

const hintText = (h: string) => (h === "higher" ? "⬆️ Higher" : h === "lower" ? "⬇️ Lower" : "🎯 Cracked it");

export function SecretRoom({ g, me, busy, name, onMove, onRematch }: { g: Played; me: Person; busy: boolean; name: (id: string) => string; onMove: (b: { lock: number } | { guess: number }) => Promise<boolean>; onRematch: () => void }) {
  const s = g.secret!;
  const other = g.players.find((p) => p !== me.id) ?? g.createdBy;
  const person = (id: string) => g.people.find((p) => p.id === id);
  const them = name(other);
  const [val, setVal] = useState("");
  // The guess shows straight away while the server checks it.
  const [pending, setPending] = useState<number | null>(null);
  // Still waiting after a few seconds: the app is moving to a fresh connection; say so.
  const [slowFor, setSlowFor] = useState<number | null>(null);
  useEffect(() => {
    if (pending === null) return;
    const t = setTimeout(() => setSlowFor(pending), 5000);
    return () => clearTimeout(t);
  }, [pending]);
  const slow = pending !== null && slowFor === pending;
  const n = Number(val);
  const valid = val.trim() !== "" && Number.isInteger(n) && n >= 1 && n <= 100;
  const { lo, hi } = secretRange(me.id, s.guesses);
  const myTurn = s.turn === me.id;
  const done = Boolean(s.winner) || g.phase === "done";
  const tries = (id: string) => s.guesses.filter((x) => x.by === id).length;
  const myLast = [...s.guesses].reverse().find((x) => x.by === me.id);
  const won = Boolean(s.winner) && s.winner === me.id;
  const submit = async () => {
    if (!valid || busy || pending !== null) return;
    if (s.mySecret === null) { if (await onMove({ lock: n })) setVal(""); return; }
    setPending(n); setVal("");
    const ok = await onMove({ guess: n });
    setPending(null);
    if (!ok) setVal(String(n));
  };
  const face = (id: string, label: string) => {
    const p = person(id);
    const turn = s.turn === id;
    return (
      <View style={{ flex: 1, alignItems: "center", gap: 5 }}>
        <View style={{ width: 60, height: 60, borderRadius: 30, alignItems: "center", justifyContent: "center", backgroundColor: turn ? PURPLE : "transparent" }}>{p ? <Avatar p={p} size={54} /> : null}</View>
        <T style={{ fontSize: 14, fontWeight: "600" }}>{label}</T>
        <T style={{ fontSize: 12, color: C.soft }}>{g.phase === "setup" ? (s.locked.includes(id) ? "🔒 Locked in" : "Picking…") : s.winner === id ? "🏆 Winner" : turn ? "Guessing…" : `${tries(id)} ${tries(id) === 1 ? "guess" : "guesses"}`}</T>
      </View>
    );
  };
  const box = { borderRadius: 18, backgroundColor: "#fff", borderWidth: 1, borderColor: C.line } as const;
  const pad = (
    <View style={{ marginTop: 12, flexDirection: "row", gap: 8 }}>
      <TextInput value={val} onChangeText={(t) => setVal(t.replace(/\D/g, "").slice(0, 3))} keyboardType="number-pad" returnKeyType="done" onSubmitEditing={submit} placeholder={s.mySecret === null ? "1 – 100" : `${lo} – ${hi}`} placeholderTextColor={C.faint} accessibilityLabel="Number" style={{ flex: 1, minWidth: 0, height: 56, borderRadius: 16, backgroundColor: "#fff", borderWidth: 1.5, borderColor: C.line, textAlign: "center", fontSize: 26, fontWeight: "700", color: C.ink }} />
      {s.mySecret === null ? <Press accessibilityLabel="Random number" onPress={() => setVal(String(1 + Math.floor(Math.random() * 100)))} style={{ width: 56, height: 56, borderRadius: 16, backgroundColor: "#fff", borderWidth: 1, borderColor: C.line, alignItems: "center", justifyContent: "center" }}><T style={{ fontSize: 24 }}>🎲</T></Press> : null}
      <Button title={s.mySecret === null ? "Lock 🔒" : "Guess"} onPress={submit} busy={busy} disabled={!valid} color="#5b3f8f" style={{ minHeight: 56, minWidth: 96, paddingHorizontal: 20 }} />
    </View>
  );
  return (
    <View style={{ paddingTop: 4 }}>
      <LinearGradient colors={["#f3effb", "#ebe4f8"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 22, paddingVertical: 16, paddingHorizontal: 8, flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
        {face(me.id, "You")}
        <T style={{ marginTop: 18, fontSize: 15, fontWeight: "900", letterSpacing: 1, color: PURPLE }}>VS</T>
        {face(other, them)}
      </LinearGradient>
      {g.stake && !done ? <View style={{ marginTop: 10, borderRadius: 14, backgroundColor: "#fff3d6", paddingHorizontal: 14, paddingVertical: 10 }}><T style={{ textAlign: "center", fontSize: 14, fontWeight: "500", color: "#7a5200" }}>🎁 Playing for: <T style={{ fontWeight: "700", color: "#7a5200" }}>{g.stake}</T></T></View> : null}

      {done ? (
        <View style={{ marginTop: 16, alignItems: "center" }}>
          <WinParty gameId={g.id} won={won} colors={["#8a63e0", "#5b3f8f"]} line={`You cracked ${them}'s number in ${tries(me.id)} ${tries(me.id) === 1 ? "guess" : "guesses"}`} stake={g.stake ? `${them} owes you: ${g.stake}` : null} again={{ label: "Play again 🔁", onPress: onRematch }} busy={busy} />
          {won ? (
            <Animated.View entering={ZoomIn.springify().damping(12)} style={{ alignSelf: "stretch" }}>
              <LinearGradient colors={["#6a45c4", "#c2417a"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 24, paddingHorizontal: 20, paddingVertical: 24, alignItems: "center" }}>
                <T style={{ fontSize: 56, lineHeight: 64 }}>🏆</T>
                <T style={{ marginTop: 6, fontSize: 28, fontWeight: "800", letterSpacing: -0.6, color: "#fff" }}>You won!</T>
                <T style={{ marginTop: 4, fontSize: 14.5, textAlign: "center", color: "rgba(255,255,255,.85)" }}>You cracked {them}&apos;s number in {tries(me.id)} {tries(me.id) === 1 ? "guess" : "guesses"}</T>
                <T style={{ marginTop: 10, fontSize: 24, letterSpacing: 6 }}>🎉✨🎊</T>
              </LinearGradient>
              <Confetti top={56} />
            </Animated.View>
          ) : s.winner ? (
            <Animated.View entering={ZoomIn.duration(300)} style={{ alignSelf: "stretch", borderRadius: 24, backgroundColor: "#eceef3", paddingHorizontal: 20, paddingVertical: 24, alignItems: "center" }}>
              <T style={{ fontSize: 56, lineHeight: 64 }}>😔</T>
              <T style={{ marginTop: 6, fontSize: 26, fontWeight: "700", letterSpacing: -0.5 }}>You lost this one</T>
              <T style={{ marginTop: 4, fontSize: 14.5, textAlign: "center", color: C.soft }}>{them} cracked your number in {tries(other)} {tries(other) === 1 ? "guess" : "guesses"}</T>
              {lo < hi ? <T style={{ marginTop: 4, fontSize: 13.5, color: C.faint }}>You had theirs down to {lo}–{hi}</T> : null}
            </Animated.View>
          ) : (
            <T style={{ fontSize: 20, fontWeight: "600" }}>Game over</T>
          )}
          {g.stake && s.winner ? <View style={{ marginTop: 12, alignSelf: "stretch", borderRadius: 14, backgroundColor: "#fff3d6", paddingHorizontal: 14, paddingVertical: 10 }}><T style={{ textAlign: "center", fontSize: 14.5, color: "#7a5200" }}>🎁 {won ? `${them} owes you` : `You owe ${them}`}: <T style={{ fontWeight: "700", color: "#7a5200" }}>{g.stake}</T></T></View> : null}
          <View style={{ marginTop: 16, flexDirection: "row", gap: 8, alignSelf: "stretch" }}>
            {[me.id, other].map((id) => (
              <View key={id} style={[box, { flex: 1, alignItems: "center", paddingVertical: 12 }]}>
                <T style={{ fontSize: 12, color: C.soft }}>{id === me.id ? "Your number" : `${them}'s number`}</T>
                <T style={{ fontSize: 28, fontWeight: "700", letterSpacing: -0.5 }}>{s.secrets?.find((x) => x.userId === id)?.n ?? "?"}</T>
              </View>
            ))}
          </View>
          <Button title={won ? "Play again 🔁" : "Rematch: get your revenge 🔁"} onPress={onRematch} busy={busy} color="#5b3f8f" style={{ marginTop: 16, alignSelf: "stretch" }} />
        </View>
      ) : s.mySecret === null ? (
        <View style={{ marginTop: 20 }}>
          <T style={{ fontSize: 17, fontWeight: "600" }}>Pick your secret number</T>
          <T style={{ fontSize: 13.5, color: C.soft }}>1 to 100. {them} will try to guess it, so make it a tricky one.</T>
          {pad}
        </View>
      ) : g.phase === "setup" ? (
        <View style={[box, { marginTop: 20, alignItems: "center", paddingHorizontal: 16, paddingVertical: 16 }]}>
          <T style={{ fontSize: 13, color: C.soft }}>Your secret number</T>
          <T style={{ fontSize: 34, fontWeight: "700", letterSpacing: -0.6 }}>🔒 {s.mySecret}</T>
          <T style={{ marginTop: 4, fontSize: 13.5, color: C.soft, textAlign: "center" }}>Waiting for {them} to lock theirs…</T>
        </View>
      ) : (
        <View style={{ marginTop: 16 }}>
          <View style={[box, { paddingHorizontal: 16, paddingVertical: 14 }]}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
              <T numberOfLines={1} style={{ flexShrink: 1, fontSize: 13, color: C.soft }}>{them}&apos;s number is between</T>
              <T style={{ fontSize: 12, color: C.faint }}>yours: {s.mySecret}</T>
            </View>
            <T style={{ fontSize: 24, fontWeight: "700", letterSpacing: -0.5 }}>{lo} <T style={{ fontSize: 16, fontWeight: "500", color: C.faint }}>and</T> {hi}</T>
            <View style={{ marginTop: 8, height: 10, borderRadius: 5, backgroundColor: C.sunk, overflow: "hidden" }}>
              <View style={{ position: "absolute", top: 0, bottom: 0, left: `${lo - 1}%`, width: `${Math.max(1, hi - lo + 1)}%`, borderRadius: 5, backgroundColor: PURPLE }} />
            </View>
            <View style={{ marginTop: 4, flexDirection: "row", justifyContent: "space-between" }}><T style={{ fontSize: 11, color: C.faint }}>1</T><T style={{ fontSize: 11, color: C.faint }}>100</T></View>
          </View>
          {myLast ? <T style={{ marginTop: 12, textAlign: "center", fontSize: 14.5, fontWeight: "600" }}>Your last guess {myLast.n}: <T style={{ color: PURPLE, fontWeight: "600" }}>{hintText(myLast.hint)}</T></T> : null}
          {pending !== null ? (
            <View style={{ marginTop: 16, borderRadius: 16, backgroundColor: "#f3effb", paddingHorizontal: 16, paddingVertical: 12 }}><T style={{ textAlign: "center", fontSize: 14.5, fontWeight: "600", color: "#5b3f8f" }}>{slow ? `Reconnecting… still sending ${pending}` : `Checking ${pending}…`}</T></View>
          ) : myTurn ? (
            <View style={{ marginTop: 12 }}><T style={{ fontSize: 15, fontWeight: "600" }}>Your turn: guess {them}&apos;s number</T>{pad}</View>
          ) : (
            <View style={{ marginTop: 16, borderRadius: 16, backgroundColor: C.sunk, paddingHorizontal: 16, paddingVertical: 12 }}><T style={{ textAlign: "center", fontSize: 14, color: C.soft }}>{them} is guessing your number…</T></View>
          )}
        </View>
      )}

      {s.guesses.length > 0 || pending !== null ? (
        <>
          <Label style={{ marginTop: 24, marginBottom: 8 }}>GUESSES</Label>
          <View style={{ gap: 6 }}>
            {pending !== null ? (
              <View style={[box, { borderRadius: 14, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 8, opacity: 0.7 }]}>
                {person(me.id) ? <Avatar p={person(me.id)!} size={26} /> : null}
                <T style={{ flex: 1, fontSize: 13.5, color: C.soft }}>You guessed</T>
                <T style={{ width: 40, textAlign: "right", fontSize: 17, fontWeight: "700" }}>{pending}</T>
                <T style={{ width: 104, textAlign: "right", fontSize: 13, fontWeight: "600", color: C.faint }}>checking…</T>
              </View>
            ) : null}
            {[...s.guesses].reverse().map((x, i) => (
              <View key={s.guesses.length - i} style={[box, { borderRadius: 14, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 8 }]}>
                {person(x.by) ? <Avatar p={person(x.by)!} size={26} /> : null}
                <T style={{ flex: 1, fontSize: 13.5, color: C.soft }}>{x.by === me.id ? "You" : them} guessed</T>
                <T style={{ width: 40, textAlign: "right", fontSize: 17, fontWeight: "700" }}>{x.n}</T>
                <T style={{ width: 104, textAlign: "right", fontSize: 13, fontWeight: "600", color: x.hint === "right" ? C.brand : PURPLE }}>{hintText(x.hint)}</T>
              </View>
            ))}
          </View>
        </>
      ) : null}
    </View>
  );
}
