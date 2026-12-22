/**
 * Today's Game in the app: the card at the top of Space (play, waiting,
 * reveal), the three-question sheet, and Family / Couple. Mirrors
 * components/Game.tsx on the website.
 */
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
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

const SOON = [["✍️", "Make your own quiz", "How well do they know you?"], ["🪔", "Festival packs", "Special games for festivals"], ["⚡", "Play live together", "Everyone at once, at dinner"], ["🧠", "Family trivia", "Your family's own story"]];

/** The Games tab: Today's Game, and what's coming. */
export function GamesTab({ state, me, bell }: { state: CircleState; me: Person; bell?: React.ReactNode }) {
  const insets = useSafeAreaInsets();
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
        <T style={{ marginTop: 20, marginBottom: 10, paddingHorizontal: 6, fontSize: 12, fontWeight: "600", letterSpacing: 1, color: C.faint }}>COMING SOON</T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {SOON.map(([e, t, sub]) => (
            <View key={t} style={{ width: "48.4%", borderRadius: 20, backgroundColor: "rgba(255,255,255,0.7)", borderWidth: 1, borderColor: C.line, padding: 14 }}>
              <T style={{ fontSize: 24 }}>{e}</T>
              <T style={{ marginTop: 6, fontSize: 14, fontWeight: "600" }}>{t}</T>
              <T style={{ marginTop: 2, fontSize: 12.5, lineHeight: 16, color: C.faint }}>{sub}</T>
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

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
          <Reveal questions={d.questions} answers={d.answers} meId={me.id} members={members} name={name} />
        )}
      </View>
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

function Reveal({ questions, answers, meId, members, name }: { questions: GameQuestion[]; answers: GameAnswer[]; meId: string; members: Members; name: (id: string) => string }) {
  const person = (id: string) => members.find((m) => m.id === id);
  return (
    <View style={{ marginTop: 8, gap: 16 }}>
      <T style={{ fontSize: 13.5, fontWeight: "500", color: C.brand }}>🎉 Everyone played! Here&apos;s what you all said.</T>
      {questions.map((q, i) => (
        <View key={q.id}>
          <T style={{ fontSize: 14.5, fontWeight: "600", lineHeight: 20 }}>{q.text}</T>
          {q.kind === "pick" ? (
            <View style={{ marginTop: 8, gap: 6 }}>
              {pickTally(q, i, answers).filter((o) => o.by.length).sort((a, b) => b.by.length - a.by.length).map((o) => (
                <View key={o.label} style={{ borderRadius: 12, backgroundColor: C.sunk, overflow: "hidden" }}>
                  <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${o.share * 100}%`, backgroundColor: "rgba(246,162,107,0.25)" }} />
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 9 }}>
                    <T style={{ flex: 1, fontSize: 14, fontWeight: "500" }}>{o.label}</T>
                    <View style={{ flexDirection: "row" }}>{o.by.map((id, k) => (person(id) ? <View key={id} style={{ marginLeft: k ? -6 : 0 }}><Avatar p={person(id)!} size={22} ring={1.5} /></View> : null))}</View>
                  </View>
                </View>
              ))}
              {(() => { const same = sameAs(meId, i, answers); return same.length ? <T style={{ fontSize: 12.5, color: C.soft }}>✨ You matched with {joinNames(same.map(name))}</T> : null; })()}
            </View>
          ) : q.kind === "who" ? (
            <View style={{ marginTop: 8, flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {whoTally(i, answers).map((w, k, all) => (
                <View key={w.id} style={{ flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, backgroundColor: C.sunk, paddingVertical: 4, paddingLeft: 4, paddingRight: 10 }}>
                  {person(w.id) ? <Avatar p={person(w.id)!} size={24} /> : null}
                  <T style={{ fontSize: 13.5, fontWeight: "500" }}>{k === 0 && w.votes > (all[1]?.votes ?? 0) ? "🏆 " : ""}{name(w.id)}</T>
                  <T style={[{ fontSize: 12.5, color: C.faint }, num]}>{w.votes} {w.votes === 1 ? "vote" : "votes"}</T>
                </View>
              ))}
            </View>
          ) : (
            <View style={{ marginTop: 8, gap: 8 }}>
              {answers.map((a) => (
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
      ))}
    </View>
  );
}

/** The three questions, one at a time. */
function PlaySheet({ open, onClose, game, members, me, path, onDone }: { open: boolean; onClose: () => void; game: Game; members: Members; me: Person; path: string; onDone: (g: Game) => void }) {
  const say = useToast();
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const d = game.drop;
  if (!d) return null;
  const q = d.questions[step];
  const reset = () => { setStep(0); setPicked([]); setText(""); };
  const close = () => { reset(); onClose(); };
  const answer = async (v: string) => {
    Haptics.selectionAsync().catch(() => {});
    const next = [...picked.slice(0, step), v];
    setPicked(next);
    if (step < d.questions.length - 1) { setStep(step + 1); return; }
    setBusy(true);
    try {
      const r = await api<{ game: Game; revealed: boolean }>(path, { body: { dropId: d.id, answers: next } });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      say(r.revealed ? "🎉 Everyone's in! See the answers." : "You're in! Answers open when everyone plays.");
      reset();
      onDone(r.game);
    } catch (e) { say((e as Error).message); }
    setBusy(false);
  };
  return (
    <Sheet open={open} onClose={close} title="Today's Game">
      <View style={{ flexDirection: "row", gap: 6, paddingBottom: 16 }}>
        {d.questions.map((x, i) => <View key={x.id} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: i <= step ? C.brand : C.line }} />)}
      </View>
      {q ? (
        <Animated.View key={q.id} entering={FadeInRight.duration(220)} exiting={FadeOutLeft.duration(160)} style={{ paddingBottom: 8 }}>
          <T style={{ fontSize: 12, fontWeight: "600", letterSpacing: 0.8, color: C.faint }}>{LABEL[q.kind]}</T>
          <T style={{ marginTop: 4, fontSize: 21, fontWeight: "600", lineHeight: 28 }}>{q.text}</T>
          {q.kind === "pick" ? (
            <View style={{ marginTop: 16, gap: 8 }}>
              {(q.options ?? []).map((o, i) => (
                <Press key={o} disabled={busy} onPress={() => answer(String(i))} style={{ borderRadius: 16, backgroundColor: "#fff", borderWidth: 1, borderColor: C.line, paddingHorizontal: 16, paddingVertical: 15 }}>
                  <T style={{ fontSize: 15.5, fontWeight: "500" }}>{o}</T>
                </Press>
              ))}
            </View>
          ) : q.kind === "who" ? (
            <View style={{ marginTop: 16, flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
              {members.map((m) => (
                <Press key={m.id} disabled={busy} onPress={() => answer(m.id)} style={{ width: "31%", alignItems: "center", gap: 6, borderRadius: 16, backgroundColor: "#fff", borderWidth: 1, borderColor: C.line, paddingHorizontal: 6, paddingVertical: 12 }}>
                  <Avatar p={m} size={48} />
                  <T numberOfLines={1} style={{ fontSize: 13.5, fontWeight: "500" }}>{m.id === me.id ? "Me" : first(m.name)}</T>
                </Press>
              ))}
            </View>
          ) : (
            <View style={{ marginTop: 16 }}>
              <Field autoFocus value={text} onChangeText={setText} maxLength={200} multiline placeholder="Type your answer…" style={{ minHeight: 88, textAlignVertical: "top" }} />
              <Button title={busy ? "Sending…" : "Done"} disabled={busy || !text.trim()} onPress={() => answer(text.trim())} style={{ marginTop: 12 }} />
            </View>
          )}
          {step > 0 ? <Press onPress={() => setStep(step - 1)} style={{ marginTop: 16, alignSelf: "flex-start" }}><T style={{ fontSize: 13.5, fontWeight: "500", color: C.soft }}>‹ Back</T></Press> : null}
        </Animated.View>
      ) : null}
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
