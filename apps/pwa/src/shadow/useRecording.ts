import { ENGINE_SAMPLE_RATE } from "@lumiglot/sync";
import { useCallback, useEffect, useRef, useState } from "react";
import { type MicProblem, micProblem } from "../mic/browser-mic";
import { recordVoice } from "./recorder";

export type RecordNote = MicProblem | "hidden" | "limit" | "silent";

/** Below this peak the recording holds no voice worth keeping. */
const SILENT_PEAK = 0.01;
const isSilent = (pcm: Float32Array) => !pcm.some((v) => Math.abs(v) >= SILENT_PEAK);

/**
 * One take on the microphone (≤ 15 s, memory only). `start` must run in the tap itself (iOS).
 * `stop` keeps the take; `cancel` drops it. The microphone is released when recording stops,
 * at the limit, when the page hides (the take is dropped) and on unmount (dropped too).
 */
export function useRecording(onTake: (pcm: Float32Array) => void) {
  const [recording, setRecording] = useState(false);
  const [note, setNote] = useState<RecordNote | null>(null);
  const [seconds, setSeconds] = useState(0);
  const current = useRef<AbortController | null>(null);
  const latestOnTake = useRef(onTake); // a model installed during the take still compares it
  latestOnTake.current = onTake;

  const cancel = useCallback(() => {
    const controller = current.current;
    current.current = null; // first: the pending take is no longer "mine"
    controller?.abort();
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
    const tick = (samples: number) => setSeconds(Math.floor(samples / ENGINE_SAMPLE_RATE));
    recordVoice(controller.signal, tick)
      .then(({ pcm, hitLimit }) => {
        if (!mine()) return;
        const silent = isSilent(pcm);
        setNote(silent ? "silent" : hitLimit ? "limit" : null);
        if (!silent) queueMicrotask(() => latestOnTake.current(pcm));
      })
      .catch((error: unknown) => mine() && setNote(micProblem(error)))
      .finally(() => {
        if (!mine()) return;
        current.current = null;
        setRecording(false);
      });
  }, []);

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
  useEffect(() => cancel, [cancel]);

  const stop = useCallback(() => current.current?.abort(), []);
  return { recording, note, seconds, start, stop, cancel };
}
