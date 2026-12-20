import { requireNativeView } from "expo";
import { Platform, type ViewProps } from "react-native";
import type { ComponentType } from "react";
import { requireOptionalNativeModule } from "expo";

export type NativeDay = {
  day: string;
  total: number;
  cats?: { k: string; m: number }[];
  apps?: { n: string; c: string; m: number; p?: string }[];
  pickups?: number;
  longest?: number;
  late?: number;
};

type Native = {
  /** Android: "on" | "off". iPhone: "on" | "off" | "needsApps" | "denied". */
  status(): Promise<string>;
  readDays(count?: number): Promise<NativeDay[]>;
  // Android
  openSettings?(): Promise<boolean>;
  appIcons?(pkgs: string[]): Promise<Record<string, string>>;
  // iPhone
  requestAuth?(): Promise<string>;
  pickApps?(): Promise<boolean>;
  ensure?(): Promise<boolean>;
  stop?(): Promise<void>;
  /** iPhone builds that can draw the owner's exact ring (1.1.2 build 3+). */
  ring?: boolean;
};

/** Null in builds made before screen time (1.0.x), so older apps simply don't offer it. */
const NativeModule = requireOptionalNativeModule<Native>("FcScreenTime");
export default NativeModule;


/**
 * iPhone only: Apple's exact screen-time report for this phone's owner,
 * drawn by the ScreenTimeReport extension. Null where it isn't available.
 */
type ReportProps = ViewProps & { weekBack?: number; mode?: "week" | "ring" };
export const ReportView: ComponentType<ReportProps> | null = (() => {
  if (Platform.OS !== "ios" || !NativeModule) return null;
  try {
    return requireNativeView<ReportProps>("FcScreenTime");
  } catch {
    return null;
  }
})();

/** Same view, drawing today's exact ring: only in builds that know how (else null). */
export const RingReport: ComponentType<ReportProps> | null = ReportView && NativeModule?.ring === true ? ReportView : null;
