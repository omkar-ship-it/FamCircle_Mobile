import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * Small things the phone remembers: the circle you were looking at, which
 * surprises you've opened, which notices you've dismissed. Loaded once at
 * start so screens can read them synchronously.
 */
const mem = new Map<string, string>();
const KEYS = ["fc_circle", "fc_join", "fc_want_code", "fc_revealed", "fc_alerts_seen", "fc_bg_seen", "fc_ritual_tour", "fc_screen_apps", "fc_sound", "fc_board"];

export async function loadPrefs() {
  const rows = await AsyncStorage.multiGet(KEYS).catch(() => [] as readonly [string, string | null][]);
  for (const [k, v] of rows) if (v != null) mem.set(k, v);
}
export const pref = {
  get: (k: string) => mem.get(k) ?? null,
  set: (k: string, v: string | null) => {
    if (v === null) { mem.delete(k); AsyncStorage.removeItem(k).catch(() => {}); }
    else { mem.set(k, v); AsyncStorage.setItem(k, v).catch(() => {}); }
  },
};
