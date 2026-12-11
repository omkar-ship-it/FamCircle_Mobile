/**
 * Repeating plans, worked out in India time so "every month on the 5th"
 * and "every year on 12 March" land on the right local day.
 */
export type Repeat = "none" | "daily" | "weekly" | "monthly" | "yearly";
const IST = 330 * 60_000;

function step(d: Date, repeat: Repeat, n: number) {
  if (repeat === "daily") return new Date(d.getTime() + n * 864e5);
  if (repeat === "weekly") return new Date(d.getTime() + n * 7 * 864e5);
  const l = new Date(d.getTime() + IST);
  const day = l.getUTCDate();
  if (repeat === "monthly") {
    l.setUTCDate(1);
    l.setUTCMonth(l.getUTCMonth() + n);
    const last = new Date(Date.UTC(l.getUTCFullYear(), l.getUTCMonth() + 1, 0)).getUTCDate();
    l.setUTCDate(Math.min(day, last));
  } else if (repeat === "yearly") {
    l.setUTCFullYear(l.getUTCFullYear() + n);
    if (l.getUTCDate() !== day) l.setUTCDate(0); // 29 Feb in a non-leap year: the 28th
  }
  return new Date(l.getTime() - IST);
}

/** Every start of this plan between `from` and `to` (at most `max`). */
export function occurrences(start: Date, repeat: Repeat, from: Date, to: Date, max = 60): Date[] {
  if (repeat === "none") return start >= from && start <= to ? [start] : [];
  const out: Date[] = [];
  // Jump close to `from` before stepping, so long-running repeats stay cheap.
  let n = 0;
  if (start < from) {
    const span = repeat === "daily" ? 864e5 : repeat === "weekly" ? 7 * 864e5 : repeat === "monthly" ? 28 * 864e5 : 365 * 864e5;
    n = Math.max(0, Math.floor((from.getTime() - start.getTime()) / span) - 1);
  }
  for (let i = 0; i < 400 && out.length < max; i++, n++) {
    const d = step(start, repeat, n);
    if (d > to) break;
    if (d >= from) out.push(d);
  }
  return out;
}

/** The next start at or after `after`, or null if it never comes again. */
export function nextOccurrence(start: Date, repeat: Repeat, after: Date): Date | null {
  return occurrences(start, repeat, after, new Date(after.getTime() + 400 * 864e5), 1)[0] ?? null;
}
