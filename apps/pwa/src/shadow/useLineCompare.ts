import { compareSpokenLine, type LineComparison, MAX_COMPARED_CHARS } from "@lumiglot/nlp";
import { useCallback, useEffect, useRef, useState } from "react";
import type { TranscriberHooks } from "../asr/asr-runtime-types";
import type { ModelTranscriber } from "../asr/whisper";

export type CreateTranscriber = (hooks: TranscriberHooks) => ModelTranscriber | undefined;

export interface ComparedTake {
  readonly comparison: LineComparison;
  /** What the model wrote (untrusted text, shown as text only). */
  readonly heard: string;
}

/**
 * Transcribes one recording with the app's speech model (its worker, its model choice) and
 * compares the words with the line. One transcription at a time; the transcriber is disposed
 * after each one, so the model is freed by the runtime's usual idle rule.
 */
export function useLineCompare(line: string, lang: string, createTranscriber: CreateTranscriber) {
  const [take, setTake] = useState<ComparedTake | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const running = useRef<AbortController | null>(null);
  const inFlight = useRef<Promise<unknown> | null>(null); // an abort does not stop the model

  const reset = useCallback(() => {
    running.current?.abort();
    running.current = null;
    setTake(null);
    setBusy(false);
    setFailed(false);
  }, []);

  const settle = useCallback((controller: AbortController) => {
    if (running.current !== controller) return; // reset or a newer take took over
    running.current = null;
    setBusy(false);
  }, []);

  const compare = useCallback(
    async (pcm: Float32Array) => {
      if (running.current) return;
      const controller = new AbortController();
      running.current = controller;
      setBusy(true);
      setFailed(false);
      await inFlight.current?.catch(() => undefined); // one transcription at a time, always
      const transcriber = controller.signal.aborted
        ? undefined
        : createTranscriber({ onUnavailable: () => controller.abort() });
      if (!transcriber) return settle(controller);
      try {
        const call = transcriber.transcribe(pcm, lang, controller.signal);
        inFlight.current = call;
        const heard = (await call).slice(0, MAX_COMPARED_CHARS);
        if (controller.signal.aborted) throw new Error("aborted");
        setTake({ comparison: compareSpokenLine(line, heard, lang), heard: heard.trim() });
      } catch {
        if (running.current === controller) setFailed(true);
      } finally {
        settle(controller);
        void transcriber.dispose().catch(() => undefined);
      }
    },
    [createTranscriber, lang, line, settle],
  );

  useEffect(() => () => running.current?.abort(), []);
  return { take, busy, failed, compare, reset };
}
