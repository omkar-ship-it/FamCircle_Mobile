/**
 * Drives in the app: the Driving card on someone's profile (this week, the list,
 * "Show my drives to …") and one drive's details (route, speed, "I was a
 * passenger", "Save where this drive ended"). Mirrors components/Drive.tsx on the website.
 */
import { useCallback, useEffect, useState } from "react";
import { Switch, View } from "react-native";
import { Image } from "expo-image";
import { Car, MapPin, Trash2 } from "lucide-react-native";
import { api, first, type Member } from "../lib/api";
import { km, mins, route, routeImage, secondsOver, speedTone, weekSummary, type Trip } from "../lib/driveKinds";
import { MAPBOX_TOKEN } from "../lib/mapbox";
import { C, num } from "../lib/theme";
import { Button, Field, Press, Sheet, T, useToast } from "./ui";

type Data = { shared: boolean; share?: boolean; trips: Trip[] };
const cache = new Map<string, Data>();
const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
const dayOf = (iso: string) => {
  const d = new Date(iso), t = new Date();
  const y = new Date(); y.setDate(t.getDate() - 1);
  if (d.toDateString() === t.toDateString()) return "Today";
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
};

function Speed({ kmh, limit }: { kmh: number; limit: number | null }) {
  const c = speedTone(kmh, limit);
  return <View style={{ borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: `${c}1a` }}><T style={[{ fontSize: 12, fontWeight: "600", color: c }, num]}>{kmh} km/h</T></View>;
}

const card = { marginTop: 16, alignSelf: "stretch" as const, borderRadius: 22, backgroundColor: "#fff", padding: 16 };

/** The Driving card on someone's profile. */
export function DriveCard({ m, mine, circleId, circleName, limit }: { m: Member; mine: boolean; circleId: string; circleName: string; limit: number | null }) {
  const key = `${m.id}:${circleId}`;
  const [data, setData] = useState<Data | null>(() => cache.get(key) ?? null);
  const [open, setOpen] = useState<Trip | null>(null);
  const [all, setAll] = useState(false);
  const load = useCallback(async () => {
    const d = await api<Data>(`/api/trips?user=${m.id}&circle=${circleId}`).catch(() => null);
    if (d) cache.set(key, d);
    setData((x) => d ?? x ?? { shared: false, trips: [] });
  }, [m.id, circleId, key]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);
  if (!data) return <View style={[card, { height: 96, backgroundColor: "rgba(255,255,255,0.6)" }]} />;
  if (!data.shared) {
    return (
      <View style={[card, { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "transparent", borderWidth: 1, borderStyle: "dashed", borderColor: C.line }]}>
        <Car size={21} color={C.faint} />
        <T style={{ flex: 1, fontSize: 14, lineHeight: 19, color: C.soft }}>{first(m.name)} hasn&apos;t shared drives with {circleName}.</T>
      </View>
    );
  }
  const week = weekSummary(data.trips);
  const list = all ? data.trips : data.trips.slice(0, 5);
  const setShare = async (share: boolean) => {
    const next = { ...data, share };
    setData(next); cache.set(key, next);
    await api(`/api/circles/${circleId}/me`, { method: "PATCH", body: { driveShare: share } }).catch(() => setData(data));
  };
  return (
    <View style={card}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Car size={17} color={C.brand} />
        <T style={{ flex: 1, fontSize: 15, fontWeight: "600" }}>Driving</T>
        <T style={{ fontSize: 12.5, color: C.faint }}>last 7 days</T>
      </View>
      {week.count ? (
        <View style={{ marginTop: 12, flexDirection: "row", gap: 8 }}>
          {[[String(week.count), week.count === 1 ? "drive" : "drives"], [mins(week.seconds), km(week.metres)], [`${week.top}`, "top km/h"]].map(([a, b], i) => (
            <View key={i} style={{ flex: 1, alignItems: "center", borderRadius: 14, backgroundColor: C.sunk, paddingVertical: 10 }}>
              <T style={[{ fontSize: 18, fontWeight: "700", color: i === 2 ? speedTone(week.top, limit) : C.ink }, num]}>{a}</T>
              <T style={{ fontSize: 11.5, color: C.soft }}>{b}</T>
            </View>
          ))}
        </View>
      ) : (
        <T style={{ marginTop: 8, fontSize: 13.5, lineHeight: 19, color: C.soft }}>{mine && !data.trips.length ? "No drives yet. Drives are recorded by themselves when you travel faster than 25 km/h, with location set to “Always” / “Allow all the time”." : (data.trips.length ? "No drives in the last 7 days. Earlier ones below." : "No drives in the last 2 weeks.")}</T>
      )}
      {list.length ? (
        <View style={{ marginTop: 10 }}>
          {list.map((t) => (
            <Press key={t.id} onPress={() => setOpen(t)} scale={0.99} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8 }}>
              <T style={{ width: 62, fontSize: 12, lineHeight: 16, color: C.faint }}>{dayOf(t.startedAt)}{"\n"}{clock(t.startedAt)}</T>
              <View style={{ flex: 1, minWidth: 0, opacity: t.passenger ? 0.55 : 1 }}>
                <T numberOfLines={1} style={{ fontSize: 14, fontWeight: "500" }}>{route(t)}</T>
                <T style={{ fontSize: 12.5, color: C.soft }}>{mins(t.duration)} · {km(t.distance)}{t.passenger ? " · passenger" : ""}</T>
              </View>
              {!t.passenger ? <Speed kmh={t.topSpeed} limit={limit} /> : null}
            </Press>
          ))}
        </View>
      ) : null}
      {data.trips.length > 5 ? <Press onPress={() => setAll(!all)} style={{ alignItems: "center", paddingVertical: 6 }}><T style={{ fontSize: 13, fontWeight: "500", color: C.soft }}>{all ? "Show fewer" : `Show all ${data.trips.length} drives`}</T></Press> : null}
      {mine ? (
        <View style={{ marginTop: 10, paddingTop: 12, borderTopWidth: 1, borderColor: C.line, flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={{ flex: 1 }}>
            <T style={{ fontSize: 14, fontWeight: "500" }}>Show my drives to {circleName}</T>
            <T style={{ fontSize: 12.5, color: C.faint }}>{data.share ? `${circleName} sees your drives and top speeds` : `Hidden from ${circleName}. Kept 2 weeks, never shared beyond your circles.`}</T>
          </View>
          <Switch value={data.share === true} onValueChange={setShare} trackColor={{ true: C.brand, false: C.line }} thumbColor="#fff" />
        </View>
      ) : null}
      <TripSheet trip={open} onClose={() => setOpen(null)} mine={mine} limit={limit} circleId={circleId} onChanged={load} />
    </View>
  );
}

/** One drive: where, how long, how fast, and the route on a map. */
function TripSheet({ trip: t, onClose, mine, limit, circleId, onChanged }: { trip: Trip | null; onClose: () => void; mine: boolean; limit: number | null; circleId: string; onChanged: () => void }) {
  const say = useToast();
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [sure, setSure] = useState(false);
  const over = t ? secondsOver(t.points, limit ?? 80) : 0;
  const close = () => { setSure(false); setNaming(false); onClose(); };
  const passenger = async (v: boolean) => { if (!t) return; await api(`/api/trips/${t.id}`, { method: "PATCH", body: { passenger: v } }).catch(() => {}); onChanged(); close(); };
  const remove = async () => { if (!t) return; if (!sure) { setSure(true); return; } await api(`/api/trips/${t.id}`, { method: "DELETE" }).catch(() => {}); say("Drive deleted"); onChanged(); close(); };
  const savePlace = async () => {
    if (!t || !name.trim()) return;
    await api(`/api/circles/${circleId}/places`, { body: { name: name.trim(), kind: "other", lat: t.end.lat, lng: t.end.lng, radius: 100 } }).then(() => say(`${name.trim()} saved`)).catch((e) => say((e as Error).message));
    setNaming(false); setName(""); onChanged();
  };
  return (
    <Sheet open={Boolean(t)} onClose={close} title="Drive">
      {t ? (
        <View style={{ paddingBottom: 8 }}>
          {MAPBOX_TOKEN && t.points.length > 1 ? <Image source={{ uri: routeImage(t, MAPBOX_TOKEN) }} accessibilityLabel={`Route ${route(t)}`} style={{ height: 220, borderRadius: 18, backgroundColor: C.sunk }} contentFit="cover" /> : null}
          <T style={{ marginTop: 12, fontSize: 18, fontWeight: "600" }}>{route(t)}</T>
          <T style={{ fontSize: 13.5, color: C.soft }}>{dayOf(t.startedAt)} · {clock(t.startedAt)} – {clock(t.endedAt)}{t.passenger ? " · as a passenger" : ""}</T>
          <View style={{ marginTop: 12, flexDirection: "row", gap: 8 }}>
            {[[mins(t.duration), "time"], [km(t.distance), "distance"], [`${t.topSpeed} km/h`, "top speed"]].map(([a, b], i) => (
              <View key={b} style={{ flex: 1, alignItems: "center", borderRadius: 14, backgroundColor: "#fff", borderWidth: 1, borderColor: C.line, paddingVertical: 10 }}>
                <T style={[{ fontSize: 16, fontWeight: "700", color: i === 2 ? speedTone(t.topSpeed, limit) : C.ink }, num]}>{a}</T>
                <T style={{ fontSize: 11.5, color: C.soft }}>{b}</T>
              </View>
            ))}
          </View>
          <T style={{ marginTop: 10, fontSize: 13, color: C.soft }}>{over > 0 ? `${mins(over)} above ${limit ?? 80} km/h` : `Stayed under ${limit ?? 80} km/h`}</T>
          {!t.toPlace ? (
            naming ? (
              <View style={{ marginTop: 12, gap: 8 }}>
                <Field autoFocus value={name} onChangeText={setName} maxLength={40} placeholder="Name this place, e.g. Grandma's" onSubmitEditing={savePlace} />
                <Button title="Save place" disabled={!name.trim()} onPress={savePlace} />
              </View>
            ) : (
              <Press onPress={() => setNaming(true)} style={{ marginTop: 12, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 14, backgroundColor: C.brandSoft, paddingVertical: 11 }}>
                <MapPin size={16} color={C.brandInk} /><T style={{ fontSize: 14.5, fontWeight: "600", color: C.brandInk }}>Save where this drive ended</T>
              </Press>
            )
          ) : null}
          {mine ? (
            <View style={{ marginTop: 12, flexDirection: "row", gap: 8 }}>
              <Press onPress={() => passenger(!t.passenger)} style={{ flex: 1, alignItems: "center", borderRadius: 14, backgroundColor: C.sunk, paddingVertical: 11 }}><T style={{ fontSize: 14, fontWeight: "600" }}>{t.passenger ? "I was driving" : "I was a passenger"}</T></Press>
              <Press onPress={remove} style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 16, borderRadius: 14 }}><Trash2 size={15} color={C.sos} /><T style={{ fontSize: 14, fontWeight: "600", color: C.sos }}>{sure ? "Tap again" : "Delete"}</T></Press>
            </View>
          ) : null}
        </View>
      ) : null}
    </Sheet>
  );
}
