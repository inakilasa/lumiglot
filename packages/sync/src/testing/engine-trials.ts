import type { LocateOptions, LocateResult } from "../engine-types";
import { SyncEngine } from "../sync-engine";
import { WRONG_LOCK_MS } from "./bench";
import { CLIPS, type ClipSpec, renderClip, syntheticFilm, wordyFilm } from "./clips";
import { type Answer, fakeAudioSource, fakeTranscriber, perfectAnswer, spokenText } from "./fakes";

// Shared trials for the SyncEngine tests and benchmark (M5-T3b): synthetic film, fake ports.
export const film = syntheticFilm();
/** Same timing and audio as `film`, lines in a Zipf-distributed made-up language (M7b-T6). */
export const wordy = wordyFilm();
/** Envelope never passes the gate: every lock must come from ASR. */
export const FORCE_ASR = { minMargin: 2 };
export const positions = (count: number) =>
  Array.from({ length: count }, (_, k) => 45_000 + k * 171_377);

export interface Trial {
  clip: ClipSpec;
  startMs: number;
  durationMs: number;
}

export function renderTrial({ clip, startMs, durationMs }: Trial): Float32Array {
  return renderClip(film, { ...clip, mediaStartMs: startMs, durationMs });
}

/**
 * Runs `locate` over one trial (whole film searched) with an optional fake transcriber.
 * `cues`: the track searched (`film`'s by default; `wordy.cues` share its timing and audio).
 */
export async function runTrial(
  trial: Trial,
  answer: Answer | undefined,
  policy: Record<string, number> = {},
  extra: Partial<LocateOptions> = {},
  cues = film.cues,
): Promise<{ result: LocateResult; calls: number }> {
  const audio = renderTrial(trial);
  const transcriber = answer && fakeTranscriber(audio, trial.startMs, answer);
  const engine = new SyncEngine({
    audio: fakeAudioSource(audio),
    ...(transcriber && { transcriber }),
  });
  const result = await engine.locate(cues, {
    language: "en",
    budgetMs: 600_000,
    policy,
    ...extra,
  });
  return { result, calls: transcriber?.calls.length ?? 0 };
}

/** Signed error of a lock: film time claimed now − film time really playing now. */
export function lockError(result: LocateResult, startMs: number): number {
  if (result.kind !== "locked") throw new Error(`expected a lock, got ${result.reason}`);
  return result.mediaTimeMs - (startMs + result.heardMs);
}

export const trialGrid = (count: number, durationMs: number): Trial[] =>
  CLIPS.flatMap((clip) => positions(count).map((startMs) => ({ clip, startMs, durationMs })));

/** Words from another scene of the same film (what a wrong-position "hit" looks like). */
export const sceneAnswer =
  (shiftMs: number): Answer =>
  (w) =>
    w ? spokenText(film, w.fromMs + shiftMs, w.toMs + shiftMs) : "";

/** Whisper in a noisy room: every 3rd word misheard, every 5th dropped. */
export const degradedAnswer: Answer = (w) => degrade(w ? spokenText(film, w.fromMs, w.toMs) : "");

/** Every 3rd word of `text` misheard ("uh"), every 5th dropped. */
export const degrade = (text: string): string =>
  text
    .split(" ")
    .filter((_, i) => i % 5 !== 4)
    .map((word, i) => (i % 3 === 2 ? "uh" : word))
    .join(" ");

const median = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? Number.NaN;

/** Forced-ASR locks of one transcriber on one profile, 40 positions, 80 s each. */
export async function engineBenchRow(clip: ClipSpec, name: string, answer: Answer) {
  const outcomes = [];
  for (const startMs of positions(40)) {
    const { result } = await runTrial({ clip, startMs, durationMs: 80_000 }, answer, FORCE_ASR);
    if (result.kind === "locked")
      outcomes.push({
        error: Math.abs(lockError(result, startMs)),
        heard: result.heardMs,
        calls: result.asrCalls,
      });
  }
  return {
    transcriber: name,
    clip: clip.id,
    asrLocks: outcomes.length,
    wrong: outcomes.filter((o) => o.error > WRONG_LOCK_MS).length,
    medianAbsErrorMs: median(outcomes.map((o) => o.error)),
    medianHeardMs: median(outcomes.map((o) => o.heard)),
    medianAsrCalls: median(outcomes.map((o) => o.calls)),
  };
}

/** The ADR-0004 "Engine safeguards" table: 7 fake transcribers × 3 profiles. */
export async function runEngineBench() {
  const answers: [string, Answer][] = [
    ["perfect", perfectAnswer(film)],
    ["degraded (~40 % WER)", degradedAnswer],
    ["scene +30 min", sceneAnswer(1_800_000)],
    ["scene +10 min", sceneAnswer(600_000)],
    ["scene −45 min", sceneAnswer(-2_700_000)],
    ["scene +5 min (hold-out)", sceneAnswer(300_000)],
    ["scene +75 min (hold-out)", sceneAnswer(4_500_000)],
  ];
  const rows = [];
  for (const [name, answer] of answers)
    for (const clip of CLIPS) rows.push(await engineBenchRow(clip, name, answer));
  return rows;
}
