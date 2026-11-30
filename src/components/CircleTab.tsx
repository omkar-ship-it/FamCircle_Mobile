import * as Clipboard from "expo-clipboard";
import { Check, ChevronRight, Copy, LocateFixed, LogOut, Plus, QrCode, RefreshCw, Share2, X } from "lucide-react-native";
import { useRef, useState, type ReactNode } from "react";
import { ScrollView, Share, View } from "react-native";
import { Camera, FillLayer, LineLayer, MapView, ShapeSource } from "@rnmapbox/maps";
import Animated, { FadeInDown } from "react-native-reanimated";
import QRCode from "react-native-qrcode-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api, useNow, type CircleState, type CircleSummary, type PlaceKind } from "../lib/api";
import type { Pos } from "../lib/location";
import { STYLE, ring } from "../lib/mapbox";
import { C } from "../lib/theme";
import { Avatar, Button, Card, Chip, Field, Label, PLACE_ICON, Press, Sheet, T, Toggle, useToast, Input } from "./ui";

const KINDS: { k: PlaceKind; label: string }[] = [{ k: "home", label: "Home" }, { k: "school", label: "School" }, { k: "work", label: "Work" }, { k: "gym", label: "Gym" }, { k: "other", label: "Other" }];
const SIZES = [100, 150, 250, 400, 600];
const SITE = "https://www.famcircle.in";

function PlaceSheet({ open, onClose, circleId, myPos, onSaved }: { open: boolean; onClose: () => void; circleId: string; myPos: Pos | null; onSaved: () => void }) {
  const cam = useRef<Camera>(null);
  const [center, setCenter] = useState(() => myPos ?? { lat: 12.9716, lng: 77.5946 });
  const [name, setName] = useState("");
  const [kind, setKind] = useState<PlaceKind>("home");
  const [radius, setRadius] = useState(150);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const say = useToast();
  const save = async () => {
    setBusy(true); setErr(null);
    try {
      await api(`/api/circles/${circleId}/places`, { body: { name: name || KINDS.find((x) => x.k === kind)!.label, kind, lat: center.lat, lng: center.lng, radius } });
      say("Place saved"); setName(""); setBusy(false); onSaved(); onClose();
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  return (
    <Sheet open={open} onClose={onClose} title="Add a place" tall>
      <View style={{ height: 260, borderRadius: 22, overflow: "hidden", backgroundColor: C.sunk }}>
        <MapView style={{ flex: 1 }} styleURL={STYLE} logoPosition={{ top: 8, left: 8 }} attributionPosition={{ top: 8, right: 8 }} scaleBarEnabled={false} compassEnabled={false} rotateEnabled={false} pitchEnabled={false} onCameraChanged={(e) => { const [lng, lat] = e.properties.center; setCenter({ lat, lng }); }}>
          <Camera ref={cam} defaultSettings={{ centerCoordinate: [center.lng, center.lat], zoomLevel: 15.5 }} />
          <ShapeSource id="pick" shape={{ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [ring(center.lat, center.lng, radius)] } }}>
            <FillLayer id="pick-fill" style={{ fillColor: "#1d5a45", fillOpacity: 0.12 }} />
            <LineLayer id="pick-line" style={{ lineColor: "#1d5a45", lineWidth: 2 }} />
          </ShapeSource>
        </MapView>
        <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "center" }}>
          <T style={{ fontSize: 30, marginBottom: 36 }}>{PLACE_ICON[kind]}</T>
          <View style={{ position: "absolute", width: 10, height: 10, borderRadius: 5, backgroundColor: C.brand, borderWidth: 2, borderColor: "#fff" }} />
        </View>
        {myPos ? (
          <Press onPress={() => cam.current?.setCamera({ centerCoordinate: [myPos.lng, myPos.lat], zoomLevel: 16, animationDuration: 600 })} style={{ position: "absolute", right: 12, bottom: 12, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, backgroundColor: "#fff", paddingHorizontal: 14, paddingVertical: 8 }}>
            <LocateFixed size={16} color={C.ink} /><T style={{ fontSize: 14, fontWeight: "600" }}>Where I am</T>
          </Press>
        ) : null}
      </View>
      <T style={{ marginTop: 8, textAlign: "center", fontSize: 13, color: C.faint }}>Move the map to put the pin on the spot</T>
      <View style={{ marginTop: 16, flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {KINDS.map(({ k, label }) => <Chip key={k} on={kind === k} onPress={() => setKind(k)} label={`${PLACE_ICON[k]} ${label}`} />)}
      </View>
      <Field accessibilityLabel="Place name" style={{ marginTop: 12 }} placeholder={`Name (e.g. ${kind === "school" ? "Riya's school" : kind === "work" ? "Office" : kind === "home" ? "Home" : "Grandma's"})`} value={name} maxLength={40} onChangeText={setName} />
      <T style={{ marginTop: 16, fontSize: 14.5, fontWeight: "500" }}>How big</T>
      <View style={{ marginTop: 8, flexDirection: "row", gap: 6 }}>
        {SIZES.map((s) => <Chip key={s} on={radius === s} onPress={() => setRadius(s)} label={`${s} m`} style={{ flex: 1, justifyContent: "center", paddingHorizontal: 4 }} />)}
      </View>
      {err ? <T style={{ marginTop: 8, fontSize: 14, color: C.sos }}>{err}</T> : null}
      <Button title="Save place" busy={busy} onPress={save} style={{ marginTop: 16 }} />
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
          <T style={{ marginTop: 12, fontSize: 13.5, color: C.soft }}>Scan with their phone camera</T>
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
  const [rename, setRename] = useState(false);
  const [name, setName] = useState(state.circle.name);
  const [leaving, setLeaving] = useState(false);
  const me = state.members.find((m) => m.id === meId);
  const admin = state.role === "admin";

  const setSharing = async (v: boolean) => {
    await api(`/api/circles/${state.circle.id}/me`, { method: "PATCH", body: { sharing: v } }).catch(() => {});
    onRefresh(); say(v ? `Sharing with ${state.circle.name}` : `${state.circle.name} can't see you now`);
  };
  const removePlace = async (id: string) => { await api(`/api/places/${id}`, { method: "DELETE" }).catch(() => {}); onRefresh(); };
  const saveName = async () => { await api(`/api/circles/${state.circle.id}`, { method: "PATCH", body: { name } }).catch(() => {}); setRename(false); onRefresh(); };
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
            <T style={{ fontSize: 14.5, color: C.soft }}>{state.members.length} {state.members.length === 1 ? "person" : "people"}{admin ? " · tap to rename" : ""}</T>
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
                <T numberOfLines={1} style={{ fontSize: 16.5, fontWeight: "600" }}>{m.id === meId ? `${m.name} (you)` : m.name}</T>
                <T style={{ fontSize: 13.5, color: C.soft }}>{m.role === "admin" ? "Admin · " : ""}{m.paused ? "Paused" : m.sharing ? (m.location ? "Sharing location" : "Not on the map yet") : "Not sharing"}</T>
              </View>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: m.sharing && m.location ? C.brand : C.line }} />
            </Row>
          ))}
        </Card>
      </View>

      <View>
        <Label>Places</Label>
        <Card style={{ borderRadius: 24 }}>
          {state.places.map((p, i) => (
            <Row key={p.id} first={!i}>
              <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: C.brandSoft, alignItems: "center", justifyContent: "center" }}><T style={{ fontSize: 21 }}>{PLACE_ICON[p.kind]}</T></View>
              <View style={{ flex: 1 }}>
                <T numberOfLines={1} style={{ fontSize: 16.5, fontWeight: "600" }}>{p.name}</T>
                <T style={{ fontSize: 13.5, color: C.soft }}>{p.radius} m around</T>
              </View>
              <Press accessibilityLabel={`Remove ${p.name}`} onPress={() => removePlace(p.id)} style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" }}><X size={17} color={C.faint} /></Press>
            </Row>
          ))}
          <Press onPress={() => setPlaceOpen(true)} scale={0.99}>
            <Row first={!state.places.length}>
              <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: C.brandSoft, alignItems: "center", justifyContent: "center" }}><Plus size={21} color={C.brand} /></View>
              <View style={{ flex: 1 }}>
                <T style={{ fontSize: 16.5, fontWeight: "600", color: C.brand }}>Add a place</T>
                <T style={{ fontSize: 13.5, color: C.soft }}>Home, school, office. Get told when someone arrives.</T>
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
              <T style={{ fontSize: 16.5, fontWeight: "600" }}>Share my location</T>
              <T style={{ fontSize: 13.5, color: C.soft }}>{state.circle.name} sees where you are, and when you reach your places</T>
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
        </Card>
        {me && !me.sharing && me.paused ? <T style={{ marginTop: 8, paddingHorizontal: 8, fontSize: 13.5, color: C.soft }}>Your location is paused everywhere. Resume it from your profile.</T> : null}
      </View>

      <View>
        <Label>Your circles</Label>
        <Card style={{ borderRadius: 24 }}>
          {circles.map((c, i) => (
            <Press key={c.id} onPress={() => onSwitch(c.id)} scale={0.99}>
              <Row first={!i}>
                <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: C.sunk, alignItems: "center", justifyContent: "center" }}><T style={{ fontSize: 22 }}>{c.emoji}</T></View>
                <View style={{ flex: 1 }}>
                  <T numberOfLines={1} style={{ fontSize: 16.5, fontWeight: "600" }}>{c.name}</T>
                  <T style={{ fontSize: 13.5, color: C.soft }}>{c.members} {c.members === 1 ? "person" : "people"}</T>
                </View>
                {c.id === state.circle.id ? <Check size={20} color={C.brand} /> : <ChevronRight size={19} color={C.faint} />}
              </Row>
            </Press>
          ))}
          <Press onPress={onAddCircle} scale={0.99}>
            <Row>
              <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: C.brandSoft, alignItems: "center", justifyContent: "center" }}><Plus size={21} color={C.brand} /></View>
              <T style={{ fontSize: 16.5, fontWeight: "600", color: C.brand }}>Start or join another circle</T>
            </Row>
          </Press>
        </Card>
      </View>
      <PlaceSheet key={placeOpen ? "o" : "c"} open={placeOpen} onClose={() => setPlaceOpen(false)} circleId={state.circle.id} myPos={myPos} onSaved={onRefresh} />
    </ScrollView>
  );
}
