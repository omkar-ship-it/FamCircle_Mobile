/**
 * Today's Game, for the screens: what the server sends, and how the reveal
 * adds answers up. Copied to the app (src/lib/gameKinds.ts): keep in step.
 */
export type GameQuestion = { id?: string; kind: "pick" | "who" | "say"; text: string; options?: string[]; /** The right option, for questions that have one (once revealed). */ answer?: number };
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

/** A game someone started (quiz, pack, trivia), as one person sees it. */
/** Secret100, as one player sees it: their own number, every guess with its hint, the winner. */
export type SecretView = {
  locked: string[]; mySecret: number | null; turn: string | null;
  guesses: { by: string; n: number; hint: "higher" | "lower" | "right" }[];
  winner: string | null; secrets: { userId: string; n: number }[] | null;
};

/** From my own guesses' hints: the range the other number must be in. */
export function secretRange(meId: string, guesses: SecretView["guesses"]) {
  let lo = 1, hi = 100;
  for (const g of guesses) if (g.by === meId) { if (g.hint === "higher") lo = Math.max(lo, g.n + 1); else if (g.hint === "lower") hi = Math.min(hi, g.n - 1); }
  return { lo, hi };
}

/** Secret Word, as one player sees it: clue letters "g" right place, "y" elsewhere in the word, "." not in it. Their guesses' letters stay hidden (null) until it's over. */
export type WordView = {
  locked: string[]; mySecret: string | null; turn: string | null;
  guesses: { by: string; w: string | null; clue: string }[];
  winner: string | null; secrets: { userId: string; w: string }[] | null;
  /** Per player: positions found (green) and other letters known to be in the word. No letters (missing from older servers). */
  progress?: { userId: string; found: boolean[]; extra: number }[];
};

/** The best each letter has done in my guesses, for the keyboard: "g" beats "y" beats ".". */
export function letterStates(meId: string, guesses: WordView["guesses"]) {
  const out: Record<string, "g" | "y" | "."> = {};
  const rank = { g: 3, y: 2, ".": 1 } as const;
  for (const x of guesses) {
    if (x.by !== meId || !x.w) continue;
    for (let i = 0; i < 5; i++) {
      const l = x.w[i], c = x.clue[i] as "g" | "y" | ".";
      if (!out[l] || rank[c] > rank[out[l]]) out[l] = c;
    }
  }
  return out;
}

/** 9 Men's Morris, as both players see it: every turn so far (replay with morrisRules), whose turn, how it ended. */
export type MorrisView = { turns: string[]; turn: string | null; winner: string | null; end: null | "pieces" | "blocked" | "draw" | "resign"; gaveUp: string | null };

/** Puli Meka, as both players see it: worked out on the server, legal moves included. 0 goat, 1 tiger, -1 empty. */
export type PuliView = {
  turns: number; board: number[]; toPlace: number; caught: number; quiet: number;
  goat: string; tiger: string; turn: string | null; legal: string[];
  last: { kind: "place" | "move" | "jump"; from: number | null; to: number; over: number | null } | null;
  winner: string | null; end: null | "caught" | "trapped" | "stuck" | "draw"; need: number; drawAfter: number;
};

export type Played = {
  id: string; circleId: string; kind: "quiz" | "pack" | "trivia" | "secret" | "word" | "morris" | "puli" | "cards"; title: string; emoji: string; createdBy: string; live: boolean;
  /** Own time: "open" | "done". Live: "lobby" | "question" | "reveal" | "done". */
  phase: string; step: number; stepAt: string | null; serverNow: string; liveSecs: number;
  people: { id: string; name: string | null; photoUrl: string | null; hue: number }[];
  players: string[]; joined: string[]; finished: string[]; answeredNow: string[];
  questions: GameQuestion[]; count: number;
  mine: (string | null)[] | null;
  answers: GameAnswer[] | null;
  scores: { userId: string; score: number }[] | null;
  scored: boolean;
  secret: SecretView | null;
  /** Secret Word (missing from older servers). */
  word?: WordView | null;
  /** 9 Men's Morris (missing from older servers). */
  morris?: MorrisView | null;
  /** Puli Meka (missing from older servers). */
  puli?: PuliView | null;
  cards?: CardsView | null;
  /** Secret100: optional bet/reward the loser owes the winner (missing from older servers). */
  stake?: string | null;
};
export type GameRow = { id: string; kind: Played["kind"]; title: string; emoji: string; createdBy: string; live: boolean; status: "your-turn" | "waiting" | "results" | "lobby" | "live"; players: number; finished: number; createdAt: string;
  /** Secret100 / Secret Word still waiting for both secrets (missing from older servers). */
  waitingForSecrets?: boolean };
export type GamesHub = { games: GameRow[]; packs: { id: string; title: string; emoji: string; blurb: string; count: number }[]; trivia: { calendar: number; facts: number };
  /** PlayCards categories for this circle (missing from older servers). */
  cards?: { deck: "couple" | "family"; cats: CardCat[]; rounds: number[]; maxPlayers: number } };

/** PlayCards (lib/playCards/game.ts on the server). */
export type CardCat = { id: string; title: string; emoji: string; blurb: string; count: number };
export type PlayCard = { id: string; text: string; type: "talk" | "do" | "wild"; level: number; fx: string | null; cat: { title: string; emoji: string } };
export type CardsView = {
  deck: "couple" | "family"; rounds: number; cats: { id: string; title: string; emoji: string }[];
  /** Turn order (who's playing). */
  /** total: turns in the game, or null when it runs until someone taps Finish. left: cards still in the deck. */
  order: string[]; total: number | null; left?: number; played: number; round: number; started: boolean; over: boolean;
  decideMs: number; idleSkipMs: number;
  current: null | {
    turn: number; step: number; drawer: string; holder: string; passedFrom: string | null;
    drawnAt: string; decideUntil: string; flippedAt: string | null;
    /** Only once flipped, or to whoever holds it. */
    card: PlayCard | null; stars: string[]; canSwap: boolean;
  };
  tokens: Record<string, { swap: number; pass: number }>;
  stars: Record<string, number>;
  /** Newest first. */
  history: { turn: number; drawer: string; holder: string; passedFrom: string | null; skipped: boolean; card: PlayCard | null; stars: string[] }[];
  winners: string[]; lastAt: string;
};
