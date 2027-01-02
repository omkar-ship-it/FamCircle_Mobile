/**
 * Secret Word: lock a five-letter word, then take turns guessing the other's.
 * Every guess gets a colour per letter: green right place, yellow in the word
 * somewhere else, grey not in it. You see the other person's colours, never
 * their letters, until it's over. Mirrors the website's components/games/SecretWord.tsx.
 */
import { useEffect, useRef, useState } from "react";
import { Platform, TextInput, View } from "react-native";
import Animated, { Easing, FlipInXDown, ZoomIn, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import type { Person } from "../../lib/api";
import { letterStates, type Played } from "../../lib/gameKinds";
import { wordIdeas } from "../../lib/wordIdeas";
import { C } from "../../lib/theme";
import { Avatar, Button, Press, T } from "../ui";
import { Confetti } from "../Confetti";
import { WinParty } from "./WinParty";

const GREEN = "#3f9a5e", DEEP = "#2f8653", YELLOW = "#d9a823", GREY = "#8f969c", RED = "#c2413b";
const tone = (c: string | undefined) => (c === "g" ? GREEN : c === "y" ? YELLOW : c === "." ? GREY : null);

/** The Secret Word mark: a green letter tile. */
export function WordMark({ size = 40 }: { size?: number }) {
  return (
    <LinearGradient colors={["#4fb574", "#2c7a49"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: size, height: size, borderRadius: size * 0.28, alignItems: "center", justifyContent: "center", borderBottomWidth: size * 0.07, borderBottomColor: "rgba(0,0,0,.2)" }}>
      <T allowFontScaling={false} style={{ color: "#fff", fontSize: size * 0.54, lineHeight: size * 0.66, fontWeight: "900" }}>W</T>
      <View style={{ position: "absolute", right: size * 0.1, top: size * 0.1, width: size * 0.18, height: size * 0.18, borderRadius: 3, backgroundColor: YELLOW }} />
    </LinearGradient>
  );
}

/** Its picture in the Games grid: four big letter tiles spelling WORD, gently floating, on a deep green. */
export function WordArt({ size }: { size: number }) {
  const t = useSharedValue(0);
  useEffect(() => { t.set(withRepeat(withTiming(1, { duration: 1800, easing: Easing.inOut(Easing.quad) }), -1, true)); }, [t]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateY: -t.value * size * 0.04 }, { rotate: `${-7 + t.value * 4}deg` }] }));
  const tile = size * 0.33, gap = size * 0.045;
  const row = (cells: readonly (readonly [string, string])[]) => (
    <View style={{ flexDirection: "row", gap }}>
      {cells.map(([l, c]) => (
        <View key={l} style={{ width: tile, height: tile, borderRadius: tile * 0.22, backgroundColor: c === "." ? "#7d8a83" : tone(c)!, alignItems: "center", justifyContent: "center", borderBottomWidth: tile * 0.07, borderBottomColor: "rgba(0,0,0,.22)", shadowColor: "#000", shadowOpacity: 0.3, shadowRadius: 5, shadowOffset: { width: 0, height: 4 }, elevation: 4 }}>
          <T allowFontScaling={false} style={{ color: "#fff", fontSize: tile * 0.62, lineHeight: tile * 0.76, fontWeight: "900" }}>{l}</T>
        </View>
      ))}
    </View>
  );
  return (
    <LinearGradient colors={["#5cc184", "#2f8653", "#154a2c"]} locations={[0, 0.5, 1]} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Animated.View style={[{ gap }, st]}>
        {row([["W", "g"], ["O", "y"]] as const)}
        {row([["R", "."], ["D", "g"]] as const)}
      </Animated.View>
    </LinearGradient>
  );
}

/** Five letter tiles; empty ones are outlined. */
function Tiles({ word, clue, size = 50, faded, flip, gap }: { word: string; clue?: string; size?: number; faded?: boolean; flip?: boolean; gap?: number }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "center", gap: gap ?? size * 0.12, opacity: faded ? 0.6 : 1 }}>
      {Array.from({ length: 5 }, (_, i) => {
        const l = word[i] ?? "", bg = tone(clue?.[i]);
        return (
          <Animated.View key={i} entering={flip ? FlipInXDown.delay(i * 110).duration(450) : undefined} style={{ width: size, height: size, borderRadius: Math.max(4, size * 0.2), backgroundColor: bg ?? "#fff", borderWidth: bg ? 0 : 2, borderColor: l ? "#9aa59f" : C.line, alignItems: "center", justifyContent: "center" }}>
            <T allowFontScaling={false} style={{ fontSize: size * 0.48, lineHeight: size * 0.6, fontWeight: "800", color: bg ? "#fff" : C.ink }}>{l}</T>
          </Animated.View>
        );
      })}
    </View>
  );
}

/** Typing with the phone's own keyboard: one box for five letters, and the button beside it. */
function Entry({ val, onChange, onSubmit, button, ready, busy, autoFocus }: { val: string; onChange: (v: string) => void; onSubmit: () => void; button: string; ready: boolean; busy: boolean; autoFocus?: boolean }) {
  return (
    <View style={{ marginTop: 12, flexDirection: "row", gap: 8 }}>
      <TextInput value={val} onChangeText={(t) => onChange(t.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 5))} autoFocus={autoFocus}
        autoCapitalize="characters" autoCorrect={false} spellCheck={false} autoComplete="off"
        // Android: no word suggestions or autocorrect getting in the way.
        keyboardType={Platform.OS === "android" ? "visible-password" : "default"}
        returnKeyType="go" onSubmitEditing={onSubmit} blurOnSubmit={false} placeholder="5 letters" placeholderTextColor={C.faint} accessibilityLabel="Your word"
        style={{ flex: 1, minWidth: 0, height: 56, borderRadius: 16, backgroundColor: "#fff", borderWidth: 1.5, borderColor: C.line, textAlign: "center", fontSize: val ? 26 : 17, fontWeight: val ? "800" : "500", letterSpacing: val ? 6 : 0, color: C.ink }} />
      <Button title={button} onPress={onSubmit} busy={busy} disabled={!ready} color={DEEP} style={{ minHeight: 56, minWidth: 104, paddingHorizontal: 20 }} />
    </View>
  );
}

/** The letters my guesses have tried, coloured by what they found (just to look at, not to tap). */
function Letters({ states }: { states: Record<string, string> }) {
  const rank: Record<string, number> = { g: 0, y: 1, ".": 2 };
  const tried = Object.keys(states).sort((a, b) => rank[states[a]] - rank[states[b]] || a.localeCompare(b));
  if (!tried.length) return null;
  return (
    <View style={{ marginTop: 16, alignItems: "center" }}>
      <T style={{ marginBottom: 6, fontSize: 12, color: C.faint }}>Letters you&apos;ve tried</T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 4 }}>
        {tried.map((l) => (
          <View key={l} style={{ width: 24, height: 24, borderRadius: 5, backgroundColor: tone(states[l])!, alignItems: "center", justifyContent: "center" }}>
            <T allowFontScaling={false} style={{ fontSize: 12, fontWeight: "700", color: "#fff" }}>{l}</T>
          </View>
        ))}
      </View>
    </View>
  );
}

export function WordRoom({ g, me, busy, name, onMove, onCheck, onRematch }: { g: Played; me: Person; busy: boolean; name: (id: string) => string; onMove: (b: { lock: string } | { guess: string }) => Promise<boolean>; onCheck: (w: string) => Promise<string | null>; onRematch: () => void }) {
  const s = g.word!;
  const other = g.players.find((p) => p !== me.id) ?? g.createdBy;
  const person = (id: string) => g.people.find((p) => p.id === id);
  const them = name(other);
  const [val, setVal] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [ideas, setIdeas] = useState<string[] | null>(null);
  const [sure, setSure] = useState(false);
  const [check, setCheck] = useState<{ w: string; error: string | null } | null>(null);
  // Still waiting after a few seconds: the app is moving to a fresh connection; say so.
  const [slowFor, setSlowFor] = useState<string | null>(null);
  useEffect(() => {
    if (pending === null) return;
    const t = setTimeout(() => setSlowFor(pending), 5000);
    return () => clearTimeout(t);
  }, [pending]);
  const slow = pending !== null && slowFor === pending;
  const done = Boolean(s.winner) || g.phase === "done";
  const myTurn = s.turn === me.id;
  const picking = !done && s.mySecret === null;
  const tries = (id: string) => s.guesses.filter((x) => x.by === id).length;
  const won = Boolean(s.winner) && s.winner === me.id;
  const mine = s.guesses.filter((x) => x.by === me.id);
  const theirs = s.guesses.filter((x) => x.by === other);
  const states = letterStates(me.id, s.guesses);
  // Rows already there when the game opened sit still; new ones turn over.
  const [seen] = useState(() => ({ me: mine.length, them: theirs.length }));
  // Their new guess arrived: a little buzz, so it's noticed while thinking about yours.
  const theirCount = theirs.length;
  const heard = useRef(theirCount);
  useEffect(() => { if (theirCount > heard.current) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); heard.current = theirCount; }, [theirCount]);
  const progressOf = (id: string) => s.progress?.find((p) => p.userId === id) ?? { found: [0, 1, 2, 3, 4].map((i) => s.guesses.some((x) => x.by === id && x.clue[i] === "g")), extra: 0 };
  // Mine by default; theirs one tap away. "New" counts their guesses since I last looked.
  const [view, setView] = useState<"me" | "them">("me");
  const [looked, setLooked] = useState(theirCount);
  const show = (v: "me" | "them") => { Haptics.selectionAsync().catch(() => {}); setView(v); if (v === "them") setLooked(theirCount); };
  const fresh = view === "them" ? 0 : Math.max(0, theirCount - looked);
  const rows = view === "me" ? mine : theirs;
  const tab = (v: "me" | "them", label: string, badge = 0) => (
    <Press key={v} accessibilityLabel={badge ? `${label}, ${badge} new` : label} accessibilityState={{ selected: view === v }} onPress={() => show(v)} scale={0.98}
      style={{ flex: 1, borderRadius: 12, paddingVertical: 9, alignItems: "center", flexDirection: "row", justifyContent: "center", gap: 6, backgroundColor: view === v ? "#fff" : "transparent", shadowColor: "#000", shadowOpacity: view === v ? 0.12 : 0, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: view === v ? 2 : 0 }}>
      <T numberOfLines={1} style={{ fontSize: 13.5, fontWeight: "600", color: view === v ? C.ink : C.soft }}>{label}</T>
      {badge ? <View style={{ borderRadius: 999, backgroundColor: YELLOW, paddingHorizontal: 6, paddingVertical: 1 }}><T style={{ fontSize: 11, fontWeight: "700", color: "#fff" }}>{badge} new</T></View> : null}
    </Press>
  );
  /** One board that grows a row per guess: mine (letters) or theirs (colours; letters once it's over). */
  const board = (
    <View style={{ marginTop: 16 }}>
      <View style={{ flexDirection: "row", gap: 4, borderRadius: 14, backgroundColor: C.sunk, padding: 4 }}>
        {tab("me", "Your guesses")}
        {tab("them", `${them}'s guesses`, fresh)}
      </View>
      <View style={{ marginTop: 12, gap: 6 }}>
        {rows.map((x, r) => <Tiles key={`${view}-${r}`} word={x.w ?? ""} clue={x.clue} size={48} flip={r >= (view === "me" ? seen.me : seen.them)} />)}
        {view === "me" && !done ? (pending !== null ? <Tiles word={pending} size={48} faded /> : myTurn ? <Tiles word={val} size={48} /> : null) : null}
        {!rows.length && !(view === "me" && myTurn) ? <T style={{ paddingVertical: 12, textAlign: "center", fontSize: 13.5, color: C.faint }}>{view === "me" ? "No guesses yet" : `${them} hasn't guessed yet`}</T> : null}
      </View>
    </View>
  );

  // Picking: as soon as five letters are in, ask the server whether it's a fair word.
  useEffect(() => {
    if (!picking || val.length !== 5) return;
    let stop = false;
    onCheck(val).then((e) => { if (!stop) setCheck({ w: val, error: e }); });
    return () => { stop = true; };
  }, [picking, val, onCheck]);
  const verdict = picking && val.length === 5 && check?.w === val ? check : null;

  const submit = async () => {
    if (busy || val.length !== 5) return;
    if (picking) {
      if (!verdict || verdict.error) { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}); return; }
      if (!sure) { setSure(true); return; }
      if (await onMove({ lock: val })) { setVal(""); setSure(false); }
      return;
    }
    if (!myTurn || pending !== null) return;
    const w = val;
    setPending(w); setVal("");
    const ok = await onMove({ guess: w });
    setPending(null);
    if (!ok) setVal(w);
  };
  const type = (v: string) => { setVal(v); setSure(false); };

  const face = (id: string, label: string) => {
    const p = person(id);
    const turn = s.turn === id;
    const pr = progressOf(id), n = pr.found.filter(Boolean).length;
    const playing = g.phase === "open" && !done;
    const body = (
      <>
        {/* A ring as round as the face (a huge radius draws square on some Android phones). */}
        <View style={{ width: 60, height: 60, borderRadius: 30, alignItems: "center", justifyContent: "center", backgroundColor: turn ? GREEN : "transparent" }}>{p ? <Avatar p={p} size={54} /> : null}</View>
        <T style={{ fontSize: 14, fontWeight: "600" }}>{label}</T>
        <T style={{ fontSize: 12, color: C.soft }}>{g.phase === "setup" ? (s.locked.includes(id) ? "🔒 Locked in" : "Picking…") : s.winner === id ? "🏆 Winner" : turn ? "Guessing…" : `${tries(id)} ${tries(id) === 1 ? "guess" : "guesses"}`}</T>
        {playing ? <T style={{ fontSize: 12.5, fontWeight: "600", color: DEEP }}>{n} of 5 found{pr.extra ? <T style={{ fontSize: 12.5, fontWeight: "500", color: "#a07a10" }}> · +{pr.extra} 🟨</T> : null}</T> : null}
      </>
    );
    // Tapping a face shows that person's guesses.
    return g.phase === "setup" ? <View style={{ flex: 1, alignItems: "center", gap: 4 }}>{body}</View>
      : <Press accessibilityLabel={id === me.id ? "Show your guesses" : `Show ${label}'s guesses`} onPress={() => show(id === me.id ? "me" : "them")} scale={0.97} style={{ flex: 1, alignItems: "center", gap: 4 }}>{body}</Press>;
  };
  const box = { borderRadius: 18, backgroundColor: "#fff", borderWidth: 1, borderColor: C.line } as const;
  const chip = { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 } as const;

  return (
    <View style={{ paddingTop: 4 }}>
      <LinearGradient colors={["#eef7f0", "#e0f0e5"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 22, paddingVertical: 16, paddingHorizontal: 8, flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
        {face(me.id, "You")}
        <T style={{ marginTop: 18, fontSize: 15, fontWeight: "900", letterSpacing: 1, color: GREEN }}>VS</T>
        {face(other, them)}
      </LinearGradient>
      {g.stake && !done ? <View style={{ marginTop: 10, borderRadius: 14, backgroundColor: "#fff3d6", paddingHorizontal: 14, paddingVertical: 10 }}><T style={{ textAlign: "center", fontSize: 14, fontWeight: "500", color: "#7a5200" }}>🎁 Playing for: <T style={{ fontWeight: "700", color: "#7a5200" }}>{g.stake}</T></T></View> : null}

      {done ? (
        <View style={{ marginTop: 16, alignItems: "center" }}>
          <WinParty gameId={g.id} won={won} colors={["#4cb877", "#2f8653"]} line={`You cracked ${them}'s word in ${tries(me.id)} ${tries(me.id) === 1 ? "guess" : "guesses"}`} stake={g.stake ? `${them} owes you: ${g.stake}` : null} again={{ label: "Play again 🔁", onPress: onRematch }} busy={busy} />
          {won ? (
            <Animated.View entering={ZoomIn.springify().damping(12)} style={{ alignSelf: "stretch" }}>
              <LinearGradient colors={[DEEP, "#c79a1c"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 24, paddingHorizontal: 20, paddingVertical: 24, alignItems: "center" }}>
                <T style={{ fontSize: 56, lineHeight: 64 }}>🏆</T>
                <T style={{ marginTop: 6, fontSize: 28, fontWeight: "800", letterSpacing: -0.6, color: "#fff" }}>You won!</T>
                <T style={{ marginTop: 4, fontSize: 14.5, textAlign: "center", color: "rgba(255,255,255,.85)" }}>You cracked {them}&apos;s word in {tries(me.id)} {tries(me.id) === 1 ? "guess" : "guesses"}</T>
                <T style={{ marginTop: 10, fontSize: 24, letterSpacing: 6 }}>🎉✨🎊</T>
              </LinearGradient>
              <Confetti top={56} />
            </Animated.View>
          ) : s.winner ? (
            <Animated.View entering={ZoomIn.duration(300)} style={{ alignSelf: "stretch", borderRadius: 24, backgroundColor: "#eceef3", paddingHorizontal: 20, paddingVertical: 24, alignItems: "center" }}>
              <T style={{ fontSize: 56, lineHeight: 64 }}>😔</T>
              <T style={{ marginTop: 6, fontSize: 26, fontWeight: "700", letterSpacing: -0.5 }}>You lost this one</T>
              <T style={{ marginTop: 4, fontSize: 14.5, textAlign: "center", color: C.soft }}>{them} cracked your word in {tries(other)} {tries(other) === 1 ? "guess" : "guesses"}</T>
            </Animated.View>
          ) : (
            <T style={{ fontSize: 20, fontWeight: "600" }}>Game over</T>
          )}
          {g.stake && s.winner ? <View style={{ marginTop: 12, alignSelf: "stretch", borderRadius: 14, backgroundColor: "#fff3d6", paddingHorizontal: 14, paddingVertical: 10 }}><T style={{ textAlign: "center", fontSize: 14.5, color: "#7a5200" }}>🎁 {won ? `${them} owes you` : `You owe ${them}`}: <T style={{ fontWeight: "700", color: "#7a5200" }}>{g.stake}</T></T></View> : null}
          <View style={{ marginTop: 16, flexDirection: "row", gap: 8, alignSelf: "stretch" }}>
            {[me.id, other].map((id) => (
              <View key={id} style={[box, { flex: 1, alignItems: "center", paddingVertical: 12 }]}>
                <T style={{ fontSize: 12, color: C.soft }}>{id === me.id ? "Your word" : `${them}'s word`}</T>
                <T style={{ fontSize: 24, fontWeight: "800", letterSpacing: 3 }}>{s.secrets?.find((x) => x.userId === id)?.w ?? "?"}</T>
              </View>
            ))}
          </View>
          <Button title={won ? "Play again 🔁" : "Rematch: get your revenge 🔁"} onPress={onRematch} busy={busy} color={DEEP} style={{ marginTop: 16, alignSelf: "stretch" }} />
        </View>
      ) : picking ? (
        <View style={{ marginTop: 20 }}>
          <T style={{ fontSize: 17, fontWeight: "600" }}>Pick your secret word</T>
          <T style={{ fontSize: 13.5, color: C.soft }}>5 letters. {them} will try to guess it, so make it a tricky one.</T>
          <T style={{ marginTop: 8, height: 20, textAlign: "center", fontSize: 13.5, fontWeight: "500", color: verdict?.error ? RED : GREEN }}>
            {val.length < 5 ? "" : !verdict ? "Checking…" : verdict.error ?? "✓ Good word"}
          </T>
          {!sure ? <Entry val={val} onChange={type} onSubmit={submit} button="Lock 🔒" ready={Boolean(verdict && !verdict.error)} busy={busy} /> : null}
          {sure ? (
            <View style={{ marginTop: 8, borderRadius: 18, backgroundColor: "#eef7f0", paddingHorizontal: 16, paddingVertical: 14, alignItems: "center" }}>
              <T style={{ fontSize: 15, fontWeight: "600", textAlign: "center" }}>Lock {val}? {them} has to guess this.</T>
              <View style={{ marginTop: 12, flexDirection: "row", gap: 8, alignSelf: "stretch" }}>
                <Button title="Change" kind="ghost" onPress={() => setSure(false)} style={{ flex: 1 }} />
                <Button title="Lock 🔒" onPress={submit} busy={busy} color={DEEP} style={{ flex: 1 }} />
              </View>
            </View>
          ) : (
            <View style={{ marginTop: 8, flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8 }}>
              <Press accessibilityLabel={ideas ? "More ideas" : "Give me ideas"} onPress={() => { Haptics.selectionAsync().catch(() => {}); setIdeas(wordIdeas()); }} style={[chip, { backgroundColor: "#fff", borderWidth: 1, borderColor: C.line }]}>
                <T style={{ fontSize: 13.5, fontWeight: "600" }}>💡 {ideas ? "More ideas" : "Give me ideas"}</T>
              </Press>
              {ideas?.map((w) => (
                <Press key={w} accessibilityLabel={`Use ${w}`} onPress={() => { setVal(w.toUpperCase()); setSure(false); }} style={[chip, { backgroundColor: "#eef7f0" }]}>
                  <T style={{ fontSize: 13.5, fontWeight: "700", letterSpacing: 1, color: DEEP }}>{w.toUpperCase()}</T>
                </Press>
              ))}
            </View>
          )}
        </View>
      ) : g.phase === "setup" ? (
        <View style={[box, { marginTop: 20, paddingHorizontal: 16, paddingVertical: 16, alignItems: "center" }]}>
          <T style={{ fontSize: 13, color: C.soft }}>Your secret word</T>
          <T style={{ marginTop: 4, fontSize: 30, fontWeight: "800", letterSpacing: 4 }}>🔒 {s.mySecret}</T>
          <T style={{ marginTop: 4, fontSize: 13.5, color: C.soft }}>Waiting for {them} to lock theirs…</T>
        </View>
      ) : (
        <View>
          {board}
          <T style={{ marginTop: 12, textAlign: "center", fontSize: myTurn ? 15 : 13, fontWeight: myTurn ? "600" : "400", color: myTurn ? C.ink : C.soft }}>
            {myTurn ? `Your turn: guess ${them}'s word` : pending !== null ? (slow ? "Still sending. Weak connection…" : "Checking…") : `${them} is guessing your word (${s.mySecret})…`}
          </T>
          {myTurn && pending === null ? (view === "me"
            ? <Entry val={val} onChange={type} onSubmit={submit} button="Guess" ready={val.length === 5} busy={busy} />
            : <Button title="Back to your guesses" onPress={() => show("me")} color={DEEP} style={{ marginTop: 12 }} />) : null}
          {view === "me" ? <Letters states={states} /> : null}
        </View>
      )}

      {done && s.guesses.length > 0 ? board : null}
    </View>
  );
}
