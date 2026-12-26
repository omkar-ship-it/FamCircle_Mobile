import { Image } from "expo-image";
import { X } from "lucide-react-native";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputInstance, type TextInputProps, type TextStyle, type ViewStyle } from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, { FadeInUp, FadeOutUp, runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { abs } from "../lib/api";
import { feel } from "../lib/feel";
import { useKeyboard } from "../lib/keyboard";
import { C, MAX_SCALE, face, shadow } from "../lib/theme";

export const SPRING = { damping: 36, stiffness: 420, mass: 1 };

/* ------------------------------------------------------------------ text */

/** Inside another T: inherit size, weight and rhythm from the parent line. */
const InText = createContext(false);

/** Text with the app's defaults. */
export function T({ style, children, ...p }: React.ComponentProps<typeof Text>) {
  const nested = useContext(InText);
  const flat = StyleSheet.flatten(style) as TextStyle | undefined;
  if (nested) {
    // A span (an @name, a bold word): only what it changes; a weight swaps the face.
    return <Text {...p} style={[style, flat?.fontWeight ? face(flat.fontWeight) : null]}>{children}</Text>;
  }
  // One rhythm for every line: roomy for reading sizes, tight for headings.
  const size = flat?.fontSize ?? 16;
  const lh = flat?.lineHeight ?? Math.round(size * (size >= 22 ? 1.18 : 1.36));
  return (
    <Text {...p} allowFontScaling maxFontSizeMultiplier={MAX_SCALE} style={[{ color: C.ink, fontSize: 16 }, style, { lineHeight: lh }, face(flat?.fontWeight)]}>
      <InText.Provider value>{children}</InText.Provider>
    </Text>
  );
}

/** Every text box, in the app's typeface. */
export function Input({ style, ...p }: TextInputProps & { ref?: React.Ref<TextInputInstance> }) {
  const flat = StyleSheet.flatten(style) as TextStyle | undefined;
  return <TextInput placeholderTextColor={C.faint} maxFontSizeMultiplier={MAX_SCALE} {...p} style={[style, face(flat?.fontWeight)]} />;
}

/* ------------------------------------------------------------------ pressable with a little give */

export function Press({ style, children, scale = 0.97, haptic, ...p }: React.ComponentProps<typeof Pressable> & { style?: StyleProp<ViewStyle>; scale?: number; haptic?: boolean }) {
  return (
    <Pressable {...p} style={({ pressed }) => [style, pressed && !p.disabled ? { transform: [{ scale }], opacity: 0.92 } : null, p.disabled ? { opacity: 0.5 } : null]}>
      {children}
    </Pressable>
  );
}

/* ------------------------------------------------------------------ avatar */

export function initials(name: string | null) {
  // Letters only: half an emoji makes a "?" box ("Elephant 🐘" is "E").
  const words = (name ?? "?").trim().split(/\s+/);
  return words.map((w) => Array.from(w).find((ch) => /[\p{L}\p{N}]/u.test(ch))).filter(Boolean).slice(0, 2).join("").toUpperCase() || Array.from(name ?? "?")[0];
}

export function Avatar({ p, size = 44, ring = 0, ringColor = "#fff" }: { p: { name: string | null; photoUrl: string | null; hue: number }; size?: number; ring?: number; ringColor?: string }) {
  const [broken, setBroken] = useState(false);
  const url = abs(p.photoUrl);
  return (
    <View style={{ width: size + ring * 2, height: size + ring * 2, borderRadius: size, padding: ring, backgroundColor: ring ? ringColor : "transparent" }}>
      <View style={{ width: size, height: size, borderRadius: size / 2, overflow: "hidden", backgroundColor: `hsl(${p.hue}, 42%, 46%)`, alignItems: "center", justifyContent: "center" }}>
        {url && !broken ? (
          <Image source={{ uri: url }} style={{ width: size, height: size }} contentFit="cover" transition={150} onError={() => setBroken(true)} />
        ) : (
          <Text allowFontScaling={false} style={[{ color: "#fff", fontSize: size * 0.38 }, face("600")]}>{initials(p.name)}</Text>
        )}
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ buttons, fields, chips */

export function Button({ title, onPress, kind = "primary", disabled, busy, icon, style, textStyle, color }: { title?: ReactNode; onPress?: () => void; kind?: "primary" | "soft" | "ghost" | "danger" | "plain"; disabled?: boolean; busy?: boolean; icon?: ReactNode; style?: StyleProp<ViewStyle>; textStyle?: StyleProp<TextStyle>; color?: string }) {
  const bg = color ?? { primary: C.brand, soft: C.brandSoft, ghost: C.sunk, danger: C.sos, plain: "transparent" }[kind];
  const fg = kind === "primary" || kind === "danger" || color ? "#fff" : kind === "soft" ? C.brandInk : C.ink;
  return (
    <Press onPress={onPress ? () => { feel.tap(); onPress(); } : undefined} disabled={disabled || busy} accessibilityRole="button" style={[{ minHeight: 52, borderRadius: 999, paddingHorizontal: 22, backgroundColor: bg, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }, style]}>
      {busy ? <ActivityIndicator color={fg} /> : <>{icon}{typeof title === "string" ? <T style={[{ color: fg, fontSize: 16, fontWeight: "600" }, textStyle]}>{title}</T> : title}</>}
    </Press>
  );
}

export function Field({ style, ...p }: TextInputProps) {
  const [focus, setFocus] = useState(false);
  return (
    <Input
      {...p}
      onFocus={(e) => { setFocus(true); p.onFocus?.(e); }}
      onBlur={(e) => { setFocus(false); p.onBlur?.(e); }}
      style={[{ minHeight: 52, borderRadius: 16, backgroundColor: C.card, borderWidth: 1.5, borderColor: focus ? C.brand : C.line, paddingHorizontal: 16, fontSize: 17, color: C.ink }, style]}
    />
  );
}

export function Chip({ label, on, onPress, icon, style }: { label: ReactNode; on?: boolean; onPress?: () => void; icon?: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <Press onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} style={[{ minHeight: 38, borderRadius: 999, paddingHorizontal: 14, backgroundColor: on ? C.brand : C.card, flexDirection: "row", alignItems: "center", gap: 6 }, style]}>
      {icon}
      {typeof label === "string" ? <T style={{ fontSize: 14, fontWeight: "500", color: on ? "#fff" : C.ink }}>{label}</T> : label}
    </Press>
  );
}

export function Spinner({ size = "small", light }: { size?: "small" | "large"; light?: boolean }) {
  return <ActivityIndicator size={size} color={light ? "#fff" : C.brand} />;
}

export function Label({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <T style={[{ fontSize: 13, fontWeight: "600", letterSpacing: 1, textTransform: "uppercase", color: C.faint, marginBottom: 8, paddingHorizontal: 4 }, style]}>{children}</T>;
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ backgroundColor: C.card, borderRadius: 22, overflow: "hidden" }, style]}>{children}</View>;
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  const x = useSharedValue(on ? 23 : 3);
  useEffect(() => { x.set(withSpring(on ? 23 : 3, SPRING)); }, [on, x]);
  const knob = useAnimatedStyle(() => ({ left: x.value }));
  return (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel={label} onPress={() => onChange(!on)} style={{ width: 50, height: 30, borderRadius: 15, backgroundColor: on ? C.brand : C.line }}>
      <Animated.View style={[{ position: "absolute", top: 3, width: 24, height: 24, borderRadius: 12, backgroundColor: "#fff" }, shadow(2, 4, 0.2), knob]} />
    </Pressable>
  );
}

export const PLACE_ICON: Record<string, string> = { home: "🏠", school: "🎒", work: "💼", gym: "🏋️", other: "📍" };

/* ------------------------------------------------------------------ the bottom sheet */

/**
 * A bottom sheet: slides up, drags down to close, sits above the keyboard.
 * It stays mounted through its closing slide, so closing feels as good as opening.
 */
/** `full`: covers the whole screen (games), content stretched to fill it. */
export function Sheet({ open, onClose, title, children, scroll = true, footer, tall, full = false, scrollLocked = false, action }: { open: boolean; onClose: () => void; title?: string; children: ReactNode; scroll?: boolean; footer?: ReactNode; tall?: boolean; full?: boolean; scrollLocked?: boolean; action?: ReactNode }) {
  const [shown, setShown] = useState(open);
  const insets = useSafeAreaInsets();
  const kb = useKeyboard();
  const y = useSharedValue(1000);
  const fade = useSharedValue(0);
  const closing = useRef(false);

  useEffect(() => {
    if (open) {
      closing.current = false;
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setShown(true);
      y.set(1000);
      y.set(withSpring(0, SPRING));
      fade.set(withTiming(1, { duration: 220 }));
    } else if (shown) {
      y.set(withTiming(1000, { duration: 240 }, (done) => { if (done) runOnJS(setShown)(false); }));
      fade.set(withTiming(0, { duration: 220 }));
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const close = useCallback(() => { if (!closing.current) { closing.current = true; onClose(); } }, [onClose]);
  const pan = Gesture.Pan()
    .activeOffsetY(12)
    .failOffsetX([-20, 20])
    .onUpdate((e) => { y.set(Math.max(0, e.translationY)); })
    // eslint-disable-next-line react-hooks/refs
    .onEnd((e) => {
      if (e.translationY > 110 || e.velocityY > 900) runOnJS(close)();
      else y.set(withSpring(0, SPRING));
    });
  const panel = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  const scrim = useAnimatedStyle(() => ({ opacity: fade.value }));

  if (!shown) return null;
  return (
    <Modal visible transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <View style={{ flex: 1, justifyContent: "flex-end" }}>
          <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(22,32,27,.4)" }, scrim]}>
            <Pressable accessibilityLabel="Close" style={{ flex: 1 }} onPress={close} />
          </Animated.View>
          <Animated.View accessibilityViewIsModal style={[{ backgroundColor: C.bg, borderTopLeftRadius: full ? 0 : 28, borderTopRightRadius: full ? 0 : 28, ...(full ? { height: "100%", paddingTop: insets.top } : { maxHeight: tall ? "96%" : "92%" }), paddingBottom: kb > 0 ? kb + 8 : Math.max(insets.bottom, 12) }, shadow(-10, 40, 0.25), panel]}>
            <GestureDetector gesture={pan}>
              <View>
                <View style={{ alignSelf: "center", width: 40, height: 6, borderRadius: 3, backgroundColor: C.line, marginTop: 10 }} />
                {title ? (
                  <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingTop: 12, paddingBottom: 4 }}>
                    <T style={{ fontSize: 19, fontWeight: "600", letterSpacing: -0.2 }}>{title}</T>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>{action}<Press accessibilityLabel="Close" onPress={close} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: C.sunk, alignItems: "center", justifyContent: "center" }}><X size={18} color={C.ink} /></Press></View>
                  </View>
                ) : <View style={{ height: 8 }} />}
              </View>
            </GestureDetector>
            {scroll ? (
              <ScrollView keyboardShouldPersistTaps="handled" scrollEnabled={!scrollLocked} style={{ flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 16, ...(full ? { flexGrow: 1 } : null) }}>{children}</ScrollView>
            ) : (
              <View style={{ paddingHorizontal: 20, paddingTop: 8, flexShrink: 1 }}>{children}</View>
            )}
            {footer}
          </Animated.View>
        </View>
        <ToastHost />
      </GestureHandlerRootView>
    </Modal>
  );
}

/* ------------------------------------------------------------------ toasts */

type Toast = { id: number; text: string } | null;
const ToastCtx = createContext<(msg: string) => void>(() => {});
const ToastState = createContext<Toast>(null);
export const useToast = () => useContext(ToastCtx);

export function Toasts({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<Toast>(null);
  const say = useCallback((text: string) => setMsg({ id: Date.now(), text }), []);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 2600);
    return () => clearTimeout(t);
  }, [msg]);
  return (
    <ToastCtx.Provider value={say}>
      <ToastState.Provider value={msg}>
        {children}
        <ToastHost />
      </ToastState.Provider>
    </ToastCtx.Provider>
  );
}

/** Drawn in the app and inside any open sheet, so a toast is never hidden behind one. */
function ToastHost() {
  const msg = useContext(ToastState);
  const insets = useSafeAreaInsets();
  if (!msg) return null;
  return (
    <View pointerEvents="none" style={{ position: "absolute", top: Math.max(insets.top, 14) + 4, left: 16, right: 16, alignItems: "center", zIndex: 100 }}>
      <Animated.View key={msg.id} entering={FadeInUp.springify().damping(18)} exiting={FadeOutUp} accessibilityLiveRegion="polite" style={[{ backgroundColor: C.ink, borderRadius: 999, paddingHorizontal: 20, paddingVertical: 12 }, shadow(8, 24, 0.25)]}>
        <T style={{ color: "#fff", fontSize: 15, fontWeight: "500", textAlign: "center" }}>{msg.text}</T>
      </Animated.View>
    </View>
  );
}
