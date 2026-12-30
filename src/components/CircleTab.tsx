import * as Clipboard from "expo-clipboard";
import { Check, ChevronRight, Copy, LocateFixed, LogOut, MapPin, Plus, QrCode, RefreshCw, Search, Share2, Trash2, X } from "lucide-react-native";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Keyboard, ScrollView, Share, View } from "react-native";
import { Camera, FillLayer, LineLayer, MapView, ShapeSource } from "@rnmapbox/maps";
import Animated, { FadeInDown } from "react-native-reanimated";
import QRCode from "react-native-qrcode-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api, searchPlaces, useNow, type CircleState, type CircleSummary, type Found, type Place, type PlaceKind } from "../lib/api";
import { feel } from "../lib/feel";
import type { Pos } from "../lib/location";
import { STYLE, ring } from "../lib/mapbox";
import { C, shadow } from "../lib/theme";
import { Avatar, Button, Card, Chip, Field, Input, Label, PLACE_ICON, Press, Sheet, Spinner, T, Toggle, useToast } from "./ui";
import { DRIVES } from "../lib/features";

const KINDS: { k: PlaceKind; label: string }[] = [{ k: "home", label: "Home" }, { k: "school", label: "School" }, { k: "work", label: "Work" }, { k: "gym", label: "Gym" }, { k: "other", label: "Other" }];
const SIZES = [50, 100, 150, 250, 400, 600];
/** Close enough to see the whole ring with a little room around it. */
const zoomFor = (r: number) => Math.max(13.5, Math.min(19, 16.3 - Math.log2(r / 100)));
const SITE = "https://www.famcircle.in";

function PlaceSheet({ open, onClose, circleId, myPos, onSaved, place }: { open: boolean; onClose: () => void; circleId: string; myPos: Pos | null; onSaved: () => void; place?: Place | null }) {
  const cam = useRef<Camera>(null);
  const [center, setCenter] = useState(() => (place ? { lat: place.lat, lng: place.lng } : myPos ?? { lat: 12.9716, lng: 77.5946 }));
  const [name, setName] = useState(place?.name ?? "");
  const [kind, setKind] = useState<PlaceKind>(place?.kind ?? "home");
  const [radius, setRadius] = useState(place ? Math.max(50, place.radius) : 150);
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const say = useToast();
  // Search: find the office or school by name instead of dragging the map across town.
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Found[]>([]);
  const [searching, setSearching] = useState(false);
  useEffect(() => {
    const text = q.trim();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- clearing results when the query is cleared
    if (text.length < 2) { setFound([]); return; }
    let on = true;
    setSearching(true);
    const t = setTimeout(() => { searchPlaces(text, myPos ?? center).then((r) => { if (on) { setFound(r); setSearching(false); } }); }, 300);
    return () => { on = false; clearTimeout(t); };
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  const choose = (f: Found) => {
    Keyboard.dismiss();
    feel.tap();
    setCenter({ lat: f.lat, lng: f.lng });
    cam.current?.setCamera({ centerCoordinate: [f.lng, f.lat], zoomLevel: zoomFor(radius), animationDuration: 800 });
    if (!name.trim()) setName(f.name);
    setQ(""); setFound([]);
  };
  const save = async () => {
    setBusy(true); setErr(null);
    try {
      const b = { name: name || KINDS.find((x) => x.k === kind)!.label, kind, lat: center.lat, lng: center.lng, radius };
      if (place) await api(`/api/places/${place.id}`, { method: "PATCH", body: b });
      else await api(`/api/circles/${circleId}/places`, { body: b });
      say("Place saved"); setName(""); setBusy(false); onSaved(); onClose();
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  const remove = async () => {
    if (!place) return;
    if (!sure) { feel.tap(); setSure(true); return; }
    setBusy(true);
    await api(`/api/places/${place.id}`, { method: "DELETE" }).catch(() => {});
    say("Place removed"); setBusy(false); onSaved(); onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title={place ? "Edit place" : "Add a place"} tall scrollLocked={dragging}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 16, backgroundColor: "#fff", borderWidth: 1.5, borderColor: q ? C.brand : C.line, paddingHorizontal: 12, marginBottom: 10 }}>
        <Search size={18} color={C.soft} />
        <Input accessibilityLabel="Search an address or place" value={q} onChangeText={setQ} placeholder="Search an address or place" returnKeyType="search" autoCorrect={false} style={{ flex: 1, minHeight: 48, fontSize: 16, color: C.ink }} />
        {searching ? <Spinner /> : q ? <Press accessibilityLabel="Clear search" onPress={() => { setQ(""); setFound([]); }} style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: C.sunk, alignItems: "center", justifyContent: "center" }}><X size={14} color={C.ink} /></Press> : null}
      </View>
      {found.length ? (
        <Card style={{ marginBottom: 10, borderRadius: 18 }}>
          {found.map((f, i) => (
            <Press key={f.id} onPress={() => choose(f)} scale={0.99} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 11, borderTopWidth: i ? 1 : 0, borderColor: C.line }}>
              <MapPin size={18} color={C.brand} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <T numberOfLines={1} style={{ fontSize: 15, fontWeight: "600" }}>{f.name}</T>
                <T numberOfLines={1} style={{ fontSize: 13, color: C.soft }}>{f.address}</T>
              </View>
            </Press>
          ))}
        </Card>
      ) : q.trim().length >= 2 && !searching ? <T style={{ marginBottom: 10, paddingHorizontal: 4, fontSize: 13, color: C.faint }}>No matches. Try a shorter name, or move the map.</T> : null}
      {/* While a finger is on the map, the sheet holds still: the drag moves the map, not the page. */}
      <View onTouchStart={() => setDragging(true)} onTouchEnd={() => setDragging(false)} onTouchCancel={() => setDragging(false)} style={{ height: 300, borderRadius: 22, overflow: "hidden", backgroundColor: C.sunk }}>
        <MapView
          style={{ flex: 1 }} styleURL={STYLE} logoPosition={{ top: 8, left: 8 }} attributionPosition={{ top: 8, right: 8 }} scaleBarEnabled={false} compassEnabled={false} rotateEnabled={false} pitchEnabled={false}
          onCameraChanged={(e) => { const [lng, lat] = e.properties.center; setCenter({ lat, lng }); }}
          // Tap a spot and the pin goes there.
          onPress={(f) => { const [lng, lat] = (f.geometry as GeoJSON.Point).coordinates; feel.tap(); cam.current?.setCamera({ centerCoordinate: [lng, lat], animationDuration: 350 }); }}
        >
          <Camera ref={cam} defaultSettings={{ centerCoordinate: [center.lng, center.lat], zoomLevel: zoomFor(radius) }} />
          <ShapeSource id="pick" shape={{ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [ring(center.lat, center.lng, radius)] } }}>
            <FillLayer id="pick-fill" style={{ fillColor: "#1d5a45", fillOpacity: 0.12 }} />
            <LineLayer id="pick-line" style={{ lineColor: "#1d5a45", lineWidth: 2 }} />
          </ShapeSource>
        </MapView>
        {/* The pin: its tip is the exact centre of the map and of the ring. */}
        <View pointerEvents="none" style={{ position: "absolute", left: "50%", top: "50%", width: 0, height: 0 }}>
          <View style={[{ position: "absolute", left: -20, top: -58, width: 40, height: 40, borderRadius: 20, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: C.brand }, shadow(4, 10, 0.25)]}>
            <T allowFontScaling={false} style={{ fontSize: 20 }}>{PLACE_ICON[kind]}</T>
          </View>
          <View style={{ position: "absolute", left: -1.5, top: -19, width: 3, height: 14, backgroundColor: C.brand, borderRadius: 2 }} />
          <View style={{ position: "absolute", left: -6, top: -6, width: 12, height: 12, borderRadius: 6, backgroundColor: C.brand, borderWidth: 2.5, borderColor: "#fff" }} />
        </View>
        {myPos ? (
          <Press onPress={() => cam.current?.setCamera({ centerCoordinate: [myPos.lng, myPos.lat], zoomLevel: zoomFor(radius), animationDuration: 600 })} style={{ position: "absolute", right: 12, bottom: 12, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, backgroundColor: "#fff", paddingHorizontal: 14, paddingVertical: 8 }}>
            <LocateFixed size={16} color={C.ink} /><T style={{ fontSize: 14, fontWeight: "600" }}>Where I am</T>
          </Press>
        ) : null}
      </View>
      <T style={{ marginTop: 8, textAlign: "center", fontSize: 13, color: C.faint }}>Search, drag the map or tap a spot. The pin stays at the centre.</T>
      <View style={{ marginTop: 16, flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {KINDS.map(({ k, label }) => <Chip key={k} on={kind === k} onPress={() => setKind(k)} label={`${PLACE_ICON[k]} ${label}`} />)}
      </View>
      <Field accessibilityLabel="Place name" style={{ marginTop: 12 }} placeholder={`Name (e.g. ${kind === "school" ? "Riya's school" : kind === "work" ? "Office" : kind === "home" ? "Home" : "Grandma's"})`} value={name} maxLength={40} onChangeText={setName} />
      <T style={{ marginTop: 16, fontSize: 14, fontWeight: "500" }}>How big</T>
      <View style={{ marginTop: 8, flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {SIZES.map((s) => <Chip key={s} on={radius === s} onPress={() => { setRadius(s); cam.current?.setCamera({ zoomLevel: zoomFor(s), animationDuration: 400 }); }} label={`${s} m`} style={{ minWidth: 64, justifyContent: "center", paddingHorizontal: 10 }} />)}
      </View>
      <T style={{ marginTop: 6, paddingHorizontal: 2, fontSize: 12, color: C.faint }}>{radius <= 50 ? "50 m fits a house or flat. Phones drift a little indoors, so smaller rings would flicker." : "Arrivals count anywhere inside the ring."}</T>
      {err ? <T style={{ marginTop: 8, fontSize: 14, color: C.sos }}>{err}</T> : null}
      <Button title={place ? "Save changes" : "Save place"} busy={busy} onPress={save} style={{ marginTop: 16 }} />
      {place ? (
        <Press onPress={remove} disabled={busy} style={{ marginTop: 8, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 12 }}>
          <Trash2 size={17} color={C.sos} />
          <T style={{ fontSize: 15, fontWeight: "600", color: C.sos }}>{sure ? "Tap again to remove" : "Remove place"}</T>
        </Press>
      ) : null}
      <T style={{ marginTop: 12, textAlign: "center", fontSize: 13, color: C.faint }}>Everyone in the circle sees arrivals and departures here.</T>
    </Sheet>
  );
}

function Invite({ state, onRefresh }: { state: CircleState; onRefresh: () => void }) {
  const say = useToast();
  const [qr, setQr] = useState(false);
  const [busy, setBusy] = useState(false);
  const link = `${SITE}/join/${state.invite.code}`;
  const text = `Join ${state.circle.name} on FamCircle, so we can see everyone got home and share our day. Code: ${state.invite.code}\n${link}`;
  const copy = async () => { await Clipboard.setStringAsync(state.invite.code); say("Code copied"); };
  const fresh = async () => {
    setBusy(true);
    await api(`/api/circles/${state.circle.id}/invite`, { body: {} }).catch(() => {});
    onRefresh(); setBusy(false); say("New code. The old one no longer works.");
  };
  const now = useNow(60_000);
  const days = Math.max(1, Math.round((new Date(state.invite.expiresAt).getTime() - now) / 864e5));
  return (
    <Card style={{ padding: 20, borderRadius: 26 }}>
      <T style={{ fontSize: 14, fontWeight: "500", color: C.soft }}>Invite code</T>
      <View style={{ marginTop: 4, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <Press onPress={copy} accessibilityLabel={`Copy code ${state.invite.code}`}><T style={{ fontSize: 30, fontWeight: "700", letterSpacing: 3, fontVariant: ["tabular-nums"] }}>{state.invite.code}</T></Press>
        <View style={{ flexDirection: "row", gap: 6 }}>
          <Press accessibilityLabel="Show QR code" onPress={() => setQr(!qr)} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.sunk, alignItems: "center", justifyContent: "center" }}><QrCode size={19} color={C.ink} /></Press>
          <Press accessibilityLabel="Copy code" onPress={copy} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.sunk, alignItems: "center", justifyContent: "center" }}><Copy size={18} color={C.ink} /></Press>
        </View>
      </View>
      {qr ? (
        <Animated.View entering={FadeInDown} style={{ marginTop: 16, alignItems: "center", borderRadius: 20, backgroundColor: C.bg, padding: 20 }}>
          <QRCode value={link} size={180} color={C.brandInk} backgroundColor="transparent" />
          <T style={{ marginTop: 12, fontSize: 13, color: C.soft }}>Scan with their phone camera</T>
        </Animated.View>
      ) : null}
      <Button title="Invite family" icon={<Share2 size={18} color="#fff" />} onPress={() => Share.share({ message: text })} style={{ marginTop: 16 }} />
      <View style={{ marginTop: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <T style={{ fontSize: 13, color: C.faint }}>Works for {days} more {days === 1 ? "day" : "days"}</T>
        <Press onPress={fresh} disabled={busy} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}><RefreshCw size={13} color={C.soft} /><T style={{ fontSize: 13, fontWeight: "500", color: C.soft }}>New code</T></Press>
      </View>
    </Card>
  );
}

function Row({ children, first }: { children: ReactNode; first?: boolean }) {
  return <View style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: first ? 0 : 1, borderColor: C.line }}>{children}</View>;
}

export function CircleTab({ state, meId, circles, myPos, onRefresh, onSwitch, onAddCircle, onLeft, bell }: {
  bell?: ReactNode; state: CircleState; meId: string; circles: CircleSummary[]; myPos: Pos | null;
  onRefresh: () => void; onSwitch: (id: string) => void; onAddCircle: () => void; onLeft: () => void;
}) {
  const say = useToast();
  const insets = useSafeAreaInsets();
  const [placeOpen, setPlaceOpen] = useState(false);
  const [editPlace, setEditPlace] = useState<Place | null>(null);
  const [rename, setRename] = useState(false);
  const [name, setName] = useState(state.circle.name);
  const [leaving, setLeaving] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const me = state.members.find((m) => m.id === meId);
  const admin = state.role === "admin";

  const setSpeedAlert = async (v: number | null) => {
    feel.tap();
    await api(`/api/circles/${state.circle.id}`, { method: "PATCH", body: { speedAlert: v } }).catch(() => {});
    onRefresh(); say(v ? `Alerts above ${v} km/h` : "Driving alerts off");
  };
  const setSharing = async (v: boolean) => {
    await api(`/api/circles/${state.circle.id}/me`, { method: "PATCH", body: { sharing: v } }).catch(() => {});
    onRefresh(); say(v ? `Sharing with ${state.circle.name}` : `${state.circle.name} can't see you now`);
  };
  const saveName = async () => { await api(`/api/circles/${state.circle.id}`, { method: "PATCH", body: { name } }).catch(() => {}); setRename(false); onRefresh(); };
  const removeMember = async (id: string, who: string) => {
    setRemoving(null);
    await api(`/api/circles/${state.circle.id}/members/${id}`, { method: "DELETE" }).then(() => { feel.done(); say(`${who} is no longer in ${state.circle.name}`); }).catch((e) => say(e.message));
    onRefresh();
  };
  const deleteCircle = async () => {
    setBusy(true);
    await api(`/api/circles/${state.circle.id}`, { method: "DELETE", body: { confirm: "DELETE" } })
      .then(() => { feel.done(); say(`${state.circle.name} was deleted`); onLeft(); })
      .catch((e) => { setBusy(false); say(e.message); });
  };
  const leave = async () => { await api(`/api/circles/${state.circle.id}/me`, { method: "DELETE" }).catch(() => {}); say(`You left ${state.circle.name}`); onLeft(); };

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingTop: Math.max(insets.top, 16) + 8, paddingBottom: 40, gap: 24 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 16, paddingHorizontal: 4 }}>
        <View style={{ width: 64, height: 64, borderRadius: 22, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" }}><T style={{ fontSize: 34 }}>{state.circle.emoji}</T></View>
        {rename ? (
          <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Input accessibilityLabel="Circle name" autoFocus value={name} maxLength={40} onChangeText={setName} onSubmitEditing={() => name.trim() && saveName()} style={{ flex: 1, minHeight: 48, borderRadius: 16, backgroundColor: "#fff", borderWidth: 1.5, borderColor: C.brand, paddingHorizontal: 14, fontSize: 19, fontWeight: "600", color: C.ink }} />
            <Press accessibilityLabel="Save" onPress={() => name.trim() && saveName()} style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: C.brand, alignItems: "center", justifyContent: "center" }}><Check size={20} color="#fff" /></Press>
          </View>
        ) : (
          <Press disabled={!admin} onPress={() => setRename(true)} style={{ flex: 1, opacity: 1 }}>
            <T numberOfLines={1} style={{ fontSize: 26, fontWeight: "700", letterSpacing: -0.6 }}>{state.circle.name}</T>
            <T style={{ fontSize: 14, color: C.soft }}>{state.members.length} {state.members.length === 1 ? "person" : "people"}{admin ? " · tap to rename" : ""}</T>
          </Press>
        )}
        {!rename ? bell : null}
      </View>

      <Invite state={state} onRefresh={onRefresh} />

      <View>
        <Label>People</Label>
        <Card style={{ borderRadius: 24 }}>
          {state.members.map((m, i) => (
            <Row key={m.id} first={!i}>
              <Avatar p={m} size={44} />
              <View style={{ flex: 1 }}>
                <T numberOfLines={1} style={{ fontSize: 16, fontWeight: "600" }}>{m.id === meId ? `${m.name} (you)` : m.name}</T>
                <T style={{ fontSize: 13, color: C.soft }}>{m.role === "admin" ? "Admin · " : ""}{m.paused ? "Paused" : m.sharing ? (m.location ? "Sharing location" : "Not on the map yet") : "Not sharing"}</T>
              </View>
              {removing === m.id ? (
                <View style={{ flexDirection: "row", gap: 6 }}>
                  <Button kind="ghost" title="Keep" onPress={() => setRemoving(null)} style={{ minHeight: 36, paddingHorizontal: 12 }} textStyle={{ fontSize: 14 }} />
                  <Button title="Remove" onPress={() => removeMember(m.id, m.name.split(" ")[0])} style={{ minHeight: 36, paddingHorizontal: 12, backgroundColor: C.sos }} textStyle={{ fontSize: 14 }} />
                </View>
              ) : (
                <>
                  <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: m.sharing && m.location ? C.brand : C.line }} />
                  {admin && m.id !== meId ? <Press accessibilityLabel={`Remove ${m.name} from the circle`} onPress={() => { feel.warn(); setRemoving(m.id); }} style={{ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", marginRight: -6 }}><X size={17} color={C.faint} /></Press> : null}
                </>
              )}
            </Row>
          ))}
        </Card>
      </View>

      {/* Driving alerts: paused with driving reports (lib/features.ts). */}
      {DRIVES ? (
      <View>
        <Label>Driving alerts</Label>
        <Card style={{ borderRadius: 24, padding: 16 }}>
          <T style={{ fontSize: 14, lineHeight: 20, color: C.soft }}>Tell {state.circle.name} when someone who shares their drives goes faster than:</T>
          <View style={{ marginTop: 12, flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {([null, 80, 100, 120] as const).map((v) => {
              const on = (state.circle.speedAlert ?? null) === v;
              return <Chip key={String(v)} label={v === null ? "Off" : `${v} km/h`} on={on} onPress={() => setSpeedAlert(v)} />;
            })}
          </View>
          <T style={{ marginTop: 8, fontSize: 12, color: C.faint }}>One alert per drive, after it ends. Drives marked “I was a passenger” never alert.</T>
        </Card>
      </View>
      ) : null}

      <View>
        <Label>Places</Label>
        <Card style={{ borderRadius: 24 }}>
          {state.places.map((p, i) => (
            <Press key={p.id} accessibilityLabel={`Edit ${p.name}`} onPress={() => setEditPlace(p)} scale={0.99}>
              <Row first={!i}>
                <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: C.brandSoft, alignItems: "center", justifyContent: "center" }}><T style={{ fontSize: 20 }}>{PLACE_ICON[p.kind]}</T></View>
                <View style={{ flex: 1 }}>
                  <T numberOfLines={1} style={{ fontSize: 16, fontWeight: "600" }}>{p.name}</T>
                  <T style={{ fontSize: 13, color: C.soft }}>{Math.max(50, p.radius)} m around</T>
                </View>
                <ChevronRight size={18} color={C.faint} />
              </Row>
            </Press>
          ))}
          <Press onPress={() => setPlaceOpen(true)} scale={0.99}>
            <Row first={!state.places.length}>
              <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: C.brandSoft, alignItems: "center", justifyContent: "center" }}><Plus size={21} color={C.brand} /></View>
              <View style={{ flex: 1 }}>
                <T style={{ fontSize: 16, fontWeight: "600", color: C.brand }}>Add a place</T>
                <T style={{ fontSize: 13, color: C.soft }}>Home, school, office. Get told when someone arrives.</T>
              </View>
            </Row>
          </Press>
        </Card>
      </View>

      <View>
        <Label>You in this circle</Label>
        <Card style={{ borderRadius: 24 }}>
          <Row first>
            <View style={{ flex: 1 }}>
              <T style={{ fontSize: 16, fontWeight: "600" }}>Share my location</T>
              <T style={{ fontSize: 13, color: C.soft }}>{state.circle.name} sees where you are, and when you reach your places</T>
            </View>
            <Toggle on={state.sharing} onChange={setSharing} label="Share my location with this circle" />
          </Row>
          {leaving ? (
            <Row>
              <T style={{ flex: 1, fontSize: 15 }}>Leave {state.circle.name}?</T>
              <Button kind="ghost" title="Stay" onPress={() => setLeaving(false)} style={{ minHeight: 42, paddingHorizontal: 16 }} textStyle={{ fontSize: 15 }} />
              <Button kind="danger" title="Leave" onPress={leave} style={{ minHeight: 42, paddingHorizontal: 16 }} textStyle={{ fontSize: 15 }} />
            </Row>
          ) : (
            <Press onPress={() => setLeaving(true)} scale={0.99}>
              <Row><LogOut size={19} color={C.sos} /><T style={{ fontSize: 16, fontWeight: "500", color: C.sos }}>Leave circle</T></Row>
            </Press>
          )}
          {admin ? (
            deleting ? (
              <View style={{ borderTopWidth: 1, borderTopColor: C.line, backgroundColor: C.sosSoft, padding: 16 }}>
                <T style={{ fontSize: 16, fontWeight: "600" }}>Delete {state.circle.name} for everyone?</T>
                <T style={{ marginTop: 4, fontSize: 14, color: C.soft }}>Its Space (every post, photo, voice note and reply), places, plans and invite links are deleted for all {state.members.length} {state.members.length === 1 ? "person" : "people"}. Everyone keeps their account and other circles. This can&apos;t be undone.</T>
                <View style={{ marginTop: 12, flexDirection: "row", gap: 8 }}>
                  <Button kind="ghost" title="Keep it" onPress={() => setDeleting(false)} style={{ flex: 1, backgroundColor: "#fff" }} textStyle={{ fontSize: 15 }} />
                  <Button kind="danger" title="Delete circle" busy={busy} onPress={deleteCircle} style={{ flex: 1 }} textStyle={{ fontSize: 15 }} />
                </View>
              </View>
            ) : (
              <Press onPress={() => { feel.warn(); setDeleting(true); }} scale={0.99}>
                <Row><Trash2 size={19} color={C.sos} /><T style={{ fontSize: 16, fontWeight: "500", color: C.sos }}>Delete circle</T></Row>
              </Press>
            )
          ) : null}
        </Card>
        {me && !me.sharing && me.paused ? <T style={{ marginTop: 8, paddingHorizontal: 8, fontSize: 13, color: C.soft }}>Your location is paused everywhere. Resume it from your profile.</T> : null}
      </View>

      <View>
        <Label>Your circles</Label>
        <Card style={{ borderRadius: 24 }}>
          {circles.map((c, i) => (
            <Press key={c.id} onPress={() => onSwitch(c.id)} scale={0.99}>
              <Row first={!i}>
                <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: C.sunk, alignItems: "center", justifyContent: "center" }}><T style={{ fontSize: 22 }}>{c.emoji}</T></View>
                <View style={{ flex: 1 }}>
                  <T numberOfLines={1} style={{ fontSize: 16, fontWeight: "600" }}>{c.name}</T>
                  <T style={{ fontSize: 13, color: C.soft }}>{c.members} {c.members === 1 ? "person" : "people"}</T>
                </View>
                {c.id === state.circle.id ? <Check size={20} color={C.brand} /> : <ChevronRight size={19} color={C.faint} />}
              </Row>
            </Press>
          ))}
          <Press onPress={onAddCircle} scale={0.99}>
            <Row>
              <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: C.brandSoft, alignItems: "center", justifyContent: "center" }}><Plus size={21} color={C.brand} /></View>
              <T style={{ fontSize: 16, fontWeight: "600", color: C.brand }}>Start or join another circle</T>
            </Row>
          </Press>
        </Card>
      </View>
      <PlaceSheet key={placeOpen ? "o" : "c"} open={placeOpen} onClose={() => setPlaceOpen(false)} circleId={state.circle.id} myPos={myPos} onSaved={onRefresh} />
      <PlaceSheet key={editPlace?.id ?? "none"} open={Boolean(editPlace)} onClose={() => setEditPlace(null)} circleId={state.circle.id} myPos={myPos} onSaved={onRefresh} place={editPlace} />
    </ScrollView>
  );
}
