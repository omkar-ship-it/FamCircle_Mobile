/**
 * The Games tab in the app: Today's Game, games to start together (make a
 * quiz from the library, family trivia, play live), the games, and your games. Mirrors
 * components/Games.tsx on the website.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, Image, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import Animated, { FadeIn, LinearTransition } from "react-native-reanimated";
import { Check, ChevronRight, History, Plus, Trash2, X } from "lucide-react-native";
import { LinearGradient } from "expo-linear-gradient";
import { api, ApiError, first, holdPolls, usePoll, type CircleState, type Person } from "../lib/api";
import { type GameRow, type GamesHub, type Played } from "../lib/gameKinds";
import { C, num } from "../lib/theme";
import { Avatar, Button, Field, Press, Sheet, T, useToast } from "./ui";
import { Ask, GameCard, Reveal, Stepper } from "./Game";
import { SecretArt, SecretMark, SecretRoom } from "./games/Secret100";
import { MorrisArt, MorrisMark, MorrisRoom, SoundToggle } from "./games/Morris";
import { PuliArt, PuliMark, PuliRoom } from "./games/Puli";
import { WordArt, WordMark, WordRoom } from "./games/SecretWord";
import { CardsArt, CardsRoom, CardsStart } from "./games/PlayCards";

type Draft = { text: string; options: string[]; answer: number | null };
const GOAT_ICON = require("../../assets/puli/goat.png");
const TIGER_ICON = require("../../assets/puli/tiger.png");
const MY_TURN = 4_000;
type Start = { kind: "quiz" | "pack" | "trivia" | "secret" | "word" | "morris" | "puli"; pack?: string; title?: string; emoji?: string; questions?: Draft[]; live: boolean };
type Flow = null | { t: "cards" } | { t: "quiz"; live: boolean } | { t: "trivia"; live: boolean } | { t: "live" } | { t: "start"; start: Start };

const STATUS: Record<GameRow["status"], { label: string; tone: string }> = {
  "your-turn": { label: "Your turn", tone: C.brand },
  waiting: { label: "Waiting", tone: C.faint },
  results: { label: "Results", tone: "#c2621a" },
  lobby: { label: "Live · join now", tone: "#e0577a" },
  live: { label: "Live now", tone: "#e0577a" },
};
const Label = ({ children, style }: { children: React.ReactNode; style?: object }) => <T style={[{ fontSize: 12, fontWeight: "600", letterSpacing: 0.9, color: C.faint }, style]}>{children}</T>;

export function GamesTab({ state, me, bell, focusGame, onFocused }: { state: CircleState; me: Person; bell?: React.ReactNode; focusGame?: string | null; onFocused?: () => void }) {
  const insets = useSafeAreaInsets();
  const { data: hub, refresh } = usePoll<GamesHub>(`/api/circles/${state.circle.id}/games`, 20_000);
  const [flow, setFlow] = useState<Flow>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [past, setPast] = useState(false);
  const say = useToast();
  const remove = async (g: GameRow) => {
    setConfirm(null);
    try { await api(`/api/games/${g.id}`, { method: "DELETE" }); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); say(g.createdBy === me.id ? "Game deleted for everyone" : "Removed from your games"); } catch (e) { say((e as Error).message); }
    refresh();
  };
  useEffect(() => {
    if (!focusGame) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpen(focusGame);
    onFocused?.();
  }, [focusGame, onFocused]);
  const triviaReady = (hub?.trivia.calendar ?? 0) + (hub?.trivia.facts ?? 0);
  const quizzes = [
    { e: "✍️", t: "Make a quiz", sub: "Pick questions about you", bg: ["#fff1e0", "#ffd9b0"] as const, go: () => setFlow({ t: "quiz", live: false }) },
    { e: "🧠", t: "Family trivia", sub: triviaReady ? `${triviaReady} ${triviaReady === 1 ? "question" : "questions"} ready` : "About your family", bg: ["#ffe8f0", "#ffc4d8"] as const, go: () => setFlow({ t: "trivia", live: false }) },
  ];
  const secret100 = (live: boolean) => setFlow({ t: "start", start: { kind: "secret", title: "Secret100", emoji: "❓", live } });
  const secretWord = () => setFlow({ t: "start", start: { kind: "word", title: "Secret Word", emoji: "🔤", live: false } });
  // 9 Men's Morris is played live: both of you, on the board, now.
  const morris = () => setFlow({ t: "start", start: { kind: "morris", title: "9 Men's Morris", emoji: "⚪", live: true } });
  const puli = () => setFlow({ t: "start", start: { kind: "puli", title: "Tigers vs Goats", emoji: "🐯", live: true } });
  // Playing now = not finished, with games waiting on me first. Finished ones live in Past games.
  const MINE: GameRow["status"][] = ["your-turn", "lobby", "live"];
  const playing = (hub?.games ?? []).filter((g) => g.status !== "results").sort((x, y) => Number(MINE.includes(y.status)) - Number(MINE.includes(x.status)));
  const recent = (hub?.games ?? []).filter((g) => g.status === "results");
  const list = (rows: GameRow[]) => (
    <View style={{ borderRadius: 22, backgroundColor: "#fff", overflow: "hidden" }}>
      {rows.map((g, i) => (
        <View key={g.id} style={{ flexDirection: "row", alignItems: "center", borderTopWidth: i ? 1 : 0, borderColor: C.line }}>
          <Press scale={0.99} onPress={() => { setPast(false); setOpen(g.id); }} style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 12, paddingLeft: 16, paddingRight: g.status === "results" ? 6 : 16, paddingVertical: 12 }}>
            {g.kind === "secret" ? <SecretMark size={40} /> : g.kind === "word" ? <WordMark size={40} /> : g.kind === "morris" ? <MorrisMark size={40} /> : g.kind === "puli" ? <PuliMark size={40} /> : <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: C.sunk, alignItems: "center", justifyContent: "center" }}><T style={{ fontSize: 20 }}>{g.emoji}</T></View>}
            <View style={{ flex: 1, minWidth: 0 }}>
              <T numberOfLines={1} style={{ fontSize: 15, fontWeight: "600" }}>{g.title}</T>
              <T numberOfLines={1} style={{ fontSize: 12.5, color: C.soft }}>{g.kind === "secret" || g.kind === "word" || g.kind === "morris" || g.kind === "puli" ? `${g.createdBy === me.id ? "You challenged" : `${first(state.members.find((m) => m.id === g.createdBy)?.name)} challenged you`}${g.waitingForSecrets ? ` · waiting for ${g.kind === "word" ? "words" : "numbers"}` : g.live ? " · live" : ""}` : `${g.createdBy === me.id ? "You started it" : `From ${first(state.members.find((m) => m.id === g.createdBy)?.name)}`} · ${g.live ? "live" : `${g.finished} of ${g.players} played`}`}</T>
            </View>
            {confirm !== g.id ? (MINE.includes(g.status)
              ? <View style={{ borderRadius: 999, backgroundColor: g.status === "your-turn" ? C.brand : "#e0577a", paddingHorizontal: 12, paddingVertical: 6 }}><T style={{ fontSize: 12.5, fontWeight: "600", color: "#fff" }}>{g.status === "your-turn" ? "Play" : "Join"}</T></View>
              : <T style={{ fontSize: 12.5, fontWeight: "600", color: STATUS[g.status].tone }}>{(g.kind === "secret" || g.kind === "word" || g.kind === "morris" || g.kind === "puli") && g.status === "waiting" ? "Their turn" : STATUS[g.status].label}</T>) : null}
          </Press>
          {g.status === "results" ? (confirm === g.id ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingRight: 12 }}>
              <Press onPress={() => setConfirm(null)} style={{ paddingHorizontal: 10, paddingVertical: 6 }}><T style={{ fontSize: 12.5, fontWeight: "600", color: C.soft }}>Keep</T></Press>
              <Press onPress={() => remove(g)} style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: "#fdecea" }}><T style={{ fontSize: 12.5, fontWeight: "600", color: "#c0392b" }}>{g.createdBy === me.id ? "Delete" : "Remove"}</T></Press>
            </View>
          ) : (
            <Press accessibilityLabel="Remove game" onPress={() => setConfirm(g.id)} hitSlop={8} style={{ paddingLeft: 4, paddingRight: 16, paddingVertical: 12 }}><Trash2 size={16} color={C.faint} /></Press>
          )) : null}
        </View>
      ))}
    </View>
  );
  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingTop: Math.max(insets.top, 14) + 4, paddingHorizontal: 20, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: C.line, flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: C.bg }}>
        <View style={{ flex: 1 }}>
          <T style={{ fontSize: 28, fontWeight: "700", letterSpacing: -0.9 }}>Games</T>
          <T numberOfLines={1} style={{ marginTop: 1, fontSize: 13, color: C.soft }}>{state.circle.emoji} {state.circle.name} · play together, every day</T>
        </View>
        {bell}
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 32 }}>
        <GameCard state={state} me={me} />
        {playing.length > 0 ? (
          <>
            <Label style={{ marginTop: 22, marginBottom: 10, paddingHorizontal: 6 }}>PLAYING NOW</Label>
            {list(playing)}
          </>
        ) : null}
        <View style={{ marginTop: 24, marginBottom: 10, paddingHorizontal: 6, flexDirection: "row", alignItems: "center" }}>
          <Label style={{ flex: 1 }}>QUIZZES</Label>
          <Press onPress={() => setFlow({ t: "live" })} hitSlop={8} style={{ flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, backgroundColor: "#fde8ee", paddingHorizontal: 10, paddingVertical: 4 }}>
            <T style={{ fontSize: 12.5 }}>⚡</T><T style={{ fontSize: 12.5, fontWeight: "600", color: "#c23a63" }}>Play live</T>
          </Press>
        </View>
        <View style={{ flexDirection: "row", gap: 10 }}>
          {quizzes.map((x) => (
            <Press key={x.t} onPress={x.go} style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 20, backgroundColor: "#fff", padding: 10 }}>
              <LinearGradient colors={x.bg} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 46, height: 46, borderRadius: 15, alignItems: "center", justifyContent: "center" }}><T allowFontScaling={false} style={{ fontSize: 24 }}>{x.e}</T></LinearGradient>
              <View style={{ flex: 1, minWidth: 0 }}>
                <T numberOfLines={1} style={{ fontSize: 14.5, fontWeight: "600" }}>{x.t}</T>
                <T numberOfLines={2} style={{ marginTop: 1, fontSize: 12, lineHeight: 15, color: C.soft }}>{x.sub}</T>
              </View>
            </Press>
          ))}
        </View>
        <Label style={{ marginTop: 24, marginBottom: 10, paddingHorizontal: 6 }}>GAMES</Label>
        {/* PlayCards gets the wide spot; the rest two by two, so every picture is big and every name fits. */}
        <WideTile art={(w, h) => <CardsArt w={w} h={h} />} name="PlayCards" sub="Live card game for the family · couples too" onPress={() => setFlow({ t: "cards" })} />
        <View style={{ flexDirection: "row", gap: 12, marginTop: 16 }}>
          <GameTile art={(w) => <SecretArt size={w} />} name="Secret100" sub="Guess the number" onPress={() => secret100(false)} />
          <GameTile art={(w) => <WordArt size={w} />} name="Secret Word" sub="Guess the word" onPress={secretWord} />
        </View>
        <View style={{ flexDirection: "row", gap: 12, marginTop: 16 }}>
          <GameTile art={(w) => <MorrisArt size={w} />} name="9 Men's Morris" sub="Daadi · strategy" onPress={morris} />
          <GameTile art={(w) => <PuliArt size={w} />} name="Tigers vs Goats" sub="Puli Meka · strategy" onPress={puli} />
        </View>
        {recent.length > 0 ? (
          <Press onPress={() => setPast(true)} style={{ marginTop: 22, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 6, paddingVertical: 8 }}>
            <History size={17} color={C.soft} />
            <T style={{ flex: 1, fontSize: 14.5, fontWeight: "500", color: C.soft }}>Past games</T>
            <T style={[{ fontSize: 13.5, color: C.faint }, num]}>{recent.length}</T>
            <ChevronRight size={17} color={C.faint} />
          </Press>
        ) : null}
      </ScrollView>

      <Sheet open={past} onClose={() => { setPast(false); setConfirm(null); }} title="Past games">
        <View style={{ paddingBottom: 12 }}>{recent.length ? list(recent) : <T style={{ fontSize: 14, color: C.soft }}>Nothing here yet.</T>}</View>
      </Sheet>
      <QuizSheet circleId={state.circle.id} open={flow?.t === "quiz"} onClose={() => setFlow(null)} onNext={(title, questions) => setFlow({ t: "start", start: { kind: "quiz", title, emoji: "✍️", questions, live: flow?.t === "quiz" && flow.live } })} />
      <TriviaSheet open={flow?.t === "trivia"} onClose={() => setFlow(null)} circleId={state.circle.id} hub={hub} onChanged={refresh} onNext={() => setFlow({ t: "start", start: { kind: "trivia", title: "Family trivia", emoji: "🧠", live: flow?.t === "trivia" && flow.live } })} />
      <Sheet open={flow?.t === "live"} onClose={() => setFlow(null)} title="Play live">
        <T style={{ paddingBottom: 12, fontSize: 14, lineHeight: 19, color: C.soft }}>Everyone plays at the same time on their own phone, 20 seconds a question, scores after each one. What shall we play?</T>
        <View style={{ gap: 8, paddingBottom: 8 }}>
          {[
            { e: "🧠", t: "Family trivia", go: () => setFlow({ t: "trivia", live: true }) },
            { e: "✍️", t: "Make a quiz first", go: () => setFlow({ t: "quiz", live: true }) },
          ].map((x) => (
            <Press key={x.t} onPress={x.go} style={{ flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 18, backgroundColor: "#fff", borderWidth: 1, borderColor: C.line, paddingHorizontal: 16, paddingVertical: 14 }}>
              <T style={{ fontSize: 24 }}>{x.e}</T><T style={{ flex: 1, fontSize: 15.5, fontWeight: "600" }}>{x.t}</T>
            </Press>
          ))}
        </View>
      </Sheet>
      <CardsStart open={flow?.t === "cards"} onClose={() => setFlow(null)} circleId={state.circle.id} others={state.members.filter((m) => m.id !== me.id)} hub={hub} onStarted={(id) => { setFlow(null); refresh(); setOpen(id); }} />
      <StartSheet open={flow?.t === "start"} start={flow?.t === "start" ? flow.start : null} onClose={() => setFlow(null)} state={state} me={me} onStarted={(id) => { setFlow(null); refresh(); setOpen(id); }} />
      <GameSheet id={open} me={me} onClose={() => { setOpen(null); refresh(); }} onSwitch={(id) => { refresh(); setOpen(id); }} />
    </View>
  );
}

/** A game in the Games grid: its picture, its name underneath. */
/** A game that gets a whole row: wide picture, name underneath. */
function WideTile({ art, name, sub, onPress }: { art: (w: number, h: number) => React.ReactNode; name: string; sub: string; onPress: () => void }) {
  const [w, setW] = useState(0);
  const h = Math.round(w / 2.1);
  return (
    <Press onPress={onPress} haptic scale={0.97} accessibilityRole="button" accessibilityLabel={`${name}, ${sub}`}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))} style={{ height: h || 150, borderRadius: 24, overflow: "hidden", backgroundColor: C.sunk }}>{w > 0 ? art(w, h) : null}</View>
      <T numberOfLines={1} style={{ marginTop: 8, paddingHorizontal: 2, fontSize: 14.5, fontWeight: "700", letterSpacing: -0.2 }}>{name}</T>
      <T numberOfLines={1} style={{ paddingHorizontal: 2, fontSize: 12, color: C.soft }}>{sub}</T>
    </Press>
  );
}

function GameTile({ art, name, sub, onPress }: { art: (w: number) => React.ReactNode; name: string; sub: string; onPress: () => void }) {
  const [w, setW] = useState(0);
  return (
    <Press onPress={onPress} haptic scale={0.96} accessibilityRole="button" accessibilityLabel={`${name}, ${sub}`} style={{ flex: 1, minWidth: 0 }}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))} style={{ aspectRatio: 1, borderRadius: 24, overflow: "hidden", backgroundColor: C.sunk }}>{w > 0 ? art(w) : null}</View>
      <T numberOfLines={1} style={{ marginTop: 8, paddingHorizontal: 2, fontSize: 14.5, fontWeight: "700", letterSpacing: -0.2 }}>{name}</T>
      <T numberOfLines={1} style={{ paddingHorizontal: 2, fontSize: 12, color: C.soft }}>{sub}</T>
    </Press>
  );
}

type LibItem = { text: string; options: string[] };
type Topic = { id: string; title: string; emoji: string; items: LibItem[] };
const topicsCache = new Map<string, Topic[]>();

/**
 * Make a quiz in two easy steps: pick questions from the library (or let it pick
 * five), then tap your own answer to each. Writing or editing a question is
 * there if you want it, never in the way.
 */
function QuizSheet({ open, onClose, onNext, circleId }: { open: boolean; onClose: () => void; circleId: string; onNext: (title: string, q: Draft[]) => void }) {
  const say = useToast();
  const blank = (): Draft => ({ text: "", options: ["", ""], answer: null });
  const [step, setStep] = useState<"pick" | "answer">("pick");
  const [title, setTitle] = useState("");
  const [qs, setQs] = useState<Draft[]>([]);
  const [editing, setEditing] = useState<number | null>(null);
  const [topics, setTopics] = useState<Topic[] | null>(() => topicsCache.get(circleId) ?? null);
  const [topic, setTopic] = useState<string | null>(null);
  useEffect(() => {
    if (!open || topicsCache.has(circleId)) return;
    api<{ topics: Topic[] }>(`/api/quiz-library?circle=${circleId}`).then((d) => { topicsCache.set(circleId, d.topics); setTopics(d.topics); }).catch(() => {});
  }, [open, circleId]);
  const current = topic ?? topics?.[0]?.id;
  const items = topics?.find((t) => t.id === current)?.items ?? [];
  const picked = new Set(qs.map((q) => q.text));
  const fromLib = (it: LibItem): Draft => ({ text: it.text, options: [...it.options], answer: null });
  const toggle = (it: LibItem) => {
    if (picked.has(it.text)) { setQs((x) => x.filter((q) => q.text !== it.text)); return; }
    if (qs.length >= 10) { say("Up to 10 questions."); return; }
    Haptics.selectionAsync().catch(() => {});
    setQs((x) => [...x, fromLib(it)]);
  };
  const pickFive = () => {
    const left = items.filter((i) => !picked.has(i.text)).map((i) => ({ i, r: Math.random() })).sort((a, b) => a.r - b.r).map((x) => x.i);
    const n = Math.min(5, 10 - qs.length, left.length);
    if (!n) { say(qs.length >= 10 ? "Up to 10 questions." : "You've picked them all here. Try another topic."); return; }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setQs((x) => [...x, ...left.slice(0, n).map(fromLib)]);
  };
  const writeOwn = () => { if (qs.length >= 10) { say("Up to 10 questions."); return; } setEditing(qs.length); setQs((x) => [...x, blank()]); setStep("answer"); };
  const set = (i: number, d: Partial<Draft>) => setQs((x) => x.map((q, k) => (k === i ? { ...q, ...d } : q)));
  const close = () => { setStep("pick"); setEditing(null); onClose(); };
  const next = () => {
    const ready = qs.filter((q) => q.text.trim() || q.options.some((o) => o.trim()));
    for (const [i, q] of ready.entries()) {
      if (!q.text.trim()) return say(`Question ${i + 1} needs words.`);
      if (q.options.filter((o) => o.trim()).length < 2) return say(`Question ${i + 1} needs at least 2 answers.`);
      if (q.answer === null || !q.options[q.answer]?.trim()) return say(`Tap your answer for question ${i + 1}.`);
    }
    if (!ready.length) return say("Add a question.");
    onNext(title.trim(), ready.map((q) => { const opts = q.options.map((o) => o.trim()); const kept = opts.filter(Boolean); return { text: q.text.trim(), options: kept, answer: kept.indexOf(opts[q.answer!]) }; }));
    setQs([]); setTitle(""); setStep("pick"); setEditing(null);
  };
  const answered = qs.filter((q) => q.answer !== null).length;
  const footer = step === "pick"
    ? <View style={{ paddingHorizontal: 20, paddingTop: 8 }}><Button title={qs.length ? `Next: your answers · ${qs.length} picked` : "Tap questions to pick them"} disabled={!qs.length} onPress={() => setStep("answer")} /></View>
    : <View style={{ paddingHorizontal: 20, paddingTop: 8 }}><Button title={answered < qs.length ? `Next · ${answered} of ${qs.length} answered` : "Next: choose who plays"} onPress={next} /></View>;
  return (
    <Sheet open={open} onClose={close} title={step === "pick" ? "Make a quiz" : "Your answers"} tall footer={footer}>
      {step === "pick" ? (
        <View>
          <T style={{ fontSize: 14, lineHeight: 19, color: C.soft }}>Pick questions about you. Your family guesses what you&apos;d say.</T>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12, marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
            {(topics ?? []).map((t) => (
              <Press key={t.id} onPress={() => setTopic(t.id)} style={{ borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, backgroundColor: current === t.id ? C.brand : "#fff", borderWidth: current === t.id ? 0 : 1, borderColor: C.line }}>
                <T style={{ fontSize: 13.5, fontWeight: "500", color: current === t.id ? "#fff" : C.ink }}>{t.emoji} {t.title}</T>
              </Press>
            ))}
          </ScrollView>
          <View style={{ marginTop: 12, flexDirection: "row", gap: 8 }}>
            <Press onPress={pickFive} style={{ flex: 1, alignItems: "center", justifyContent: "center", borderRadius: 16, paddingVertical: 12, backgroundColor: C.brandSoft }}><T style={{ fontSize: 14.5, fontWeight: "600", color: C.brandInk }}>🎲 Pick 5 for me</T></Press>
            <Press onPress={writeOwn} style={{ flex: 1, alignItems: "center", justifyContent: "center", borderRadius: 16, paddingVertical: 12, borderWidth: 1, borderColor: C.line }}><T style={{ fontSize: 14.5, fontWeight: "600", color: C.brand }}>✍️ Write your own</T></Press>
          </View>
          {!topics ? <View style={{ marginTop: 16, height: 160, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.7)" }} /> : (
            <View style={{ marginTop: 12, gap: 8 }}>
              {items.map((it) => {
                const on = picked.has(it.text);
                return (
                  <Press key={it.text} scale={0.99} accessibilityState={{ selected: on }} onPress={() => toggle(it)} style={{ flexDirection: "row", alignItems: "flex-start", gap: 12, borderRadius: 16, backgroundColor: on ? "#e8f5ee" : "#fff", borderWidth: on ? 2 : 1, borderColor: on ? "#2e9e6e" : C.line, paddingHorizontal: 14, paddingVertical: 12 }}>
                    <View style={{ flex: 1 }}>
                      <T style={{ fontSize: 14.5, fontWeight: "500", lineHeight: 20 }}>{it.text}</T>
                      <T style={{ marginTop: 2, fontSize: 12.5, lineHeight: 17, color: C.faint }}>{it.options.join(" · ")}</T>
                    </View>
                    <View style={{ marginTop: 2, width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: on ? "#2e9e6e" : C.brandSoft }}>{on ? <Check size={14} color="#fff" strokeWidth={3} /> : <Plus size={14} color={C.brandInk} strokeWidth={2.6} />}</View>
                  </Press>
                );
              })}
            </View>
          )}
        </View>
      ) : (
        <View>
          <Press onPress={() => { setEditing(null); setStep("pick"); }} style={{ alignSelf: "flex-start", paddingVertical: 4 }}><T style={{ fontSize: 14, fontWeight: "600", color: C.brand }}>← Pick more questions</T></Press>
          <Field value={title} onChangeText={setTitle} maxLength={60} placeholder="Name it (optional)" style={{ marginTop: 8 }} />
          <T style={{ marginTop: 12, fontSize: 13.5, lineHeight: 18, color: C.soft }}>Tap your answer to each one. That&apos;s what your family has to guess.</T>
          <View style={{ marginTop: 8, gap: 10 }}>
            {qs.map((q, i) => (
              <View key={i} style={{ borderRadius: 20, backgroundColor: "#fff", borderWidth: 1, borderColor: C.line, padding: 14 }}>
                <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
                  <View style={{ marginTop: 1, width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: q.answer !== null ? "#2e9e6e" : C.sunk }}>{q.answer !== null ? <Check size={13} color="#fff" strokeWidth={3} /> : <T style={{ fontSize: 12, fontWeight: "700", color: C.soft }}>{i + 1}</T>}</View>
                  {editing === i ? <Field value={q.text} onChangeText={(v) => set(i, { text: v })} maxLength={140} placeholder="e.g. What's my favourite sweet?" style={{ flex: 1, paddingVertical: 8 }} /> : <T style={{ flex: 1, fontSize: 15, fontWeight: "600", lineHeight: 20 }}>{q.text}</T>}
                  <Press onPress={() => setEditing(editing === i ? null : i)} hitSlop={6} style={{ paddingHorizontal: 4 }}><T style={{ fontSize: 13, fontWeight: "600", color: C.brand }}>{editing === i ? "Done" : "Edit"}</T></Press>
                  <Press accessibilityLabel="Remove question" onPress={() => { setEditing(null); setQs((x) => x.filter((_, k) => k !== i)); }} hitSlop={6}><Trash2 size={16} color={C.faint} /></Press>
                </View>
                {editing === i ? (
                  <View style={{ marginTop: 8, gap: 6, paddingLeft: 32 }}>
                    {q.options.map((o, k) => (
                      <View key={k} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <Press accessibilityLabel="My answer" onPress={() => set(i, { answer: k })} style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: q.answer === k ? "#2e9e6e" : C.line, backgroundColor: q.answer === k ? "#2e9e6e" : "#fff", alignItems: "center", justifyContent: "center" }}>
                          {q.answer === k ? <Check size={15} color="#fff" strokeWidth={3} /> : null}
                        </Press>
                        <Field value={o} onChangeText={(v) => set(i, { options: q.options.map((x, n) => (n === k ? v : x)) })} maxLength={60} placeholder={`Answer ${k + 1}`} style={{ flex: 1, paddingVertical: 9 }} />
                        {q.options.length > 2 ? <Press accessibilityLabel="Remove answer" onPress={() => set(i, { options: q.options.filter((_, n) => n !== k), answer: q.answer === k ? null : q.answer !== null && q.answer > k ? q.answer - 1 : q.answer })}><X size={16} color={C.faint} /></Press> : null}
                      </View>
                    ))}
                    {q.options.length < 4 ? <Press onPress={() => set(i, { options: [...q.options, ""] })} style={{ paddingLeft: 36, paddingVertical: 4 }}><T style={{ fontSize: 13, fontWeight: "500", color: C.brand }}>+ Add an answer</T></Press> : null}
                  </View>
                ) : (
                  <View style={{ marginTop: 10, paddingLeft: 32, flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                    {q.options.map((o, k) => {
                      const on = q.answer === k;
                      return (
                        <Press key={k} onPress={() => { Haptics.selectionAsync().catch(() => {}); set(i, { answer: k }); }} style={{ flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: on ? "#2e9e6e" : C.sunk }}>
                          {on ? <Check size={14} color="#fff" strokeWidth={3} /> : null}
                          <T style={{ fontSize: 14, fontWeight: "500", color: on ? "#fff" : C.ink }}>{o}</T>
                        </Press>
                      );
                    })}
                  </View>
                )}
              </View>
            ))}
          </View>
          {qs.length < 10 ? <Press onPress={writeOwn} style={{ marginTop: 10, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: 16, paddingVertical: 12, borderWidth: 1, borderColor: C.line }}><Plus size={16} color={C.brand} /><T style={{ fontSize: 14.5, fontWeight: "600", color: C.brand }}>Write another question</T></Press> : null}
        </View>
      )}
    </Sheet>
  );
}

type Fact = { id: string; question: string; mine: boolean; answer?: string };

/** Family trivia: what's ready, the facts, and adding one. */
function TriviaSheet({ open, onClose, circleId, hub, onChanged, onNext }: { open: boolean; onClose: () => void; circleId: string; hub: GamesHub | null; onChanged: () => void; onNext: () => void }) {
  const say = useToast();
  const [facts, setFacts] = useState<Fact[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState(""), [a, setA] = useState(""), [w, setW] = useState(["", "", ""]);
  const load = useCallback(() => api<{ facts: Fact[] }>(`/api/circles/${circleId}/facts`).then((d) => setFacts(d.facts)).catch(() => {}), [circleId]);
  useEffect(() => { if (open) load(); }, [open, load]);
  const add = async () => {
    try {
      await api(`/api/circles/${circleId}/facts`, { body: { question: q, answer: a, wrong: w } });
      say("Fact added"); setQ(""); setA(""); setW(["", "", ""]); setAdding(false); load(); onChanged();
    } catch (e) { say((e as Error).message); }
  };
  const remove = async (id: string) => { await api(`/api/circles/${circleId}/facts/${id}`, { method: "DELETE" }).catch(() => {}); load(); onChanged(); };
  const ready = (hub?.trivia.calendar ?? 0) + (facts?.length ?? hub?.trivia.facts ?? 0);
  return (
    <Sheet open={open} onClose={onClose} title="Family trivia" tall>
      <T style={{ fontSize: 14, lineHeight: 19, color: C.soft }}>Questions about your own family: birthdays and anniversaries from your calendar, and facts anyone adds. <T style={{ fontWeight: "700", color: C.ink }}>{ready} ready.</T></T>
      {adding ? (
        <View style={{ marginTop: 12, gap: 8, borderRadius: 20, backgroundColor: "#fff", borderWidth: 1, borderColor: C.line, padding: 14 }}>
          <Field autoFocus value={q} onChangeText={setQ} maxLength={140} placeholder="Question, e.g. What was Nanna's first job?" />
          <Field value={a} onChangeText={setA} maxLength={60} placeholder="The right answer" style={{ borderColor: "#2e9e6e", borderWidth: 1.5 }} />
          {w.map((x, i) => <Field key={i} value={x} onChangeText={(v) => setW(w.map((y, k) => (k === i ? v : y)))} maxLength={60} placeholder={i ? "Another wrong answer (optional)" : "A wrong answer"} />)}
          <View style={{ flexDirection: "row", gap: 8, paddingTop: 4 }}>
            <Button title="Cancel" kind="ghost" onPress={() => setAdding(false)} style={{ flex: 1 }} />
            <Button title="Add fact" onPress={add} disabled={!q.trim() || !a.trim() || !w.some((x) => x.trim())} style={{ flex: 1 }} />
          </View>
        </View>
      ) : (
        <Press onPress={() => setAdding(true)} style={{ marginTop: 12, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: 16, backgroundColor: C.brandSoft, paddingVertical: 12 }}><Plus size={16} color={C.brandInk} /><T style={{ fontSize: 14.5, fontWeight: "600", color: C.brandInk }}>Add a family fact</T></Press>
      )}
      {facts && facts.length ? (
        <View style={{ marginTop: 12, borderRadius: 18, backgroundColor: "#fff", borderWidth: 1, borderColor: C.line, overflow: "hidden" }}>
          {facts.map((f, i) => (
            <View key={f.id} style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderColor: C.line }}>
              <View style={{ flex: 1 }}>
                <T style={{ fontSize: 14, lineHeight: 19 }}>{f.question}</T>
                {f.mine && f.answer ? <T style={{ fontSize: 12, color: C.faint }}>Answer: {f.answer}</T> : null}
              </View>
              {f.mine ? <Press accessibilityLabel="Remove fact" onPress={() => remove(f.id)}><Trash2 size={15} color={C.faint} /></Press> : null}
            </View>
          ))}
        </View>
      ) : null}
      <T style={{ marginTop: 8, fontSize: 12.5, lineHeight: 17, color: C.faint }}>Answers to facts stay hidden from everyone except whoever added them, so nobody&apos;s spoilt.</T>
      <Button title={ready < 3 ? `Add ${3 - ready} more to play` : "Next: choose who plays"} disabled={ready < 3} onPress={onNext} style={{ marginTop: 12, marginBottom: 8 }} />
    </Sheet>
  );
}

/** Secret100 bets: the loser owes the winner one of these (or something of their own). */
const STAKES = ["🍦 Ice cream", "☕ Chai", "🍫 Chocolate", "🍽️ Dishes duty"];

/** Who plays, and how: in their own time or live, right now. */
function StartSheet({ open, start, onClose, state, me, onStarted }: { open: boolean; start: Start | null; onClose: () => void; state: CircleState; me: Person; onStarted: (id: string) => void }) {
  const say = useToast();
  const others = state.members.filter((m) => m.id !== me.id);
  const [picked, setPicked] = useState<string[] | null>(null);
  const [live, setLive] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [stake, setStake] = useState("");
  const [own, setOwn] = useState(false);
  const [side, setSide] = useState<"goats" | "tigers" | null>(null);
  const duel = start?.kind === "secret" || start?.kind === "word" || start?.kind === "morris" || start?.kind === "puli";
  const chosen = picked ?? (duel ? (others.length === 1 ? [others[0].id] : []) : others.map((m) => m.id));
  // 9 Men's Morris is live only, so there's nothing to choose.
  const liveOnly = start?.kind === "morris" || start?.kind === "puli";
  const isLive = liveOnly || (live ?? start?.live ?? false);
  const reset = () => { setPicked(null); setLive(null); setStake(""); setOwn(false); setSide(null); };
  const close = () => { reset(); onClose(); };
  const go = async () => {
    if (!start) return;
    setBusy(true);
    try {
      const r = await api<{ id: string }>(`/api/circles/${state.circle.id}/games`, { body: { kind: start.kind, pack: start.pack, title: start.title, questions: start.questions, players: chosen, live: isLive, ...(duel && stake.trim() ? { stake: stake.trim() } : {}), ...(start.kind === "puli" && side ? { side } : {}) }, retry: duel });
      say(start.kind === "morris" || start.kind === "puli" ? "Challenge sent! Waiting for them on the board." : start.kind === "word" ? "Challenge sent! Lock in your secret word." : duel ? "Challenge sent! Lock in your secret number." : isLive ? "Live game ready. Start when everyone's in." : "Sent! Everyone can play whenever they like.");
      reset();
      onStarted(r.id);
    } catch (e) { say((e as Error).message); }
    setBusy(false);
  };
  return (
    <Sheet open={open} onClose={close} title={start ? `${start.emoji ?? ""} ${start.title ?? ""}`.trim() : "Start"}>
      {start?.kind === "puli" ? <T style={{ paddingBottom: 14, fontSize: 14, lineHeight: 19, color: C.soft }}>Tigers and goats, played live. One of you has 3 tigers, the other 15 goats. Tigers jump goats to catch them; goats work together to trap every tiger. Catch 6 goats, or trap all the tigers, to win.</T> : null}
      {start?.kind === "morris" ? <T style={{ paddingBottom: 14, fontSize: 14, lineHeight: 19, color: C.soft }}>The classic Daadi board. Take turns placing your 9 pieces, then slide them. Three in a row is a mill: take one of theirs. Leave them with 2 pieces, or no moves, to win.</T> : null}
      {start?.kind === "word" ? <T style={{ paddingBottom: 14, fontSize: 14, lineHeight: 19, color: C.soft }}>You each lock a secret 5-letter word, then take turns guessing the other&apos;s. Every guess colours each letter: 🟩 right place, 🟨 in the word somewhere else, ⬜ not in it. Crack theirs first to win.</T> : null}
      {start?.kind === "secret" ? <T style={{ paddingBottom: 14, fontSize: 14, lineHeight: 19, color: C.soft }}>You each lock a secret number from 1 to 100, then take turns guessing the other&apos;s. Every guess gets ⬆️ higher or ⬇️ lower. Crack theirs first to win.</T> : null}
      <Label>{duel ? "WHO DO YOU CHALLENGE?" : "WHO PLAYS"}</Label>
      <View style={{ marginTop: 8, flexDirection: "row", flexWrap: "wrap" }}>
        {others.map((m) => {
          const on = chosen.includes(m.id);
          return (
            <Press key={m.id} onPress={() => setPicked(duel ? [m.id] : on ? chosen.filter((x) => x !== m.id) : [...chosen, m.id])} style={{ width: "25%", alignItems: "center", gap: 4, paddingVertical: 8, opacity: on ? 1 : 0.45 }}>
              <View>
                <Avatar p={m} size={46} />
                {on ? <View style={{ position: "absolute", right: -2, bottom: -2, width: 20, height: 20, borderRadius: 10, backgroundColor: C.brand, borderWidth: 2, borderColor: C.bg, alignItems: "center", justifyContent: "center" }}><Check size={11} color="#fff" strokeWidth={3} /></View> : null}
              </View>
              <T numberOfLines={1} style={{ fontSize: 12.5, fontWeight: "500" }}>{first(m.name)}</T>
            </Press>
          );
        })}
      </View>
      <T style={{ marginTop: 4, fontSize: 12.5, lineHeight: 17, color: C.faint }}>{duel ? "Just the two of you: only you two see this game." : `${start?.kind === "quiz" ? "You made it, so you'll watch the answers come in." : "You play too."} Only the people picked see this game.`}</T>
      {start?.kind === "puli" ? <>
        <Label style={{ marginTop: 20 }}>YOU PLAY AS</Label>
        <View style={{ marginTop: 8, flexDirection: "row", gap: 8 }}>
          {([["goats", "Goats", "15 · move first"], ["tigers", "Tigers", "3 · hunt"], [null, "Surprise me", "Swap from last game"]] as const).map(([v, t, sub]) => (
            <Press key={t} onPress={() => setSide(v)} style={{ flex: 1, alignItems: "center", gap: 3, borderRadius: 16, backgroundColor: "#fff", borderWidth: 1.5, borderColor: side === v ? C.brand : C.line, paddingVertical: 12, paddingHorizontal: 6 }}>
              {v ? <Image source={v === "goats" ? GOAT_ICON : TIGER_ICON} style={{ width: 34, height: 34 }} /> : <T style={{ fontSize: 28, lineHeight: 34 }}>🎲</T>}
              <T style={{ fontSize: 14, fontWeight: "600" }}>{t}</T>
              <T style={{ fontSize: 11.5, lineHeight: 14, color: C.soft, textAlign: "center" }}>{sub}</T>
            </Press>
          ))}
        </View>
      </> : null}
      {!liveOnly ? <>
      <Label style={{ marginTop: 20 }}>HOW</Label>
      <View style={{ marginTop: 8, flexDirection: "row", gap: 8 }}>
        {(duel ? [{ v: false, t: "Anytime", sub: "Take turns whenever you open the app" }, { v: true, t: "Live now ⚡", sub: "Both of you, right now" }] : [{ v: false, t: "Anytime", sub: "Everyone plays when they like" }, { v: true, t: "Live now ⚡", sub: "Together, 20 s a question" }]).map((o) => (
          <Press key={o.t} onPress={() => setLive(o.v)} style={{ flex: 1, borderRadius: 16, backgroundColor: "#fff", borderWidth: 1.5, borderColor: isLive === o.v ? C.brand : C.line, padding: 12 }}>
            <T style={{ fontSize: 14.5, fontWeight: "600" }}>{o.t}</T>
            <T style={{ fontSize: 12.5, lineHeight: 16, color: C.soft }}>{o.sub}</T>
          </Press>
        ))}
      </View>
      </> : null}
      {duel ? (
        <>
          <Label style={{ marginTop: 20 }}>PLAYING FOR (OPTIONAL)</Label>
          <View style={{ marginTop: 8, flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {STAKES.map((x) => {
              const on = !own && stake === x;
              return <Press key={x} onPress={() => { setOwn(false); setStake(on ? "" : x); }} style={{ borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: on ? "#fff3d6" : "#fff", borderWidth: 1.5, borderColor: on ? "#e0a526" : C.line }}><T style={{ fontSize: 13.5, fontWeight: "500" }}>{x}</T></Press>;
            })}
            <Press onPress={() => { setOwn(!own); setStake(""); }} style={{ borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: own ? "#fff3d6" : "#fff", borderWidth: 1.5, borderColor: own ? "#e0a526" : C.line }}><T style={{ fontSize: 13.5, fontWeight: "500" }}>✏️ Your own</T></Press>
          </View>
          {own ? <TextInput autoFocus value={stake} onChangeText={(t) => setStake(t.slice(0, 40))} maxLength={40} placeholder="e.g. Pizza on Friday" placeholderTextColor={C.faint} accessibilityLabel="What you're playing for" style={{ marginTop: 8, height: 48, borderRadius: 14, backgroundColor: "#fff", borderWidth: 1.5, borderColor: C.line, paddingHorizontal: 14, fontSize: 15, color: C.ink }} /> : null}
          <T style={{ marginTop: 6, fontSize: 12.5, lineHeight: 17, color: C.faint }}>{stake.trim() ? `Whoever loses owes the winner: ${stake.trim()}` : "Just for fun, or add a little treat for the winner."}</T>
        </>
      ) : null}
      <Button title={busy ? "Starting…" : duel ? (chosen.length ? `Challenge ${first(others.find((m) => m.id === chosen[0])?.name)}` : "Pick someone to challenge") : isLive ? "Open the live game" : `Send to ${chosen.length} ${chosen.length === 1 ? "person" : "people"}`} onPress={go} disabled={busy || !chosen.length} style={{ marginTop: 20, marginBottom: 8 }} />
    </Sheet>
  );
}

/** One game: play it, wait, see results; or the live room. */
function GameSheet({ id, me, onClose, onSwitch }: { id: string | null; me: Person; onClose: () => void; onSwitch: (id: string) => void }) {
  const say = useToast();
  const [g, setG] = useState<Played | null>(null);
  const [busy, setBusy] = useState(false);
  const [offset, setOffset] = useState(0);
  // A reply is used only if nothing newer was shown since it was asked for: a slow
  // refresh can never undo a guess you've just made.
  const shown = useRef(0);
  const [retrying, setRetrying] = useState(false);
  const take = useCallback((x: Played) => { shown.current++; setOffset(Date.parse(x.serverNow) - Date.now()); setG(x); }, []);
  const asking = useRef(false);
  const moving = useRef(false);
  useEffect(() => { moving.current = busy; }, [busy]);
  // One refresh at a time, none while your own move is on its way, and a failed one is just skipped.
  const load = useCallback(async (now = false) => {
    if (!id || asking.current || (!now && moving.current)) return;
    asking.current = true;
    const at = shown.current;
    try { const x = await api<Played>(`/api/games/${id}`, { quick: true }); if (shown.current === at) take(x); } catch { /* the next tick tries again */ } finally { asking.current = false; }
  }, [id, take]);
  // Opening a game: loads once per game, not every time the list behind it redraws.
  const latest = useRef({ say, onClose, meId: me.id });
  useEffect(() => { latest.current = { say, onClose, meId: me.id }; });
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRetrying(false);
    if (!id) { setG(null); return; }
    let stop = false;
    (async () => {
      // A weak connection gets a few tries; only a game that really isn't there closes the sheet.
      for (let tries = 0; !stop; tries++) {
        try {
          const got = await api<Played>(`/api/games/${id}`, { quick: true });
          if (stop) return;
          const meId = latest.current.meId;
          // Live: you're in the room as soon as you open it.
          if (got.live && got.kind !== "secret" && got.kind !== "word" && got.kind !== "morris" && got.kind !== "puli" && got.players.includes(meId) && !got.joined.includes(meId) && got.phase !== "done") take(await api<Played>(`/api/games/${id}/join`, { body: {} }));
          else take(got);
          return;
        } catch (e) {
          if (stop) return;
          const gone = e instanceof ApiError && (e.status === 404 || e.status === 403);
          setRetrying(true);
          if (gone || tries >= 3) { latest.current.say(gone ? "Game not found." : (e as Error).message); latest.current.onClose(); return; }
          await new Promise((r) => setTimeout(r, 1200 * (tries + 1)));
        }
      }
    })();
    return () => { stop = true; };
  }, [id, take]);
  // While a game is open, the screens behind it (map, circle, alerts) stop refreshing: the phone
  // only works on the game. They catch up a moment after it closes.
  useEffect(() => { if (id) return holdPolls(); }, [id]);
  // Check often while the other person moves. On my own turn nothing changes, but a light check
  // every 4 s keeps the connection alive: some networks (Jio) silently drop one left idle, and a
  // move sent over a dropped connection hangs.
  const every = !g || g.phase === "done" ? 0 : g.kind === "secret" ? (g.secret?.turn === me.id ? MY_TURN : 1000) : g.kind === "word" ? (g.word?.turn === me.id ? MY_TURN : 1000) : g.kind === "morris" ? (g.morris?.turn === me.id ? MY_TURN : 800) : g.kind === "puli" ? (g.puli?.turn === me.id ? MY_TURN : 800) : g.kind === "cards" ? 1000 : g.live ? 1500 : 5000;
  useEffect(() => {
    if (!every) return;
    const t = setInterval(() => load(), every);
    // Back in the app: catch up straight away (timers sleep while it's in the background).
    const sub = AppState.addEventListener("change", (st) => { if (st === "active") load(true); });
    return () => { clearInterval(t); sub.remove(); };
  }, [every, load]);
  const name = (uid: string) => (uid === me.id ? "You" : first(g?.people.find((p) => p.id === uid)?.name ?? "Someone"));
  const host = g?.createdBy === me.id;
  const player = g ? g.players.includes(me.id) : false;
  const [sure, setSure] = useState(false);
  const canRemove = Boolean(g && (host || g.phase === "done"));
  const close = () => { setSure(false); onClose(); };
  const remove = async () => {
    if (!g) return;
    if (!sure) { setSure(true); return; }
    try { await api(`/api/games/${g.id}`, { method: "DELETE" }); say(host ? "Game deleted for everyone" : "Removed from your games"); close(); } catch (e) { say((e as Error).message); setSure(false); }
  };
  const sendAll = async (answers: string[]) => {
    if (!g) return;
    setBusy(true);
    try { const r = await api<{ game: Played }>(`/api/games/${g.id}/answer`, { body: { answers } }); take(r.game); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); say(r.game.phase === "done" ? "🎉 Everyone's in! See the results." : "Done! Results open when everyone has played."); } catch (e) { say((e as Error).message); }
    setBusy(false);
  };
  const sendOne = async (v: string) => {
    if (!g) return;
    setBusy(true);
    try { const r = await api<{ game: Played }>(`/api/games/${g.id}/answer`, { body: { i: g.step, v } }); take(r.game); } catch (e) { say((e as Error).message); load(true); }
    setBusy(false);
  };
  const secretMove = async (b: { lock: number } | { guess: number }) => {
    if (!g) return false;
    setBusy(true);
    let ok = false;
    try {
      // Safe to resend: the server spots a guess or lock it already has (`at` = the turn it's for).
      const r = await api<{ game: Played }>(`/api/games/${g.id}/answer`, { body: "guess" in b ? { ...b, at: g.step } : b, retry: true, quick: true });
      take(r.game); ok = true;
      if (r.game.secret?.winner) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    } catch (e) { say((e as Error).message); load(true); }
    setBusy(false);
    return ok;
  };
  const wordMove = async (b: { lock: string } | { guess: string }) => {
    if (!g) return false;
    setBusy(true);
    let ok = false;
    try {
      // Safe to resend: the server spots a guess or lock it already has (`at` = the turn it's for).
      const r = await api<{ game: Played }>(`/api/games/${g.id}/answer`, { body: "guess" in b ? { ...b, at: g.step } : b, retry: true, quick: true });
      take(r.game); ok = true;
      if (r.game.word?.winner === me.id) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    } catch (e) { say((e as Error).message); load(true); }
    setBusy(false);
    return ok;
  };
  /** Secret Word: would this word be accepted as a secret? (null = yes, else why not). Changes nothing. */
  const gid = g?.id;
  const wordCheck = useCallback(async (w: string) => {
    if (!gid) return "Try again.";
    try { await api(`/api/games/${gid}/answer`, { body: { lock: w, check: true }, quick: true }); return null; } catch (e) { return (e as Error).message; }
  }, [gid]);
  const morrisMove = async (move: string, at: number) => {
    if (!g) return false;
    setBusy(true);
    let ok = false;
    try {
      // Safe to resend: the server spots a move it already has (`at` = the turn it's for).
      const r = await api<{ game: Played }>(`/api/games/${g.id}/answer`, { body: { move, at }, retry: true, quick: true });
      take(r.game); ok = true;
      if ((r.game.morris?.end && r.game.morris.winner === me.id) || (r.game.puli?.end && r.game.puli.winner === me.id)) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (e) { say((e as Error).message); load(true); }
    setBusy(false);
    return ok;
  };
  const rematch = async (side?: "goats" | "tigers") => {
    if (!g) return;
    setBusy(true);
    try { const r = await api<{ id: string }>(`/api/circles/${g.circleId}/games`, { body: { kind: g.kind === "morris" || g.kind === "puli" || g.kind === "word" ? g.kind : "secret", players: g.players.filter((p) => p !== me.id), live: g.live, stake: g.stake ?? undefined, ...(side ? { side } : {}) }, retry: true }); say(g.kind === "morris" || g.kind === "puli" ? "Rematch! Fresh board." : g.kind === "word" ? "Rematch sent! Lock in a new word." : "Rematch sent! Lock in a new number."); onSwitch(r.id); } catch (e) { say((e as Error).message); }
    setBusy(false);
  };
  /** PlayCards: one action on the card in play (or a star). Safe to resend: tied to the moment it was for. */
  const cardsAct = async (b: { card: string; to?: string; turn?: number }) => {
    if (!g?.cards) return false;
    setBusy(true);
    let ok = false;
    try { const r = await api<{ game: Played }>(`/api/games/${g.id}/answer`, { body: { ...b, at: g.cards.current?.step }, retry: true, quick: true }); take(r.game); ok = true; Haptics.impactAsync(b.card === "done" || b.card === "star" ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => {}); } catch (e) { say((e as Error).message); load(true); }
    setBusy(false);
    return ok;
  };
  const cardsAgain = async () => {
    if (!g?.cards) return;
    setBusy(true);
    try { const r = await api<{ id: string }>(`/api/circles/${g.circleId}/games`, { body: { kind: "cards", players: g.players.filter((p) => p !== me.id), cats: g.cards.cats.map((x) => x.id), rounds: g.cards.rounds } }); say("New table ready. Deal when everyone's in."); onSwitch(r.id); } catch (e) { say((e as Error).message); }
    setBusy(false);
  };
  const next = async () => { if (!g) return; setBusy(true); await api<Played>(`/api/games/${g.id}/next`, { body: {} }).then(take).catch((e) => say((e as Error).message)); setBusy(false); };
  return (
    <Sheet open={Boolean(id)} onClose={close} title={g ? (g.kind === "secret" || g.kind === "word" || g.kind === "morris" || g.kind === "puli" ? g.title : `${g.emoji} ${g.title}`) : "Game"} tall full={g?.kind === "morris" || g?.kind === "puli"} action={g?.kind === "morris" || g?.kind === "puli" ? <SoundToggle /> : undefined}>
      {!g ? (
        <View style={{ height: 160, alignItems: "center", justifyContent: "center", gap: 10 }}>
          <ActivityIndicator color={C.ink} />
          <T style={{ fontSize: 14, color: C.faint }}>{retrying ? "Weak connection. Still trying…" : "Opening the game…"}</T>
        </View>
      ) : g.kind === "secret" && g.secret ? (
        <SecretRoom key={g.id} g={g} me={me} busy={busy} name={name} onMove={secretMove} onRematch={() => rematch()} />
      ) : g.kind === "word" && g.word ? (
        <WordRoom key={g.id} g={g} me={me} busy={busy} name={name} onMove={wordMove} onCheck={wordCheck} onRematch={() => rematch()} />
      ) : g.kind === "puli" && g.puli ? (
        <PuliRoom key={g.id} g={g} me={me} busy={busy} name={name} onMove={morrisMove} onRematch={rematch} />
      ) : g.kind === "morris" && g.morris ? (
        <MorrisRoom key={g.id} g={g} me={me} busy={busy} name={name} onMove={morrisMove} onRematch={() => rematch()} />
      ) : g.kind === "cards" && g.cards ? (
        <CardsRoom key={g.id} g={g} me={me} busy={busy} name={name} offset={offset} onAct={cardsAct} onStart={next} onAgain={cardsAgain} />
      ) : g.live ? (
        <LiveRoom g={g} me={me} host={host} player={player} busy={busy} offset={offset} name={name} onAnswer={sendOne} onNext={next} />
      ) : g.phase === "done" ? (
        <Results g={g} me={me} name={name} />
      ) : player && !g.mine ? (
        <Stepper questions={g.questions} people={g.people} meId={me.id} busy={busy} onDone={sendAll} />
      ) : (
        <Waiting g={g} name={name} host={host} />
      )}
      {g && canRemove ? (
        <Press onPress={remove} style={{ marginTop: 24, marginBottom: 8, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 }}>
          <Trash2 size={14} color={sure ? "#c0392b" : C.faint} />
          <T style={{ fontSize: 13, fontWeight: "500", color: sure ? "#c0392b" : C.faint }}>{sure ? (host ? "Tap again to delete it for everyone" : "Tap again to remove it") : host ? "Delete this game" : "Remove from my games"}</T>
        </Press>
      ) : null}
    </Sheet>
  );
}

function Faces({ g, ids, name, dim }: { g: Played; ids: string[]; name: (id: string) => string; dim: (id: string) => boolean }) {
  return (
    <View style={{ marginTop: 14, flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 14 }}>
      {ids.map((p) => { const who = g.people.find((x) => x.id === p); return who ? <View key={p} style={{ alignItems: "center", gap: 4, opacity: dim(p) ? 0.35 : 1 }}><Avatar p={who} size={44} /><T style={{ fontSize: 12 }}>{name(p)}</T></View> : null; })}
    </View>
  );
}

function Waiting({ g, name, host }: { g: Played; name: (id: string) => string; host: boolean }) {
  const left = g.players.filter((p) => !g.finished.includes(p));
  return (
    <View style={{ paddingTop: 4 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><Check size={17} color={C.brand} /><T style={{ fontSize: 15, fontWeight: "600", color: C.brand }}>{host && g.kind === "quiz" ? "Your quiz is out" : "You're done!"}</T></View>
      <T style={{ marginTop: 4, fontSize: 14, lineHeight: 19, color: C.soft }}>Results open when everyone has played. Waiting for {left.map(name).join(", ")}.</T>
      <Faces g={g} ids={g.players} name={name} dim={(p) => !g.finished.includes(p)} />
    </View>
  );
}

function Scoreboard({ g, name }: { g: Played; name: (id: string) => string }) {
  if (!g.scores?.length) return null;
  const medal = ["🥇", "🥈", "🥉"];
  return (
    <View style={{ marginTop: 10, borderRadius: 18, backgroundColor: "#fff", borderWidth: 1, borderColor: C.line, overflow: "hidden" }}>
      {g.scores.map((s, i) => { const who = g.people.find((p) => p.id === s.userId); return (
        <Animated.View key={s.userId} layout={LinearTransition.springify()} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderColor: C.line }}>
          <View style={{ width: 24, alignItems: "center" }}>{s.score > 0 && i < 3 ? <T style={{ fontSize: 16 }}>{medal[i]}</T> : <T style={{ fontSize: 13, color: C.faint }}>{i + 1}</T>}</View>
          {who ? <Avatar p={who} size={30} /> : null}
          <T style={{ flex: 1, fontSize: 14.5, fontWeight: "500" }}>{name(s.userId)}</T>
          <T style={[{ fontSize: 15, fontWeight: "700" }, num]}>{s.score}</T>
        </Animated.View>
      ); })}
    </View>
  );
}

function Results({ g, me, name }: { g: Played; me: Person; name: (id: string) => string }) {
  return (
    <View>
      <T style={{ fontSize: 15, fontWeight: "600" }}>🎉 Everyone played!</T>
      {g.scored ? <><Label style={{ marginTop: 14 }}>SCORES</Label><Scoreboard g={g} name={name} /></> : null}
      <Label style={{ marginTop: 20 }}>ANSWERS</Label>
      {g.answers ? <Reveal questions={g.questions} answers={g.answers} meId={me.id} members={g.people} name={name} /> : null}
    </View>
  );
}

/** Live: lobby, the open question with its clock, the reveal, the podium. */
function LiveRoom({ g, me, host, player, busy, offset, name, onAnswer, onNext }: { g: Played; me: Person; host: boolean; player: boolean; busy: boolean; offset: number; name: (id: string) => string; onAnswer: (v: string) => void; onNext: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (g.phase !== "question") return;
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, [g.phase]);
  const inRoom = g.players.filter((p) => g.joined.includes(p));
  if (g.phase === "lobby") {
    return (
      <View style={{ paddingTop: 8, alignItems: "center" }}>
        <T style={{ fontSize: 54 }}>{g.emoji}</T>
        <T style={{ fontSize: 15, color: C.soft }}>{g.count} questions · 20 seconds each</T>
        <Label style={{ marginTop: 20 }}>IN THE ROOM · {inRoom.length} OF {g.players.length}</Label>
        <Faces g={g} ids={g.players} name={name} dim={(p) => !g.joined.includes(p)} />
        {host ? (
          <Button title={inRoom.some((p) => p !== me.id) ? "Start the game" : "Waiting for someone to join…"} onPress={onNext} disabled={busy || !inRoom.some((p) => p !== me.id)} style={{ marginTop: 24, alignSelf: "stretch" }} />
        ) : (
          <T style={{ marginTop: 24, fontSize: 14.5, fontWeight: "500", color: C.soft }}>Waiting for {name(g.createdBy)} to start…</T>
        )}
      </View>
    );
  }
  if (g.phase === "done") {
    return (
      <View>
        <T style={{ paddingTop: 4, textAlign: "center", fontSize: 17, fontWeight: "600" }}>{g.scored ? "🏆 Final scores" : "🎉 That's the game!"}</T>
        {g.scored ? <Scoreboard g={g} name={name} /> : null}
        <Label style={{ marginTop: 20 }}>ALL ANSWERS</Label>
        {g.answers ? <Reveal questions={g.questions} answers={g.answers} meId={me.id} members={g.people} name={name} /> : null}
      </View>
    );
  }
  const q = g.questions[g.step];
  const left = Math.max(0, (Date.parse(g.stepAt ?? g.serverNow) + g.liveSecs * 1000 - (now + offset)) / 1000);
  const mineNow = g.mine?.[g.step] != null;
  const last = g.step >= g.count - 1;
  const red = left < 5;
  return (
    <View>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Label style={{ flex: 1 }}>QUESTION {g.step + 1} OF {g.count}</Label>
        {g.phase === "question" ? <T style={[{ fontSize: 15, fontWeight: "700", color: red ? C.sos : C.ink }, num]}>{Math.ceil(left)}s</T> : null}
      </View>
      {g.phase === "question" ? <View style={{ marginTop: 8, height: 6, borderRadius: 3, backgroundColor: C.line, overflow: "hidden" }}><View style={{ height: 6, width: `${(left / g.liveSecs) * 100}%`, borderRadius: 3, backgroundColor: red ? C.sos : C.brand }} /></View> : null}
      <Animated.View key={`${g.step}-${g.phase}`} entering={FadeIn.duration(220)}>
        {g.phase === "question" ? (
          <>
            <T style={{ marginTop: 12, fontSize: 21, fontWeight: "600", lineHeight: 28 }}>{q?.text}</T>
            {player && !mineNow && q ? (
              <Ask key={g.step} q={q} people={g.people} meId={me.id} busy={busy} onAnswer={onAnswer} />
            ) : (
              <View style={{ marginTop: 20, borderRadius: 18, backgroundColor: "#fff", borderWidth: 1, borderColor: C.line, padding: 16, alignItems: "center" }}>
                <T style={{ fontSize: 15, fontWeight: "600" }}>{player ? "✓ Locked in" : "Answers are coming in…"}</T>
                <T style={{ marginTop: 2, fontSize: 13.5, color: C.soft }}>{g.answeredNow.length} of {inRoom.length} answered</T>
              </View>
            )}
            {host ? <Press onPress={onNext} disabled={busy} style={{ marginTop: 16, alignItems: "center" }}><T style={{ fontSize: 13, fontWeight: "500", color: C.faint }}>Skip this question</T></Press> : null}
          </>
        ) : (
          <>
            {g.answers && q ? <Reveal questions={[q]} from={g.step} answers={g.answers} meId={me.id} members={g.people} name={name} /> : null}
            {g.questions.slice(0, g.step + 1).some((x) => x.answer !== undefined) ? <><Label style={{ marginTop: 18 }}>SCORES</Label><Scoreboard g={g} name={name} /></> : null}
            {host ? <Button title={last ? "See final scores" : "Next question"} onPress={onNext} disabled={busy} style={{ marginTop: 18 }} /> : <T style={{ marginTop: 18, textAlign: "center", fontSize: 14, color: C.soft }}>{name(g.createdBy)} will move on in a moment…</T>}
          </>
        )}
      </Animated.View>
    </View>
  );
}
