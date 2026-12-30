import * as Clipboard from "expo-clipboard";
import * as Linking from "expo-linking";
import { BatteryCharging, BatteryFull, BatteryLow, BatteryMedium, ChevronUp, Crosshair, HandHeart, Heart, Copy, LocateFixed, MapPin, Navigation, Phone, Share2 } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Platform, Pressable, ScrollView, Share, Switch, View, useWindowDimensions } from "react-native";
import QRCode from "react-native-qrcode-svg";
import { Camera, FillLayer, LineLayer, MapView, MarkerView, ShapeSource } from "@rnmapbox/maps";
import Animated, { Easing, FadeIn, FadeOut, cancelAnimation, useAnimatedProps, useAnimatedStyle, useSharedValue, withRepeat, withSpring, withTiming } from "react-native-reanimated";
import Svg, { Circle as SvgCircle } from "react-native-svg";
import { ago, away, clock, first, metres, useAreaName, useNow, type CircleState, type Member } from "../lib/api";
import { feel } from "../lib/feel";
import type { Pos, ShareStatus } from "../lib/location";
import { STYLE, ring } from "../lib/mapbox";
import { C, num, shadow } from "../lib/theme";
import { FloatHeart, HoldHeart } from "./Delight";
import { ExactRing, hasExactRing, prefetchScreen, ScreenCard, today, UsageRing } from "./Screen";
import { DriveCard } from "./Drive";
import { DRIVES } from "../lib/features";
import { hm } from "../lib/screenKinds";
import { Avatar, Button, PLACE_ICON, Press, SPRING, Sheet, T, useToast } from "./ui";

const STALE = 30 * 60_000;
const SITE = "https://www.famcircle.in";

/** A new circle with only its creator: the invite, right where they're looking, to share in one tap. */
function InviteCard({ state }: { state: CircleState }) {
  const say = useToast();
  const link = `${SITE}/join/${state.invite.code}`;
  const message = `Join ${state.circle.name} on FamCircle, so we can see everyone got home and share our day. Code: ${state.invite.code}\n${link}`;
  return (
    <View style={{ marginHorizontal: 8, marginTop: 8, borderRadius: 22, backgroundColor: "#fff", padding: 16 }}>
      <T style={{ fontSize: 16, fontWeight: "600" }}>Bring your family in</T>
      <T style={{ marginTop: 2, fontSize: 14, color: C.soft }}>It&apos;s just you so far. Share the link, or let them scan this.</T>
      <View style={{ marginTop: 14, flexDirection: "row", alignItems: "center", gap: 16 }}>
        <View style={{ borderRadius: 16, backgroundColor: C.bg, padding: 10 }}>
          <QRCode value={link} size={112} color={C.brandInk} backgroundColor="transparent" />
        </View>
        <View style={{ flex: 1 }}>
          <T style={{ fontSize: 13, fontWeight: "500", color: C.soft }}>Invite code</T>
          <Press accessibilityLabel={`Copy code ${state.invite.code}`} onPress={async () => { await Clipboard.setStringAsync(state.invite.code); feel.tap(); say("Code copied"); }}>
            <T style={[{ fontSize: 28, fontWeight: "700", letterSpacing: 4 }, num]}>{state.invite.code}</T>
          </Press>
          <Press onPress={async () => { await Clipboard.setStringAsync(link); feel.tap(); say("Link copied"); }} style={{ marginTop: 6, flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Copy size={14} color={C.brand} /><T style={{ fontSize: 13, fontWeight: "600", color: C.brand }}>Copy link</T>
          </Press>
        </View>
      </View>
      <Button title="Share invite" icon={<Share2 size={18} color="#fff" />} onPress={() => Share.share({ message })} style={{ marginTop: 14, minHeight: 48 }} />
    </View>
  );
}

export function Battery({ level, charging }: { level: number | null; charging: boolean | null }) {
  if (level == null) return null;
  const Icon = charging ? BatteryCharging : level < 20 ? BatteryLow : level < 70 ? BatteryMedium : BatteryFull;
  const color = level < 20 && !charging ? C.sos : C.soft;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      <Icon size={15} color={color} />
      <T style={[{ fontSize: 12, color }, num]}>{level}%</T>
    </View>
  );
}

/** What to say about where someone is, in one line. */
export function useWhere(m: Member, now: number) {
  const area = useAreaName(m.place ? null : m.location?.lat, m.place ? null : m.location?.lng);
  if (m.paused) return { line: "Location paused", tone: "soft" as const };
  if (!m.sharing) return { line: "Not sharing location", tone: "soft" as const };
  if (!m.location) return { line: "Hasn't shared a location yet", tone: "soft" as const };
  const fresh = now - new Date(m.location.updatedAt).getTime() < 2 * 60_000;
  const when = fresh ? "now" : ago(m.location.updatedAt, now);
  if (m.place) return { line: `At ${m.place.name} · since ${clock(m.place.since)}`, tone: "brand" as const, when };
  return { line: area ? `Near ${area}` : "On the map", tone: "ink" as const, when };
}

/**
 * One person, one calm line: who, where, how long ago. Battery only when it's
 * worth worrying about; distance and the rest live in their card.
 */
function MemberRow({ m, meId, onPick, now, sos, onBuzz, onLove }: { m: Member; meId: string; onPick: (m: Member) => void; now: number; sos: boolean; onBuzz: (m: Member) => void; onLove: (m: Member) => void }) {
  const w = useWhere(m, now);
  const me = m.id === meId;
  const [sent, setSent] = useState(false);
  const [holding, setHolding] = useState(false);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", borderRadius: 16, backgroundColor: holding ? C.loveSoft : "transparent" }}>
      <Pressable
        onPress={() => onPick(m)}
        delayLongPress={450}
        onPressIn={() => !me && setHolding(true)}
        onPressOut={() => setHolding(false)}
        onLongPress={me ? undefined : () => { feel.heartbeat(); setSent(true); onBuzz(m); setTimeout(() => setSent(false), 1200); }}
        accessibilityLabel={`${m.name}. ${w.line}${me ? "" : ". Hold to send love"}`}
        style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 8, paddingVertical: 9, opacity: pressed ? 0.85 : 1 })}
      >
        <View>
          <FloatHeart show={sent} />
          <UsageRing screen={m.screen} size={44} width={2.5} gap={2} badge><Avatar p={m} size={44} ring={sos ? 2 : 0} ringColor={C.sos} /></UsageRing>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <T numberOfLines={1} style={{ fontSize: 16, fontWeight: "600", letterSpacing: -0.2 }}>{me ? "You" : m.nickname ?? m.name}</T>
          <View style={{ marginTop: 1, flexDirection: "row", alignItems: "center", gap: 6 }}>
            <T numberOfLines={1} style={{ flexShrink: 1, fontSize: 13, color: sos ? C.sos : w.tone === "brand" ? C.brand : w.tone === "soft" ? C.faint : C.soft, fontWeight: sos || w.tone === "brand" ? "600" : "400" }}>
              {sos ? "Needs help" : w.line.replace(/ · since .*/, "")}{!sos && w.when && w.when !== "now" ? <T style={{ fontSize: 13, color: C.faint, fontWeight: "400" }}>{` · ${w.when}`}</T> : null}
            </T>
          </View>
        </View>
        {m.location?.battery != null ? <Battery level={m.location.battery} charging={m.location.charging} /> : null}
      </Pressable>
      {!me ? <Press accessibilityLabel={`Send love to ${m.name}`} onPress={() => onLove(m)} style={{ marginRight: 2, width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" }}><Heart size={19} color="rgba(226,48,79,.65)" /></Press> : null}
    </View>
  );
}

/** A face on a pin. Faded when the location is old; red and pulsing for an SOS. */
function Pin({ m, me, sos, now }: { m: Member; me: boolean; sos: boolean; now: number }) {
  const stale = m.location && now - new Date(m.location.updatedAt).getTime() > STALE;
  const bg = sos ? C.sos : "#fff";
  return (
    <View style={{ alignItems: "center", opacity: stale ? 0.62 : 1, width: 60, height: 64 }}>
      <View style={[{ borderRadius: 30, padding: 3, backgroundColor: bg, borderWidth: me ? 2 : 0, borderColor: C.brand }, shadow(6, 16, 0.3)]}>
        <Avatar p={m} size={44} />
      </View>
      <View style={{ marginTop: -6, width: 12, height: 12, backgroundColor: bg, transform: [{ rotate: "45deg" }], borderRadius: 2 }} />
    </View>
  );
}

export function MemberSheet({ circleId, circleName, speedLimit, m, meId, open, onClose, myPos, onNudge, onCheckin, now, onBuzz, onLove }: { circleId: string; circleName: string; speedLimit?: number | null; m: Member | null; meId: string; open: boolean; onClose: () => void; myPos: Pos | null; onNudge: (m: Member) => void; onCheckin: () => void; now: number; onBuzz: (m: Member) => void; onLove: (m: Member) => void }) {
  return (
    <Sheet open={open} onClose={onClose}>
      {m ? <MemberBody m={m} meId={meId} myPos={myPos} onNudge={onNudge} onCheckin={onCheckin} now={now} /> : null}
      {m ? <ScreenCard key={m.id} m={m} mine={m.id === meId} circleId={circleId} circleName={circleName} /> : null}
      {/* Driving reports are paused (lib/features.ts). */}
      {m && DRIVES ? <DriveCard key={`d-${m.id}`} m={m} mine={m.id === meId} circleId={circleId} circleName={circleName} limit={speedLimit ?? null} /> : null}
      {m && m.id !== meId ? <HoldHeart name={first(m.name)} onSend={() => onBuzz(m)} onNote={() => { onClose(); setTimeout(() => onLove(m), 300); }} /> : null}
    </Sheet>
  );
}

function Action({ icon, label, onPress, disabled }: { icon: ReactNode; label: string; onPress?: () => void; disabled?: boolean }) {
  return (
    <Press onPress={onPress} disabled={disabled} style={{ flex: 1, alignItems: "center", gap: 6, borderRadius: 18, backgroundColor: "#fff", paddingVertical: 14 }}>
      {icon}
      <T style={{ fontSize: 14, fontWeight: "500" }}>{label}</T>
    </Press>
  );
}

function MemberBody({ m, meId, myPos, onNudge, onCheckin, now }: { m: Member; meId: string; myPos: Pos | null; onNudge: (m: Member) => void; onCheckin: () => void; now: number }) {
  const w = useWhere(m, now);
  const mine = m.id === meId;
  const dist = myPos && m.location && !mine ? away(metres(myPos, m.location)) : null;
  const [asked, setAsked] = useState(false);
  return (
    <View style={{ paddingTop: 12, paddingBottom: 8, alignItems: "center" }}>
      {mine && hasExactRing(m.screen) ? <ExactRing><Avatar p={m} size={92} /></ExactRing> : (
        <>
          <UsageRing screen={m.screen} size={92} width={5} gap={4}><Avatar p={m} size={92} /></UsageRing>
          {today(m.screen) ? <T style={[{ marginTop: 6, fontSize: 14, fontWeight: "600", color: C.soft }, num]}>{hm(today(m.screen)!.total, today(m.screen)!.approx)} today</T> : null}
        </>
      )}
      <T style={{ marginTop: 12, fontSize: 24, fontWeight: "600", letterSpacing: -0.5 }}>{mine ? "You" : m.name}</T>
      {m.nickname && !mine ? <T style={{ fontSize: 14, color: C.faint }}>{m.nickname}</T> : null}
      <T style={{ marginTop: 6, fontSize: 16, color: w.tone === "brand" ? C.brand : C.soft, fontWeight: w.tone === "brand" ? "600" : "400", textAlign: "center" }}>{w.line}</T>
      <View style={{ marginTop: 12, flexDirection: "row", alignItems: "center", gap: 16 }}>
        {m.location ? <T style={{ fontSize: 13, color: C.soft }}>Updated {w.when === "now" ? "just now" : w.when}</T> : null}
        {m.location ? <Battery level={m.location.battery} charging={m.location.charging} /> : null}
        {dist ? <T style={{ fontSize: 13, color: C.soft }}>{dist}</T> : null}
      </View>
      {mine ? (
        <Button title="Check in: I'm okay" icon={<HandHeart size={19} color="#fff" />} onPress={onCheckin} style={{ marginTop: 24, alignSelf: "stretch" }} />
      ) : (
        <>
          <View style={{ marginTop: 24, flexDirection: "row", gap: 10, alignSelf: "stretch" }}>
            <Action icon={<Phone size={21} color={C.brand} />} label="Call" onPress={() => Linking.openURL(`tel:${m.phone}`)} />
            <Action icon={<Navigation size={21} color={m.location ? C.brand : C.faint} />} label="Directions" disabled={!m.location} onPress={() => m.location && Linking.openURL(Platform.OS === "ios" ? `http://maps.apple.com/?daddr=${m.location.lat},${m.location.lng}` : `https://www.google.com/maps/dir/?api=1&destination=${m.location.lat},${m.location.lng}`)} />
            <Action icon={<HandHeart size={21} color={C.brand} />} label={asked ? "Asked" : "You okay?"} disabled={asked} onPress={() => { setAsked(true); onNudge(m); }} />
          </View>
          <T style={{ marginTop: 16, fontSize: 13, color: C.faint, textAlign: "center" }}>“You okay?” sends {first(m.name)} a gentle notification. One tap lets you know they&apos;re fine.</T>
        </>
      )}
    </View>
  );
}

function LocRow({ on, name, onChange }: { on: boolean; name: string; onChange: (v: boolean) => Promise<void> }) {
  // What you last asked for, shown at once and kept until the server agrees (no snap-back).
  const [want, setWant] = useState<boolean | null>(null);
  const shown = want ?? on;
  if (want !== null && want === on) setWant(null);
  const latest = useRef<boolean | null>(null);
  const toggle = async () => {
    const next = !shown;
    feel.tap();
    setWant(next);
    latest.current = next;
    try { await onChange(next); } catch { if (latest.current === next) setWant(null); }
  };
  return (
    <Press onPress={toggle} scale={0.99} accessibilityRole="switch" accessibilityState={{ checked: shown }} accessibilityLabel={`Share my location with ${name}`} hitSlop={6} style={{ flexDirection: "row", alignItems: "center", gap: 8, marginHorizontal: 12, paddingHorizontal: 8, paddingVertical: 6, marginBottom: 2, borderRadius: 14 }}>
      <MapPin size={15} color={shown ? C.brand : C.faint} />
      <T numberOfLines={1} style={{ flex: 1, fontSize: 13, color: C.soft }}>{shown ? "Sharing my location with " : "My location is hidden from "}<T style={{ fontSize: 13, fontWeight: "600", color: C.ink }}>{name}</T></T>
      <View pointerEvents="none"><Switch value={shown} trackColor={{ true: C.brand, false: C.line }} thumbColor="#fff" /></View>
    </Press>
  );
}

const ARing = Animated.createAnimatedComponent(SvgCircle);

/** Hold for two seconds. Long enough not to happen by accident, short enough in a real emergency. */
function SosButton({ onFire }: { onFire: () => void }) {
  const ring = useSharedValue(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [holding, setHolding] = useState(false);
  const pulse = useSharedValue(0);
  useEffect(() => { pulse.set(withRepeat(withTiming(1, { duration: 1400, easing: Easing.out(Easing.quad) }), -1)); }, [pulse]);
  const R = 31, L = 2 * Math.PI * R;
  const ringProps = useAnimatedProps(() => ({ strokeDashoffset: L * (1 - ring.value) }));
  const halo = useAnimatedStyle(() => ({ opacity: 0.55 * (1 - pulse.value), transform: [{ scale: 1 + 0.4 * pulse.value }] }));
  const down = () => {
    setHolding(true);
    feel.firm();
    ring.set(withTiming(1, { duration: 2000, easing: Easing.linear }));
    timer.current = setTimeout(() => { setHolding(false); ring.set(0); feel.alarm(); onFire(); }, 2000);
  };
  const up = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setHolding(false);
    cancelAnimation(ring);
    ring.set(withTiming(0, { duration: 250 }));
  };
  return (
    <View>
      {holding ? (
        <Animated.View entering={FadeIn} exiting={FadeOut} style={{ position: "absolute", top: -44, right: 0, borderRadius: 999, backgroundColor: C.ink, paddingHorizontal: 12, paddingVertical: 6 }}>
          <T numberOfLines={1} style={{ color: "#fff", fontSize: 13, fontWeight: "500", width: 110 }}>Keep holding…</T>
        </Animated.View>
      ) : null}
      <Pressable accessibilityRole="button" accessibilityLabel="SOS. Press and hold for two seconds" onPressIn={down} onPressOut={up} style={{ width: 68, height: 68, alignItems: "center", justifyContent: "center" }}>
        <Animated.View style={[{ position: "absolute", width: 58, height: 58, borderRadius: 29, backgroundColor: C.sos }, halo]} />
        <View style={[{ width: 58, height: 58, borderRadius: 29, backgroundColor: C.sos, alignItems: "center", justifyContent: "center", transform: [{ scale: holding ? 1.08 : 1 }] }, shadow(10, 24, 0.4)]}>
          <T style={{ color: "#fff", fontSize: 15, fontWeight: "700", letterSpacing: 0.6 }}>SOS</T>
        </View>
        <Svg width={68} height={68} style={{ position: "absolute" }} pointerEvents="none">
          <ARing cx={34} cy={34} r={R} stroke={C.sos} strokeWidth={4} fill="none" strokeLinecap="round" strokeDasharray={L} animatedProps={ringProps} transform="rotate(-90 34 34)" />
        </Svg>
      </Pressable>
    </View>
  );
}

/** Keep this circle's screen time warm: on open, then every minute. */
function useScreenPrefetch(circleId: string) {
  useEffect(() => {
    prefetchScreen(circleId);
    const t = setInterval(() => prefetchScreen(circleId), 60_000);
    return () => clearInterval(t);
  }, [circleId]);
}

export function MapTab({ state, meId, myPos, share, onShare, onCheckin, onSos, onNudge, focus, onFocused, onSwitch, notice, onBuzz, onLove, top, onSharing }: {
  state: CircleState; meId: string; myPos: Pos | null; share: ShareStatus; onShare: () => void; onSharing: (on: boolean) => Promise<void>;
  onCheckin: () => void; onSos: () => void; onNudge: (m: Member) => void; focus: string | null; onFocused: () => void; onSwitch: () => void; notice?: ReactNode; onBuzz: (m: Member) => void; onLove: (m: Member) => void; top: number;
}) {
  useScreenPrefetch(state.circle.id);
  const cam = useRef<Camera>(null);
  const now = useNow(20_000);
  const { height } = useWindowDimensions();
  const [picked, setPicked] = useState<Member | null>(null);
  const [open, setOpen] = useState(false);
  const [tall, setTall] = useState(false);
  const fitted = useRef<string | null>(null);
  const SHORT = 260, TALL = Math.round(height * 0.6);
  const panel = useSharedValue(SHORT);
  useEffect(() => { panel.set(withSpring(tall ? TALL : SHORT, SPRING)); }, [tall, TALL, panel]);
  const panelSt = useAnimatedStyle(() => ({ height: panel.value }));
  const controlsSt = useAnimatedStyle(() => ({ bottom: panel.value + 12 }));

  const members = useMemo(() => state.members.map((m) => (m.id === meId && myPos && m.sharing ? { ...m, location: { ...(m.location ?? { speed: null, battery: null, charging: null }), lat: myPos.lat, lng: myPos.lng, accuracy: myPos.accuracy, updatedAt: new Date().toISOString() } } : m)), [state.members, meId, myPos]);
  const located = members.filter((m) => m.location);
  const sosBy = state.sos?.by ?? null;
  // People in the same spot fan out side by side instead of stacking.
  const fan = useMemo(() => {
    const groups = new Map<string, string[]>();
    for (const m of located) {
      const k = m.place?.id ?? `${m.location!.lat.toFixed(4)},${m.location!.lng.toFixed(4)}`;
      groups.set(k, [...(groups.get(k) ?? []), m.id]);
    }
    const out: Record<string, number> = {};
    for (const ids of groups.values()) ids.forEach((id, i) => (out[id] = (i - (ids.length - 1) / 2) * 50));
    return out;
  }, [located]);
  const fitAll = useCallback((animated = true) => {
    const pts = located.length ? located.map((m) => [m.location!.lng, m.location!.lat]) : state.places.map((p) => [p.lng, p.lat]);
    if (!cam.current || !pts.length) return;
    const pad = { paddingTop: top + 90, paddingBottom: SHORT + 90, paddingLeft: 60, paddingRight: 60 };
    const lngs = pts.map((p) => p[0]), lats = pts.map((p) => p[1]);
    const spread = metres({ lat: Math.min(...lats), lng: Math.min(...lngs) }, { lat: Math.max(...lats), lng: Math.max(...lngs) });
    // Everyone close together (the same home): a street-level view. Mapbox's bounds fit on a near-zero box zooms out to the whole continent.
    if (spread < 600) {
      cam.current.setCamera({ centerCoordinate: [(Math.min(...lngs) + Math.max(...lngs)) / 2, (Math.min(...lats) + Math.max(...lats)) / 2], zoomLevel: 15, padding: pad, animationDuration: animated ? 900 : 0 });
      return;
    }
    cam.current.setCamera({ bounds: { ne: [Math.max(...lngs), Math.max(...lats)], sw: [Math.min(...lngs), Math.min(...lats)] }, padding: pad, animationDuration: animated ? 900 : 0 });
  }, [located, state.places, top]);

  useEffect(() => {
    if (fitted.current === state.circle.id || !located.length) return;
    fitted.current = state.circle.id;
    setTimeout(() => fitAll(false), 300);
  }, [state.circle.id, located.length, fitAll]);

  const pick = useCallback((m: Member) => {
    setPicked(m); setOpen(true);
    if (m.location) cam.current?.setCamera({ centerCoordinate: [m.location.lng, m.location.lat], zoomLevel: 15.5, padding: { paddingTop: 0, paddingBottom: 300, paddingLeft: 0, paddingRight: 0 }, animationDuration: 800 });
  }, []);

  useEffect(() => {
    if (!focus) return;
    const m = members.find((x) => x.id === focus);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (m) pick(m);
    onFocused();
  }, [focus, members, pick, onFocused]);

  const placesGeo = useMemo(() => ({
    type: "FeatureCollection" as const,
    features: state.places.map((p) => ({ type: "Feature" as const, properties: { id: p.id }, geometry: { type: "Polygon" as const, coordinates: [ring(p.lat, p.lng, p.radius)] } })),
  }), [state.places]);

  const ordered = [...members].sort((a, b) => (a.id === sosBy ? -1 : b.id === sosBy ? 1 : a.id === meId ? -1 : b.id === meId ? 1 : 0));
  const live = members.find((m) => m.id === picked?.id) ?? picked;

  return (
    <View style={{ flex: 1 }}>
      <MapView style={{ flex: 1 }} styleURL={STYLE} logoPosition={{ bottom: SHORT + 74, left: 18 }} attributionPosition={{ bottom: SHORT + 72, left: 108 }} scaleBarEnabled={false} compassEnabled={false} rotateEnabled={false} pitchEnabled={false} onDidFinishLoadingMap={() => fitAll(false)}>
        <Camera ref={cam} defaultSettings={{ centerCoordinate: [77.5946, 12.9716], zoomLevel: 11 }} />
        <ShapeSource id="places" shape={placesGeo}>
          <FillLayer id="places-fill" style={{ fillColor: "#1d5a45", fillOpacity: 0.09 }} />
          <LineLayer id="places-line" style={{ lineColor: "#1d5a45", lineOpacity: 0.35, lineWidth: 1.5, lineDasharray: [2, 2] }} />
        </ShapeSource>
        {state.places.map((p) => (
          <MarkerView key={`l${p.id}`} coordinate={[p.lng, p.lat - p.radius / 110_540]} anchor={{ x: 0.5, y: 0.5 }} allowOverlap>
            <View style={[{ flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, backgroundColor: "rgba(255,255,255,.96)", paddingHorizontal: 10, paddingVertical: 4 }, shadow(2, 4, 0.1)]}>
              <T style={{ fontSize: 12, fontWeight: "600", color: C.brandInk }}>{PLACE_ICON[p.kind]} {p.name}</T>
            </View>
          </MarkerView>
        ))}
        {[...located].sort((a, b) => (a.id === sosBy ? 1 : b.id === sosBy ? -1 : a.id === meId ? 1 : b.id === meId ? -1 : 0)).map((m) => (
          <MarkerView key={m.id} coordinate={[m.location!.lng, m.location!.lat]} anchor={{ x: 0.5 - (fan[m.id] ?? 0) / 60, y: 1 }} allowOverlap isSelected={m.id === sosBy}>
            <Pressable onPress={() => pick(m)} accessibilityLabel={m.name}>
              <Pin m={m} me={m.id === meId} sos={m.id === sosBy} now={now} />
            </Pressable>
          </MarkerView>
        ))}
      </MapView>

      {/* Map controls */}
      <Animated.View pointerEvents="box-none" style={[{ position: "absolute", left: 16, right: 16, flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", zIndex: 10 }, controlsSt]}>
        <Press onPress={onCheckin} style={[{ minHeight: 50, borderRadius: 999, backgroundColor: "#fff", paddingHorizontal: 20, flexDirection: "row", alignItems: "center", gap: 8 }, shadow(8, 24, 0.25)]}>
          <HandHeart size={19} color={C.brand} />
          <T style={{ fontSize: 15, fontWeight: "600", color: C.brandInk }}>Check in</T>
        </Press>
        <View style={{ alignItems: "center", gap: 12 }}>
          <Press accessibilityLabel="Show everyone" onPress={() => fitAll()} style={[{ width: 48, height: 48, borderRadius: 24, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" }, shadow(8, 24, 0.25)]}><Crosshair size={21} color={C.ink} /></Press>
          <SosButton onFire={onSos} />
        </View>
      </Animated.View>

      {/* People panel */}
      <Animated.View accessibilityLabel="People" style={[{ position: "absolute", left: 0, right: 0, bottom: 0, zIndex: 20, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: C.bg }, shadow(-10, 40, 0.2), panelSt]}>
        <Pressable onPress={() => setTall(!tall)} accessibilityLabel={tall ? "Show less" : "Show more"} style={{ alignItems: "center", paddingTop: 10, paddingBottom: 2 }}>
          <View style={{ width: 40, height: 6, borderRadius: 3, backgroundColor: C.line }} />
        </Pressable>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingTop: 8, paddingBottom: 4 }}>
          <Press onPress={onSwitch} style={{ flexShrink: 1 }}><T numberOfLines={1} style={{ fontSize: 18, fontWeight: "600", letterSpacing: -0.3 }}>{state.circle.emoji} {state.circle.name}</T></Press>
          <Press onPress={() => setTall(!tall)} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <T style={{ fontSize: 13, fontWeight: "500", color: C.soft }}>{members.length} {members.length === 1 ? "person" : "people"}</T>
            <View style={{ transform: [{ rotate: tall ? "180deg" : "0deg" }] }}><ChevronUp size={17} color={C.soft} /></View>
          </Press>
        </View>
        {/* Location for this circle only: one switch, always in reach. */}
        <LocRow on={state.sharing} name={state.circle.name} onChange={onSharing} />
        <ScrollView contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 12 }}>
          {notice}
          {share !== "live" && state.sharing ? (
            <Press onPress={onShare} scale={0.98} style={{ marginHorizontal: 8, marginBottom: 8, marginTop: 4, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 18, backgroundColor: C.brand, padding: 14 }}>
              <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,255,255,.15)", alignItems: "center", justifyContent: "center" }}><LocateFixed size={20} color="#fff" /></View>
              <View style={{ flex: 1 }}>
                <T style={{ color: "#fff", fontSize: 15, fontWeight: "600" }}>{share === "denied" ? "Location is off for FamCircle" : share === "asking" ? "Finding you…" : "Share your location"}</T>
                <T style={{ color: "rgba(255,255,255,.75)", fontSize: 13 }}>{share === "denied" ? "Tap to open Settings and allow it" : `So ${state.circle.name} can see you're safe`}</T>
              </View>
            </Press>
          ) : null}
          {ordered.map((m) => <MemberRow key={m.id} m={m} meId={meId} onPick={pick} now={now} sos={m.id === sosBy} onBuzz={onBuzz} onLove={onLove} />)}
          {members.length === 1 ? <InviteCard state={state} /> : null}
        </ScrollView>
      </Animated.View>

      <MemberSheet circleId={state.circle.id} circleName={state.circle.name} speedLimit={state.circle.speedAlert} m={live} meId={meId} open={open} onClose={() => setOpen(false)} myPos={myPos} onNudge={onNudge} onCheckin={() => { setOpen(false); setTimeout(onCheckin, 300); }} now={now} onBuzz={onBuzz} onLove={onLove} />
    </View>
  );
}

