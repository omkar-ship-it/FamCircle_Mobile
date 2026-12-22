/**
 * The Games tab in the app: Today's Game, games to start together (make a
 * quiz, festival packs, family trivia, play live), and your games. Mirrors
 * components/Games.tsx on the website.
 */
import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import Animated, { cancelAnimation, Easing, FadeIn, FlipInYRight, LinearTransition, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming, ZoomIn } from "react-native-reanimated";
import { BookOpen, Check, ChevronRight, Plus, Trash2, X } from "lucide-react-native";
import { api, first, usePoll, type CircleState, type Person } from "../lib/api";
import { secretRange, type GameRow, type GamesHub, type Played } from "../lib/gameKinds";
import { LinearGradient } from "expo-linear-gradient";
import { C, num } from "../lib/theme";
import { Avatar, Button, Field, Press, Sheet, T, useToast } from "./ui";
import { Ask, GameCard, Reveal, Stepper } from "./Game";

type Draft = { text: string; options: string[]; answer: number | null };
type Start = { kind: "quiz" | "pack" | "trivia" | "secret"; pack?: string; title?: string; emoji?: string; questions?: Draft[]; live: boolean };
type Flow = null | { t: "quiz"; live: boolean } | { t: "trivia"; live: boolean } | { t: "live" } | { t: "start"; start: Start };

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
  const pack = hub?.packs[0];
  const triviaReady = (hub?.trivia.calendar ?? 0) + (hub?.trivia.facts ?? 0);
  const tiles = [
    { e: "✍️", t: "Make a quiz", sub: "Your own questions", go: () => setFlow({ t: "quiz", live: false }) },
    { e: pack?.emoji ?? "🎆", t: pack?.title ?? "Festival pack", sub: pack ? `${pack.count} questions` : "", go: () => pack && setFlow({ t: "start", start: { kind: "pack", pack: pack.id, title: pack.title, emoji: pack.emoji, live: false } }) },
    { e: "🧠", t: "Family trivia", sub: triviaReady ? `${triviaReady} questions` : "About your family", go: () => setFlow({ t: "trivia", live: false }) },
  ];
  const secret100 = (live: boolean) => setFlow({ t: "start", start: { kind: "secret", title: "Secret100", emoji: "❓", live } });
  // Games waiting on me go to the top; everything else sits under Recent.
  const MINE: GameRow["status"][] = ["your-turn", "lobby", "live"];
  const yourMove = hub?.games.filter((g) => MINE.includes(g.status)) ?? [];
  const recent = hub?.games.filter((g) => !MINE.includes(g.status)) ?? [];
  const list = (rows: GameRow[]) => (
    <View style={{ borderRadius: 22, backgroundColor: "#fff", overflow: "hidden" }}>
      {rows.map((g, i) => (
        <View key={g.id} style={{ flexDirection: "row", alignItems: "center", borderTopWidth: i ? 1 : 0, borderColor: C.line }}>
          <Press scale={0.99} onPress={() => setOpen(g.id)} style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 12, paddingLeft: 16, paddingRight: g.status === "results" ? 6 : 16, paddingVertical: 12 }}>
            {g.kind === "secret" ? <SecretMark size={40} /> : <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: C.sunk, alignItems: "center", justifyContent: "center" }}><T style={{ fontSize: 20 }}>{g.emoji}</T></View>}
            <View style={{ flex: 1, minWidth: 0 }}>
              <T numberOfLines={1} style={{ fontSize: 15, fontWeight: "600" }}>{g.title}</T>
              <T numberOfLines={1} style={{ fontSize: 12.5, color: C.soft }}>{g.kind === "secret" ? `${g.createdBy === me.id ? "You challenged" : `${first(state.members.find((m) => m.id === g.createdBy)?.name)} challenged you`}${g.live ? " · live" : ""}` : `${g.createdBy === me.id ? "You started it" : `From ${first(state.members.find((m) => m.id === g.createdBy)?.name)}`} · ${g.live ? "live" : `${g.finished} of ${g.players} played`}`}</T>
            </View>
            {confirm !== g.id ? (MINE.includes(g.status)
              ? <View style={{ borderRadius: 999, backgroundColor: g.status === "your-turn" ? C.brand : "#e0577a", paddingHorizontal: 12, paddingVertical: 6 }}><T style={{ fontSize: 12.5, fontWeight: "600", color: "#fff" }}>{g.status === "your-turn" ? "Play" : "Join"}</T></View>
              : <T style={{ fontSize: 12.5, fontWeight: "600", color: STATUS[g.status].tone }}>{STATUS[g.status].label}</T>) : null}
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
        {yourMove.length > 0 ? (
          <>
            <View style={{ marginTop: 20, marginBottom: 10, paddingHorizontal: 6, flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Label>YOUR MOVE</Label>
              <View style={{ minWidth: 18, height: 18, borderRadius: 9, backgroundColor: C.brand, alignItems: "center", justifyContent: "center", paddingHorizontal: 5 }}><T style={[{ fontSize: 11, fontWeight: "700", color: "#fff" }, num]}>{yourMove.length}</T></View>
            </View>
            {list(yourMove)}
          </>
        ) : null}
        <Label style={{ marginTop: 22, marginBottom: 10, paddingHorizontal: 6 }}>GAMES</Label>
        <SecretTile onPress={() => secret100(false)} />
        <Label style={{ marginTop: 22, marginBottom: 10, paddingHorizontal: 6 }}>QUIZZES</Label>
        <View style={{ flexDirection: "row", gap: 10 }}>
          {tiles.map((x) => (
            <Press key={x.t} onPress={x.go} style={{ flex: 1, minWidth: 0, borderRadius: 20, backgroundColor: "#fff", padding: 12 }}>
              <T style={{ fontSize: 24 }}>{x.e}</T>
              <T numberOfLines={2} style={{ marginTop: 6, fontSize: 14, lineHeight: 18, fontWeight: "600" }}>{x.t}</T>
              <T numberOfLines={2} style={{ marginTop: 2, fontSize: 12, lineHeight: 15, color: C.soft }}>{x.sub}</T>
            </Press>
          ))}
        </View>
        <Press onPress={() => setFlow({ t: "live" })} style={{ marginTop: 10, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 20, backgroundColor: "#fff", paddingHorizontal: 14, paddingVertical: 12 }}>
          <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: "#fde8ee", alignItems: "center", justifyContent: "center" }}><T style={{ fontSize: 20 }}>⚡</T></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T style={{ fontSize: 14.5, fontWeight: "600" }}>Play live</T>
            <T numberOfLines={1} style={{ fontSize: 12.5, color: C.soft }}>Any quiz, everyone at once, right now</T>
          </View>
          <ChevronRight size={18} color={C.faint} />
        </Press>
        {recent.length > 0 ? (
          <>
            <Label style={{ marginTop: 22, marginBottom: 10, paddingHorizontal: 6 }}>RECENT</Label>
            {list(recent)}
          </>
        ) : null}
      </ScrollView>

      <QuizSheet circleId={state.circle.id} open={flow?.t === "quiz"} onClose={() => setFlow(null)} onNext={(title, questions) => setFlow({ t: "start", start: { kind: "quiz", title, emoji: "✍️", questions, live: flow?.t === "quiz" && flow.live } })} />
      <TriviaSheet open={flow?.t === "trivia"} onClose={() => setFlow(null)} circleId={state.circle.id} hub={hub} onChanged={refresh} onNext={() => setFlow({ t: "start", start: { kind: "trivia", title: "Family trivia", emoji: "🧠", live: flow?.t === "trivia" && flow.live } })} />
      <Sheet open={flow?.t === "live"} onClose={() => setFlow(null)} title="Play live">
        <T style={{ paddingBottom: 12, fontSize: 14, lineHeight: 19, color: C.soft }}>Everyone plays at the same time on their own phone, 20 seconds a question, scores after each one. What shall we play?</T>
        <View style={{ gap: 8, paddingBottom: 8 }}>
          {[
            ...(pack ? [{ e: pack.emoji, t: pack.title, go: () => setFlow({ t: "start", start: { kind: "pack", pack: pack.id, title: pack.title, emoji: pack.emoji, live: true } }) }] : []),
            { e: "🧠", t: "Family trivia", go: () => setFlow({ t: "trivia", live: true }) },
            { e: "✍️", t: "Make a quiz first", go: () => setFlow({ t: "quiz", live: true }) },
            { e: "❓", t: "Secret100 (1 vs 1)", go: () => secret100(true) },
          ].map((x) => (
            <Press key={x.t} onPress={x.go} style={{ flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 18, backgroundColor: "#fff", borderWidth: 1, borderColor: C.line, paddingHorizontal: 16, paddingVertical: 14 }}>
              <T style={{ fontSize: 24 }}>{x.e}</T><T style={{ flex: 1, fontSize: 15.5, fontWeight: "600" }}>{x.t}</T>
            </Press>
          ))}
        </View>
      </Sheet>
      <StartSheet open={flow?.t === "start"} start={flow?.t === "start" ? flow.start : null} onClose={() => setFlow(null)} state={state} me={me} onStarted={(id) => { setFlow(null); refresh(); setOpen(id); }} />
      <GameSheet id={open} me={me} onClose={() => { setOpen(null); refresh(); }} onSwitch={(id) => { refresh(); setOpen(id); }} />
    </View>
  );
}

/** Write a quiz: up to 10 questions, 2–4 answers, tap the right one. */
function QuizSheet({ open, onClose, onNext, circleId }: { open: boolean; onClose: () => void; circleId: string; onNext: (title: string, q: Draft[]) => void }) {
  const say = useToast();
  const blank = (): Draft => ({ text: "", options: ["", ""], answer: null });
  const [title, setTitle] = useState("");
  const [qs, setQs] = useState<Draft[]>([blank()]);
  const [browsing, setBrowsing] = useState(false);
  const set = (i: number, d: Partial<Draft>) => setQs((x) => x.map((q, k) => (k === i ? { ...q, ...d } : q)));
  /** From the library: fills an empty question first, else adds one (up to 10). */
  const addFromLibrary = (item: LibItem) => {
    const d: Draft = { text: item.text, options: [...item.options], answer: null };
    setQs((x) => {
      const empty = x.findIndex((q) => !q.text.trim() && q.options.every((o) => !o.trim()));
      if (empty >= 0) return x.map((q, k) => (k === empty ? d : q));
      return x.length >= 10 ? x : [...x, d];
    });
  };
  const added = new Set(qs.map((q) => q.text.trim()).filter(Boolean));
  const next = () => {
    const ready = qs.filter((q) => q.text.trim() || q.options.some((o) => o.trim()));
    for (const [i, q] of ready.entries()) {
      if (!q.text.trim()) return say(`Question ${i + 1} needs words.`);
      if (q.options.filter((o) => o.trim()).length < 2) return say(`Question ${i + 1} needs at least 2 answers.`);
      if (q.answer === null || !q.options[q.answer]?.trim()) return say(`Tap the right answer for question ${i + 1}.`);
    }
    if (!ready.length) return say("Add a question.");
    onNext(title.trim(), ready.map((q) => { const opts = q.options.map((o) => o.trim()); const kept = opts.filter(Boolean); return { text: q.text.trim(), options: kept, answer: kept.indexOf(opts[q.answer!]) }; }));
  };
  return (
    <Sheet open={open} onClose={() => { setBrowsing(false); onClose(); }} title={browsing ? "Add from library" : "Make a quiz"} tall footer={browsing ? <Button title={added.size ? `Done · ${added.size} in your quiz` : "Back to my quiz"} onPress={() => setBrowsing(false)} /> : undefined}>
      {browsing ? <Library circleId={circleId} added={added} full={qs.length >= 10 && !qs.some((q) => !q.text.trim())} onAdd={addFromLibrary} /> : <>
      <Field value={title} onChangeText={setTitle} maxLength={60} placeholder="Name it, e.g. How well do you know me?" />
      <View style={{ marginTop: 12, gap: 12 }}>
        {qs.map((q, i) => (
          <View key={i} style={{ borderRadius: 20, backgroundColor: "#fff", borderWidth: 1, borderColor: C.line, padding: 14 }}>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <Label style={{ flex: 1 }}>QUESTION {i + 1}</Label>
              {qs.length > 1 ? <Press accessibilityLabel="Remove question" onPress={() => setQs((x) => x.filter((_, k) => k !== i))}><Trash2 size={16} color={C.faint} /></Press> : null}
            </View>
            <Field value={q.text} onChangeText={(v) => set(i, { text: v })} maxLength={140} placeholder="e.g. What's my favourite sweet?" style={{ marginTop: 8 }} />
            <View style={{ marginTop: 8, gap: 6 }}>
              {q.options.map((o, k) => (
                <View key={k} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Press accessibilityLabel="Right answer" onPress={() => set(i, { answer: k })} style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: q.answer === k ? "#2e9e6e" : C.line, backgroundColor: q.answer === k ? "#2e9e6e" : "#fff", alignItems: "center", justifyContent: "center" }}>
                    {q.answer === k ? <Check size={15} color="#fff" strokeWidth={3} /> : null}
                  </Press>
                  <Field value={o} onChangeText={(v) => set(i, { options: q.options.map((x, n) => (n === k ? v : x)) })} maxLength={60} placeholder={`Answer ${k + 1}`} style={{ flex: 1, paddingVertical: 9 }} />
                  {q.options.length > 2 ? <Press accessibilityLabel="Remove answer" onPress={() => set(i, { options: q.options.filter((_, n) => n !== k), answer: q.answer === k ? null : q.answer !== null && q.answer > k ? q.answer - 1 : q.answer })}><X size={16} color={C.faint} /></Press> : null}
                </View>
              ))}
              {q.options.length < 4 ? <Press onPress={() => set(i, { options: [...q.options, ""] })} style={{ paddingLeft: 36, paddingVertical: 4 }}><T style={{ fontSize: 13, fontWeight: "500", color: C.brand }}>+ Add an answer</T></Press> : null}
            </View>
            <T style={{ marginTop: 4, paddingLeft: 36, fontSize: 12, color: C.faint }}>Tap the circle next to the right answer.</T>
          </View>
        ))}
      </View>
      <View style={{ marginTop: 12, flexDirection: "row", gap: 8 }}>
        <Press onPress={() => setBrowsing(true)} style={{ flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: 16, paddingVertical: 12, backgroundColor: C.brandSoft }}><BookOpen size={16} color={C.brandInk} /><T style={{ fontSize: 14.5, fontWeight: "600", color: C.brandInk }}>Add from library</T></Press>
        <Press disabled={qs.length >= 10} onPress={() => setQs((x) => [...x, blank()])} style={{ flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: 16, paddingVertical: 12, borderWidth: 1, borderColor: C.line, opacity: qs.length >= 10 ? 0.4 : 1 }}><Plus size={16} color={C.brand} /><T style={{ fontSize: 14.5, fontWeight: "600", color: C.brand }}>Write my own</T></Press>
      </View>
      <Button title="Next: choose who plays" onPress={next} style={{ marginTop: 12, marginBottom: 8 }} />
      </>}
    </Sheet>
  );
}

type LibItem = { text: string; options: string[] };
type Topic = { id: string; title: string; emoji: string; items: LibItem[] };
const topicsCache = new Map<string, Topic[]>();

/** The question library: pick a topic, tap questions to add them to your quiz. */
function Library({ circleId, added, full, onAdd }: { circleId: string; added: Set<string>; full: boolean; onAdd: (item: LibItem) => void }) {
  const [topics, setTopics] = useState<Topic[] | null>(() => topicsCache.get(circleId) ?? null);
  const [topic, setTopic] = useState<string | null>(null);
  useEffect(() => {
    if (topicsCache.has(circleId)) return;
    api<{ topics: Topic[] }>(`/api/quiz-library?circle=${circleId}`).then((d) => { topicsCache.set(circleId, d.topics); setTopics(d.topics); }).catch(() => {});
  }, [circleId]);
  const current = topic ?? topics?.[0]?.id;
  const items = topics?.find((t) => t.id === current)?.items ?? [];
  return (
    <View>
      <T style={{ fontSize: 13.5, lineHeight: 18, color: C.soft }}>Tap questions to add them. You can change the answers, then mark the right one.</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12, marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
        {(topics ?? []).map((t) => (
          <Press key={t.id} onPress={() => setTopic(t.id)} style={{ borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, backgroundColor: current === t.id ? C.brand : "#fff", borderWidth: current === t.id ? 0 : 1, borderColor: C.line }}>
            <T style={{ fontSize: 13.5, fontWeight: "500", color: current === t.id ? "#fff" : C.ink }}>{t.emoji} {t.title}</T>
          </Press>
        ))}
      </ScrollView>
      {!topics ? <View style={{ marginTop: 16, height: 160, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.7)" }} /> : (
        <View style={{ marginTop: 12, gap: 8 }}>
          {items.map((it) => {
            const on = added.has(it.text);
            return (
              <Press key={it.text} disabled={on || full} scale={0.99} onPress={() => { Haptics.selectionAsync().catch(() => {}); onAdd(it); }} style={{ flexDirection: "row", alignItems: "flex-start", gap: 12, borderRadius: 16, backgroundColor: "#fff", borderWidth: 1, borderColor: C.line, paddingHorizontal: 14, paddingVertical: 12, opacity: !on && full ? 0.5 : 1 }}>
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

/** Who plays, and how: in their own time or live, right now. */
function StartSheet({ open, start, onClose, state, me, onStarted }: { open: boolean; start: Start | null; onClose: () => void; state: CircleState; me: Person; onStarted: (id: string) => void }) {
  const say = useToast();
  const others = state.members.filter((m) => m.id !== me.id);
  const [picked, setPicked] = useState<string[] | null>(null);
  const [live, setLive] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const duel = start?.kind === "secret";
  const chosen = picked ?? (duel ? (others.length === 1 ? [others[0].id] : []) : others.map((m) => m.id));
  const isLive = live ?? start?.live ?? false;
  const close = () => { setPicked(null); setLive(null); onClose(); };
  const go = async () => {
    if (!start) return;
    setBusy(true);
    try {
      const r = await api<{ id: string }>(`/api/circles/${state.circle.id}/games`, { body: { kind: start.kind, pack: start.pack, title: start.title, questions: start.questions, players: chosen, live: isLive } });
      say(duel ? "Challenge sent! Lock in your secret number." : isLive ? "Live game ready. Start when everyone's in." : "Sent! Everyone can play whenever they like.");
      setPicked(null); setLive(null);
      onStarted(r.id);
    } catch (e) { say((e as Error).message); }
    setBusy(false);
  };
  return (
    <Sheet open={open} onClose={close} title={start ? `${start.emoji ?? ""} ${start.title ?? ""}`.trim() : "Start"}>
      {duel ? <T style={{ paddingBottom: 14, fontSize: 14, lineHeight: 19, color: C.soft }}>You each lock a secret number from 1 to 100, then take turns guessing the other&apos;s. Every guess gets ⬆️ higher or ⬇️ lower. Crack theirs first to win.</T> : null}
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
      <Label style={{ marginTop: 20 }}>HOW</Label>
      <View style={{ marginTop: 8, flexDirection: "row", gap: 8 }}>
        {(duel ? [{ v: false, t: "Anytime", sub: "Take turns whenever. We'll tell you when it's yours" }, { v: true, t: "Live now ⚡", sub: "Both of you, right now" }] : [{ v: false, t: "Anytime", sub: "Everyone plays when they like" }, { v: true, t: "Live now ⚡", sub: "Together, 20 s a question" }]).map((o) => (
          <Press key={o.t} onPress={() => setLive(o.v)} style={{ flex: 1, borderRadius: 16, backgroundColor: "#fff", borderWidth: 1.5, borderColor: isLive === o.v ? C.brand : C.line, padding: 12 }}>
            <T style={{ fontSize: 14.5, fontWeight: "600" }}>{o.t}</T>
            <T style={{ fontSize: 12.5, lineHeight: 16, color: C.soft }}>{o.sub}</T>
          </Press>
        ))}
      </View>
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
  const take = useCallback((x: Played) => { setOffset(Date.parse(x.serverNow) - Date.now()); setG(x); }, []);
  const load = useCallback(async () => { if (!id) return; await api<Played>(`/api/games/${id}`).then(take).catch(() => {}); }, [id, take]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!id) { setG(null); return; }
    let stop = false;
    (async () => {
      const got = await api<Played>(`/api/games/${id}`).catch(() => null);
      if (stop) return;
      if (!got) { say("Game not found."); onClose(); return; }
      // Live: you're in the room as soon as you open it.
      if (got.live && got.kind !== "secret" && got.players.includes(me.id) && !got.joined.includes(me.id) && got.phase !== "done") take(await api<Played>(`/api/games/${id}/join`, { body: {} }));
      else take(got);
    })();
    return () => { stop = true; };
  }, [id, me.id, take, say, onClose]);
  useEffect(() => {
    if (!id || !g || g.phase === "done") return;
    const t = setInterval(load, g.kind === "secret" ? 2000 : g.live ? 1500 : 5000);
    return () => clearInterval(t);
  }, [id, g, load]);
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
    try { const r = await api<{ game: Played }>(`/api/games/${g.id}/answer`, { body: { i: g.step, v } }); take(r.game); } catch (e) { say((e as Error).message); load(); }
    setBusy(false);
  };
  const secretMove = async (b: { lock: number } | { guess: number }) => {
    if (!g) return false;
    setBusy(true);
    let ok = false;
    try {
      const r = await api<{ game: Played }>(`/api/games/${g.id}/answer`, { body: b });
      take(r.game); ok = true;
      if (r.game.secret?.winner) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    } catch (e) { say((e as Error).message); load(); }
    setBusy(false);
    return ok;
  };
  const rematch = async () => {
    if (!g) return;
    setBusy(true);
    try { const r = await api<{ id: string }>(`/api/circles/${g.circleId}/games`, { body: { kind: "secret", players: g.players.filter((p) => p !== me.id), live: g.live } }); say("Rematch sent! Lock in a new number."); onSwitch(r.id); } catch (e) { say((e as Error).message); }
    setBusy(false);
  };
  const next = async () => { if (!g) return; setBusy(true); await api<Played>(`/api/games/${g.id}/next`, { body: {} }).then(take).catch((e) => say((e as Error).message)); setBusy(false); };
  return (
    <Sheet open={Boolean(id)} onClose={close} title={g ? (g.kind === "secret" ? g.title : `${g.emoji} ${g.title}`) : "Game"} tall>
      {!g ? <View style={{ height: 160 }} /> : g.kind === "secret" && g.secret ? (
        <SecretRoom key={g.id} g={g} me={me} busy={busy} name={name} onMove={secretMove} onRematch={rematch} />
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

const ARENA = ["#211843", "#45297f", "#8456e0"] as const;
const DEEP = ["#8b5cf6", "#4c2a99"] as const;
const PURPLE = "#7b4fc9";
const GOLD = "#facc15";

/** The Secret100 mark: a glossy purple square with a big question mark. */
function SecretMark({ size = 40 }: { size?: number }) {
  return (
    <LinearGradient colors={DEEP} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: size, height: size, borderRadius: size * 0.32, alignItems: "center", justifyContent: "center", borderBottomWidth: size * 0.07, borderBottomColor: "rgba(0,0,0,.22)" }}>
      <T style={{ color: "#fff", fontSize: size * 0.6, lineHeight: size * 0.72, fontWeight: "900" }}>?</T>
    </LinearGradient>
  );
}

/** The Secret100 banner in Games: full width while it's the only game (2-up squares once more arrive). */
function SecretTile({ onPress }: { onPress: () => void }) {
  const bob = useSharedValue(0);
  useEffect(() => { bob.value = withRepeat(withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.quad) }), -1, true); }, [bob]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateY: -5 * bob.value }, { rotate: "10deg" }] }));
  const b = useAnimatedStyle(() => ({ transform: [{ translateY: 4 * bob.value }, { rotate: "-8deg" }] }));
  return (
    <Press onPress={onPress} haptic scale={0.97}>
      <LinearGradient colors={ARENA} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ minHeight: 108, borderRadius: 24, padding: 16, overflow: "hidden", flexDirection: "row", alignItems: "center", gap: 14 }}>
        <T style={{ position: "absolute", right: -8, top: -46, fontSize: 150, lineHeight: 170, fontWeight: "900", color: "rgba(255,255,255,.08)" }}>?</T>
        <Animated.View style={[{ position: "absolute", right: "9%", top: "18%", borderRadius: 9, backgroundColor: "rgba(255,255,255,.15)", paddingHorizontal: 8, paddingVertical: 2 }, a]}><T style={{ color: "#fff", fontSize: 13, fontWeight: "700" }}>37</T></Animated.View>
        <Animated.View style={[{ position: "absolute", right: "23%", bottom: "16%", borderRadius: 9, backgroundColor: "rgba(255,255,255,.10)", paddingHorizontal: 8, paddingVertical: 2 }, b]}><T style={{ color: "rgba(255,255,255,.8)", fontSize: 12, fontWeight: "700" }}>82</T></Animated.View>
        <SecretMark size={52} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T style={{ color: "#fff", fontSize: 19, fontWeight: "800", letterSpacing: -0.4 }}>Secret100</T>
          <T style={{ color: "rgba(255,255,255,.75)", fontSize: 12.5, lineHeight: 16 }}>Crack their number first</T>
          <View style={{ marginTop: 7, alignSelf: "flex-start", borderRadius: 999, backgroundColor: GOLD, paddingHorizontal: 8, paddingVertical: 2 }}><T style={{ color: "#2a1f4d", fontSize: 11, fontWeight: "800" }}>1 vs 1</T></View>
        </View>
      </LinearGradient>
    </Press>
  );
}

/** Same every time for a piece (no randomness during render). */
const rnd = (i: number, k: number) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
const CONFETTI = ["#facc15", "#8b5cf6", "#f472b6", "#34d399", "#60a5fa", "#fb923c"];

function Piece({ i }: { i: number }) {
  const t = useSharedValue(0);
  useEffect(() => { t.value = withDelay(rnd(i, 7) * 250, withTiming(1, { duration: 2300 + rnd(i, 6) * 900, easing: Easing.linear })); }, [t, i]);
  const dx = (rnd(i, 1) * 2 - 1) * 190, up = 150 + rnd(i, 2) * 200, rot = (rnd(i, 5) * 2 - 1) * 720;
  const st = useAnimatedStyle(() => {
    const p = t.value;
    const y = -(2 * up / 0.3) * p + (up / 0.09) * p * p;
    return { opacity: p > 0.75 ? (1 - p) / 0.25 : 1, transform: [{ translateX: dx * Math.min(1, p * 1.6) }, { translateY: y }, { rotate: `${rot * p}deg` }] };
  });
  return <Animated.View style={[{ position: "absolute", left: 0, top: 0, width: 6 + rnd(i, 3) * 6, height: 9 + rnd(i, 4) * 8, borderRadius: i % 3 ? 2 : 999, backgroundColor: CONFETTI[i % CONFETTI.length] }, st]} />;
}

/** A burst of confetti from the arena. */
function Confetti() {
  return <View pointerEvents="none" style={{ position: "absolute", left: "50%", top: 120, zIndex: 50 }}>{Array.from({ length: 48 }, (_, i) => <Piece key={i} i={i} />)}</View>;
}

/** The winner bounces and wiggles; whoever's turn it is glows. */
function Moving({ dance, glow, children }: { dance: boolean; glow: boolean; children: React.ReactNode }) {
  const v = useSharedValue(0);
  useEffect(() => {
    cancelAnimation(v);
    v.value = 0;
    if (dance) v.value = withRepeat(withSequence(withTiming(1, { duration: 260 }), withTiming(-1, { duration: 260 }), withTiming(0.6, { duration: 220 }), withTiming(0, { duration: 220 }), withTiming(0, { duration: 260 })), -1);
    else if (glow) v.value = withRepeat(withTiming(1, { duration: 900 }), -1, true);
  }, [dance, glow, v]);
  const st = useAnimatedStyle(() => (dance ? { transform: [{ translateY: -14 * Math.abs(v.value) }, { rotate: `${12 * v.value}deg` }, { scale: 1 + 0.06 * Math.abs(v.value) }] } : { transform: [{ scale: 1 + 0.04 * v.value }] }));
  return <Animated.View style={st}>{children}</Animated.View>;
}

const HINT = {
  higher: { t: "↑ Higher", bg: "#efe8fd", fg: "#6a3fc4" },
  lower: { t: "↓ Lower", bg: "#fff0e3", fg: "#c2621a" },
  right: { t: "🎯 Cracked", bg: C.brand, fg: "#fff" },
} as const;

/** Secret100: lock a number, then take turns guessing the other's, with higher/lower hints. */
function SecretRoom({ g, me, busy, name, onMove, onRematch }: { g: Played; me: Person; busy: boolean; name: (id: string) => string; onMove: (b: { lock: number } | { guess: number }) => Promise<boolean>; onRematch: () => void }) {
  const s = g.secret!;
  const other = g.players.find((p) => p !== me.id) ?? g.createdBy;
  const person = (id: string) => g.people.find((p) => p.id === id);
  const them = name(other);
  const [val, setVal] = useState("");
  const n = Number(val);
  const valid = val.trim() !== "" && Number.isInteger(n) && n >= 1 && n <= 100;
  const { lo, hi } = secretRange(me.id, s.guesses);
  const myTurn = s.turn === me.id;
  const done = Boolean(s.winner) || g.phase === "done";
  const iWon = s.winner === me.id;
  const tries = (id: string) => s.guesses.filter((x) => x.by === id).length;
  const myLast = [...s.guesses].reverse().find((x) => x.by === me.id);
  const submit = async () => {
    if (!valid || busy) return;
    if (await onMove(s.mySecret === null ? { lock: n } : { guess: n })) setVal("");
  };
  const box = { borderRadius: 20, backgroundColor: "#fff", borderWidth: 1, borderColor: C.line } as const;

  const face = (id: string, label: string) => {
    const p = person(id);
    const turn = s.turn === id;
    const won = s.winner === id;
    const status = g.phase === "setup" ? (s.locked.includes(id) ? "🔒 Locked" : "Picking…") : won ? "🏆 Winner" : turn ? (id === me.id ? "Your turn" : "Guessing…") : `${tries(id)} ${tries(id) === 1 ? "guess" : "guesses"}`;
    const hot = turn || won;
    return (
      <View style={{ flex: 1, minWidth: 0, alignItems: "center", gap: 6 }}>
        <Moving dance={won} glow={turn}>
          <View style={{ borderRadius: 999, padding: 3, backgroundColor: won ? "#f59e0b" : turn ? GOLD : "rgba(255,255,255,.18)" }}>{p ? <Avatar p={p} size={58} /> : null}</View>
          {won ? <Animated.View entering={ZoomIn.delay(200).springify()} style={{ position: "absolute", right: -8, top: -14, transform: [{ rotate: "-14deg" }] }}><T style={{ fontSize: 24 }}>👑</T></Animated.View> : null}
        </Moving>
        <T numberOfLines={1} style={{ color: "#fff", fontSize: 14.5, fontWeight: "700" }}>{label}</T>
        <View style={{ borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: hot ? GOLD : "rgba(255,255,255,.12)" }}><T style={{ fontSize: 11.5, fontWeight: "700", color: hot ? "#2a1f4d" : "rgba(255,255,255,.8)" }}>{status}</T></View>
      </View>
    );
  };

  const pad = (
    <View style={{ marginTop: 12, flexDirection: "row", gap: 8 }}>
      <TextInput value={val} onChangeText={(t) => setVal(t.replace(/\D/g, "").slice(0, 3))} keyboardType="number-pad" returnKeyType="done" onSubmitEditing={submit} placeholder={s.mySecret === null ? "?" : `${lo}–${hi}`} placeholderTextColor="#c9bdea" accessibilityLabel="Number" style={{ flex: 1, minWidth: 0, height: 64, borderRadius: 18, backgroundColor: "#fff", borderWidth: 2, borderColor: "#e4dcf7", textAlign: "center", fontSize: 32, fontWeight: "900", color: C.ink }} />
      {s.mySecret === null ? <Press accessibilityLabel="Random number" onPress={() => { Haptics.selectionAsync().catch(() => {}); setVal(String(1 + Math.floor(Math.random() * 100))); }} style={{ width: 64, height: 64, borderRadius: 18, backgroundColor: "#fff", borderWidth: 2, borderColor: "#e4dcf7", alignItems: "center", justifyContent: "center" }}><T style={{ fontSize: 26 }}>🎲</T></Press> : null}
      <Press onPress={submit} disabled={!valid || busy} style={{ height: 64, borderRadius: 18, overflow: "hidden" }}>
        <LinearGradient colors={DEEP} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ height: 64, paddingHorizontal: 20, alignItems: "center", justifyContent: "center" }}><T style={{ color: "#fff", fontSize: 16, fontWeight: "800" }}>{s.mySecret === null ? "Lock 🔒" : "Guess"}</T></LinearGradient>
      </Press>
    </View>
  );

  return (
    <View style={{ paddingTop: 4 }}>
      <LinearGradient colors={ARENA} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 26, paddingTop: 20, paddingBottom: 16, paddingHorizontal: 10, overflow: "hidden" }}>
        <T style={{ position: "absolute", left: -10, top: -42, fontSize: 130, lineHeight: 150, fontWeight: "900", color: "rgba(255,255,255,.06)" }}>?</T>
        <T style={{ position: "absolute", right: -6, bottom: -56, fontSize: 130, lineHeight: 150, fontWeight: "900", color: "rgba(255,255,255,.06)" }}>?</T>
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 4 }}>
          {face(me.id, "You")}
          <View style={{ marginTop: 18, width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(255,255,255,.12)", borderWidth: 1, borderColor: "rgba(255,255,255,.2)", alignItems: "center", justifyContent: "center" }}><T style={{ color: GOLD, fontSize: 13, fontWeight: "900", letterSpacing: 1 }}>VS</T></View>
          {face(other, them)}
        </View>
      </LinearGradient>

      {done ? (
        <View style={{ marginTop: 20, alignItems: "center" }}>
          <Animated.View entering={ZoomIn.springify()}>
            <T style={{ fontSize: 25, fontWeight: "800", letterSpacing: -0.6, color: iWon ? PURPLE : C.ink, textAlign: "center" }}>{iWon ? "You cracked it! 🎉" : `${them} cracked your number`}</T>
          </Animated.View>
          <T style={{ marginTop: 2, fontSize: 14, color: C.soft }}>{iWon ? `in ${tries(me.id)} ${tries(me.id) === 1 ? "guess" : "guesses"}. Brilliant!` : `in ${tries(other)} ${tries(other) === 1 ? "guess" : "guesses"}. Get them back!`}</T>
          <View style={{ marginTop: 16, flexDirection: "row", gap: 10, alignSelf: "stretch" }}>
            {[me.id, other].map((id, k) => (
              <Animated.View key={id} entering={FlipInYRight.delay(250 + k * 150).springify()} style={[box, { flex: 1, alignItems: "center", paddingVertical: 12 }]}>
                <T numberOfLines={1} style={{ fontSize: 12, color: C.soft }}>{id === me.id ? "Your number" : `${them}'s number`}</T>
                <T style={{ fontSize: 34, fontWeight: "900", letterSpacing: -0.8, color: PURPLE }}>{s.secrets?.find((x) => x.userId === id)?.n ?? "?"}</T>
              </Animated.View>
            ))}
          </View>
          <Press onPress={onRematch} disabled={busy} haptic style={{ marginTop: 16, alignSelf: "stretch", borderRadius: 999, overflow: "hidden" }}>
            <LinearGradient colors={DEEP} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ height: 56, alignItems: "center", justifyContent: "center" }}><T style={{ color: "#fff", fontSize: 16, fontWeight: "800" }}>Rematch 🔁</T></LinearGradient>
          </Press>
        </View>
      ) : s.mySecret === null ? (
        <View style={{ marginTop: 20 }}>
          <T style={{ fontSize: 18, fontWeight: "700", letterSpacing: -0.3 }}>Pick your secret number</T>
          <T style={{ fontSize: 13.5, color: C.soft }}>1 to 100. {them} will try to guess it, so make it a tricky one.</T>
          {pad}
        </View>
      ) : g.phase === "setup" ? (
        <View style={[box, { marginTop: 20, alignItems: "center", paddingHorizontal: 16, paddingVertical: 18 }]}>
          <T style={{ fontSize: 13, color: C.soft }}>Your secret number</T>
          <T style={{ fontSize: 40, fontWeight: "900", letterSpacing: -0.8, color: PURPLE }}>🔒 {s.mySecret}</T>
          <T style={{ marginTop: 4, fontSize: 13.5, color: C.soft, textAlign: "center" }}>Waiting for {them} to lock theirs{g.live ? "…" : ". We'll tell you when it starts."}</T>
        </View>
      ) : (
        <View style={{ marginTop: 16 }}>
          <View style={[box, { paddingHorizontal: 16, paddingVertical: 14 }]}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
              <T numberOfLines={1} style={{ flexShrink: 1, fontSize: 13, color: C.soft }}>{them}&apos;s number is between</T>
              <T style={{ fontSize: 12, color: C.faint }}>yours: <T style={{ fontSize: 12, fontWeight: "700", color: C.soft }}>{s.mySecret}</T></T>
            </View>
            <T style={{ fontSize: 28, fontWeight: "900", letterSpacing: -0.6 }}>{lo} <T style={{ fontSize: 15, fontWeight: "500", color: C.faint }}>and</T> {hi}</T>
            <View style={{ marginTop: 8, height: 12, borderRadius: 6, backgroundColor: "#f1ecfa", overflow: "hidden" }}>
              <Animated.View layout={LinearTransition.springify()} style={{ position: "absolute", top: 0, bottom: 0, left: `${lo - 1}%`, width: `${Math.max(1.5, hi - lo + 1)}%`, borderRadius: 6, overflow: "hidden" }}>
                <LinearGradient colors={["#8b5cf6", "#e0577a"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1 }} />
              </Animated.View>
            </View>
            <View style={{ marginTop: 4, flexDirection: "row", justifyContent: "space-between" }}><T style={{ fontSize: 11, color: C.faint }}>1</T><T style={{ fontSize: 11, color: C.faint }}>100</T></View>
          </View>
          {myLast ? (
            <Animated.View key={s.guesses.length} entering={ZoomIn.springify()} style={{ marginTop: 12, alignSelf: "center", borderRadius: 999, paddingHorizontal: 16, paddingVertical: 6, backgroundColor: HINT[myLast.hint].bg }}>
              <T style={{ fontSize: 14, fontWeight: "800", color: HINT[myLast.hint].fg }}>{myLast.n}? {myLast.hint === "higher" ? "Go higher ↑" : "Go lower ↓"}</T>
            </Animated.View>
          ) : null}
          {myTurn ? (
            <View style={{ marginTop: 12 }}><T style={{ fontSize: 15.5, fontWeight: "700" }}>Your turn: guess {them}&apos;s number</T>{pad}</View>
          ) : (
            <View style={{ marginTop: 16, borderRadius: 18, backgroundColor: "#f3effb", paddingHorizontal: 16, paddingVertical: 12 }}><T style={{ textAlign: "center", fontSize: 14, color: "#5b3f8f" }}>🤔 {them} is guessing your number…{g.live ? "" : " We'll tell you when it's your turn."}</T></View>
          )}
        </View>
      )}

      {s.guesses.length > 0 ? (
        <>
          <Label style={{ marginTop: 24, marginBottom: 8 }}>GUESSES</Label>
          <View style={{ gap: 6 }}>
            {[...s.guesses].reverse().map((x, i) => (
              <Animated.View key={s.guesses.length - i} entering={FadeIn.duration(220)} layout={LinearTransition} style={[box, { borderRadius: 16, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 8 }]}>
                {person(x.by) ? <Avatar p={person(x.by)!} size={28} /> : null}
                <T numberOfLines={1} style={{ flex: 1, fontSize: 14, fontWeight: "500" }}>{x.by === me.id ? "You" : them}</T>
                <View style={{ minWidth: 46, height: 32, borderRadius: 10, backgroundColor: "#f5f2fb", paddingHorizontal: 8, alignItems: "center", justifyContent: "center" }}><T style={{ fontSize: 17, fontWeight: "900" }}>{x.n}</T></View>
                <View style={{ width: 96, borderRadius: 999, paddingVertical: 4, alignItems: "center", backgroundColor: HINT[x.hint].bg }}><T style={{ fontSize: 12.5, fontWeight: "800", color: HINT[x.hint].fg }}>{HINT[x.hint].t}</T></View>
              </Animated.View>
            ))}
          </View>
        </>
      ) : null}
      {done && iWon ? <Confetti key={`c-${s.guesses.length}`} /> : null}
    </View>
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
