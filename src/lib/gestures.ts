/**
 * Send Love gestures: what each one is called, what the notification says,
 * how it feels when it lands, and the one-tap reply. Copied from the website (lib/gestures.ts) to the app
 * (src/lib/gestures.ts): keep in step.
 *
 * The first six are the everyday ones shown big; the rest sit under "More".
 * Reply-only gestures (ate, okay, pranam, forgive) never show in the picker.
 */

/**
 * How it moves when it lands: a heartbeat, a slow squeeze, a punch with a shake, a shower down,
 * a stream up, a poke from the side, a giggly wiggle, a high-five slap, a splash bursting out.
 */
export type Motion = "beat" | "squeeze" | "punch" | "rain" | "rise" | "jab" | "wiggle" | "clap" | "burst";
/** Background colours for the full-screen moment. */
export type Tone = "love" | "fun" | "celebrate" | "care" | "calm" | "night" | "sun" | "mint";

export type Gesture = {
  id: string;
  emoji: string;
  /** On the button: "Hug". */
  label: string;
  /** Notification title, after the sender's name is put in: "🤗 Eswari sent you a hug". */
  title: (who: string) => string;
  /** Notification text when there's no note of their own. */
  body: string;
  /** Big line on the full-screen moment (sender's first name in): "Eswari sent you a hug". */
  line: (who: string) => string;
  /** In the alerts list, after their name: "sent you a hug 🤗". */
  inbox: string;
  /** Reply in one tap: which gesture and what the button says. */
  reply: { id: string; label: string } | null;
  motion: Motion;
  tone: Tone;
  /** Falling or rising bits for rain/rise. */
  bits?: string[];
  group: "top" | "fun" | "celebrate" | "care" | "family" | "reply" | "seasonal";
  /** Seasonal: offered in the picker only between these dates ("MM-DD", may run over New Year). Received any time. */
  season?: { from: string; to: string };
  /** A confetti burst (twice) when it lands. */
  confetti?: boolean;
  /** Web push vibration (Android browsers). */
  vibrate: number[];
};

const HEARTBEAT = [90, 110, 160, 650, 90, 110, 160];
const SQUEEZE = [500, 200, 700];
const KISSES = [40, 60, 40, 60, 40, 60, 40];
const PUNCH = [30, 40, 260];
const SPARKLE = [60, 80, 60, 80, 200];
const SOFT = [120, 120, 120];

export const GESTURES: Gesture[] = [
  { id: "love", emoji: "❤️", label: "Love", title: (w) => `❤️ ${w} sent you love`, body: "Just because.", line: (w) => `${w} sent you love`, inbox: "sent you love ❤️", reply: { id: "love", label: "Send love back ❤️" }, motion: "beat", tone: "love", group: "top", vibrate: HEARTBEAT },
  { id: "hug", emoji: "🤗", label: "Hug", title: (w) => `🤗 ${w} sent you a hug`, body: "A big warm one. Hug back?", line: (w) => `${w} sent you a hug`, inbox: "sent you a hug 🤗", reply: { id: "hug", label: "Hug back 🤗" }, motion: "squeeze", tone: "love", group: "top", vibrate: SQUEEZE },
  { id: "kiss", emoji: "😘", label: "Kiss", title: (w) => `😘 ${w} sent you a kiss`, body: "Mwah!", line: (w) => `${w} sent you a kiss`, inbox: "sent you a kiss 😘", reply: { id: "kiss", label: "Kiss back 😘" }, motion: "rise", bits: ["💋", "😘", "💕"], tone: "love", group: "top", vibrate: KISSES },
  { id: "miss", emoji: "🥺", label: "Miss you", title: (w) => `🥺 ${w} misses you`, body: "Thinking of you right now.", line: (w) => `${w} misses you`, inbox: "misses you 🥺", reply: { id: "miss", label: "Miss you too 🥺" }, motion: "beat", tone: "calm", group: "top", vibrate: HEARTBEAT },
  { id: "thanks", emoji: "🙏", label: "Thank you", title: (w) => `🙏 ${w} says thank you`, body: "They really appreciate you.", line: (w) => `${w} says thank you`, inbox: "says thank you 🙏", reply: { id: "love", label: "Send love ❤️" }, motion: "rise", bits: ["🙏", "💛", "✨"], tone: "sun", group: "top", vibrate: SOFT },
  { id: "punch", emoji: "👊", label: "Punch", title: (w) => `👊 ${w} punched you!`, body: "Ouch 😆 Punch back?", line: (w) => `${w} punched you!`, inbox: "punched you 👊", reply: { id: "punch", label: "Punch back 👊" }, motion: "punch", tone: "fun", group: "top", vibrate: PUNCH },

  { id: "poke", emoji: "🫵", label: "Poke", title: (w) => `🫵 ${w} poked you`, body: "Hey! Reply to me 😤", line: (w) => `${w} poked you`, inbox: "poked you 🫵", reply: { id: "poke", label: "Poke back 🫵" }, motion: "jab", tone: "mint", group: "fun", vibrate: [30, 70, 30] },
  { id: "tickle", emoji: "🤭", label: "Tickle", title: (w) => `🤭 ${w} is tickling you!`, body: "Hehe, stop it!", line: (w) => `${w} is tickling you!`, inbox: "tickled you 🤭", reply: { id: "tickle", label: "Tickle back 🤭" }, motion: "wiggle", tone: "sun", group: "fun", vibrate: [20, 30, 20, 30, 20, 30, 20, 30, 20] },
  { id: "highfive", emoji: "🙌", label: "High five", title: (w) => `🙌 ${w} high-fived you`, body: "Up top!", line: (w) => `${w} high-fived you`, inbox: "high-fived you 🙌", reply: { id: "highfive", label: "High five back 🙌" }, motion: "clap", tone: "celebrate", group: "fun", vibrate: [25, 40, 140] },
  { id: "splash", emoji: "💦", label: "Water splash", title: (w) => `💦 ${w} splashed you!`, body: "Wake up! 😆", line: (w) => `${w} splashed you!`, inbox: "splashed you 💦", reply: { id: "splash", label: "Splash back 💦" }, motion: "burst", bits: ["💧", "💦", "💧"], tone: "calm", group: "fun", vibrate: [40, 30, 40, 30, 160] },
  { id: "funny", emoji: "🤪", label: "Funny face", title: (w) => `🤪 ${w} made a funny face at you`, body: "Bet you smiled 😜", line: (w) => `${w} made a funny face at you`, inbox: "made a funny face at you 🤪", reply: { id: "funny", label: "Funny face back 🤪" }, motion: "wiggle", tone: "fun", group: "fun", vibrate: [60, 60, 60] },
  { id: "bribe", emoji: "🍫", label: "Bribe", title: (w) => `🍫 ${w} is bribing you with chocolate`, body: "Now will you do it? 😏", line: (w) => `${w} is bribing you`, inbox: "bribed you with chocolate 🍫", reply: { id: "deal", label: "Deal 🤝" }, motion: "rain", bits: ["🍫", "🍬", "🍭"], tone: "sun", group: "fun", vibrate: [60, 80, 60, 80, 200] },

  { id: "birthday", emoji: "🎂", label: "Happy Birthday", title: (w) => `🎂 ${w} wishes you a Happy Birthday!`, body: "Have the best day 🎈", line: (w) => `${w} wishes you a Happy Birthday!`, inbox: "wished you a Happy Birthday 🎂", reply: { id: "thanks", label: "Say thanks 🙏" }, motion: "rain", bits: ["🎈", "🎁", "🎉", "🎂"], tone: "celebrate", group: "celebrate", confetti: true, vibrate: SPARKLE },
  { id: "anniversary", emoji: "💞", label: "Happy Anniversary", title: (w) => `💞 ${w} wishes you a Happy Anniversary!`, body: "Here's to many more years together ✨", line: (w) => `${w} wishes you a Happy Anniversary!`, inbox: "wished you a Happy Anniversary 💞", reply: { id: "thanks", label: "Say thanks 🙏" }, motion: "rain", bits: ["💕", "🌹", "✨", "🥂"], tone: "love", group: "celebrate", confetti: true, vibrate: SPARKLE },
  { id: "newyear", emoji: "🥂", label: "Happy New Year", title: (w) => `🥂 ${w} wishes you a Happy New Year!`, body: "Wishing you a wonderful year ahead ✨", line: (w) => `${w} wishes you a Happy New Year!`, inbox: "wished you a Happy New Year 🥂", reply: { id: "newyear", label: "Wish back 🥂" }, motion: "burst", bits: ["✨", "🎉", "⭐", "🎊", "🥳"], tone: "night", group: "celebrate", confetti: true, vibrate: SPARKLE },
  { id: "congrats", emoji: "🎉", label: "Congrats", title: (w) => `🎉 ${w} is congratulating you`, body: "Well done!", line: (w) => `${w} says congratulations!`, inbox: "congratulated you 🎉", reply: { id: "thanks", label: "Say thanks 🙏" }, motion: "rain", bits: ["🎉", "🎊", "✨", "🥳"], tone: "celebrate", group: "celebrate", vibrate: SPARKLE },
  { id: "luck", emoji: "🍀", label: "Good luck", title: (w) => `🍀 ${w} wishes you luck`, body: "You've got this!", line: (w) => `${w} wishes you luck`, inbox: "wished you luck 🍀", reply: { id: "thanks", label: "Say thanks 🙏" }, motion: "rain", bits: ["🍀", "✨", "🌟"], tone: "care", group: "celebrate", vibrate: SPARKLE },
  { id: "proud", emoji: "🏅", label: "Proud of you", title: (w) => `🏅 ${w} is proud of you`, body: "Really proud.", line: (w) => `${w} is proud of you`, inbox: "is proud of you 🏅", reply: { id: "thanks", label: "Say thanks 🙏" }, motion: "rain", bits: ["🏅", "⭐", "✨"], tone: "celebrate", group: "celebrate", vibrate: SPARKLE },
  { id: "flowers", emoji: "💐", label: "Flowers", title: (w) => `💐 ${w} sent you flowers`, body: "For you 🌸", line: (w) => `${w} sent you flowers`, inbox: "sent you flowers 💐", reply: { id: "thanks", label: "Say thanks 🙏" }, motion: "rain", bits: ["🌸", "🌷", "🌼", "🌹"], tone: "love", group: "celebrate", vibrate: SOFT },


  { id: "eaten", emoji: "🍛", label: "Have you eaten?", title: (w) => `🍛 ${w} is asking: have you eaten?`, body: "Don't skip your meal!", line: (w) => `${w} asks: have you eaten?`, inbox: "asked if you've eaten 🍛", reply: { id: "ate", label: "Yes, I've eaten 😋" }, motion: "beat", tone: "sun", group: "care", vibrate: SOFT },
  { id: "call", emoji: "📞", label: "Call me", title: (w) => `📞 ${w} wants to talk`, body: "Call when you're free. No rush.", line: (w) => `${w} wants to talk`, inbox: "wants you to call 📞", reply: { id: "ok", label: "Okay, will call 👍" }, motion: "beat", tone: "care", group: "care", vibrate: [200, 150, 200, 150, 200] },
  { id: "drive", emoji: "🚗", label: "Drive safe", title: (w) => `🚗 ${w} says drive safe`, body: "Message when you reach.", line: (w) => `${w} says drive safe`, inbox: "says drive safe 🚗", reply: { id: "ok", label: "Will do 👍" }, motion: "beat", tone: "care", group: "care", vibrate: SOFT },
  { id: "getwell", emoji: "🤒", label: "Get well soon", title: (w) => `🤒 ${w} hopes you feel better`, body: "Rest up and get well soon.", line: (w) => `${w} hopes you feel better`, inbox: "hopes you feel better 🤒", reply: { id: "thanks", label: "Say thanks 🙏" }, motion: "squeeze", tone: "calm", group: "care", vibrate: SQUEEZE },

  { id: "bless", emoji: "🤲", label: "Blessings", title: (w) => `🤲 ${w} sends blessings`, body: "Bless you always.", line: (w) => `${w} sends blessings`, inbox: "sent blessings 🤲", reply: { id: "pranam", label: "Pranam 🙇" }, motion: "rain", bits: ["🌼", "✨", "🪔"], tone: "sun", group: "family", vibrate: SOFT },
  { id: "sorry", emoji: "🥹", label: "Sorry", title: (w) => `🥹 ${w} says sorry`, body: "Forgive them?", line: (w) => `${w} says sorry`, inbox: "said sorry 🥹", reply: { id: "forgive", label: "Forgive 🤝" }, motion: "squeeze", tone: "calm", group: "family", vibrate: SQUEEZE },
  { id: "night", emoji: "🌙", label: "Good night", title: (w) => `🌙 Good night from ${w}`, body: "Sleep well.", line: (w) => `Good night from ${w}`, inbox: "said good night 🌙", reply: { id: "night", label: "Good night 🌙" }, motion: "rain", bits: ["⭐", "✨", "🌙"], tone: "night", group: "family", vibrate: SOFT },
  { id: "morning", emoji: "☀️", label: "Good morning", title: (w) => `☀️ Good morning from ${w}`, body: "Have a lovely day.", line: (w) => `Good morning from ${w}`, inbox: "said good morning ☀️", reply: { id: "morning", label: "Good morning ☀️" }, motion: "rise", bits: ["☀️", "🌼", "☕"], tone: "sun", group: "family", vibrate: SOFT },

  // Replies only.
  { id: "ate", emoji: "😋", label: "I've eaten", title: (w) => `😋 ${w} has eaten`, body: "Don't worry!", line: (w) => `${w} has eaten`, inbox: "has eaten 😋", reply: { id: "love", label: "Send love ❤️" }, motion: "beat", tone: "sun", group: "reply", vibrate: SOFT },
  { id: "ok", emoji: "👍", label: "Okay", title: (w) => `👍 ${w} says okay`, body: "Got your message.", line: (w) => `${w} says okay`, inbox: "says okay 👍", reply: null, motion: "beat", tone: "care", group: "reply", vibrate: SOFT },
  { id: "pranam", emoji: "🙇", label: "Pranam", title: (w) => `🙇 ${w} sends pranam`, body: "With respect and love.", line: (w) => `${w} sends pranam`, inbox: "sent pranam 🙇", reply: { id: "bless", label: "Bless them 🤲" }, motion: "beat", tone: "sun", group: "reply", vibrate: SOFT },
  { id: "deal", emoji: "🤝", label: "Deal", title: (w) => `🤝 ${w} says deal!`, body: "Bribe accepted 😄", line: (w) => `${w} says deal!`, inbox: "accepted your bribe 🤝", reply: { id: "highfive", label: "High five 🙌" }, motion: "clap", tone: "sun", group: "reply", vibrate: [25, 40, 140] },
  { id: "forgive", emoji: "🤝", label: "Forgiven", title: (w) => `🤝 ${w} forgives you`, body: "All good ❤️", line: (w) => `${w} forgives you`, inbox: "forgave you 🤝", reply: { id: "hug", label: "Hug 🤗" }, motion: "squeeze", tone: "love", group: "reply", vibrate: SQUEEZE },
];

const BY_ID = new Map(GESTURES.map((g) => [g.id, g]));
/** Older apps send only an emoji: the gesture it now stands for. */
const OLD_EMOJI: Record<string, string> = { "❤️": "love", "💛": "love", "🤗": "hug", "😘": "kiss", "🥹": "miss", "🙏": "thanks", "☕": "love", "🌙": "night" };

export const gesture = (id: string | null | undefined) => BY_ID.get(id ?? "") ?? BY_ID.get("love")!;
/** Heartbeats and hugs hold their face inside the gesture; everything else shows the face as a badge so the gesture is fully seen. */
export const faceInside = (g: Gesture) => g.motion === "beat" || g.motion === "squeeze";
export const fromEmoji = (emoji: string | null | undefined) => gesture(OLD_EMOJI[emoji ?? ""] ?? "love");
export const TOP = GESTURES.filter((g) => g.group === "top");
/** Seasonal gestures offered right now (e.g. Happy New Year from 28 Dec to 10 Jan), shown big above the rest. */
export function seasonal(now = new Date()) {
  const md = `${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  return GESTURES.filter((g) => g.season && (g.season.from <= g.season.to ? md >= g.season.from && md <= g.season.to : md >= g.season.from || md <= g.season.to));
}
export const MORE: { name: string; items: Gesture[] }[] = [
  { name: "Fun", items: GESTURES.filter((g) => g.group === "fun") },
  { name: "Celebrate", items: GESTURES.filter((g) => g.group === "celebrate") },
  { name: "Care", items: GESTURES.filter((g) => g.group === "care") },
  { name: "Family", items: GESTURES.filter((g) => g.group === "family") },
];

/** Full-screen colours: [top, middle, bottom] and the text colour on them. */
export const TONES: Record<Tone, { bg: [string, string, string]; ink: string; button: string }> = {
  love: { bg: ["#ffdee2", "#ff91a5", "#d6466e"], ink: "#4a0f1e", button: "#d23a57" },
  fun: { bg: ["#ffe7c2", "#ffa45c", "#e2502e"], ink: "#4a1a05", button: "#d2491f" },
  celebrate: { bg: ["#f3e6ff", "#c79bff", "#7a45d6"], ink: "#2a0f4a", button: "#6a3bc4" },
  care: { bg: ["#e3f6ec", "#8fd6b0", "#2f8f63"], ink: "#0c3322", button: "#1d7a50" },
  calm: { bg: ["#e5efff", "#9dbdf5", "#4a6fc4"], ink: "#0f234a", button: "#3a5fb4" },
  night: { bg: ["#3b3f78", "#24275a", "#0f1133"], ink: "#f4f1ff", button: "#3b3f9c" },
  sun: { bg: ["#fff6d6", "#ffd36b", "#f0a020"], ink: "#4a3205", button: "#c47d0a" },
  mint: { bg: ["#e0fbf4", "#86e3cc", "#1fa68a"], ink: "#063a30", button: "#14876f" },
};
