/**
 * Today's Game in the app: the card at the top of Space (play, waiting,
 * reveal), the three-question sheet, and Family / Couple. Mirrors
 * components/Game.tsx on the website.
 */
import { useState } from "react";
import { View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import Animated, { FadeInRight, FadeOutLeft } from "react-native-reanimated";
import { Check, ChevronRight } from "lucide-react-native";
import { api, first, usePoll, type CircleState, type Person } from "../lib/api";
import { joinNames, pickTally, sameAs, whoTally, type Game, type GameAnswer, type GameQuestion } from "../lib/gameKinds";
import { C, num } from "../lib/theme";
import { Avatar, Button, Field, Press, Sheet, T, useToast } from "./ui";

type Members = CircleState["members"];
const LABEL: Record<GameQuestion["kind"], string> = { pick: "PICK ONE", who: "WHO'S IT GOING TO BE?", say: "IN YOUR OWN WORDS" };
const card = { marginBottom: 12, borderRadius: 24, backgroundColor: "#fff", overflow: "hidden" as const };

/** Today's Game for a circle, shared by the Games tab, the Space teaser and the tab badge. */
export const useGame = (circleId: string) => usePoll<Game>(`/api/circles/${circleId}/game`, 60_000);
/** Today's game is out and you haven't played. */
export const gameWaiting = (g: Game | null) => Boolean(g?.drop && !g.drop.mine);

/** One line in Space that leads to the Games tab. */
export function GameTeaser({ state, onOpen }: { state: CircleState; onOpen: () => void }) {
  const { data: g } = useGame(state.circle.id);
  const d = g?.drop;
  if (!d) return null;
  const line = !d.mine ? `3 questions waiting · ${d.played.length} of ${state.members.length} played` : d.revealed ? "Everyone played · see the answers" : `You're in · ${d.played.length} of ${state.members.length} played`;
  return (
    <Press onPress={onOpen} scale={0.98} style={{ marginBottom: 12, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 20, backgroundColor: "#fff", paddingHorizontal: 14, paddingVertical: 12 }}>
      <LinearGradient colors={["#fde3cf", "#f8d0dc"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center" }}>
        <T style={{ fontSize: 20 }}>{d.revealed && d.mine ? "🎉" : "🎲"}</T>
      </LinearGradient>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T style={{ fontSize: 15, fontWeight: "600" }}>Today&apos;s Game</T>
        <T numberOfLines={1} style={{ fontSize: 13, color: C.soft }}>{line}</T>
      </View>
      <T style={{ fontSize: 14, fontWeight: "600", color: C.brand }}>{!d.mine ? "Play" : "Open"}</T>
      <ChevronRight size={16} color={C.brand} />
    </Press>
  );
}

export function GameCard({ state, me }: { state: CircleState; me: Person }) {
  const path = `/api/circles/${state.circle.id}/game`;
  const { data: g, setData, refresh } = useGame(state.circle.id);
  const [playing, setPlaying] = useState(false);
  const [typeOpen, setTypeOpen] = useState(false);
  const [results, setResults] = useState(false);
  if (!g) return null;
  const members = state.members;
  const name = (id: string) => (id === me.id ? "You" : first(members.find((m) => m.id === id)?.name ?? "Someone"));
  const d = g.drop;
  return (
    <View style={card}>
      <LinearGradient colors={["#f6a26b", "#e0577a", "#7b5bd6"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ height: 6 }} />
      <View style={{ padding: 16 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <T style={{ fontSize: 20 }}>🎲</T>
          <T style={{ flex: 1, fontSize: 16, fontWeight: "600" }}>Today&apos;s Game</T>
          {g.streak > 0 ? <View style={{ borderRadius: 999, backgroundColor: "#fff1e6", paddingHorizontal: 8, paddingVertical: 2 }}><T style={[{ fontSize: 12.5, fontWeight: "600", color: "#c2621a" }, num]}>🔥 {g.streak}</T></View> : null}
          <Press onPress={() => setTypeOpen(true)} style={{ flexDirection: "row", alignItems: "center", borderRadius: 999, backgroundColor: C.sunk, paddingLeft: 10, paddingRight: 6, paddingVertical: 4 }}>
            <T style={{ fontSize: 12.5, fontWeight: "500", color: C.soft }}>{g.type === "couple" ? "Couple" : "Family"}</T>
            <ChevronRight size={13} color={C.soft} />
          </Press>
        </View>
        {!d ? (
          <T style={{ marginTop: 8, fontSize: 14, lineHeight: 19, color: C.soft }}>Three fun questions every morning, for everyone in {state.circle.name}. Invite someone to start playing together.</T>
        ) : !d.mine ? (
          <>
            <T style={{ marginTop: 8, fontSize: 14, lineHeight: 19, color: C.soft }}>3 quick questions. Play to see what everyone said.</T>
            <Faces members={members} played={d.played} />
            <Button title="Play" onPress={() => setPlaying(true)} style={{ marginTop: 12 }} />
          </>
        ) : !d.revealed || !d.answers ? (
          <>
            <View style={{ marginTop: 8, flexDirection: "row", alignItems: "center", gap: 6 }}><Check size={16} color={C.brand} /><T style={{ fontSize: 14, fontWeight: "500", color: C.brand }}>You&apos;re in!</T></View>
            <T style={{ marginTop: 2, fontSize: 13.5, lineHeight: 18, color: C.soft }}>Answers open when everyone plays. Waiting for {joinNames(d.waiting.map(name))}.</T>
            <Faces members={members} played={d.played} />
          </>
        ) : (
          <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 10 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T style={{ marginTop: 8, fontSize: 14, fontWeight: "500", color: C.brand }}>🎉 Everyone played!</T>
              <Faces members={members} played={d.played} />
            </View>
            <Button title="See answers" onPress={() => setResults(true)} style={{ minHeight: 40, paddingHorizontal: 16 }} textStyle={{ fontSize: 14 }} />
          </View>
        )}
      </View>
      <Sheet open={results} onClose={() => setResults(false)} title="Today's answers">
        {d?.answers ? <View style={{ paddingBottom: 12 }}><Reveal questions={d.questions} answers={d.answers} meId={me.id} members={members} name={name} /></View> : null}
      </Sheet>
      <PlaySheet open={playing} onClose={() => setPlaying(false)} game={g} members={members} me={me} path={path} onDone={(fresh) => { setData(fresh); setPlaying(false); }} />
      <TypeSheet open={typeOpen} onClose={() => setTypeOpen(false)} game={g} circleId={state.circle.id} size={members.length} onChanged={async () => { await refresh(); setTypeOpen(false); }} />
    </View>
  );
}

function Faces({ members, played }: { members: Members; played: string[] }) {
  return (
    <View style={{ marginTop: 12, flexDirection: "row", alignItems: "center", gap: 8 }}>
      <View style={{ flexDirection: "row" }}>
        {members.slice(0, 8).map((m, i) => (
          <View key={m.id} style={{ marginLeft: i ? -8 : 0, opacity: played.includes(m.id) ? 1 : 0.45 }}>
            <Avatar p={m} size={30} ring={2} />
            {played.includes(m.id) ? <View style={{ position: "absolute", right: -2, bottom: -2, width: 15, height: 15, borderRadius: 8, backgroundColor: C.brand, borderWidth: 2, borderColor: "#fff", alignItems: "center", justifyContent: "center" }}><Check size={8} color="#fff" strokeWidth={4} /></View> : null}
          </View>
        ))}
      </View>
      <T style={{ fontSize: 12.5, color: C.faint }}>{played.length} of {members.length} played</T>
    </View>
  );
}

type Who = { id: string; name: string | null; photoUrl: string | null; hue: number };

/** Everyone's answers to a set of questions: who picked what (and the right answer), votes, words. */
export function Reveal({ questions, answers, meId, members, name, from = 0 }: { questions: GameQuestion[]; answers: GameAnswer[]; meId: string; members: Who[]; name: (id: string) => string; from?: number }) {
  const person = (id: string) => members.find((m) => m.id === id);
  return (
    <View style={{ marginTop: 8, gap: 18 }}>
      {questions.map((q, k) => {
        const i = from + k;
        const right = q.answer;
        return (
          <View key={i}>
            <T style={{ fontSize: 14.5, fontWeight: "600", lineHeight: 20 }}>{q.text}</T>
            {q.kind === "pick" ? (
              <View style={{ marginTop: 8, gap: 6 }}>
                {pickTally(q, i, answers).map((o, n) => ({ ...o, n })).filter((o) => o.by.length || o.n === right).sort((a, b) => (b.n === right ? 1 : 0) - (a.n === right ? 1 : 0) || b.by.length - a.by.length).map((o) => (
                  <View key={o.label} style={{ borderRadius: 12, backgroundColor: o.n === right ? "#e2f3ea" : C.sunk, overflow: "hidden", borderWidth: o.n === right ? 1.5 : 0, borderColor: "#2e9e6e" }}>
                    <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${o.share * 100}%`, backgroundColor: o.n === right ? "rgba(46,158,110,0.18)" : "rgba(246,162,107,0.25)" }} />
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 9 }}>
                      <T style={{ flex: 1, fontSize: 14, fontWeight: "500" }}>{o.n === right ? "✓ " : ""}{o.label}</T>
                      <View style={{ flexDirection: "row" }}>{o.by.map((id, j) => (person(id) ? <View key={id} style={{ marginLeft: j ? -6 : 0 }}><Avatar p={person(id)!} size={22} ring={1.5} /></View> : null))}</View>
                    </View>
                  </View>
                ))}
                {right === undefined ? (() => { const same = sameAs(meId, i, answers); return same.length ? <T style={{ fontSize: 12.5, color: C.soft }}>✨ You matched with {joinNames(same.map(name))}</T> : null; })() : null}
              </View>
            ) : q.kind === "who" ? (
              <View style={{ marginTop: 8, flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {whoTally(i, answers).map((w, n, all) => (
                  <View key={w.id} style={{ flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, backgroundColor: C.sunk, paddingVertical: 4, paddingLeft: 4, paddingRight: 10 }}>
                    {person(w.id) ? <Avatar p={person(w.id)!} size={24} /> : null}
                    <T style={{ fontSize: 13.5, fontWeight: "500" }}>{n === 0 && w.votes > (all[1]?.votes ?? 0) ? "🏆 " : ""}{name(w.id)}</T>
                    <T style={[{ fontSize: 12.5, color: C.faint }, num]}>{w.votes} {w.votes === 1 ? "vote" : "votes"}</T>
                  </View>
                ))}
              </View>
            ) : (
              <View style={{ marginTop: 8, gap: 8 }}>
                {answers.filter((a) => a.answers[i]).map((a) => (
                  <View key={a.userId} style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
                    {person(a.userId) ? <Avatar p={person(a.userId)!} size={26} /> : null}
                    <View style={{ flex: 1, borderRadius: 14, borderTopLeftRadius: 4, backgroundColor: C.sunk, paddingHorizontal: 12, paddingVertical: 8 }}>
                      <T style={{ fontSize: 14, lineHeight: 19 }}><T style={{ fontWeight: "600" }}>{name(a.userId)}</T> {a.answers[i]}</T>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

/** One question to answer: options, faces, or a few words. */
export function Ask({ q, people, meId, busy, onAnswer }: { q: GameQuestion; people: Who[]; meId: string; busy: boolean; onAnswer: (v: string) => void }) {
  const [text, setText] = useState("");
  const tap = (v: string) => { Haptics.selectionAsync().catch(() => {}); onAnswer(v); };
  if (q.kind === "pick") {
    return (
      <View style={{ marginTop: 16, gap: 8 }}>
        {(q.options ?? []).map((o, i) => (
          <Press key={o} disabled={busy} onPress={() => tap(String(i))} style={{ borderRadius: 16, backgroundColor: "#fff", borderWidth: 1, borderColor: C.line, paddingHorizontal: 16, paddingVertical: 15 }}>
            <T style={{ fontSize: 15.5, fontWeight: "500" }}>{o}</T>
          </Press>
        ))}
      </View>
    );
  }
  if (q.kind === "who") {
    return (
      <View style={{ marginTop: 16, flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {people.map((m) => (
          <Press key={m.id} disabled={busy} onPress={() => tap(m.id)} style={{ width: "31%", alignItems: "center", gap: 6, borderRadius: 16, backgroundColor: "#fff", borderWidth: 1, borderColor: C.line, paddingHorizontal: 6, paddingVertical: 12 }}>
            <Avatar p={m} size={48} />
            <T numberOfLines={1} style={{ fontSize: 13.5, fontWeight: "500" }}>{m.id === meId ? "Me" : first(m.name)}</T>
          </Press>
        ))}
      </View>
    );
  }
  return (
    <View style={{ marginTop: 16 }}>
      <Field autoFocus value={text} onChangeText={setText} maxLength={200} multiline placeholder="Type your answer…" style={{ minHeight: 88, textAlignVertical: "top" }} />
      <Button title={busy ? "Sending…" : "Done"} disabled={busy || !text.trim()} onPress={() => { tap(text.trim()); setText(""); }} style={{ marginTop: 12 }} />
    </View>
  );
}

/** Questions one at a time; sends all answers at the end. */
export function Stepper({ questions, people, meId, busy, onDone }: { questions: GameQuestion[]; people: Who[]; meId: string; busy: boolean; onDone: (answers: string[]) => void }) {
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);
  const q = questions[step];
  const answer = (v: string) => {
    const next = [...picked.slice(0, step), v];
    setPicked(next);
    if (step < questions.length - 1) setStep(step + 1);
    else onDone(next);
  };
  return (
    <View>
      <View style={{ flexDirection: "row", gap: 6, paddingBottom: 16 }}>
        {questions.map((_, i) => <View key={i} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: i <= step ? C.brand : C.line }} />)}
      </View>
      {q ? (
        <Animated.View key={step} entering={FadeInRight.duration(220)} exiting={FadeOutLeft.duration(160)} style={{ paddingBottom: 8 }}>
          <T style={{ fontSize: 12, fontWeight: "600", letterSpacing: 0.8, color: C.faint }}>{questions.length > 3 ? `QUESTION ${step + 1} OF ${questions.length}` : LABEL[q.kind]}</T>
          <T style={{ marginTop: 4, fontSize: 21, fontWeight: "600", lineHeight: 28 }}>{q.text}</T>
          <Ask key={step} q={q} people={people} meId={meId} busy={busy} onAnswer={answer} />
          {step > 0 ? <Press onPress={() => setStep(step - 1)} style={{ marginTop: 16, alignSelf: "flex-start" }}><T style={{ fontSize: 13.5, fontWeight: "500", color: C.soft }}>‹ Back</T></Press> : null}
        </Animated.View>
      ) : null}
    </View>
  );
}

/** Today's three questions. */
function PlaySheet({ open, onClose, game, members, me, path, onDone }: { open: boolean; onClose: () => void; game: Game; members: Members; me: Person; path: string; onDone: (g: Game) => void }) {
  const say = useToast();
  const [busy, setBusy] = useState(false);
  const [n, setN] = useState(0);
  const d = game.drop;
  if (!d) return null;
  const send = async (answers: string[]) => {
    setBusy(true);
    try {
      const r = await api<{ game: Game; revealed: boolean }>(path, { body: { dropId: d.id, answers } });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      say(r.revealed ? "🎉 Everyone's in! See the answers." : "You're in! Answers open when everyone plays.");
      onDone(r.game);
    } catch (e) { say((e as Error).message); }
    setBusy(false);
    setN((x) => x + 1);
  };
  return (
    <Sheet open={open} onClose={() => { setN((x) => x + 1); onClose(); }} title="Today's Game">
      <Stepper key={n} questions={d.questions} people={members} meId={me.id} busy={busy} onDone={send} />
    </Sheet>
  );
}

/** Family or Couple: anyone can switch it. Couple questions need a circle of exactly two. */
function TypeSheet({ open, onClose, game, circleId, size, onChanged }: { open: boolean; onClose: () => void; game: Game; circleId: string; size: number; onChanged: () => void }) {
  const say = useToast();
  const set = async (gameType: "family" | "couple") => {
    if (gameType === game.type) { onClose(); return; }
    await api(`/api/circles/${circleId}`, { method: "PATCH", body: { gameType } }).then(() => say(gameType === "couple" ? "Couple questions from tomorrow's game" : "Family questions from tomorrow's game")).catch((e) => say((e as Error).message));
    onChanged();
  };
  const opts = [
    { v: "family" as const, emoji: "👨‍👩‍👧‍👦", title: "Family", sub: "Warm, fun questions for all ages" },
    { v: "couple" as const, emoji: "💛", title: "Couple", sub: size === 2 ? "Playful questions about the two of you" : `For a circle of just two. You're ${size}, so it stays Family.` },
  ];
  return (
    <Sheet open={open} onClose={onClose} title="Who plays here?">
      <View style={{ gap: 8, paddingBottom: 8 }}>
        {opts.map((o) => (
          <Press key={o.v} onPress={() => set(o.v)} style={{ flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 18, backgroundColor: "#fff", borderWidth: 1.5, borderColor: game.type === o.v ? C.brand : C.line, paddingHorizontal: 16, paddingVertical: 14 }}>
            <T style={{ fontSize: 26 }}>{o.emoji}</T>
            <View style={{ flex: 1 }}>
              <T style={{ fontSize: 15.5, fontWeight: "600" }}>{o.title}</T>
              <T style={{ fontSize: 13, lineHeight: 17, color: C.soft }}>{o.sub}</T>
            </View>
            {game.type === o.v ? <Check size={18} color={C.brand} /> : null}
          </Press>
        ))}
        <T style={{ paddingHorizontal: 4, paddingTop: 4, fontSize: 12.5, lineHeight: 17, color: C.faint }}>Anyone in the circle can change this. It applies from the next morning&apos;s game.</T>
      </View>
    </Sheet>
  );
}
