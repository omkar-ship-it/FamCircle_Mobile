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
};

/** Null in builds made before screen time (1.0.x), so older apps simply don't offer it. */
export default requireOptionalNativeModule<Native>("FcScreenTime");
