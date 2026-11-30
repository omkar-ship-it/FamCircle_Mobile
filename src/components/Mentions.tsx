import * as Linking from "expo-linking";
import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { View, type StyleProp, type TextStyle } from "react-native";
import Animated, { FadeInDown, FadeOut } from "react-native-reanimated";
import type { Member } from "../lib/api";
import { C, shadow } from "../lib/theme";
import { Avatar, Press, T } from "./ui";

const first = (n: string) => n.split(" ")[0];

/**
 * @-mentions for any text box. Type "@" and the circle appears; pick someone
 * and "@Ravi" goes in. On send, `ids(text)` gives everyone still tagged, so
 * deleting a name un-tags them.
 */
export function useMentions(members: Member[], meId: string) {
  const [query, setQuery] = useState<string | null>(null);
  const caret = useRef(0);
  const picked = useRef(new Map<string, string>());
  const others = useMemo(() => members.filter((m) => m.id !== meId), [members, meId]);
  const matches = query === null ? [] : others.filter((m) => m.name.toLowerCase().includes(query.toLowerCase()) || (m.nickname ?? "").toLowerCase().includes(query.toLowerCase())).slice(0, 5);

  /** Call with the new text (and caret, when known). */
  const track = useCallback((text: string, at?: number) => {
    if (at != null) caret.current = at;
    else caret.current = text.length;
    const upto = text.slice(0, caret.current);
    const m = /(?:^|\s)@([\p{L}\p{N}]*)$/u.exec(upto);
    setQuery(m ? m[1] : null);
  }, []);
  const onSelection = useCallback((text: string, at: number) => track(text, at), [track]);

  /** Swap the half-typed "@ra" for "@Ravi ". Returns the new text. */
  const pick = useCallback((text: string, m: Member) => {
    const at = Math.min(caret.current, text.length);
    const before = text.slice(0, at).replace(/@([\p{L}\p{N}]*)$/u, `@${first(m.name)} `);
    picked.current.set(first(m.name), m.id);
    setQuery(null);
    caret.current = before.length;
    return before + text.slice(at);
  }, []);

  const ids = useCallback((text: string) => {
    const out = new Set<string>();
    for (const [name, id] of picked.current) if (new RegExp(`@${name}(?![\\p{L}\\p{N}])`, "u").test(text)) out.add(id);
    for (const m of others) if (new RegExp(`@${first(m.name)}(?![\\p{L}\\p{N}])`, "iu").test(text)) out.add(m.id);
    return [...out];
  }, [others]);

  const reset = useCallback(() => { picked.current.clear(); setQuery(null); }, []);
  return { matches, open: query !== null && matches.length > 0, track, onSelection, pick, ids, reset, close: () => setQuery(null) };
}

/** The list that floats above the text box. */
export function MentionList({ open, matches, onPick }: { open: boolean; matches: Member[]; onPick: (m: Member) => void }) {
  if (!open) return null;
  return (
    <Animated.View entering={FadeInDown.springify().damping(20)} exiting={FadeOut} style={[{ position: "absolute", bottom: "100%", left: 8, right: 8, marginBottom: 8, backgroundColor: "#fff", borderRadius: 20, paddingVertical: 6, zIndex: 30, borderWidth: 1, borderColor: C.line }, shadow(16, 40, 0.25)]}>
      <T style={{ paddingHorizontal: 16, paddingTop: 6, paddingBottom: 4, fontSize: 12, fontWeight: "600", letterSpacing: 1, textTransform: "uppercase", color: C.faint }}>Tag someone</T>
      {matches.map((m) => (
        <Press key={m.id} onPress={() => onPick(m)} accessibilityRole="button" style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 8 }}>
          <Avatar p={m} size={32} />
          <T numberOfLines={1} style={{ flex: 1, fontSize: 15.5, fontWeight: "500" }}>{m.name}</T>
          {m.nickname ? <T style={{ fontSize: 13, color: C.faint }}>{m.nickname}</T> : null}
        </Press>
      ))}
    </Animated.View>
  );
}

const LINK = /(https?:\/\/[^\s]+|www\.[^\s]+\.[^\s]+)/gi;

/** Web addresses in text become tappable. */
function linked(text: string, key: string): ReactNode[] {
  return text.split(LINK).map((s, i) =>
    i % 2 ? (
      <T key={`${key}-${i}`} onPress={() => Linking.openURL(s.startsWith("http") ? s : `https://${s}`)} style={{ color: C.link, fontWeight: "500", textDecorationLine: "underline" }}>
        {s.replace(/^https?:\/\//, "").replace(/\/$/, "")}
      </T>
    ) : (
      s
    )
  );
}

/** Text with @names in the circle drawn as tags, and links you can tap. */
export function Rich({ text, members, style, numberOfLines }: { text: string; members: { name: string }[]; style?: StyleProp<TextStyle>; numberOfLines?: number }) {
  const names = members.map((m) => first(m.name)).filter(Boolean).sort((a, b) => b.length - a.length);
  const parts: ReactNode[] = [];
  if (!names.length || !text.includes("@")) parts.push(...linked(text, "t"));
  else {
    const re = new RegExp(`@(${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?![\\p{L}\\p{N}])`, "giu");
    let last = 0;
    for (const m of text.matchAll(re)) {
      parts.push(...linked(text.slice(last, m.index), `t${last}`));
      parts.push(<T key={`m${m.index}`} style={{ backgroundColor: C.brandSoft, color: C.brandInk, fontWeight: "600" }}>{m[0]}</T>);
      last = (m.index ?? 0) + m[0].length;
    }
    parts.push(...linked(text.slice(last), "end"));
  }
  return <T style={style} numberOfLines={numberOfLines}>{parts}</T>;
}

export function Spacer({ h = 8 }: { h?: number }) {
  return <View style={{ height: h }} />;
}
