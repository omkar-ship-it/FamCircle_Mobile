/**
 * The Puli Meka (Aadu Puli Attam) board: a triangle whose upper three rows
 * stretch out into a rectangle, 23 points in all. Only the shape lives here
 * (points, lines, neighbours, jumps); the rules are on the server (lib/puli.ts).
 * Copied from the website (lib/puliBoard.ts): keep in step.
 *
 *            0                      the peak
 *   1   2  3  4  5   6              row 1 (1 and 6: the rectangle's sides)
 *   7   8  9 10 11  12              row 2
 *  13  14 15 16 17  18              row 3
 *      19 20 21 22                  the base
 *
 * Four lines run down from the peak (through 2/8/14/19, 3/9/15/20, 4/10/16/21,
 * 5/11/17/22); each row is a line; 1-7-13 and 6-12-18 are the rectangle's sides.
 */

/** Board drawn in a 1000 × 1120 box (taller than wide). */
export const BOX = { w: 1000, h: 1120 };

/** The gap from the peak to row 1 is twice the others, so the points near the top aren't cramped. */
const ROW_Y = [56, 459, 661, 863, 1064];
const PEAK = { x: 500, y: ROW_Y[0] };
/** Where each of the four downward lines crosses a row (spread grows with depth). */
const rayX = (row: number, k: number) => 500 + (k - 1.5) * 56 * (row + 1);

export const POINTS: { x: number; y: number }[] = [
  PEAK,
  ...[1, 2, 3].flatMap((r) => [{ x: 60, y: ROW_Y[r] }, ...[0, 1, 2, 3].map((k) => ({ x: rayX(r, k), y: ROW_Y[r] })), { x: 940, y: ROW_Y[r] }]),
  ...[0, 1, 2, 3].map((k) => ({ x: rayX(4, k), y: ROW_Y[4] })),
];

const row = (r: number) => [1, 2, 3, 4, 5, 6].map((k) => (r - 1) * 6 + k);
/** Every straight line on the board, as the points along it in order. */
export const LINES: number[][] = [
  ...[0, 1, 2, 3].map((k) => [0, 2 + k, 8 + k, 14 + k, 19 + k]),
  row(1), row(2), row(3),
  [19, 20, 21, 22],
  [1, 7, 13], [6, 12, 18],
];

/** Neighbours along a line. */
export const ADJ: number[][] = POINTS.map((_, p) => {
  const out = new Set<number>();
  for (const l of LINES) { const i = l.indexOf(p); if (i < 0) continue; if (i > 0) out.add(l[i - 1]); if (i < l.length - 1) out.add(l[i + 1]); }
  return [...out];
});

/** Jumps: from → over → to, three in a straight line. */
export const JUMPS: [number, number, number][] = LINES.flatMap((l) => l.flatMap((_, i) => (i + 2 < l.length ? [[l[i], l[i + 1], l[i + 2]], [l[i + 2], l[i + 1], l[i]]] as [number, number, number][] : [])));

/** The point jumped over going from a to b, or null. */
export const over = (a: number, b: number) => JUMPS.find((j) => j[0] === a && j[2] === b)?.[1] ?? null;

export const GOATS = 15, TIGERS_START = [0, 3, 4], CATCH_TO_WIN = 6, DRAW_AFTER = 60;

/** A move: "p5" (a goat placed on 5), "m3-9" (slide 3 to 9), "j3-15" (a tiger jumps 3 over 9 to 15, taking the goat). */
export type Move = { kind: "place" | "move" | "jump"; from: number | null; to: number };
export function parseMove(raw: unknown): Move | null {
  if (typeof raw !== "string") return null;
  const m = /^(?:p(\d{1,2})|([mj])(\d{1,2})-(\d{1,2}))$/.exec(raw);
  if (!m) return null;
  const ok = (n: number) => n >= 0 && n < POINTS.length;
  if (m[1] !== undefined) { const to = Number(m[1]); return ok(to) ? { kind: "place", from: null, to } : null; }
  const from = Number(m[3]), to = Number(m[4]);
  return ok(from) && ok(to) ? { kind: m[2] === "j" ? "jump" : "move", from, to } : null;
}
export const moveText = (m: Move) => (m.kind === "place" ? `p${m.to}` : `${m.kind === "jump" ? "j" : "m"}${m.from}-${m.to}`);

/** A move laid on the board (no checking: the server already did). 0 goat, 1 tiger, -1 empty. */
export function applyMove(board: number[], m: Move) {
  const b = [...board];
  if (m.kind === "place") { b[m.to] = 0; return b; }
  b[m.to] = b[m.from!]; b[m.from!] = -1;
  if (m.kind === "jump") { const o = over(m.from!, m.to); if (o !== null) b[o] = -1; }
  return b;
}
