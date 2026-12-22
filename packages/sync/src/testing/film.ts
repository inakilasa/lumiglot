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

/** A line of `WORDS` (always drawn: the timing stays the same), or `retext`'s line instead. */
function retextLine(rng: Rng, index: number, retext?: (index: number) => string): string {
  const own = line(rng);
  return retext ? retext(index) : own;
}

/** Pause before the next line: mostly dialogue gaps, sometimes a long silent scene. */
function gapMs(rng: Rng): number {
  const roll = rng();
  if (roll < 0.1) return between(rng, 8_000, 25_000);
  if (roll < 0.4) return between(rng, 1_500, 5_000);
  return between(rng, 150, 1_200);
}

/**
 * A synthetic "film" dialogue track of `durationMs`, fully determined by `seed`. `retext`
 * replaces the text of line `i` (same timing, same audio: only the words change).
 */
export function planFilm(
  seed: number,
  durationMs: number,
  retext?: (index: number) => string,
): FilmPlan {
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
      text: retextLine(rng, plan.cues.length, retext),
    });
    plan.speech.push({ startMs, endMs, seed: Math.floor(rng() * 2 ** 31) });
    t = endMs + Math.max(gapMs(rng), tail + 300);
  }
  return plan;
}

/** Made-up pseudo-words (consonant-vowel syllables): no third-party text. */
function pseudoWords(count: number, rng: Rng): string[] {
  const c = "bdfgklmnprstvz";
  const v = "aeiou";
  const words = new Set<string>();
  while (words.size < count) {
    const syllables = 1 + Math.floor(rng() * 3);
    let w = "";
    for (let k = 0; k < syllables; k++)
      w += (c[Math.floor(rng() * c.length)] ?? "") + (v[Math.floor(rng() * v.length)] ?? "");
    words.add(w);
  }
  return [...words];
}

/**
 * Lines in a made-up language with a natural (Zipf) word frequency: a few words everywhere,
 * most words rare, like real dialogue. For text-first locate tests (M7b-T6), where the
 * 45-word vocabulary of `WORDS` would make every line look alike.
 */
export function zipfLines(seed: number, vocabulary = 3_000): (index: number) => string {
  const rng = createRng(seed);
  const words = pseudoWords(vocabulary, rng);
  const cumulative: number[] = [];
  let sum = 0;
  for (let r = 1; r <= words.length; r++) {
    sum += 1 / r;
    cumulative.push(sum);
  }
  const pick = () => {
    const x = rng() * sum;
    let lo = 0;
    let hi = cumulative.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if ((cumulative[mid] ?? 0) < x) lo = mid + 1;
      else hi = mid;
    }
    return words[lo] ?? "";
  };
  return () => Array.from({ length: 3 + Math.floor(rng() * 7) }, pick).join(" ");
}
