import * as Haptics from "expo-haptics";
import { Platform, Vibration } from "react-native";

/**
 * What things feel like in the hand. iPhones get the Taptic Engine; Android
 * gets real vibration patterns (a heartbeat really beats).
 */
export const feel = {
  tap: () => Haptics.selectionAsync().catch(() => {}),
  light: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}),
  firm: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}),
  done: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}),
  warn: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}),
  /** Two soft beats, a pause, two more. */
  heartbeat: (twice = false) => {
    if (Platform.OS === "android") { Vibration.vibrate(twice ? [0, 90, 110, 160, 650, 90, 110, 160] : [0, 90, 110, 160]); return; }
    const beat = (at: number) => {
      setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}), at);
      setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {}), at + 200);
    };
    beat(0);
    if (twice) beat(1010);
  },
  /**
   * A gesture landing: Android plays its own pattern; iPhones get taps shaped like it
   * (a slow squeeze, a punch's thud, a sparkle of light taps).
   */
  gesture: (motion: "beat" | "squeeze" | "punch" | "rain" | "rise" | "jab" | "wiggle" | "clap" | "burst", pattern: number[]) => {
    if (Platform.OS === "android") { Vibration.vibrate([0, ...pattern]); return; }
    const at = (ms: number, s: Haptics.ImpactFeedbackStyle) => setTimeout(() => Haptics.impactAsync(s).catch(() => {}), ms);
    const H = Haptics.ImpactFeedbackStyle;
    if (motion === "beat") { feel.heartbeat(true); return; }
    if (motion === "squeeze") { [0, 120, 240, 360].forEach((ms, i) => at(ms, i < 2 ? H.Soft : H.Medium)); at(900, H.Soft); return; }
    if (motion === "jab") { at(0, H.Rigid); at(1200, H.Rigid); return; }
    if (motion === "wiggle") { for (let k = 0; k < 9; k++) at(k * 55, k % 2 ? H.Light : H.Soft); return; }
    if (motion === "clap") { at(0, H.Rigid); at(40, H.Heavy); return; }
    if (motion === "burst") { at(0, H.Medium); [90, 160, 230, 300].forEach((ms) => at(ms, H.Light)); return; }
    if (motion === "punch") { at(0, H.Rigid); at(90, H.Heavy); setTimeout(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {}), 200); return; }
    [0, 140, 280, 420, 700].forEach((ms) => at(ms, H.Light));
  },
  /** SOS fired. */
  alarm: () => {
    if (Platform.OS === "android") Vibration.vibrate([0, 80, 60, 200]);
    else Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
  },
};
