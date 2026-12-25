import { useCallback, useEffect, useRef, useState } from "react";
import { recordStats } from "../stats/record";
import { playRecording } from "./playback";
import { type CreateTranscriber, useLineCompare } from "./useLineCompare";
import { useRecording } from "./useRecording";

interface Options {
  line: string;
  lang: string;
  /** The app's speech model for `lang` (undefined result: none downloaded). */
  createTranscriber: CreateTranscriber;
  /** A model is downloaded: comparing starts by itself after each recording. */
  canCompare: boolean;
  /** Silences the example voice: the microphone must not record it. */
  beforeRecord: () => void;
}

/**
 * One practice line: record, listen to yourself, compare. The audio lives in memory only and is
 * dropped when a new take starts and when the line or screen changes (unmount).
 */
export function useShadowLine(options: Options) {
  const { line, lang, createTranscriber, canCompare, beforeRecord } = options;
  const [audio, setAudio] = useState<Float32Array | null>(null);
  const compared = useLineCompare(line, lang, createTranscriber);
  const player = usePlayback();
  const { reset, compare } = compared;
  const onTake = useCallback(
    (pcm: Float32Array) => {
      setAudio(pcm);
      recordStats(lang, { spoken: 1 });
      if (canCompare) void compare(pcm);
    },
    [canCompare, compare, lang],
  );
  const take = useRecording(onTake);
  const { stop: stopPlaying } = player;
  const record = useCallback(() => {
    beforeRecord();
    stopPlaying();
    reset();
    setAudio(null);
    take.start();
  }, [beforeRecord, stopPlaying, reset, take.start]);
  useEffect(() => stopPlaying, [stopPlaying]);

  return {
    ...compared,
    recording: take.recording,
    note: take.note,
    seconds: take.seconds,
    stop: take.stop,
    record,
    hasTake: audio !== null,
    playing: player.playing,
    play: () => audio && !take.recording && player.play(audio),
    stopPlaying,
    compare: () => audio && void compare(audio),
  };
}

function usePlayback() {
  const [playing, setPlaying] = useState(false);
  const current = useRef<(() => void) | null>(null);
  const stop = useCallback(() => current.current?.(), []);
  const play = useCallback((pcm: Float32Array) => {
    current.current?.();
    setPlaying(true);
    current.current = playRecording(pcm, () => {
      current.current = null;
      setPlaying(false);
    });
  }, []);
  return { playing, play, stop };
}
