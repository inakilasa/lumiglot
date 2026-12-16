import type { Cue } from "@lumiglot/core";
import { between, createRng, type Rng } from "./rng";

/** Our own made-up words (no third-party text) used for the synthetic subtitle lines. */
const WORDS = (
  "we should go now the train leaves at nine did you bring the map I left it on the table " +
  "come here look at this it is late again nobody told me about the party where are my keys " +
  "she said she would call back maybe tomorrow I am not sure what happened last night"
).split(" ");

export interface FilmPlan {
  cues: Cue[];
  /** Real speech spans (ms) behind each cue: subtitles start/end a little off the voice. */
  speech: { startMs: number; endMs: number; seed: number }[];
}

function line(rng: Rng): string {
  const count = 2 + Math.floor(rng() * 7);
  const words = Array.from({ length: count }, () => WORDS[Math.floor(rng() * WORDS.length)] ?? "");
  const text = words.join(" ");
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
}

/** Pause before the next line: mostly dialogue gaps, sometimes a long silent scene. */
function gapMs(rng: Rng): number {
  const roll = rng();
  if (roll < 0.1) return between(rng, 8_000, 25_000);
  if (roll < 0.4) return between(rng, 1_500, 5_000);
  return between(rng, 150, 1_200);
}

/** A synthetic "film" dialogue track of `durationMs`, fully determined by `seed`. */
export function planFilm(seed: number, durationMs: number): FilmPlan {
  const rng = createRng(seed);
  const plan: FilmPlan = { cues: [], speech: [] };
  let t = between(rng, 2_000, 6_000);
  while (t < durationMs - 6_000) {
    const speechMs = between(rng, 700, 4_500);
    const startMs = Math.round(t);
    const endMs = Math.round(t + speechMs);
    const lead = between(rng, -150, 250); // subtitle shows up before (or after) the voice
    const tail = between(rng, -100, 500); // and stays on screen a bit longer
    plan.cues.push({
      id: String(plan.cues.length + 1),
      startMs: Math.round(startMs - lead),
      endMs: Math.round(endMs + tail),
      text: line(rng),
    });
    plan.speech.push({ startMs, endMs, seed: Math.floor(rng() * 2 ** 31) });
    t = endMs + Math.max(gapMs(rng), tail + 300);
  }
  return plan;
}
