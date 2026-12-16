import { Biquad } from "../biquad";
import { between, createRng, type Rng } from "./rng";

/** Vowel-like formant pairs (Hz): enough spectral variety to look like speech to a VAD. */
const VOWELS: readonly [number, number][] = [
  [730, 1090],
  [530, 1840],
  [270, 2290],
  [570, 840],
  [300, 870],
  [660, 1720],
];

interface Syllable {
  startMs: number;
  durationMs: number;
  f0: number;
  vowel: [number, number];
  fricativeMs: number;
}

/** Splits a speech span into syllables (~4-6 per second) with short word and phrase pauses. */
function syllables(span: { startMs: number; endMs: number; seed: number }): Syllable[] {
  const rng = createRng(span.seed);
  const out: Syllable[] = [];
  const baseF0 = between(rng, 95, 230);
  let t = span.startMs;
  while (t < span.endMs - 80) {
    const durationMs = Math.min(between(rng, 110, 260), span.endMs - t);
    const vowel = VOWELS[Math.floor(rng() * VOWELS.length)] ?? [500, 1500];
    const fricativeMs = rng() < 0.3 ? between(rng, 30, 70) : 0;
    out.push({ startMs: t, durationMs, f0: baseF0 * between(rng, 0.85, 1.2), vowel, fricativeMs });
    t += durationMs + pauseMs(rng);
  }
  return out;
}

function pauseMs(rng: Rng): number {
  const roll = rng();
  if (roll < 0.08) return between(rng, 200, 400);
  if (roll < 0.4) return between(rng, 40, 120);
  return between(rng, 0, 30);
}

/** Raised-cosine attack/decay so syllables have speech-like 4-6 Hz amplitude modulation. */
function envelope(position: number): number {
  const edge = 0.25;
  if (position < edge) return 0.5 - 0.5 * Math.cos((Math.PI * position) / edge);
  if (position > 1 - edge) return 0.5 - 0.5 * Math.cos((Math.PI * (1 - position)) / edge);
  return 1;
}

function renderSyllable(out: Float32Array, rate: number, fromMs: number, s: Syllable, rng: Rng) {
  const f1 = Biquad.bandPass(rate, s.vowel[0], 5);
  const f2 = Biquad.bandPass(rate, s.vowel[1], 8);
  const hiss = Biquad.highPass(rate, 3000);
  const first = Math.round(((s.startMs - fromMs) * rate) / 1000);
  const length = Math.round((s.durationMs * rate) / 1000);
  const fricative = Math.round((s.fricativeMs * rate) / 1000);
  let phase = 0;
  for (let i = 0; i < length; i++) {
    const index = first + i;
    phase += (s.f0 * (1 - 0.15 * (i / length))) / rate; // falling intonation
    const pulse = phase % 1 < 0.08 ? 1 : 0; // glottal pulse train
    const voiced = 3 * f1.process(pulse) + 2 * f2.process(pulse);
    const noise = i < fricative ? 0.4 * hiss.process(rng() * 2 - 1) : 0;
    if (index >= 0 && index < out.length)
      out[index] = (out[index] ?? 0) + (voiced + noise) * envelope(i / length);
  }
}

/** Speech-like signal (peak ~1) for the given spans, rendered for `[fromMs, fromMs + length)`. */
export function renderSpeech(
  spans: readonly { startMs: number; endMs: number; seed: number }[],
  rate: number,
  fromMs: number,
  length: number,
): Float32Array {
  const out = new Float32Array(length);
  const toMs = fromMs + (length * 1000) / rate;
  for (const span of spans) {
    if (span.endMs < fromMs || span.startMs > toMs) continue;
    const rng = createRng(span.seed ^ 0x5eed);
    for (const syllable of syllables(span)) renderSyllable(out, rate, fromMs, syllable, rng);
  }
  return out;
}
