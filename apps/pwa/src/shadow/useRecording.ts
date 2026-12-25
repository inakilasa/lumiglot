import { ENGINE_SAMPLE_RATE } from "@lumiglot/sync";
import { useCallback, useEffect, useRef, useState } from "react";
import { type MicProblem, micProblem } from "../mic/browser-mic";
import { limitSamples } from "./pcm";
import { recordVoice } from "./recorder";

export type RecordNote = MicProblem | "hidden" | "limit" | "silent";

/** Below this peak the recording holds no voice worth keeping. */
const SILENT_PEAK = 0.01;
const MAX = limitSamples(ENGINE_SAMPLE_RATE);
const isSilent = (pcm: Float32Array) => !pcm.some((v) => Math.abs(v) >= SILENT_PEAK);

/**
 * One take on the microphone (≤ 15 s, memory only). `start` must run in the tap itself (iOS).
 * `stop` keeps the take; `cancel` drops it. The microphone is released when recording stops,
 * at the limit, when the page hides (the take is dropped) and on unmount.
 */
export function useRecording(onTake: (pcm: Float32Array) => void) {
  const [recording, setRecording] = useState(false);
  const [note, setNote] = useState<RecordNote | null>(null);
  const [seconds, setSeconds] = useState(0);
  const current = useRef<AbortController | null>(null);

  const cancel = useCallback(() => {
    current.current?.abort();
    current.current = null;
    setRecording(false);
  }, []);

  const start = useCallback(() => {
    if (current.current || document.visibilityState === "hidden") return;
    const controller = new AbortController();
    current.current = controller;
    setNote(null);
    setSeconds(0);
    setRecording(true);
    const mine = () => current.current === controller; // not cancelled meanwhile
    recordVoice(controller.signal, (samples) =>
      setSeconds(Math.floor(samples / ENGINE_SAMPLE_RATE)),
    )
      .then((pcm) => {
        if (!mine()) return;
        const silent = isSilent(pcm);
        setNote(silent ? "silent" : pcm.length >= MAX ? "limit" : null);
        if (!silent) onTake(pcm);
      })
      .catch((error: unknown) => mine() && setNote(micProblem(error)))
      .finally(() => {
        if (!mine()) return;
        current.current = null;
        setRecording(false);
      });
  }, [onTake]);

  useEffect(() => {
    if (!recording) return;
    const hidden = () => {
      if (document.visibilityState !== "hidden") return;
      cancel();
      setNote("hidden");
    };
    document.addEventListener("visibilitychange", hidden);
    return () => document.removeEventListener("visibilitychange", hidden);
  }, [recording, cancel]);
  useEffect(() => () => current.current?.abort(), []);

  const stop = useCallback(() => current.current?.abort(), []);
  return { recording, note, seconds, start, stop, cancel };
}
