import { useLocalSearchParams } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { CircleSetup, Profile, Welcome } from "../components/Auth";
import { Main } from "../components/Main";
import { Spinner, T } from "../components/ui";
import { ApiError, api, clearCache, getToken, setToken, type CircleSummary, type Me } from "../lib/api";
import { stopBackground } from "../lib/location";
import { loadPrefs, pref } from "../lib/prefs";
import { disablePush } from "../lib/push";
import { C } from "../lib/theme";

type MeData = { me: Me | null; circles?: CircleSummary[] };

export default function Root() {
  const params = useLocalSearchParams<{ join?: string }>();
  const [ready, setReady] = useState(false);
  const [data, setData] = useState<MeData | null>(null);
  const [adding, setAdding] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const [joining, setJoining] = useState<{ name: string; emoji: string } | null>(null);

  // Couldn't reach the server at start-up (a weak or stalled connection): still signed in, just waiting.
  const [unreachable, setUnreachable] = useState(0);
  // Asked for twice at once (the app coming back also sends screen time, then reloads): one request.
  const loading = useRef<Promise<MeData> | null>(null);
  const load = useCallback(async () => {
    if (!(await getToken())) { setData({ me: null }); return; }
    try {
      loading.current ??= api<MeData>("/api/me").finally(() => { loading.current = null; });
      setData(await loading.current);
      setUnreachable(0);
    } catch (e) {
      // A session that ended elsewhere: start again at sign-in.
      if (e instanceof ApiError && e.status === 401) { await setToken(null); setData({ me: null }); return; }
      // Anything else is the network, not your account: never send you back to sign-in for it.
      setUnreachable((n) => n + 1);
    }
  }, []);
  // Waiting at start-up: try again every few seconds, by itself.
  useEffect(() => {
    if (!unreachable || data) return;
    const t = setTimeout(load, 4000);
    return () => clearTimeout(t);
  }, [unreachable, data, load]);

  useEffect(() => { loadPrefs().then(() => setReady(true)); }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (ready) load(); }, [ready, load]);
  useEffect(() => { if (data || unreachable) SplashScreen.hideAsync().catch(() => {}); }, [data, unreachable]);

  // An invite link: show which circle is waiting, and join it after sign-in.
  useEffect(() => {
    if (!ready) return;
    const c = params.join ?? pref.get("fc_join");
    if (!c) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCode(c);
    api<{ circle: { name: string; emoji: string } }>(`/api/circles/join?code=${c}`).then((r) => setJoining(r.circle)).catch(() => { pref.set("fc_join", null); setCode(null); });
  }, [ready, params.join]);

  const forget = useCallback(async () => {
    await setToken(null);
    clearCache();
    pref.set("fc_circle", null);
    setData({ me: null });
  }, []);
  const signOut = useCallback(async () => {
    await disablePush();
    await stopBackground();
    await api("/api/auth/logout", { body: {} }).catch(() => {});
    await forget();
  }, [forget]);
  /** Deletes the account on the server first; only then does this phone forget it. */
  const deleteAccount = useCallback(async () => {
    await api("/api/me", { method: "DELETE", body: { confirm: "DELETE" } });
    await stopBackground().catch(() => {});
    await forget();
  }, [forget]);

  // An invite for a circle you're already in has done its job: forget it, so it can't
  // come back as "not valid" later (say, after that circle is deleted).
  const inAlready = Boolean(joining && data?.circles?.some((c) => c.name === joining.name));
  useEffect(() => {
    if (!inAlready) return;
    pref.set("fc_join", null);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCode(null);
    setJoining(null);
  }, [inAlready]);

  if (!data) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: C.bg, gap: 14, paddingHorizontal: 32 }}>
        <Spinner size="large" />
        {unreachable ? <T style={{ textAlign: "center", fontSize: 15, color: C.faint }}>Connecting to FamCircle… Your connection is slow right now; this will carry on by itself.</T> : null}
      </View>
    );
  }
  if (!data.me) return <Welcome joining={joining} onDone={load} />;
  if (!data.me.name) return <Profile me={data.me} onDone={load} />;
  const alreadyIn = joining && data.circles?.some((c) => c.name === joining.name);
  if (!data.circles?.length || adding || (code && joining && !alreadyIn)) {
    return (
      <CircleSetup
        me={data.me}
        presetCode={code}
        startWithCode={pref.get("fc_want_code") === "1"}
        onBack={data.circles?.length ? () => { setAdding(false); setCode(null); pref.set("fc_join", null); } : undefined}
        onDone={(id) => { pref.set("fc_circle", id); pref.set("fc_join", null); pref.set("fc_want_code", null); setCode(null); setAdding(false); load(); }}
      />
    );
  }
  return <Main me={data.me} circles={data.circles} reload={load} onAddCircle={() => setAdding(true)} onSignOut={signOut} onDeleteAccount={deleteAccount} />;
}
