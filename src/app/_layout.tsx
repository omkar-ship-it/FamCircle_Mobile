import "../lib/location"; // defines the background location task at start-up
import "../lib/push"; // how alerts show while the app is open
import "../lib/mapbox"; // the map token, before any map draws
import { Figtree_400Regular } from "@expo-google-fonts/figtree/400Regular";
import { Figtree_500Medium } from "@expo-google-fonts/figtree/500Medium";
import { Figtree_600SemiBold } from "@expo-google-fonts/figtree/600SemiBold";
import { Figtree_700Bold } from "@expo-google-fonts/figtree/700Bold";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useState } from "react";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Toasts } from "../components/ui";
import { C } from "../lib/theme";
import { useSelfUpdate } from "../lib/updates";

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function Layout() {
  useSelfUpdate();
  // Figtree, as on the website. The splash stays up until it's ready (or 3 s, then the system font).
  const [loaded, failed] = useFonts({ Figtree_400Regular, Figtree_500Medium, Figtree_600SemiBold, Figtree_700Bold });
  const [late, setLate] = useState(false);
  useEffect(() => { const t = setTimeout(() => setLate(true), 3000); return () => clearTimeout(t); }, []);
  if (!loaded && !failed && !late) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: C.bg }}>
      <SafeAreaProvider>
        <Toasts>
          <StatusBar style="dark" />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg }, animation: "fade" }} />
        </Toasts>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
