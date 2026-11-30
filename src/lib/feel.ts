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
  /** SOS fired. */
  alarm: () => {
    if (Platform.OS === "android") Vibration.vibrate([0, 80, 60, 200]);
    else Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
  },
};
