/**
 * PlayCards in the app: the Games tile art, the start sheet (who, which kinds
 * of cards, how many rounds) and the live table. The cards live on the server;
 * this only ever shows the card in play. Mirrors the web's PlayCards.
 */
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { Check, Repeat, Send } from "lucide-react-native";
import Svg, { Circle, Defs, Pattern, Rect } from "react-native-svg";
import { useEffect, useRef, useState } from "react";
import { Alert, View } from "react-native";
import Animated, { Easing, FadeIn, FadeInDown, FlipInYRight, LinearTransition, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from "react-native-reanimated";
import { api, first, type Person } from "../../lib/api";
import type { CardsView, GamesHub, Played, PlayCard } from "../../lib/gameKinds";
import { C } from "../../lib/theme";
import { Avatar, Button, Press, Sheet, T, useToast } from "../ui";
import { WinParty } from "./WinParty";

const INK = "#3b2a6b";
/** Card faces, in soft pastels with dark ink: talk peach, do mint, wild lavender. */
const FACE: Record<PlayCard["type"], { bg: [string, string]; ink: string; tint: string; label: string; icon: string }> = {
  talk: { bg: ["#ffeadf", "#ffd8e2"], ink: "#5b2437", tint: "#e08aa0", label: "Talk", icon: "💬" },
  do: { bg: ["#e0f7ee", "#d4ecf8"], ink: "#1d4e4a", tint: "#5cb3a2", label: "Do", icon: "🎬" },
  wild: { bg: ["#eee8ff", "#fff2d2"], ink: "#44307a", tint: "#a08ae2", label: "Wild", icon: "✨" },
};
/** Buttons on the table: a soft violet that sits well with the pastel cards. */
const ACCENT = "#7c5ce0";
const CARD_SHADOW = { shadowColor: "#32206a", shadowOpacity: 0.16, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 3 } as const;

/** The Games tile: a little fan of cards, gently floating. `w` wide, `h` tall. */
export function CardsArt({ w, h = w }: { w: number; h?: number }) {
  const t = useSharedValue(0);
  useEffect(() => { t.set(withRepeat(withTiming(1, { duration: 1800, easing: Easing.inOut(Easing.quad) }), -1, true)); }, [t]);
  const float = useAnimatedStyle(() => ({ transform: [{ translateY: -t.value * h * 0.04 }] }));
  const cw = Math.min(w, h) * 0.36, ch = cw * 1.36;
  const cards: [string, [string, string], number, number][] = [["💬", FACE.talk.bg, -16, -0.5], ["✨", FACE.wild.bg, 0, 0], ["🎬", FACE.do.bg, 16, 0.5]];
  return (
    <LinearGradient colors={["#f3eeff", "#dcd1ff"]} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={{ width: w, height: h, alignItems: "center", justifyContent: "center" }}>
      <Animated.View style={[{ width: cw * 2.4, height: ch, alignItems: "center", justifyContent: "center" }, float]}>
        {cards.map(([e, bg, r, x], i) => (
          <LinearGradient key={i} colors={bg} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: "absolute", width: cw, height: ch, borderRadius: cw * 0.15, alignItems: "center", justifyContent: "center", borderWidth: cw * 0.025, borderColor: "rgba(255,255,255,.85)", transform: [{ translateX: x * cw * 0.9 }, { rotate: `${r}deg` }] }}>
            <T allowFontScaling={false} style={{ fontSize: cw * 0.42, lineHeight: cw * 0.52 }}>{e}</T>
          </LinearGradient>
        ))}
      </Animated.View>
    </LinearGradient>
  );
}

/** Start: who plays, which kinds of cards, how many rounds. */
export function CardsStart({ open, onClose, circleId, others, hub, onChanged, onStarted }: { open: boolean; onClose: () => void; circleId: string; others: Person[]; hub: GamesHub | null | undefined; onChanged?: () => void; onStarted: (id: string) => void }) {
  const say = useToast();
  const info = hub?.cards;
  const [picked, setPicked] = useState<string[] | null>(null);
  const [cats, setCats] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const max = (info?.maxPlayers ?? 8) - 1;
  const chosen = picked ?? others.slice(0, max).map((m) => m.id);
  const kinds = cats ?? (info?.cats.slice(0, 3).map((c) => c.id) ?? []);
  // Family or couple cards: a setting on the circle (the same one the couple quiz library uses).
  const setDeck = async (deck: "family" | "couple") => {
    if (deck === info?.deck) return;
    try { await api(`/api/circles/${circleId}`, { method: "PATCH", body: { gameType: deck } }); setCats(null); onChanged?.(); } catch (e) { say((e as Error).message); }
  };
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const go = async () => {
    setBusy(true);
    try {
      const r = await api<{ id: string }>(`/api/circles/${circleId}/games`, { body: { kind: "cards", players: chosen, cats: kinds } });
      say("PlayCards is ready. Start when everyone's in.");
      setPicked(null); setCats(null);
      onStarted(r.id);
    } catch (e) { say((e as Error).message); }
    setBusy(false);
  };
  const label = { fontSize: 12, fontWeight: "600" as const, letterSpacing: 1, color: C.faint, marginTop: 20 };
  return (
    <Sheet open={open} onClose={onClose} title="🃏 PlayCards" tall>
      <T style={{ fontSize: 14, lineHeight: 20, color: C.soft }}>A live card game for {info?.deck === "couple" ? "the two of you" : "the family"}. Take turns drawing from one deck, for as long as you like. You get 10 seconds to swap or pass a card before everyone sees it. 2 swaps and 2 passes each. Give ⭐ to the best moments.</T>
      {!info ? <T style={{ marginTop: 16, color: C.soft }}>Loading…</T> : <>
        <View accessibilityRole="radiogroup" style={{ marginTop: 16, flexDirection: "row", gap: 4, borderRadius: 16, backgroundColor: C.sunk, padding: 4 }}>
          {([["family", "👨‍👩‍👧 Family"], ["couple", "💞 Couple"]] as const).map(([d, t]) => (
            <Press key={d} haptic onPress={() => setDeck(d)} accessibilityRole="radio" accessibilityState={{ selected: info.deck === d }} style={{ flex: 1, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: info.deck === d ? "#fff" : "transparent" }}>
              <T style={{ fontSize: 14, fontWeight: "600", color: info.deck === d ? INK : C.soft }}>{t}</T>
            </Press>
          ))}
        </View>
        <T style={label}>WHO PLAYS</T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", marginTop: 8 }}>
          {others.map((m) => {
            const on = chosen.includes(m.id);
            return (
              <Press key={m.id} haptic onPress={() => setPicked(on ? chosen.filter((x) => x !== m.id) : chosen.length < max ? [...chosen, m.id] : chosen)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} style={{ width: "25%", alignItems: "center", paddingVertical: 8, opacity: on ? 1 : 0.45 }}>
                <View><Avatar p={m} size={46} />{on ? <View style={{ position: "absolute", right: -2, bottom: -2, width: 20, height: 20, borderRadius: 10, backgroundColor: C.brand, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: C.bg }}><Check size={12} color="#fff" strokeWidth={3} /></View> : null}</View>
                <T numberOfLines={1} style={{ marginTop: 4, fontSize: 12.5, fontWeight: "500" }}>{first(m.name)}</T>
              </Press>
            );
          })}
        </View>
        <T style={{ fontSize: 12.5, color: C.faint }}>You play too. Everyone plays on their own phone, live.</T>
        <T style={label}>CARDS TO PLAY (PICK ANY)</T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
          {info.cats.map((c) => {
            const on = kinds.includes(c.id);
            return (
              <Press key={c.id} haptic onPress={() => setCats(toggle(kinds, c.id))} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={c.title} style={{ width: "48.5%", flexDirection: "row", gap: 8, padding: 10, borderRadius: 16, backgroundColor: on ? "#f1ecff" : "#fff", borderWidth: on ? 2 : 1, borderColor: on ? INK : C.line }}>
                <T style={{ fontSize: 22, lineHeight: 26 }}>{c.emoji}</T>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T numberOfLines={1} style={{ fontSize: 14, fontWeight: "600" }}>{c.title}</T>
                  <T numberOfLines={2} style={{ fontSize: 11.5, lineHeight: 15, color: C.soft }}>{c.blurb}</T>
                </View>
              </Press>
            );
          })}
        </View>
        <T style={{ marginTop: 16, fontSize: 12.5, color: C.faint }}>Play as long as you like. Anyone can tap Finish to wrap it up.</T>
        <Button title={busy ? "Starting…" : !chosen.length ? "Pick someone to play with" : !kinds.length ? "Pick some cards" : "Open the table"} onPress={go} disabled={busy || !chosen.length || !kinds.length} color={ACCENT} style={{ marginTop: 20, marginBottom: 8 }} />
      </>}
    </Sheet>
  );
}

function Face({ card }: { card: PlayCard }) {
  const f = FACE[card.type];
  return (
    <View style={[{ flex: 1, borderRadius: 24 }, CARD_SHADOW]}>
      <LinearGradient colors={f.bg} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, borderRadius: 24, padding: 18, borderWidth: 1, borderColor: "rgba(255,255,255,.8)" }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <T numberOfLines={1} style={{ flex: 1, color: f.ink, fontSize: 12.5, fontWeight: "600" }}>{card.cat.emoji} {card.cat.title}</T>
          <View style={{ borderRadius: 999, backgroundColor: "rgba(255,255,255,.7)", paddingHorizontal: 8, paddingVertical: 2 }}><T style={{ color: f.ink, fontSize: 10.5, fontWeight: "600", letterSpacing: 1.4 }}>{f.label.toUpperCase()}</T></View>
        </View>
        <View style={{ flex: 1, justifyContent: "center", paddingHorizontal: 4 }}>
          <T style={{ color: f.ink, fontSize: 21, lineHeight: 29, fontWeight: "600", textAlign: "center", letterSpacing: -0.2 }}>{card.text}</T>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          {card.type === "wild"
            ? <T style={{ color: f.tint, fontSize: 10, fontWeight: "600", letterSpacing: 2.2 }}>WILD CARD</T>
            : <View accessibilityLabel={`Depth ${card.level} of 3`} style={{ flexDirection: "row", gap: 4 }}>{[1, 2, 3].map((i) => <View key={i} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: f.tint, opacity: i <= card.level ? 1 : 0.3 }} />)}</View>}
          <T style={{ color: f.tint, fontSize: 10, fontWeight: "600", letterSpacing: 2.2 }}>PLAYCARDS</T>
        </View>
      </LinearGradient>
    </View>
  );
}

/** The back of the card while someone decides: soft lavender, a dot pattern, their face. */
function Back({ who, label }: { who?: { name: string | null; photoUrl: string | null; hue: number }; label: string }) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  const pulse = useSharedValue(1);
  useEffect(() => { pulse.set(withRepeat(withSequence(withTiming(1.05, { duration: 900 }), withTiming(1, { duration: 900 })), -1)); }, [pulse]);
  const beat = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));
  const step = 14;
  return (
    <View style={[{ flex: 1, borderRadius: 24 }, CARD_SHADOW]}>
      <LinearGradient colors={["#f5f1ff", "#e9e2ff"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })} style={{ flex: 1, borderRadius: 24, alignItems: "center", justifyContent: "center", overflow: "hidden", borderWidth: 1, borderColor: "rgba(255,255,255,.8)" }}>
        {box.w ? (
          <Svg pointerEvents="none" width={box.w} height={box.h} style={{ position: "absolute" }}>
            {/* One repeating tile, not hundreds of dots: cheap to draw. */}
            <Defs><Pattern id="pc-dots" width={step} height={step} patternUnits="userSpaceOnUse"><Circle cx={step / 2} cy={step / 2} r={1.2} fill="rgba(124,92,224,.16)" /></Pattern></Defs>
            <Rect width={box.w} height={box.h} fill="url(#pc-dots)" />
          </Svg>
        ) : null}
        <View pointerEvents="none" style={{ position: "absolute", top: 10, left: 10, right: 10, bottom: 10, borderRadius: 18, borderWidth: 1, borderColor: "#d6ccf6" }} />
        <Animated.View style={[{ borderRadius: 40, padding: 3, backgroundColor: "#fff", borderWidth: 2, borderColor: "#c4b4f4" }, beat]}>
          {who ? <Avatar p={who} size={60} /> : <T style={{ fontSize: 26, width: 60, height: 60, textAlign: "center", lineHeight: 60 }}>✦</T>}
        </Animated.View>
        <T style={{ marginTop: 12, color: "#44307a", fontSize: 15.5, fontWeight: "600", textAlign: "center", paddingHorizontal: 16 }}>{label}</T>
        <T style={{ marginTop: 2, color: "#8e80bf", fontSize: 12, fontWeight: "500" }}>Keep · Swap · Pass</T>
      </LinearGradient>
    </View>
  );
}

/** The 10-second clock: a slim ring that drains, the seconds in the middle. */
function Clock({ ms, total }: { ms: number; total: number }) {
  const r = 17, len = 2 * Math.PI * r, frac = Math.max(0, Math.min(1, ms / total)), secs = Math.ceil(ms / 1000);
  const col = secs <= 3 ? "#e0605a" : ACCENT;
  return (
    <View accessibilityLabel={`${secs} seconds left`} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", shadowColor: "#32206a", shadowOpacity: 0.15, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 2 }}>
      <Svg width={42} height={42} style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}>
        <Circle cx={21} cy={21} r={r} fill="none" stroke="#efeafb" strokeWidth={3} />
        <Circle cx={21} cy={21} r={r} fill="none" stroke={col} strokeWidth={3} strokeLinecap="round" strokeDasharray={`${len}`} strokeDashoffset={len * (1 - frac)} />
      </Svg>
      <T style={{ fontSize: 15, fontWeight: "700", color: col, fontVariant: ["tabular-nums"] }}>{secs}</T>
    </View>
  );
}

/** The live table. */
export function CardsRoom({ g, me, busy, name, offset, onAct, onStart, onAgain }: { g: Played; me: Person; busy: boolean; name: (id: string) => string; offset: number; onAct: (b: { card: string; to?: string; turn?: number }) => Promise<boolean>; onStart: () => void; onAgain: () => void }) {
  const c = g.cards as CardsView;
  const host = g.createdBy === me.id;
  const cur = c.current;
  const [now, setNow] = useState(() => Date.now());
  const [passing, setPassing] = useState(false);
  useEffect(() => {
    if (!cur || cur.flippedAt) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [cur]);
  const turnKey = cur ? `${cur.turn}:${cur.card?.id ?? "x"}` : "none";
  const [pk, setPk] = useState(turnKey);
  if (pk !== turnKey) { setPk(turnKey); setPassing(false); }
  // A buzz when a card lands in your hands (your turn, or passed to you).
  const held = cur ? `${cur.turn}:${cur.holder}` : "";
  const lastHeld = useRef(held);
  useEffect(() => {
    if (held && held !== lastHeld.current && cur?.holder === me.id) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    lastHeld.current = held;
  }, [held, cur?.holder, me.id]);
  const person = (id: string) => g.people.find((p) => p.id === id);
  const label = { fontSize: 12, fontWeight: "600" as const, letterSpacing: 1, color: C.faint };

  if (!c.started) {
    const inRoom = g.players.filter((p) => g.joined.includes(p));
    return (
      <View style={{ alignItems: "center", paddingTop: 8 }}>
        <View style={{ width: 112, height: 112, borderRadius: 24, overflow: "hidden" }}><CardsArt w={112} /></View>
        <T style={{ marginTop: 12, fontSize: 15, color: C.soft, textAlign: "center" }}>{c.total ? `${c.rounds} rounds · ` : ""}{c.cats.map((x) => `${x.emoji} ${x.title}`).join(" · ")}</T>
        <T style={[label, { marginTop: 20 }]}>AT THE TABLE · {inRoom.length} OF {g.players.length}</T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 12, marginTop: 12 }}>
          {g.players.map((p) => { const who = person(p); return who ? <View key={p} style={{ alignItems: "center", opacity: g.joined.includes(p) ? 1 : 0.35 }}><Avatar p={who} size={46} /><T style={{ marginTop: 4, fontSize: 12 }}>{name(p)}</T></View> : null; })}
        </View>
        {host
          ? <Button title={inRoom.length < 2 ? "Waiting for someone to join…" : `Deal the cards (${inRoom.length} players)`} onPress={onStart} disabled={busy || inRoom.length < 2} color={ACCENT} style={{ marginTop: 24, alignSelf: "stretch" }} />
          : <T style={{ marginTop: 24, fontSize: 14.5, color: C.soft }}>Waiting for {name(g.createdBy)} to deal…</T>}
      </View>
    );
  }

  if (c.over || !cur) {
    const ranked = [...c.order].sort((a, b) => (c.stars[b] ?? 0) - (c.stars[a] ?? 0));
    const won = c.winners.includes(me.id);
    const stars = c.winners.map(name).join(" & ");
    return (
      <View>
        <WinParty gameId={g.id} won={won} emoji="⭐" colors={["#7c5ce0", INK]} line={c.winners.length > 1 ? `Tied for Star of the night with ${c.stars[me.id]} ⭐` : `Star of the night with ${c.stars[me.id] ?? 0} ⭐`} again={{ label: "Play again 🔁", onPress: onAgain }} busy={busy} />
        <LinearGradient colors={["#f3eeff", "#e2d8ff"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 24, paddingHorizontal: 20, paddingVertical: 24, alignItems: "center" }}>
          <T style={{ fontSize: 48, lineHeight: 58 }}>{c.winners.length ? "⭐" : "🎉"}</T>
          <T style={{ marginTop: 6, fontSize: 24, fontWeight: "800", color: INK, textAlign: "center" }}>{c.winners.length ? (won && c.winners.length === 1 ? "You are the star of the night!" : `${stars} ${c.winners.length > 1 ? "are the stars" : "is the star"} of the night!`) : "That's a wrap!"}</T>
          <T style={{ marginTop: 4, fontSize: 14, color: "#7a6aa8" }}>{c.played} {c.played === 1 ? "card" : "cards"} played</T>
        </LinearGradient>
        <View style={{ marginTop: 12, borderRadius: 18, backgroundColor: "#fff", borderWidth: 1, borderColor: C.line, overflow: "hidden" }}>
          {ranked.map((u, i) => { const who = person(u); return (
            <View key={u} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
              {who ? <Avatar p={who} size={30} /> : null}
              <T style={{ flex: 1, fontSize: 14.5, fontWeight: "500" }}>{name(u)}</T>
              <T style={{ fontSize: 15, fontWeight: "700" }}>{c.stars[u] ?? 0} ⭐</T>
            </View>
          ); })}
        </View>
        <Button title="Play again 🔁" onPress={onAgain} busy={busy} color={ACCENT} style={{ marginTop: 16 }} />
        <History c={c} name={name} />
      </View>
    );
  }

  const mine = cur.holder === me.id;
  const drawing = !cur.flippedAt && cur.drawer === me.id && cur.holder === me.id;
  const leftMs = Math.max(0, Date.parse(cur.decideUntil) - (now + offset));
  const tokens = c.tokens[me.id];
  const starred = cur.stars.includes(me.id);
  const idle = cur.flippedAt ? now + offset - Math.max(Date.parse(cur.flippedAt), Date.parse(c.lastAt)) > c.idleSkipMs : false;
  // Only once the card has flipped: never while someone is still deciding.
  const canSkip = Boolean(cur.flippedAt) && !mine && (host || (idle && c.order.includes(me.id)));
  const endGame = () => Alert.alert("Finish PlayCards?", "It ends for everyone, and you'll all see the results.", [{ text: "Keep playing", style: "cancel" }, { text: "Finish", onPress: () => onAct({ card: "end" }) }]);
  const bigBtn = { flex: 1, height: 64, borderRadius: 18, alignItems: "center" as const, justifyContent: "center" as const };

  return (
    <View>
      <T style={{ textAlign: "center", fontSize: 12.5, fontWeight: "500", color: C.faint }}>Round {c.round}{c.total ? ` of ${c.rounds}` : ""} · {c.total ? `${c.played} of ${c.total} cards` : `${c.played} played${c.left !== undefined ? ` · ${c.left} left` : ""}`}</T>
      {/* Who's at the table: just faces. A ring on whoever holds the card; a little ★ once they have stars. */}
      <View style={{ marginTop: 12, flexDirection: "row", flexWrap: "wrap", justifyContent: "center", columnGap: 16, rowGap: 8 }}>
        {c.order.map((u) => { const who = person(u); const on = u === cur.holder; const n = c.stars[u] ?? 0; return who ? (
          <View key={u} style={{ alignItems: "center", opacity: on ? 1 : 0.7 }}>
            <View style={{ padding: 2, borderRadius: 24, borderWidth: 2, borderColor: on ? "#9b82ea" : "transparent" }}>
              <Avatar p={who} size={34} />
              {n > 0 ? <View style={{ position: "absolute", right: -8, top: -6, borderRadius: 999, backgroundColor: "#fff3d6", paddingHorizontal: 5, borderWidth: 2, borderColor: C.bg }}><T style={{ fontSize: 10, lineHeight: 14, fontWeight: "700", color: "#b57a00" }}>★{n}</T></View> : null}
            </View>
            <T numberOfLines={1} style={{ maxWidth: 72, marginTop: 3, fontSize: 11.5, fontWeight: on ? "600" : "500", color: on ? C.ink : C.soft }}>{name(u)}</T>
          </View>
        ) : null; })}
      </View>

      <T style={{ marginTop: 6, fontSize: 15, fontWeight: "600", textAlign: "center" }}>
        {drawing ? "Your card! Keep it, swap it or pass it." : !cur.flippedAt ? `${name(cur.drawer)} is deciding…` : cur.passedFrom ? (mine ? `${name(cur.passedFrom)} passed you this one 😈` : `${name(cur.passedFrom)} passed it to ${name(cur.holder)} 😈`) : mine ? "Your turn: do it!" : `${name(cur.holder)}'s card`}
      </T>
      <View style={{ height: 50, alignItems: "center", justifyContent: "center", marginTop: 4 }}>
        {!cur.flippedAt ? <Clock ms={leftMs} total={c.decideMs} /> : null}
      </View>
      <View style={{ alignSelf: "center", width: "100%", maxWidth: 280, aspectRatio: 4 / 5 }}>
        <Animated.View key={turnKey + (cur.card ? "f" : "b")} entering={FlipInYRight.duration(380)} style={{ flex: 1 }}>
          {cur.card ? <Face card={cur.card} /> : <Back who={person(cur.drawer)} label={`${name(cur.drawer)} is choosing…`} />}
        </Animated.View>
      </View>

      {drawing ? (
        <View style={{ marginTop: 16 }}>
          {passing ? (
            <Animated.View entering={FadeInDown.duration(200)} style={{ marginBottom: 12 }}>
              <T style={{ textAlign: "center", fontSize: 13, fontWeight: "600", color: C.soft, marginBottom: 8 }}>Pass it to…</T>
              <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8 }}>
                {c.order.filter((u) => u !== me.id).map((u) => { const who = person(u); return who ? (
                  <Press key={u} haptic disabled={busy} onPress={() => onAct({ card: "pass", to: u })} accessibilityRole="button" accessibilityLabel={`Pass to ${name(u)}`} style={{ flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 999, backgroundColor: "#fff", borderWidth: 1, borderColor: C.line, paddingVertical: 6, paddingLeft: 6, paddingRight: 14 }}>
                    <Avatar p={who} size={28} /><T style={{ fontSize: 14, fontWeight: "600" }}>{name(u)}</T>
                  </Press>
                ) : null; })}
              </View>
            </Animated.View>
          ) : null}
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Press haptic disabled={busy || !tokens?.swap || !cur.canSwap} onPress={() => onAct({ card: "swap" })} accessibilityRole="button" accessibilityLabel={`Swap, ${tokens?.swap ?? 0} left`} style={[bigBtn, { backgroundColor: "#fff", borderWidth: 1, borderColor: C.line, opacity: busy || !tokens?.swap || !cur.canSwap ? 0.4 : 1 }]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><Repeat size={16} color={C.ink} strokeWidth={2.5} /><T style={{ fontSize: 15, fontWeight: "700" }}>Swap</T></View><T style={{ fontSize: 11.5, color: C.soft }}>{tokens?.swap ?? 0} left</T>
            </Press>
            <Press haptic disabled={busy || !tokens?.pass} onPress={() => setPassing(!passing)} accessibilityRole="button" accessibilityLabel={`Pass, ${tokens?.pass ?? 0} left`} style={[bigBtn, { backgroundColor: "#fff", borderWidth: passing ? 2 : 1, borderColor: passing ? INK : C.line, opacity: busy || !tokens?.pass ? 0.4 : 1 }]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><Send size={16} color={C.ink} strokeWidth={2.5} /><T style={{ fontSize: 15, fontWeight: "700" }}>Pass</T></View><T style={{ fontSize: 11.5, color: C.soft }}>{tokens?.pass ?? 0} left</T>
            </Press>
            <Press haptic disabled={busy} onPress={() => onAct({ card: "keep" })} accessibilityRole="button" accessibilityLabel="Do it, show everyone" style={[bigBtn, { backgroundColor: ACCENT }]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><Check size={17} color="#fff" strokeWidth={3} /><T style={{ fontSize: 15, fontWeight: "700", color: "#fff" }}>Do it</T></View><T style={{ fontSize: 11.5, color: "rgba(255,255,255,.75)" }}>show everyone</T>
            </Press>
          </View>
        </View>
      ) : null}

      {cur.flippedAt && mine ? <Button title="Done ✓" onPress={() => onAct({ card: "done" })} busy={busy} color={ACCENT} style={{ marginTop: 16 }} /> : null}
      {cur.flippedAt && !mine ? (
        <Animated.View entering={FadeIn} style={{ marginTop: 16, alignItems: "center", gap: 8 }}>
          <Press haptic disabled={busy || starred} onPress={() => onAct({ card: "star", turn: cur.turn })} accessibilityRole="button" style={{ height: 54, flexDirection: "row", alignItems: "center", borderRadius: 999, paddingHorizontal: 24, backgroundColor: starred ? "#fff3d6" : "#fff", borderWidth: 2, borderColor: starred ? "#e0a526" : C.line }}>
            <T style={{ fontSize: 16, fontWeight: "700" }}>{starred ? "⭐ Starred" : `⭐ Star ${name(cur.holder)}'s moment`}</T>
          </Press>
          <T style={{ fontSize: 13, color: C.soft }}>{cur.stars.length ? `${cur.stars.length} ⭐ so far` : `Waiting for ${name(cur.holder)} to finish`}</T>
        </Animated.View>
      ) : null}
      {canSkip ? <Press disabled={busy} onPress={() => onAct({ card: "skip" })} style={{ alignSelf: "center", marginTop: 12, padding: 6 }}><T style={{ fontSize: 13, fontWeight: "600", color: C.soft, textDecorationLine: "underline" }}>Skip {name(cur.holder)}&apos;s card</T></Press> : null}
      {host || c.order.includes(me.id) ? <Press haptic disabled={busy} onPress={endGame} accessibilityRole="button" style={{ alignSelf: "center", marginTop: 14, borderRadius: 999, borderWidth: 1, borderColor: C.line, paddingHorizontal: 16, paddingVertical: 8 }}><T style={{ fontSize: 14, fontWeight: "600", color: INK }}>🏁 Finish the game</T></Press> : null}
      <History c={c} name={name} />
    </View>
  );
}

function History({ c, name }: { c: CardsView; name: (id: string) => string }) {
  if (!c.history.length) return null;
  return (
    <View style={{ marginTop: 24 }}>
      <T style={{ fontSize: 12, fontWeight: "600", letterSpacing: 1, color: C.faint }}>PLAYED SO FAR</T>
      <View style={{ marginTop: 8, gap: 8 }}>
        {c.history.map((h) => (
          <Animated.View key={h.turn} layout={LinearTransition} style={{ borderRadius: 16, backgroundColor: "#fff", borderWidth: 1, borderColor: C.line, paddingHorizontal: 14, paddingVertical: 10 }}>
            <T style={{ fontSize: 12, fontWeight: "600", color: C.soft }}>{h.card?.cat.emoji} {name(h.holder)}{h.passedFrom ? ` (passed by ${name(h.passedFrom)})` : ""}{h.skipped ? " · skipped" : ""}{h.stars.length ? ` · ${h.stars.length} ⭐` : ""}</T>
            <T style={{ marginTop: 2, fontSize: 14.5, lineHeight: 20 }}>{h.card?.text}</T>
          </Animated.View>
        ))}
      </View>
    </View>
  );
}
