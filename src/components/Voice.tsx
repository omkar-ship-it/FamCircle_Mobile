import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder, useAudioRecorderState, type AudioPlayer } from "expo-audio";
import { Pause, Play } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { abs } from "../lib/api";
import { feel } from "../lib/feel";
import { C, num, shadow } from "../lib/theme";
import { Press, T } from "./ui";

export const MAX_SECONDS = 120;
const BARS = 40;

export type Recording = { uri: string; seconds: number; peaks: string };

/** Squeeze a run of loudness samples into a fixed number of bars, 0–100. */
function toBars(levels: number[], n = BARS) {
  if (!levels.length) return Array(n).fill(8);
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = Math.floor((i / n) * levels.length), b = Math.max(a + 1, Math.floor(((i + 1) / n) * levels.length));
    out.push(Math.max(...levels.slice(a, b)));
  }
  const top = Math.max(...out, 0.02);
  return out.map((v) => Math.max(8, Math.round((v / top) * 100)));
}

/** Decibels from the recorder (-160…0) to loudness (0…1). */
const loud = (db?: number) => (db == null ? 0 : Math.min(1, Math.pow(10, db / 20)));

/**
 * Tap to record, tap to send. A mono AAC file small enough for mobile data:
 * two minutes is under a megabyte.
 */
export function useRecorder(onError: (msg: string) => void) {
  const recorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, numberOfChannels: 1, bitRate: 64_000, isMeteringEnabled: true });
  const state = useAudioRecorderState(recorder, 100);
  const [preparing, setPreparing] = useState(false);
  const [recording, setRecording] = useState(false);
  const levels = useRef<number[]>([]);
  const [live, setLive] = useState<number[]>([]);
  const seconds = Math.floor((state.durationMillis ?? 0) / 1000);

  // Every reading of the meter becomes part of the waveform.
  useEffect(() => {
    if (!recording || !state.isRecording) return;
    const v = loud(state.metering);
    levels.current.push(v);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLive((l) => [...l.slice(-31), v]);
  }, [state.durationMillis, state.metering, state.isRecording, recording]);

  const finish = useCallback(async (keep: boolean): Promise<Recording | null> => {
    if (!recording) return null;
    const secs = Math.round((state.durationMillis ?? 0) / 1000);
    await recorder.stop().catch(() => {});
    setRecording(false);
    // Back to speaker playback (iOS plays through the earpiece while the mic is allowed).
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
    const uri = recorder.uri;
    if (!keep || !uri || secs < 1) return null;
    return { uri, seconds: secs, peaks: toBars(levels.current).join(",") };
  }, [recorder, recording, state.durationMillis]);

  // The two-minute limit stops it by itself.
  useEffect(() => { if (recording && seconds >= MAX_SECONDS) recorder.pause(); }, [recording, seconds, recorder]);

  const start = useCallback(async () => {
    setPreparing(true);
    try {
      const p = await AudioModule.requestRecordingPermissionsAsync();
      if (!p.granted) { onError("Allow the microphone for FamCircle in Settings to send voice notes."); return; }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      levels.current = [];
      setLive([]);
      recorder.record();
      feel.firm();
      setRecording(true);
    } catch {
      onError("Couldn't start recording. Try again.");
    } finally {
      setPreparing(false);
    }
  }, [onError, recorder]);

  return { recording, preparing, seconds, live, start, stop: () => finish(true), cancel: () => finish(false) };
}

export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** While recording: a moving trace of your voice. */
export function LiveBars({ levels }: { levels: number[] }) {
  const top = Math.max(0.04, ...levels);
  return (
    <View style={{ flex: 1, height: 28, flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 3, overflow: "hidden" }}>
      {Array.from({ length: 32 }, (_, i) => {
        const v = levels[levels.length - 32 + i] ?? 0;
        return <View key={i} style={{ width: 3, borderRadius: 2, backgroundColor: C.sos, height: `${Math.max(12, (v / top) * 100)}%`, opacity: levels.length - 32 + i < 0 ? 0.25 : 1 }} />;
      })}
    </View>
  );
}

/** Only one voice note plays at a time. */
let playing: AudioPlayer | null = null;

export function VoiceNote({ src, seconds, peaks, mine = false }: { src: string; seconds: number | null; peaks: string | null; mine?: boolean }) {
  const player = useAudioPlayer(abs(src));
  const status = useAudioPlayerStatus(player);
  const [rate, setRate] = useState(1);
  const [width, setWidth] = useState(1);
  const total = seconds ?? Math.round(status.duration || 0);
  const at = status.currentTime || 0;
  const on = status.playing;
  const bars = (peaks ? peaks.split(",").map(Number) : Array(BARS).fill(30)).slice(0, BARS);
  const progress = total ? Math.min(1, at / total) : 0;

  useEffect(() => { if (status.didJustFinish) { player.pause(); player.seekTo(0); } }, [status.didJustFinish, player]);
  useEffect(() => () => { if (playing === player) playing = null; }, [player]);

  const toggle = () => {
    if (on) { player.pause(); return; }
    if (playing && playing !== player) { try { playing.pause(); } catch {} }
    playing = player;
    setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
    player.setPlaybackRate(rate);
    player.play();
  };
  const speed = () => {
    const next = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1;
    setRate(next);
    player.setPlaybackRate(next);
  };

  return (
    <View style={{ marginTop: 12, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: mine ? C.brandSoft : C.sunk }}>
      <Press onPress={toggle} scale={0.92} accessibilityLabel={on ? "Pause voice note" : "Play voice note"} style={[{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.brand, alignItems: "center", justifyContent: "center" }, shadow(4, 12, 0.25)]}>
        {on ? <Pause size={19} color="#fff" fill="#fff" /> : <Play size={19} color="#fff" fill="#fff" style={{ marginLeft: 2 }} />}
      </Press>
      <Pressable
        accessibilityRole="adjustable"
        accessibilityLabel="Position"
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        onPress={(e) => {
          if (!total) return;
          player.seekTo(Math.max(0, Math.min(total, (e.nativeEvent.locationX / width) * total)));
          if (!on) toggle();
        }}
        style={{ flex: 1, height: 36, flexDirection: "row", alignItems: "center", gap: 2.5 }}
      >
        {bars.map((v, i) => (
          <View key={i} style={{ flex: 1, minWidth: 2, borderRadius: 2, height: `${Math.max(14, v)}%`, backgroundColor: i / bars.length < progress ? C.brand : "rgba(29,90,69,.28)" }} />
        ))}
      </Pressable>
      <T style={[{ width: 36, textAlign: "right", fontSize: 13, fontWeight: "500", color: C.soft }, num]}>{mmss(on || at ? at : total)}</T>
      <Press onPress={speed} accessibilityLabel={`Speed ${rate}x`} style={{ height: 28, width: 40, borderRadius: 14, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" }}>
        <T style={[{ fontSize: 12.5, fontWeight: "600", color: C.brandInk }, num]}>{rate}×</T>
      </Press>
    </View>
  );
}
