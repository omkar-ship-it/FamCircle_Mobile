/**
 * Family rituals: small things a family does together, again and again.
 * Each one is a ready-made, repeating plan. Picking one fills in the plan
 * form (title, day, time, repeat, reminder, a how-to note) and the family
 * can change any of it before saving. Same file in the app (src/lib/rituals.ts).
 */
import type { Repeat } from "./occur";

export type RitualGroup = "daily" | "weekly" | "monthly" | "yearly";
export type Ritual = {
  id: string;
  emoji: string;
  title: string;
  /** One line on why it matters, shown when it's picked. */
  why: string;
  /** How to do it, saved as the plan's notes. */
  how: string;
  repeat: Exclude<Repeat, "none">;
  /** 0 = Sunday … 6 = Saturday, for weekly and monthly rituals. */
  weekday?: number;
  /** Month (1–12) and day, for yearly rituals. */
  month?: number;
  day?: number;
  /** "HH:MM", or null for all day. */
  time: string | null;
  remind: number | null;
};

export const RITUAL_GROUPS: { v: RitualGroup; l: string }[] = [
  { v: "daily", l: "Every day" },
  { v: "weekly", l: "Every week" },
  { v: "monthly", l: "Every month" },
  { v: "yearly", l: "Once a year" },
];

export const RITUALS: Ritual[] = [
  // Every day
  { id: "dinner", emoji: "🍽️", title: "Dinner together, no phones", why: "The simplest ritual with the biggest payoff.", how: "Phones go in a basket. Everyone shares one high and one low from their day.", repeat: "daily", time: "20:30", remind: 15 },
  { id: "grandparents", emoji: "📞", title: "Call the grandparents", why: "Five minutes a day keeps Dadi and Nana in the middle of things.", how: "Kids take turns telling one thing from their day. Video if you can.", repeat: "daily", time: "19:00", remind: 0 },
  { id: "gratitude", emoji: "🪔", title: "Evening prayer and gratitude", why: "Ends the day on what went right.", how: "Light a diya or just sit together. Each person says one thing they're grateful for.", repeat: "daily", time: "19:30", remind: 0 },
  { id: "chai", emoji: "☕", title: "Morning chai together", why: "Ten slow minutes before the day starts running.", how: "Same table, same time. Talk about the day ahead, no screens.", repeat: "daily", time: "07:00", remind: 0 },
  { id: "story", emoji: "📖", title: "Bedtime story", why: "Kids remember who read to them.", how: "Take turns reading, or make one up together. Grandparents can join on video.", repeat: "daily", time: "21:00", remind: 0 },
  { id: "walk", emoji: "🚶", title: "After-dinner walk", why: "Walking side by side makes talking easy.", how: "Round the block or the colony. Whoever wants to come, comes.", repeat: "daily", time: "21:15", remind: 0 },

  // Every week
  { id: "breakfast", emoji: "🥞", title: "Sunday breakfast", why: "One unhurried meal a week, together.", how: "Everyone helps cook one thing. No rushing off.", repeat: "weekly", weekday: 0, time: "09:00", remind: 60 },
  { id: "movie", emoji: "🎬", title: "Family movie night", why: "Something everyone looks forward to on Friday.", how: "Take turns picking the movie. Popcorn duty rotates too.", repeat: "weekly", weekday: 5, time: "20:00", remind: 60 },
  { id: "games", emoji: "🎲", title: "Game night", why: "Laughing together, across ages.", how: "Carrom, Ludo, cards, Pictionary. The winner picks next week's game.", repeat: "weekly", weekday: 6, time: "19:30", remind: 60 },
  { id: "meeting", emoji: "💬", title: "Family check-in", why: "Fifteen minutes that stops small things becoming big ones.", how: "The week's plans, one thing that went well, one thing to fix, and who needs help.", repeat: "weekly", weekday: 0, time: "18:00", remind: 15 },
  { id: "cook", emoji: "🧑‍🍳", title: "Cook together", why: "Recipes are how families pass things down.", how: "Pick a family recipe. The youngest is head chef's assistant.", repeat: "weekly", weekday: 0, time: "12:00", remind: 60 },
  { id: "abroad", emoji: "🌏", title: "Call the family abroad", why: "Distance matters less when the call is on the calendar.", how: "Same time every week so nobody has to plan it. Pass the phone around.", repeat: "weekly", weekday: 6, time: "18:30", remind: 15 },
  { id: "outing", emoji: "🌳", title: "Sunday morning outing", why: "Fresh air, a new place, no chores.", how: "Park, lake, fort or a long drive. Take turns choosing where.", repeat: "weekly", weekday: 0, time: "07:00", remind: 1440 },
  { id: "screenfree", emoji: "📵", title: "Screen-free evening", why: "One evening a week the house gets its voices back.", how: "All screens off from 7. Board games, music, terrace time.", repeat: "weekly", weekday: 3, time: "19:00", remind: 60 },
  { id: "chores", emoji: "🧹", title: "Clean-up hour", why: "Many hands, one playlist, done in an hour.", how: "Everyone gets one room. Music on loud.", repeat: "weekly", weekday: 6, time: "10:00", remind: 60 },

  // Every month
  { id: "eatout", emoji: "🍕", title: "Try a new place to eat", why: "A small adventure to look forward to each month.", how: "Each month someone else picks a restaurant nobody has tried.", repeat: "monthly", weekday: 6, time: "19:30", remind: 1440 },
  { id: "plan", emoji: "🗓️", title: "Plan the month ahead", why: "No more \"nobody told me\".", how: "Birthdays, school dates, trips and visits go on the FamCircle calendar together.", repeat: "monthly", weekday: 0, time: "18:00", remind: 60 },
  { id: "oneonone", emoji: "🧒", title: "One-on-one time with a child", why: "Every child needs time where they're the only one.", how: "One parent, one child, their choice of activity. Rotate each month.", repeat: "monthly", weekday: 6, time: "11:00", remind: 1440 },
  { id: "date", emoji: "💑", title: "Parents' date night", why: "A strong couple makes a calmer home.", how: "Just the two of you. No talking about bills or homework.", repeat: "monthly", weekday: 6, time: "20:00", remind: 1440 },
  { id: "giveback", emoji: "🤝", title: "Give back together", why: "Kids learn kindness by doing it.", how: "Temple seva, a donation drive, feeding strays or helping a neighbour.", repeat: "monthly", weekday: 0, time: "10:00", remind: 1440 },
  { id: "photos", emoji: "📸", title: "Photo dump", why: "The month's memories, all in one place.", how: "Everyone posts their five favourite photos of the month in Space.", repeat: "monthly", weekday: 0, time: "20:00", remind: 60 },
  { id: "visit", emoji: "🏡", title: "Visit the grandparents", why: "Calls are good. Showing up is better.", how: "A meal at their place. Bring something the kids made.", repeat: "monthly", weekday: 0, time: "12:00", remind: 1440 },

  // Once a year
  { id: "review", emoji: "🎆", title: "Year-in-review night", why: "Look back together before looking ahead.", how: "Each person shares their best moment, biggest lesson and one wish for next year.", repeat: "yearly", month: 12, day: 31, time: "21:00", remind: 1440 },
  { id: "letters", emoji: "✉️", title: "Letters to our future selves", why: "Opened a year later, they're priceless.", how: "Everyone writes a letter. Seal them and open last year's.", repeat: "yearly", month: 1, day: 1, time: "11:00", remind: 1440 },
  { id: "photo", emoji: "📷", title: "Annual family photo", why: "One photo a year, a lifetime of growing up.", how: "Same spot, same pose, every year. Move the date to your festival.", repeat: "yearly", month: 11, day: 1, time: null, remind: -480 },
  { id: "trip", emoji: "✈️", title: "Plan the family trip", why: "Half the fun is planning it together.", how: "Everyone suggests one place. Vote, then fix the dates and budget.", repeat: "yearly", month: 2, day: 1, time: "18:00", remind: 1440 },
  { id: "native", emoji: "🛕", title: "Trip to our native place", why: "Kids should know where the family comes from.", how: "Visit the village or hometown. Let the elders tell the old stories.", repeat: "yearly", month: 5, day: 1, time: null, remind: -480 },
];

/** The six shown first in the guided tour. */
export const STARTER_RITUALS = ["dinner", "grandparents", "breakfast", "movie", "meeting", "date"].map((id) => RITUALS.find((r) => r.id === id)!);

/** When the ritual next falls, in the phone's own time. */
export function ritualStart(r: Ritual, now = new Date()): { date: Date; allDay: boolean } {
  const [h, m] = (r.time ?? "00:00").split(":").map(Number);
  const d = new Date(now);
  d.setHours(h, m, 0, 0);
  if (r.repeat === "yearly") {
    d.setMonth((r.month ?? 1) - 1, r.day ?? 1);
    if (d <= now) d.setFullYear(d.getFullYear() + 1);
  } else if (r.weekday != null) {
    d.setDate(d.getDate() + ((r.weekday - d.getDay() + 7) % 7));
    if (d <= now) d.setDate(d.getDate() + 7);
  } else if (d <= now) {
    d.setDate(d.getDate() + 1);
  }
  return { date: d, allDay: r.time === null };
}
