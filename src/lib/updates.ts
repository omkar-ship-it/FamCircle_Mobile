import * as Updates from "expo-updates";
import { useEffect } from "react";
import { AppState } from "react-native";

/** Away at least this long, and a restart into the new version won't interrupt anything. */
const AWAY = 15 * 60_000;

/**
 * Keeps the installed app current without a store release. New versions
 * download quietly in the background, but the app only switches to one when
 * that can't interrupt anyone: right as it opens, or on coming back after
 * being away a while. (Before, it restarted on any return, even mid-game.)
 * Anything downloaded is also used automatically on the next fresh start.
 */
export function useSelfUpdate() {
  useEffect(() => {
    if (!Updates.isEnabled || __DEV__) return;
    const opened = Date.now();
    let last = 0, ready = false, awaySince = 0;
    const check = async (canSwitch: () => boolean) => {
      if (!ready) {
        if (Date.now() - last < 5 * 60_000) return;
        last = Date.now();
        try {
          const r = await Updates.checkForUpdateAsync();
          if (!r.isAvailable) return;
          ready = (await Updates.fetchUpdateAsync()).isNew;
        } catch {
          return; // Offline or the update service is down: carry on with what's installed.
        }
      }
      if (ready && canSwitch()) await Updates.reloadAsync().catch(() => {});
    };
    // Just opened: switch only if the new version arrives within a few seconds, before anyone's doing anything.
    check(() => Date.now() - opened < 4000);
    const sub = AppState.addEventListener("change", (s) => {
      if (s !== "active") { if (!awaySince) awaySince = Date.now(); return; }
      const away = awaySince ? Date.now() - awaySince : 0;
      awaySince = 0;
      const back = Date.now();
      check(() => away >= AWAY && Date.now() - back < 4000);
    });
    return () => sub.remove();
  }, []);
}
