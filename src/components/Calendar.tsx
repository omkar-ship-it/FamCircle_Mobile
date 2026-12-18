import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { Bell, ChevronLeft, ChevronRight, Lock, MapPin, Plus, Repeat as RepeatIcon, Sparkles, Trash2, Users } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { Platform, ScrollView, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { FadeIn, FadeInRight, LinearTransition, ZoomIn, runOnJS } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api, first, useNow, type CircleState, type Person } from "../lib/api";
import { feel } from "../lib/feel";
import { occurrences, type Repeat } from "../lib/occur";
import { pref } from "../lib/prefs";
import { RITUAL_GROUPS, RITUALS, ritualStart, STARTER_RITUALS, type Ritual, type RitualGroup } from "../lib/rituals";
import { C, num, shadow } from "../lib/theme";
import { Avatar, Button, Chip, Field, PLACE_ICON, Press, Sheet, Spinner, T, useToast, Input } from "./ui";

export type Plan = {
  id: string; title: string; emoji: string; startsAt: string; endsAt: string | null; allDay: boolean; repeat: Repeat;
  placeName: string | null; notes: string | null; audience: string[] | null; remindMinutes: number | null;
  createdBy: Person; rsvps: { userId: string; status: "going" | "no" }[];
};
type Occ = { plan: Plan; at: Date };

const EMOJI = ["📅", "🎂", "🍕", "🏫", "🏥", "✈️", "🎉", "💍", "🏏", "🛒", "🙏", "🎬"];
const DAY = 864e5;

/**
 * A plan's icon. The 📅 emoji always shows "July 17" (World Emoji Day) on Android and iPhone,
 * so plain plans get a little tile with their real date instead.
 */
function PlanMark({ emoji, date, size }: { emoji: string; date: Date; size: number }) {
  if (emoji !== "📅") return <T allowFontScaling={false} style={{ fontSize: size * 0.5 }}>{emoji}</T>;
  const w = size * 0.62;
  return (
    <View style={{ width: w, borderRadius: w * 0.2, backgroundColor: "#fff", overflow: "hidden", borderWidth: 1, borderColor: "rgba(22,32,27,.08)" }}>
      <View style={{ backgroundColor: "#e0453f", paddingVertical: size * 0.02, alignItems: "center" }}>
        <T allowFontScaling={false} style={{ fontSize: Math.round(size * 0.15), fontWeight: "700", color: "#fff", letterSpacing: 0.5 }}>{date.toLocaleDateString("en-IN", { month: "short" }).toUpperCase()}</T>
      </View>
      <T allowFontScaling={false} style={{ textAlign: "center", fontSize: Math.round(size * 0.3), fontWeight: "700", color: C.ink, lineHeight: Math.round(size * 0.38) }}>{date.getDate()}</T>
    </View>
  );
}

const startOfDay = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const startOfWeek = (d: Date) => { const x = startOfDay(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
const time = (d: Date) => d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
function dayTitle(d: Date, now: Date) {
  if (sameDay(d, now)) return "Today";
  if (sameDay(d, new Date(now.getTime() + DAY))) return "Tomorrow";
  return d.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short" });
}
const isCelebration = (p: Plan) => p.repeat === "yearly" && (p.emoji === "🎂" || p.emoji === "💍" || /birthday|anniversary|bday/i.test(p.title));

export function occurrencesIn(plans: Plan[], from: Date, to: Date): Occ[] {
  return plans
    .flatMap((plan) => occurrences(new Date(plan.startsAt), plan.repeat, from, to, 40).map((at) => ({ plan, at })))
    .sort((a, b) => a.at.getTime() - b.at.getTime() || Number(b.plan.allDay) - Number(a.plan.allDay));
}

/* ---------------------------------------------------------------- today, on the map */

/** "Riya's birthday" belongs to Riya: the member named in a celebration's title, if any. */
function whoseDay(p: Plan, members: CircleState["members"]) {
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return members.find((m) => [m.nickname, first(m.name)].some((n) => n && n.length > 1 && new RegExp(`\\b${esc(n)}\\b`, "i").test(p.title))) ?? null;
}

const startOfMonth = (d: Date) => { const x = startOfDay(d); x.setDate(1); return x; };
/** The Monday on or before the 1st, through six weeks: a full month grid. */
const monthGrid = (m: Date) => { const s0 = startOfWeek(startOfMonth(m)); return Array.from({ length: 42 }, (_, i) => new Date(s0.getFullYear(), s0.getMonth(), s0.getDate() + i)); };

/** One day in the month grid: the date, a face or 🎂 for a celebration, dots for plans. */
function MonthCell({ d, inMonth, on, isToday, items, members, onPick }: { d: Date; inMonth: boolean; on: boolean; isToday: boolean; items: Occ[]; members: CircleState["members"]; onPick: () => void }) {
  const party = items.find((o) => isCelebration(o.plan));
  const who = party ? whoseDay(party.plan, members) : null;
  const rest = items.filter((o) => o !== party && o.plan.repeat !== "daily");
  return (
    <Press onPress={onPick} accessibilityLabel={`${d.toDateString()}${items.length ? `, ${items.map((o) => o.plan.title).join(", ")}` : ""}`} accessibilityState={{ selected: on }} style={{ flex: 1, height: 50, alignItems: "center", gap: 4, paddingTop: 6, borderRadius: 14, opacity: inMonth ? 1 : 0.35, backgroundColor: on ? C.brand : isToday ? C.brandSoft : party && inMonth ? "#fff1f4" : "transparent" }}>
      <T style={[{ fontSize: 15, fontWeight: "600", lineHeight: 17, color: on ? "#fff" : C.ink }, num]}>{d.getDate()}</T>
      {party ? (
        who ? (
          <View><Avatar p={who} size={20} ring={on ? 1.5 : 0} /><T style={{ position: "absolute", right: -5, bottom: -4, fontSize: 9 }}>{party.plan.emoji}</T></View>
        ) : <T style={{ fontSize: 15, lineHeight: 18 }}>{party.plan.emoji}</T>
      ) : (
        <View style={{ marginTop: 4, height: 6, flexDirection: "row", gap: 2 }}>{rest.slice(0, 3).map((o, i) => <View key={i} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: on ? "#fff" : C.brand }} />)}</View>
      )}
    </Press>
  );
}

export function TodayStrip({ plans, onOpen }: { plans: Plan[] | null; onOpen: () => void }) {
  const now = useNow(60_000);
  const today = useMemo(() => (plans ? occurrencesIn(plans, startOfDay(new Date(now)), new Date(startOfDay(new Date(now)).getTime() + DAY - 1)) : []), [plans, now]);
  if (!today.length) return null;
  const next = today.find((o) => o.plan.allDay || o.at.getTime() > now - 3600e3) ?? today[0];
  return (
    <Press onPress={onOpen} scale={0.98} style={{ marginHorizontal: 8, marginBottom: 8, marginTop: 4, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 18, backgroundColor: "#fff", padding: 12 }}>
      <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: "#eef3ff", alignItems: "center", justifyContent: "center" }}><PlanMark emoji={next.plan.emoji} date={next.at} size={40} /></View>
      <View style={{ flex: 1 }}>
        <T style={{ fontSize: 12, fontWeight: "600", letterSpacing: 1, textTransform: "uppercase", color: C.faint }}>Today</T>
        <T numberOfLines={1} style={{ fontSize: 15, fontWeight: "600" }}>{next.plan.title}<T style={{ fontSize: 15, fontWeight: "400", color: C.soft }}> · {next.plan.allDay ? "all day" : time(next.at)}</T></T>
      </View>
      {today.length > 1 ? <View style={{ borderRadius: 999, backgroundColor: C.sunk, paddingHorizontal: 10, paddingVertical: 4 }}><T style={{ fontSize: 12, fontWeight: "600", color: C.soft }}>+{today.length - 1}</T></View> : null}
    </Press>
  );
}

/* ---------------------------------------------------------------- date and time fields */

function WhenField({ label, value, mode, disabled, onChange }: { label: string; value: Date; mode: "date" | "time"; disabled?: boolean; onChange: (d: Date) => void }) {
  // "Mon, 30 Nov" (the year only when it isn't this one), so it fits on one line.
  const text = mode === "date" ? value.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", ...(value.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}) }) : time(value);
  return (
    <View style={{ flex: 1 }}>
      <T style={{ marginBottom: 4, paddingHorizontal: 4, fontSize: 12, fontWeight: "600", color: C.faint }}>{label}</T>
      {Platform.OS === "ios" ? (
        <View style={{ minHeight: 48, borderRadius: 16, backgroundColor: "#fff", borderWidth: 1.5, borderColor: C.line, alignItems: "flex-start", justifyContent: "center", paddingHorizontal: 4 }}>
          <DateTimePicker value={value} mode={mode} display="compact" disabled={disabled} accentColor={C.brand} onChange={(_, d) => d && onChange(d)} />
        </View>
      ) : (
        <Press disabled={disabled} onPress={() => DateTimePickerAndroid.open({ value, mode, onChange: (e, d) => e.type === "set" && d && onChange(d) })} style={{ minHeight: 48, borderRadius: 16, backgroundColor: "#fff", borderWidth: 1.5, borderColor: C.line, justifyContent: "center", paddingHorizontal: 12 }}>
          <T numberOfLines={1} style={[{ fontSize: 16 }, num]}>{text}</T>
        </Press>
      )}
    </View>
  );
}

/* ---------------------------------------------------------------- the plan sheet */

const REMIND_TIMED = [{ v: null, l: "None" }, { v: 0, l: "At the time" }, { v: 15, l: "15 min before" }, { v: 60, l: "1 hour before" }, { v: 1440, l: "1 day before" }];
const REMIND_DAY = [{ v: null, l: "None" }, { v: -480, l: "Morning of, 8 am" }, { v: 360, l: "Day before, 6 pm" }];
const REPEATS: { v: Repeat; l: string }[] = [{ v: "none", l: "Once" }, { v: "daily", l: "Every day" }, { v: "weekly", l: "Every week" }, { v: "monthly", l: "Every month" }, { v: "yearly", l: "Every year" }];

function SmallLabel({ icon, text }: { icon: React.ReactNode; text: string }) {
  return <View style={{ marginTop: 16, marginBottom: 6, paddingHorizontal: 4, flexDirection: "row", alignItems: "center", gap: 6 }}>{icon}<T style={{ fontSize: 12, fontWeight: "600", color: C.faint }}>{text}</T></View>;
}

function PlanSheet({ open, onClose, state, me, plan, day, onSaved, preset, ritual, own }: { open: boolean; onClose: () => void; state: CircleState; me: Person; plan: Plan | null; day: Date; onSaved: () => void; preset?: string | null; ritual?: Ritual | null; own?: boolean }) {
  const say = useToast();
  const seed = !plan && ritual ? ritualStart(ritual) : null;
  const start = plan ? new Date(plan.startsAt) : seed ? seed.date : (() => { const d = new Date(day); const n = new Date(); d.setHours(Math.min(20, n.getHours() + 1), 0, 0, 0); return d; })();
  const birthday = !plan && (preset === "🎂" || preset === "💍");
  const [emoji, setEmoji] = useState(plan?.emoji ?? (seed ? ritual!.emoji : preset) ?? "📅");
  const [title, setTitle] = useState(plan?.title ?? (seed ? ritual!.title : ""));
  const [allDay, setAllDay] = useState(plan?.allDay ?? (seed ? seed.allDay : birthday));
  const [when, setWhen] = useState(start);
  const [repeat, setRepeat] = useState<Repeat>(plan?.repeat ?? (seed ? ritual!.repeat : own ? "weekly" : birthday ? "yearly" : "none"));
  const [where, setWhere] = useState(plan?.placeName ?? "");
  const [who, setWho] = useState<string[] | null>(plan?.audience ?? null);
  const [remind, setRemind] = useState<number | null>(plan ? plan.remindMinutes : seed ? ritual!.remind : birthday ? -480 : 60);
  const [notes, setNotes] = useState(plan?.notes ?? (seed ? ritual!.how : ""));
  const [sure, setSure] = useState(false);
  const emojis = EMOJI.includes(emoji) ? EMOJI : [emoji, ...EMOJI];
  const others = state.members.filter((m) => m.id !== me.id);
  const mine = !plan || plan.createdBy.id === me.id || state.role === "admin";

  const pickEmoji = (e: string) => {
    setEmoji(e);
    if (e === "🎂" || e === "💍") { setAllDay(true); setRepeat("yearly"); setRemind(-480); }
  };
  const setDate = (d: Date) => setWhen((w) => { const x = new Date(w); x.setFullYear(d.getFullYear(), d.getMonth(), d.getDate()); return x; });
  const setTime = (d: Date) => setWhen((w) => { const x = new Date(w); x.setHours(d.getHours(), d.getMinutes(), 0, 0); return x; });
  /** Feels instant: close straight away and save in the background; only a failure speaks up. */
  const save = () => {
    const s = new Date(when);
    if (allDay) s.setHours(0, 0, 0, 0);
    const payload = { title: title.trim(), emoji, startsAt: s.toISOString(), endsAt: null, allDay, repeat, placeName: where, notes, audience: who, remindMinutes: remind };
    feel.done();
    onClose();
    say(plan ? "Plan updated" : `${emoji} Added. ${who ? "They'll" : "Everyone will"} get a heads-up`);
    (plan ? api(`/api/events/${plan.id}`, { method: "PATCH", body: payload }) : api(`/api/circles/${state.circle.id}/events`, { body: payload }))
      .then(onSaved)
      .catch((e) => { say(`Couldn't save “${payload.title}”: ${(e as Error).message}`); onSaved(); });
  };
  const del = async () => {
    if (!plan) return;
    if (!sure) { feel.warn(); setSure(true); return; }
    await api(`/api/events/${plan.id}`, { method: "DELETE" }).catch(() => {});
    say("Plan deleted"); onSaved(); onClose();
  };
  const reminders = allDay ? REMIND_DAY : REMIND_TIMED;

  return (
    <Sheet open={open} onClose={onClose} title={plan ? (mine ? "Edit plan" : "Plan") : seed || own ? "New ritual" : "New plan"} tall>
      {seed || own ? (
        <View style={{ marginBottom: 12, borderRadius: 16, backgroundColor: C.brandSoft, paddingHorizontal: 14, paddingVertical: 10 }}>
          <T style={{ fontSize: 14, lineHeight: 19, color: C.brandInk }}><T style={{ fontSize: 14, fontWeight: "700", color: C.brandInk }}>{seed ? ritual!.why : "Your own ritual."}</T> {seed ? "Change anything below to make it yours." : "Give it a name, a day and a time. It repeats every week unless you change it."}</T>
        </View>
      ) : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 6 }}>
        {emojis.map((e) => (
          <Press key={e} disabled={!mine} accessibilityLabel={`Use ${e}`} onPress={() => pickEmoji(e)} style={{ width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: e === emoji ? C.brandSoft : C.card, borderWidth: 2, borderColor: e === emoji ? C.brand : "transparent" }}>
            <PlanMark emoji={e} date={when} size={44} />
          </Press>
        ))}
      </ScrollView>
      <Field accessibilityLabel="What's the plan?" editable={mine} style={{ marginTop: 12, fontSize: 18, fontWeight: "600" }} placeholder={own ? "Sunday chai with Nani, Friday prayers…" : emoji === "🎂" ? "Riya's birthday" : emoji === "💍" ? "Amma & Nanna's anniversary" : "Pizza night, PTM, Dadi's check-up…"} value={title} maxLength={80} onChangeText={setTitle} />

      <View style={{ marginTop: 12, flexDirection: "row", gap: 8 }}>
        <WhenField label="Date" mode="date" value={when} disabled={!mine} onChange={setDate} />
        {allDay ? (
          <View style={{ flex: 1 }}>
            <T style={{ marginBottom: 4, paddingHorizontal: 4, fontSize: 12, fontWeight: "600", color: C.faint }}>Time</T>
            <View style={{ minHeight: 48, borderRadius: 16, backgroundColor: "#fff", borderWidth: 1.5, borderColor: C.line, alignItems: "center", justifyContent: "center" }}><T style={{ fontSize: 15, color: C.soft }}>All day</T></View>
          </View>
        ) : (
          <WhenField label="Time" mode="time" value={when} disabled={!mine} onChange={setTime} />
        )}
      </View>
      {mine ? <Press onPress={() => { setAllDay(!allDay); setRemind(!allDay ? -480 : 60); }} style={{ marginTop: 8, paddingHorizontal: 4, alignSelf: "flex-start" }}><T style={{ fontSize: 14, fontWeight: "600", color: C.brand }}>{allDay ? "Set a time instead" : "Make it all day"}</T></Press> : null}

      <SmallLabel icon={<RepeatIcon size={13} color={C.faint} />} text="Repeats" />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{REPEATS.map((r) => <Chip key={r.v} on={repeat === r.v} onPress={mine ? () => setRepeat(r.v) : undefined} label={r.l} />)}</View>

      <SmallLabel icon={<MapPin size={13} color={C.faint} />} text="Where" />
      <Field accessibilityLabel="Where" editable={mine} style={{ minHeight: 46, fontSize: 16 }} placeholder="Optional" value={where} maxLength={80} onChangeText={setWhere} />
      {mine && state.places.length ? <View style={{ marginTop: 6, flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{state.places.map((pl) => <Chip key={pl.id} onPress={() => setWhere(pl.name)} label={`${PLACE_ICON[pl.kind]} ${pl.name}`} style={{ backgroundColor: C.sunk, minHeight: 32 }} />)}</View> : null}

      <SmallLabel icon={<Users size={13} color={C.faint} />} text="Who's it for" />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        <Chip on={!who} onPress={mine ? () => setWho(null) : undefined} label="Everyone" />
        {others.map((m) => {
          const on = who?.includes(m.id);
          return (
            <Press key={m.id} disabled={!mine} onPress={() => setWho((w) => { const n = w?.includes(m.id) ? w.filter((x) => x !== m.id) : [...(w ?? []), m.id]; return n.length ? n : null; })} style={{ flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, paddingVertical: 4, paddingLeft: 4, paddingRight: 12, backgroundColor: on ? C.brand : C.card }}>
              <Avatar p={m} size={26} /><T style={{ fontSize: 14, fontWeight: "500", color: on ? "#fff" : C.ink }}>{first(m.name)}</T>
            </Press>
          );
        })}
      </View>

      <SmallLabel icon={<Bell size={13} color={C.faint} />} text="Remind" />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{reminders.map((r) => <Chip key={String(r.v)} on={remind === r.v} onPress={mine ? () => setRemind(r.v) : undefined} label={r.l} />)}</View>

      <Input accessibilityLabel="Notes" editable={mine} multiline maxLength={500} value={notes} onChangeText={setNotes} placeholder="Notes (optional): bring the gift, carpool with Ravi…" placeholderTextColor={C.faint} style={{ marginTop: 16, minHeight: 72, borderRadius: 16, borderWidth: 1.5, borderColor: C.line, backgroundColor: "#fff", padding: 14, fontSize: 15, color: C.ink, textAlignVertical: "top" }} />
      {mine ? <Button title={plan ? "Save changes" : seed || own ? "Add ritual" : "Add to calendar"} disabled={!title.trim()} onPress={save} style={{ marginTop: 16 }} /> : null}
      {plan && mine ? <Button kind="plain" title={sure ? "Tap again to delete" : "Delete plan"} icon={<Trash2 size={17} color={C.sos} />} textStyle={{ color: C.sos }} onPress={del} style={{ marginTop: 8 }} /> : null}
      {plan && !mine ? <T style={{ marginTop: 16, textAlign: "center", fontSize: 13, color: C.faint }}>Added by {plan.createdBy.name}. Only they can change it.</T> : null}
    </Sheet>
  );
}

/* ---------------------------------------------------------------- rituals: the full list */

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
function ritualWhen(r: Ritual) {
  const [h, m] = (r.time ?? "0:0").split(":").map(Number);
  const t = r.time ? `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}` : "all day";
  if (r.repeat === "daily") return `Every day · ${t}`;
  if (r.repeat === "weekly") return `Every ${DAYS[r.weekday ?? 0]} · ${t}`;
  if (r.repeat === "monthly") return `Once a month, on a ${DAYS[r.weekday ?? 0]} · ${t}`;
  const mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][(r.month ?? 1) - 1];
  return `Every year, ${r.day ?? 1} ${mon} · ${t}`;
}

function RitualLibrary({ open, onClose, onPick, onOwn }: { open: boolean; onClose: () => void; onPick: (r: Ritual) => void; onOwn: () => void }) {
  const [group, setGroup] = useState<RitualGroup | "all">("all");
  const groups = RITUAL_GROUPS.filter((g) => group === "all" || g.v === group);
  return (
    <Sheet open={open} onClose={onClose} title="Family rituals" tall>
      <T style={{ paddingHorizontal: 4, fontSize: 14, lineHeight: 20, color: C.soft }}>Small things your family does together, again and again. Pick one and make it yours.</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12, marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 6 }}>
        {[{ v: "all" as const, l: "All" }, ...RITUAL_GROUPS].map((g) => <Chip key={g.v} on={group === g.v} onPress={() => { feel.tap(); setGroup(g.v); }} label={g.l} />)}
      </ScrollView>
      <Press accessibilityLabel="Make your own ritual" onPress={onOwn} style={{ marginTop: 12, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 18, borderWidth: 1.5, borderStyle: "dashed", borderColor: C.brand, backgroundColor: "#fff", padding: 12 }}>
        <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: C.brandSoft, alignItems: "center", justifyContent: "center" }}><Plus size={20} color={C.brand} /></View>
        <View style={{ flex: 1 }}><T style={{ fontSize: 15, fontWeight: "700" }}>Make your own ritual</T><T style={{ fontSize: 13, color: C.soft }}>Something only your family does</T></View>
      </Press>
      {groups.map((g) => (
        <View key={g.v} style={{ marginTop: 16 }}>
          <T style={{ marginBottom: 8, paddingHorizontal: 4, fontSize: 13, fontWeight: "600", color: C.faint }}>{g.l}</T>
          <View style={{ gap: 8 }}>
            {RITUALS.filter((r) => r.repeat === g.v).map((r) => (
              <Press key={r.id} accessibilityLabel={r.title} onPress={() => onPick(r)} style={{ flexDirection: "row", alignItems: "flex-start", gap: 12, borderRadius: 18, backgroundColor: "#fff", padding: 12 }}>
                <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: "#eef3ff", alignItems: "center", justifyContent: "center" }}><T style={{ fontSize: 22 }}>{r.emoji}</T></View>
                <View style={{ flex: 1 }}>
                  <T style={{ fontSize: 15, fontWeight: "700", lineHeight: 19 }}>{r.title}</T>
                  <T style={{ marginTop: 2, fontSize: 13, lineHeight: 18, color: C.soft }}>{r.why}</T>
                  <View style={{ marginTop: 4, flexDirection: "row", alignItems: "center", gap: 4 }}><RepeatIcon size={12} color={C.brand} /><T style={{ fontSize: 12, fontWeight: "500", color: C.brand }}>{ritualWhen(r)}</T></View>
                </View>
                <Plus size={18} color={C.faint} style={{ marginTop: 12 }} />
              </Press>
            ))}
          </View>
        </View>
      ))}
    </Sheet>
  );
}

/* ---------------------------------------------------------------- rituals: the first-time tour */

const TOUR_KEY = "fc_ritual_tour";

function RitualTour({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (r: Ritual | null) => void }) {
  const [step, setStep] = useState(0);
  const last = step === 2;
  const footer = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <View style={{ flex: 1, flexDirection: "row", gap: 6 }}>{[0, 1, 2].map((i) => <View key={i} style={{ height: 8, width: i === step ? 20 : 8, borderRadius: 4, backgroundColor: i === step ? C.brand : C.line }} />)}</View>
      {last ? <Button kind="ghost" title="Maybe later" onPress={onClose} style={{ paddingHorizontal: 20 }} /> : (
        <>
          <Press onPress={onClose} style={{ paddingHorizontal: 8, paddingVertical: 10 }}><T style={{ fontSize: 14, fontWeight: "600", color: C.faint }}>Skip</T></Press>
          <Button title="Next" onPress={() => { feel.tap(); setStep(step + 1); }} style={{ paddingHorizontal: 24 }} />
        </>
      )}
    </View>
  );
  return (
    <Sheet open={open} onClose={onClose} title="Family rituals" footer={footer}>
      <Animated.View key={step} entering={FadeInRight.duration(180)}>
        {step === 0 ? (
          <View style={{ paddingTop: 8, alignItems: "center" }}>
            <T style={{ fontSize: 44, lineHeight: 54 }}>🪔 🍽️ 🎲</T>
            <T style={{ marginTop: 14, fontSize: 21, fontWeight: "600", letterSpacing: -0.4, textAlign: "center" }}>Families are built on small rituals</T>
            <T style={{ marginTop: 8, fontSize: 15, lineHeight: 23, color: C.soft, textAlign: "center" }}>Sunday breakfast. A nightly call with the grandparents. Movie night on Fridays. Little things, done again and again, that everyone remembers.</T>
          </View>
        ) : null}
        {step === 1 ? (
          <View style={{ paddingTop: 4 }}>
            <T style={{ fontSize: 21, fontWeight: "600", letterSpacing: -0.4, textAlign: "center" }}>FamCircle keeps them going</T>
            <View style={{ marginTop: 16, gap: 10 }}>
              {[
                { e: "✨", t: "Tap + Ritual", d: "Choose from 27 ideas or make your own." },
                { e: "🕖", t: "Make it yours", d: "Change the name, day, time and who it's for." },
                { e: "🔔", t: "We'll remind everyone", d: "It sits in the calendar with your other plans. Tap \"I'm in\" each time." },
              ].map((x, i) => (
                <View key={x.t} style={{ flexDirection: "row", alignItems: "flex-start", gap: 12, borderRadius: 18, backgroundColor: "#fff", padding: 14 }}>
                  <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: C.brandSoft, alignItems: "center", justifyContent: "center" }}><T style={{ fontSize: 20 }}>{x.e}</T></View>
                  <View style={{ flex: 1 }}><T style={{ fontSize: 15, fontWeight: "700" }}>{i + 1}. {x.t}</T><T style={{ fontSize: 14, color: C.soft }}>{x.d}</T></View>
                </View>
              ))}
            </View>
          </View>
        ) : null}
        {step === 2 ? (
          <View style={{ paddingTop: 4 }}>
            <T style={{ fontSize: 21, fontWeight: "600", letterSpacing: -0.4, textAlign: "center" }}>Start with one</T>
            <T style={{ marginTop: 4, fontSize: 14, color: C.soft, textAlign: "center" }}>The ones families love most. You can change everything next.</T>
            <View style={{ marginTop: 16, flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {STARTER_RITUALS.map((r) => (
                <Press key={r.id} accessibilityLabel={r.title} onPress={() => onPick(r)} style={{ width: "48.5%", borderRadius: 18, backgroundColor: "#fff", padding: 12 }}>
                  <T style={{ fontSize: 24 }}>{r.emoji}</T>
                  <T style={{ marginTop: 4, fontSize: 14, fontWeight: "700", lineHeight: 18 }}>{r.title}</T>
                  <T style={{ marginTop: 2, fontSize: 12, color: C.faint }}>{RITUAL_GROUPS.find((g) => g.v === r.repeat)?.l}</T>
                </Press>
              ))}
            </View>
            <Button kind="ghost" title="See all rituals or make your own" onPress={() => onPick(null)} style={{ marginTop: 12 }} />
          </View>
        ) : null}
      </Animated.View>
    </Sheet>
  );
}

/* ---------------------------------------------------------------- one plan in the agenda */

function PlanCard({ o, state, me, onOpen, onRsvp, onSurprise, now }: { o: Occ; state: CircleState; me: Person; onOpen: () => void; onRsvp: (s: "going" | "no" | null) => void; onSurprise: () => void; now: number }) {
  const p = o.plan;
  const mine = p.rsvps.find((r) => r.userId === me.id)?.status ?? null;
  const going = p.rsvps.filter((r) => r.status === "going").map((r) => state.members.find((m) => m.id === r.userId)).filter(Boolean) as CircleState["members"];
  const past = !p.allDay && o.at.getTime() < now - 3600e3;
  const celebrate = isCelebration(p) && o.at.getTime() > now - DAY;
  const forWho = p.audience ? p.audience.map((id) => first(state.members.find((m) => m.id === id)?.name)).join(", ") : null;
  return (
    <Animated.View entering={FadeIn.duration(250)} layout={LinearTransition} style={{ opacity: past ? 0.55 : 1 }}>
      <Press onPress={onOpen} scale={0.99} style={{ borderRadius: 22, backgroundColor: "#fff", padding: 14 }}>
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
          <View style={{ width: 48, height: 48, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: celebrate ? "#ffe1d0" : "#eef3ff" }}><PlanMark emoji={p.emoji} date={o.at} size={48} /></View>
          <View style={{ flex: 1 }}>
            <T style={{ fontSize: 16, fontWeight: "600" }}>{p.title}</T>
            <View style={{ marginTop: 2, flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 10 }}>
              <T style={[{ fontSize: 13, fontWeight: "500" }, num]}>{p.allDay ? "All day" : time(o.at)}</T>
              {p.placeName ? <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}><MapPin size={12} color={C.soft} /><T style={{ fontSize: 13, color: C.soft }}>{p.placeName}</T></View> : null}
              {p.repeat !== "none" ? <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}><RepeatIcon size={12} color={C.soft} /><T style={{ fontSize: 13, color: C.soft }}>{REPEATS.find((r) => r.v === p.repeat)?.l.replace("Every ", "")}</T></View> : null}
              {forWho ? <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}><Lock size={11} color={C.soft} /><T style={{ fontSize: 13, color: C.soft }}>{forWho}</T></View> : null}
            </View>
            {p.notes ? <T numberOfLines={2} style={{ marginTop: 4, fontSize: 13, color: C.soft }}>{p.notes}</T> : null}
          </View>
        </View>
        {!past ? (
          <View style={{ marginTop: 12, flexDirection: "row", alignItems: "center", gap: 8 }}>
            {celebrate ? (
              <Press onPress={onSurprise} style={{ minHeight: 38, borderRadius: 999, paddingHorizontal: 14, justifyContent: "center", backgroundColor: "#ec7a6f" }}><T style={{ color: "#fff", fontSize: 14, fontWeight: "600" }}>🎁 Leave a surprise</T></Press>
            ) : (
              <>
                <Press onPress={() => onRsvp(mine === "going" ? null : "going")} accessibilityState={{ selected: mine === "going" }} style={{ minHeight: 38, borderRadius: 999, paddingHorizontal: 14, justifyContent: "center", backgroundColor: mine === "going" ? C.brand : C.brandSoft }}><T style={{ fontSize: 14, fontWeight: "600", color: mine === "going" ? "#fff" : C.brandInk }}>{mine === "going" ? "You're in ✓" : "I'm in"}</T></Press>
                <Press onPress={() => onRsvp(mine === "no" ? null : "no")} accessibilityState={{ selected: mine === "no" }} style={{ minHeight: 38, borderRadius: 999, paddingHorizontal: 14, justifyContent: "center", backgroundColor: mine === "no" ? C.ink : C.sunk }}><T style={{ fontSize: 14, fontWeight: "500", color: mine === "no" ? "#fff" : C.soft }}>{mine === "no" ? "Can't make it" : "Can't"}</T></Press>
              </>
            )}
            <View style={{ flex: 1 }} />
            {going.length ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <View style={{ flexDirection: "row" }}>{going.slice(0, 4).map((m, i) => <View key={m.id} style={{ marginLeft: i ? -6 : 0 }}><Avatar p={m} size={22} ring={2} /></View>)}</View>
                <T style={{ fontSize: 12, color: C.soft }}>{going.length} in</T>
              </View>
            ) : null}
          </View>
        ) : null}
      </Press>
    </Animated.View>
  );
}

/* ---------------------------------------------------------------- the tab */

export function CalendarTab({ state, me, plans, refresh, bell, focusEvent, onFocused, onSurprise }: {
  state: CircleState; me: Person; plans: Plan[] | null; refresh: () => void; bell?: React.ReactNode;
  focusEvent?: string | null; onFocused?: () => void; onSurprise: (when: Date, plan: Plan) => void;
}) {
  const now = useNow(60_000);
  const insets = useSafeAreaInsets();
  const today = startOfDay(new Date(now));
  const [week, setWeek] = useState(() => startOfWeek(new Date()));
  // Week by default; Month for the whole picture, with everyone's birthdays on it.
  const [view, setView] = useState<"week" | "month">("week");
  const [monthAt, setMonthAt] = useState(() => startOfMonth(new Date()));
  const [day, setDay] = useState<Date>(() => startOfDay(new Date()));
  const [edit, setEdit] = useState<{ plan: Plan | null; n: number; preset?: string; ritual?: Ritual | null; own?: boolean } | null>(null);
  const [library, setLibrary] = useState(false);
  const say = useToast();

  // The first time someone opens the calendar, show what rituals are.
  const [tour, setTour] = useState<number | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!pref.get(TOUR_KEY)) setTour(Date.now());
  }, []);
  const closeTour = () => { setTour(null); pref.set(TOUR_KEY, "1"); };
  // From the tour: a starter opens ready to add; "see all" opens the full list.
  const pickRitual = (r: Ritual | null) => { closeTour(); setTimeout(() => (r ? setEdit({ plan: null, n: Date.now(), ritual: r }) : setLibrary(true)), 350); };
  const fromLibrary = (e: { ritual?: Ritual; own?: boolean }) => { setLibrary(false); setTimeout(() => setEdit({ plan: null, n: Date.now(), ...e }), 350); };

  // Opened from a notification: show that plan.
  const [handled, setHandled] = useState<string | null>(null);
  if (focusEvent && plans && handled !== focusEvent) {
    const p = plans.find((x) => x.id === focusEvent);
    setHandled(focusEvent);
    if (p) setEdit({ plan: p, n: now });
    onFocused?.();
  }

  const weekDays = Array.from({ length: 7 }, (_, i) => new Date(week.getTime() + i * DAY));
  const weekOcc = useMemo(() => (plans ? occurrencesIn(plans, week, new Date(week.getTime() + 7 * DAY - 1)) : []), [plans, week]);
  const grid = useMemo(() => monthGrid(monthAt), [monthAt]);
  const monthOcc = useMemo(() => (plans && view === "month" ? occurrencesIn(plans, grid[0], new Date(grid[41].getTime() + DAY - 1)) : []), [plans, grid, view]);
  // A daily ritual shows once (its next time), so it doesn't bury everything else.
  const agenda = useMemo(() => {
    if (!plans) return [];
    const seen = new Set<string>();
    return occurrencesIn(plans, day, new Date(day.getTime() + 35 * DAY)).filter((o) => o.plan.repeat !== "daily" || (!seen.has(o.plan.id) && seen.add(o.plan.id)));
  }, [plans, day]);
  const groups: { d: Date; items: Occ[] }[] = [];
  for (const o of agenda) {
    const d = startOfDay(o.at);
    if (groups.at(-1) && sameDay(groups.at(-1)!.d, d)) groups.at(-1)!.items.push(o);
    else groups.push({ d, items: [o] });
  }

  const rsvp = async (p: Plan, s: "going" | "no" | null) => {
    feel.tap();
    await api(`/api/events/${p.id}/rsvp`, { body: { status: s } }).catch((e) => say(e.message));
    refresh();
  };
  const shiftMonth = (n: number) => setMonthAt(new Date(monthAt.getFullYear(), monthAt.getMonth() + n, 1));
  const switchTo = (v: "week" | "month") => { feel.tap(); if (v === "month") setMonthAt(startOfMonth(day)); else setWeek(startOfWeek(day)); setView(v); };
  const next = () => { if (view === "month") return shiftMonth(1); const w = new Date(week.getTime() + 7 * DAY); setWeek(w); setDay(w); };
  const prev = () => { if (view === "month") return shiftMonth(-1); const w = new Date(week.getTime() - 7 * DAY); setWeek(w); setDay(w < today && today < new Date(w.getTime() + 7 * DAY) ? today : w); };
  const swipe = Gesture.Pan().activeOffsetX([-20, 20]).failOffsetY([-15, 15]).onEnd((e) => { if (e.translationX < -50) runOnJS(next)(); else if (e.translationX > 50) runOnJS(prev)(); });
  const onThisPage = view === "month" ? sameDay(monthAt, startOfMonth(new Date(now))) : sameDay(week, startOfWeek(new Date(now)));
  // Short ("Jan 2027") when the Today button needs the room.
  const month = (view === "month" ? monthAt : week).toLocaleDateString("en-IN", { month: onThisPage ? "long" : "short", year: "numeric" });

  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingTop: Math.max(insets.top, 14), borderBottomWidth: 1, borderColor: "rgba(231,227,218,.7)", backgroundColor: C.bg }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20 }}>
          <View style={{ flex: 1 }}>
            <T style={{ fontSize: 24, fontWeight: "600", letterSpacing: -0.7 }}>Calendar</T>
            <T numberOfLines={1} style={{ fontSize: 13, color: C.soft }}>{state.circle.emoji} {state.circle.name} · plans, rituals, birthdays</T>
          </View>
          <Press accessibilityLabel="Rituals" onPress={() => setLibrary(true)} style={[{ minHeight: 44, borderRadius: 999, backgroundColor: C.brand, paddingLeft: 12, paddingRight: 16, flexDirection: "row", alignItems: "center", gap: 6 }, shadow(8, 18, 0.3)]}>
            <Sparkles size={16} color="#fff" /><T style={{ color: "#fff", fontSize: 15, fontWeight: "600" }}>Rituals</T>
          </Press>
          {bell}
        </View>
        <View style={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 8 }}>
            <T numberOfLines={1} style={{ flexShrink: 1, fontSize: 14, fontWeight: "600" }}>{month}</T>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              {!onThisPage ? <Chip label="Today" onPress={() => { setWeek(startOfWeek(new Date())); setMonthAt(startOfMonth(new Date())); setDay(today); }} style={{ minHeight: 28, backgroundColor: C.brandSoft }} /> : null}
              <View accessibilityRole="tablist" style={{ flexDirection: "row", borderRadius: 999, backgroundColor: C.sunk, padding: 2 }}>
                {(["week", "month"] as const).map((v) => (
                  <Press key={v} accessibilityRole="tab" accessibilityState={{ selected: view === v }} onPress={() => switchTo(v)} style={[{ borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5, backgroundColor: view === v ? "#fff" : "transparent" }, view === v ? shadow(1, 4, 0.12) : null]}>
                    <T style={{ fontSize: 13, fontWeight: "600", color: view === v ? C.ink : C.soft }}>{v === "week" ? "Week" : "Month"}</T>
                  </Press>
                ))}
              </View>
              <Press accessibilityLabel={view === "month" ? "Previous month" : "Previous week"} onPress={prev} style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" }}><ChevronLeft size={19} color={C.ink} /></Press>
              <Press accessibilityLabel={view === "month" ? "Next month" : "Next week"} onPress={next} style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" }}><ChevronRight size={19} color={C.ink} /></Press>
            </View>
          </View>
          {view === "week" ? <GestureDetector gesture={swipe}>
            <Animated.View key={week.toISOString()} entering={FadeInRight.springify().damping(24)} style={{ marginTop: 6, flexDirection: "row", gap: 4 }}>
              {weekDays.map((d) => {
                const on = sameDay(d, day), isToday = sameDay(d, today);
                const has = weekOcc.filter((o) => sameDay(o.at, d) && o.plan.repeat !== "daily");
                return (
                  <Press key={d.toISOString()} onPress={() => setDay(d)} accessibilityLabel={d.toDateString()} accessibilityState={{ selected: on }} style={{ flex: 1, alignItems: "center", gap: 2, borderRadius: 16, paddingVertical: 8, backgroundColor: on ? C.brand : isToday ? C.brandSoft : "transparent" }}>
                    <T style={{ fontSize: 11, fontWeight: "600", textTransform: "uppercase", opacity: 0.7, color: on ? "#fff" : C.ink }}>{d.toLocaleDateString("en-IN", { weekday: "short" }).slice(0, 2)}</T>
                    <T style={[{ fontSize: 17, fontWeight: "600", color: on ? "#fff" : C.ink }, num]}>{d.getDate()}</T>
                    <View style={{ height: 6, flexDirection: "row", gap: 2 }}>{has.slice(0, 3).map((o, i) => <View key={i} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: on ? "#fff" : isCelebration(o.plan) ? "#e0577a" : C.brand }} />)}</View>
                  </Press>
                );
              })}
            </Animated.View>
          </GestureDetector> : null}
        </View>
      </View>

      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 110 }}>
        {view === "month" ? (
          <GestureDetector gesture={swipe}>
            <Animated.View key={monthAt.toISOString()} entering={FadeInRight.springify().damping(24)} style={{ marginBottom: 14 }}>
              <View style={{ flexDirection: "row", gap: 4, paddingBottom: 4 }}>{["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((w) => <T key={w} style={{ flex: 1, textAlign: "center", fontSize: 11, fontWeight: "600", color: C.faint, textTransform: "uppercase" }}>{w}</T>)}</View>
              {[0, 1, 2, 3, 4, 5].map((r) => (
                <View key={r} style={{ flexDirection: "row", gap: 4, marginTop: 4 }}>
                  {grid.slice(r * 7, r * 7 + 7).map((d) => (
                    <MonthCell key={d.toISOString()} d={d} inMonth={d.getMonth() === monthAt.getMonth()} on={sameDay(d, day)} isToday={sameDay(d, today)} items={monthOcc.filter((o) => sameDay(o.at, d))} members={state.members} onPick={() => { feel.tap(); setDay(d); setWeek(startOfWeek(d)); if (d.getMonth() !== monthAt.getMonth()) setMonthAt(startOfMonth(d)); }} />
                  ))}
                </View>
              ))}
            </Animated.View>
          </GestureDetector>
        ) : null}
        {!plans ? <View style={{ paddingVertical: 64, alignItems: "center" }}><Spinner /></View> : null}
        {plans && !groups.length ? (
          <View style={{ paddingHorizontal: 24, paddingTop: 40, alignItems: "center" }}>
            <T style={{ fontSize: 40 }}>🗓️</T>
            <T style={{ marginTop: 8, fontSize: 17, fontWeight: "600" }}>Nothing planned yet</T>
            <T style={{ marginTop: 4, fontSize: 14, color: C.soft, textAlign: "center" }}>Birthdays, school events, family rituals, doctor visits. Everyone sees them and gets a reminder.</T>
            <View style={{ marginTop: 20, flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8 }}>
              <Chip on label="🪔 Start a family ritual" onPress={() => setLibrary(true)} style={{ minHeight: 42 }} />
              {[{ e: "🎂", t: "Add a birthday" }, { e: "🏫", t: "School event" }].map((x) => <Chip key={x.t} label={`${x.e} ${x.t}`} onPress={() => setEdit({ plan: null, n: Date.now(), preset: x.e })} style={{ minHeight: 42 }} />)}
            </View>
          </View>
        ) : null}
        {groups.map((g, gi) => (
          <View key={g.d.toISOString()} style={{ marginTop: gi ? 16 : 4 }}>
            <T style={{ marginBottom: 8, paddingHorizontal: 8, fontSize: 13, fontWeight: "600", color: sameDay(g.d, today) ? C.brand : C.faint }}>{dayTitle(g.d, new Date(now))}</T>
            <View style={{ gap: 10 }}>
              {g.items.map((o) => <PlanCard key={`${o.plan.id}-${o.at.getTime()}`} o={o} state={state} me={me} now={now} onOpen={() => setEdit({ plan: o.plan, n: Date.now() })} onRsvp={(s) => rsvp(o.plan, s)} onSurprise={() => onSurprise(o.at, o.plan)} />)}
            </View>
          </View>
        ))}
      </ScrollView>

      <Animated.View entering={ZoomIn.springify()} style={{ position: "absolute", right: 20, bottom: 20 }}>
        <Press accessibilityLabel="New plan" onPress={() => setEdit({ plan: null, n: Date.now() })} style={[{ minHeight: 54, borderRadius: 999, backgroundColor: C.brand, paddingLeft: 16, paddingRight: 20, flexDirection: "row", alignItems: "center", gap: 8 }, shadow(14, 30, 0.35)]}>
          <Plus size={21} color="#fff" /><T style={{ color: "#fff", fontSize: 16, fontWeight: "600" }}>Plan</T>
        </Press>
      </Animated.View>

      <PlanSheet key={edit?.n ?? 0} open={Boolean(edit)} onClose={() => setEdit(null)} state={state} me={me} plan={edit?.plan ?? null} day={day} onSaved={refresh} preset={edit?.preset ?? null} ritual={edit?.ritual ?? null} own={edit?.own} />
      <RitualLibrary open={library} onClose={() => setLibrary(false)} onPick={(r) => fromLibrary({ ritual: r })} onOwn={() => fromLibrary({ own: true })} />
      <RitualTour key={tour ?? 0} open={tour !== null} onClose={closeTour} onPick={pickRitual} />
    </View>
  );
}
