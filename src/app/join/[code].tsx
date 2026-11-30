import { Redirect, useLocalSearchParams } from "expo-router";
import { pref } from "../../lib/prefs";

/** www.famcircle.in/join/ABC234 opened on a phone with FamCircle: remember the code, then start. */
export default function Join() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const clean = String(code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  if (clean.length === 6) pref.set("fc_join", clean);
  return <Redirect href={clean.length === 6 ? `/?join=${clean}` : "/"} />;
}
