import * as Updates from "expo-updates";
import { useEffect } from "react";
import { AppState } from "react-native";

/**
 * Keeps the installed app current without a store release, like the
 * website's self-updater: on opening and on coming back to it, fetch any new
 * version and switch to it straight away. At most once a minute.
 */
export function useSelfUpdate() {
  useEffect(() => {
    if (!Updates.isEnabled || __DEV__) return;
    let last = 0;
    const check = async () => {
      if (Date.now() - last < 60_000) return;
      last = Date.now();
      try {
        const r = await Updates.checkForUpdateAsync();
        if (!r.isAvailable) return;
        const f = await Updates.fetchUpdateAsync();
        if (f.isNew) await Updates.reloadAsync();
      } catch {
        // Offline or the update service is down: carry on with what's installed.
      }
    };
    check();
    const sub = AppState.addEventListener("change", (s) => { if (s === "active") check(); });
    return () => sub.remove();
  }, []);
}
