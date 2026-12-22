/**
 * Today's Game, for the screens: what the server sends, and how the reveal
 * adds answers up. Copied to the app (src/lib/gameKinds.ts): keep in step.
 */
export type GameQuestion = { id: string; kind: "pick" | "who" | "say"; text: string; options?: string[] };
export type GameAnswer = { userId: string; answers: string[] };
export type Game = {
  type: "family" | "couple";
  /** Couple questions are in use (set to Couple and exactly two people). */
  couple: boolean;
  streak: number;
  drop: null | {
    id: string;
    day: string;
    questions: GameQuestion[];
    played: string[];
    waiting: string[];
    mine: string[] | null;
    revealed: boolean;
    answers: GameAnswer[] | null;
  };
};

/** Each option of a pick question, how many chose it and who. */
export function pickTally(q: GameQuestion, i: number, answers: GameAnswer[]) {
  return (q.options ?? []).map((label, o) => {
    const by = answers.filter((a) => a.answers[i] === String(o)).map((a) => a.userId);
    return { label, by, share: answers.length ? by.length / answers.length : 0 };
  });
}

/** People voted for in a who question, most votes first (votes only, never who voted). */
export function whoTally(i: number, answers: GameAnswer[]) {
  const n = new Map<string, number>();
  for (const a of answers) n.set(a.answers[i], (n.get(a.answers[i]) ?? 0) + 1);
  return [...n.entries()].map(([id, votes]) => ({ id, votes })).sort((a, b) => b.votes - a.votes);
}

/** Who picked the same as me on a pick question. */
export function sameAs(meId: string, i: number, answers: GameAnswer[]) {
  const mine = answers.find((a) => a.userId === meId)?.answers[i];
  return mine === undefined ? [] : answers.filter((a) => a.userId !== meId && a.answers[i] === mine).map((a) => a.userId);
}

/** "Amma and Meena", "Amma, Meena and Riya". */
export function joinNames(names: string[]) {
  return names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}
