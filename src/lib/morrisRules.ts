/**
 * 9 Men's Morris (Daadi): the board and the rules, with no database or UI, so
 * the server checks every move with exactly what the screens use to show
 * which moves are allowed. Copied from the website (lib/morrisRules.ts): keep in step.
 *
 * House rules: no flying. Each player has 9 pieces. Players take turns placing
 * them on empty points, then slide a piece to a neighbouring empty point. Three
 * in a row along a line (a mill) takes one of the other's pieces: never one in
 * a mill, unless all of theirs are in mills. You lose with 2 pieces left, or
 * when you can't move. 50 turns of sliding without a capture is a draw.
 *
 * A turn is one string: "p5" (place on point 5), "m3-4" (slide 3 to 4), either
 * followed by "x12" when it makes a mill (take the piece on point 12).
 */

/** The 24 points on a 7 × 7 grid: outer ring 0–7, middle 8–15, inner 16–23, clockwise from top left. */
export const POINTS: [number, number][] = [0, 1, 2].flatMap((r) => {
  const a = r, b = 3, c = 6 - r;
  return [[a, a], [b, a], [c, a], [c, b], [c, c], [b, c], [a, c], [a, b]] as [number, number][];
});

/** Which points are joined by a line. */
export const ADJ: number[][] = POINTS.map((_, i) => {
  const ring = Math.floor(i / 8), k = i % 8, out = [ring * 8 + ((k + 1) % 8), ring * 8 + ((k + 7) % 8)];
  if (k % 2 === 1) { if (ring > 0) out.push(i - 8); if (ring < 2) out.push(i + 8); }
  return out;
});

/** The 16 lines of three. */
export const MILLS: number[][] = [
  ...[0, 1, 2].flatMap((r) => [[0, 1, 2], [2, 3, 4], [4, 5, 6], [6, 7, 0]].map((m) => m.map((k) => r * 8 + k))),
  ...[1, 3, 5, 7].map((k) => [k, k + 8, k + 16]),
];

export const PIECES = 9;
export const DRAW_AFTER = 50;

export type Turn = { kind: "place" | "move"; from: number | null; to: number; take: number | null };
export type MorrisState = {
  /** Who is on each point: 0 or 1 (the turn order), or -1 for empty. */
  board: number[];
  /** A steady id per piece (the turn it was placed on), so screens can slide it. -1 for empty. */
  ids: number[];
  hand: [number, number];
  taken: [number, number];
  /** Whose turn: 0 or 1. */
  turn: number;
  /** Sliding turns since the last capture. */
  quiet: number;
  last: (Turn & { by: number; mill: number[] | null }) | null;
  /** Set once it's over. */
  winner: number | null;
  end: null | "pieces" | "blocked" | "draw" | "resign";
};

export const fresh = (): MorrisState => ({ board: Array(24).fill(-1), ids: Array(24).fill(-1), hand: [PIECES, PIECES], taken: [0, 0], turn: 0, quiet: 0, last: null, winner: null, end: null });

export function parseTurn(raw: unknown): Turn | null {
  if (typeof raw !== "string") return null;
  const m = /^(?:p(\d{1,2})|m(\d{1,2})-(\d{1,2}))(?:x(\d{1,2}))?$/.exec(raw);
  if (!m) return null;
  const n = (s?: string) => (s === undefined ? null : Number(s));
  const ok = (v: number | null) => v === null || (v >= 0 && v < 24);
  const t: Turn = m[1] !== undefined ? { kind: "place", from: null, to: n(m[1])!, take: n(m[4]) } : { kind: "move", from: n(m[2]), to: n(m[3])!, take: n(m[4]) };
  return ok(t.from) && ok(t.to) && ok(t.take) ? t : null;
}
export const turnText = (t: Turn) => `${t.kind === "place" ? `p${t.to}` : `m${t.from}-${t.to}`}${t.take !== null ? `x${t.take}` : ""}`;

/** The mill through point p for player `who` on this board, if any. */
export function millAt(board: number[], p: number, who: number) {
  return MILLS.find((m) => m.includes(p) && m.every((q) => board[q] === who)) ?? null;
}
const inMill = (board: number[], p: number) => millAt(board, p, board[p]) !== null;

/** Pieces of `who` the other player may take. */
export function takeable(board: number[], who: number) {
  const mine = board.flatMap((v, i) => (v === who ? [i] : []));
  const free = mine.filter((p) => !inMill(board, p));
  return free.length ? free : mine;
}

/** Where a piece on `from` can slide. */
export const slides = (board: number[], from: number) => ADJ[from].filter((q) => board[q] === -1);
/** Pieces of `who` that can move this turn. */
export function movable(s: MorrisState, who: number) {
  if (s.hand[who] > 0) return [];
  return s.board.flatMap((v, i) => (v === who && slides(s.board, i).length ? [i] : []));
}
/** Does putting `who` on `to` (moving from `from`) make a mill? */
export function makesMill(s: MorrisState, who: number, from: number | null, to: number) {
  const b = [...s.board];
  if (from !== null) b[from] = -1;
  b[to] = who;
  return millAt(b, to, who) !== null && b.some((v) => v === 1 - who);
}

/** Plays one turn for s.turn, or says why it isn't allowed. Never changes `s`. */
export function play(s: MorrisState, t: Turn, k: number): { s: MorrisState } | { error: string } {
  if (s.winner !== null || s.end) return { error: "This game is over." };
  const who = s.turn, them = 1 - who;
  const placing = s.hand[who] > 0;
  if (placing && t.kind !== "place") return { error: "Place your pieces first." };
  if (!placing && t.kind !== "move") return { error: "All your pieces are on the board. Slide one." };
  if (s.board[t.to] !== -1) return { error: "That point is taken." };
  if (t.kind === "move" && (t.from === null || s.board[t.from] !== who)) return { error: "Move one of your own pieces." };
  if (t.kind === "move" && !ADJ[t.from!].includes(t.to)) return { error: "Slide along a line to the next point." };
  const board = [...s.board], ids = [...s.ids], hand: [number, number] = [...s.hand], taken: [number, number] = [...s.taken];
  if (t.kind === "place") { board[t.to] = who; ids[t.to] = k; hand[who]--; }
  else { board[t.to] = who; ids[t.to] = ids[t.from!]; board[t.from!] = -1; ids[t.from!] = -1; }
  const mill = millAt(board, t.to, who);
  const canTake = mill !== null && board.some((v) => v === them);
  if (canTake && t.take === null) return { error: "You made a mill! Take one of their pieces." };
  if (!canTake && t.take !== null) return { error: "You can only take a piece when you make a mill." };
  if (t.take !== null) {
    if (board[t.take] !== them) return { error: "Take one of their pieces." };
    if (!takeable(board, them).includes(t.take)) return { error: "That piece is in a mill. Take another one." };
    board[t.take] = -1; ids[t.take] = -1; taken[them]++;
  }
  const sliding = s.hand[0] === 0 && s.hand[1] === 0;
  const quiet = t.take !== null ? 0 : sliding ? s.quiet + 1 : 0;
  const next: MorrisState = { board, ids, hand, taken, turn: them, quiet, last: { ...t, by: who, mill }, winner: null, end: null };
  const left = hand[them] + board.filter((v) => v === them).length;
  if (left < 3) return { s: { ...next, winner: who, end: "pieces" } };
  if (hand[them] === 0 && movable(next, them).length === 0) return { s: { ...next, winner: who, end: "blocked" } };
  if (quiet >= DRAW_AFTER) return { s: { ...next, end: "draw" } };
  return { s: next };
}

/** The game so far, from every turn played (turn k is by player k % 2). Stops at the first bad turn. */
export function replay(turns: string[]) {
  let s = fresh();
  for (const [k, raw] of turns.entries()) {
    const t = parseTurn(raw);
    if (!t) break;
    const r = play(s, t, k);
    if ("error" in r) break;
    s = r.s;
  }
  return s;
}
