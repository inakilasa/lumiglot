import type { Cue } from "@lumiglot/core";
import { between, createRng, type Rng } from "../rng";

/**
 * A full-length subtitle track with realistic language for the M7b-T6 bench (ADR-0006):
 * dialogue of a public-domain play (Project Gutenberg, downloaded at run time, never
 * committed) timed like a 2 h film, with the LibriSpeech test film's cues inserted at
 * `SEGMENT_AT_MS`, some of its lines repeated elsewhere (choruses, a flashback) and generic
 * short lines sprinkled in. The audio exists only for the inserted segment.
 */
export const SCRIPT_MS = 2 * 3_600_000;
export const SEGMENT_AT_MS = 50 * 60_000;

/** Lines every film has (and Whisper hallucinates on noise): must never decide alone. */
const GENERIC = [
  "Yes.",
  "No.",
  "Thank you.",
  "What?",
  "I don't know.",
  "Come on.",
  "Okay.",
  "Let's go.",
  "What do you mean?",
  "I'm sorry.",
  "Hello.",
  "Thank you very much.",
  "Thanks for watching!",
  "Are you all right?",
  "Wait.",
];

/** Spoken paragraphs of a Gutenberg play: speaker names and stage directions removed. */
export function playLines(book: string): string[] {
  const start = book.indexOf("*** START OF");
  const end = book.indexOf("*** END OF");
  const body = book.slice(start < 0 ? 0 : book.indexOf("\n", start), end < 0 ? undefined : end);
  return body
    .split(/\r?\n\s*\r?\n/)
    .map((p) =>
      p
        .replace(/\[[^\]]*\]/g, " ")
        .replace(/_/g, "")
        .replace(/\s+/g, " ")
        .trim()
        .replace(/^(?:[A-Z][A-Z'’-]+\.?\s*){1,4}/, ""),
    )
    .filter((p) => /[a-z]/.test(p) && !/gutenberg/i.test(p) && p.split(" ").length <= 120);
}

/** Splits a paragraph into subtitle-sized lines (≤ 12 words). */
function cueTexts(paragraph: string): string[] {
  const words = paragraph.split(" ");
  const out: string[] = [];
  for (let i = 0; i < words.length; i += 12) out.push(words.slice(i, i + 12).join(" "));
  return out;
}

function gapMs(rng: Rng): number {
  const roll = rng();
  if (roll < 0.08) return between(rng, 8_000, 25_000);
  if (roll < 0.35) return between(rng, 1_500, 5_000);
  return between(rng, 200, 1_200);
}

/** Play dialogue timed at ~2.8 words/s with film-like pauses, up to `SCRIPT_MS`. */
function background(lines: string[], rng: Rng): Cue[] {
  const cues: Cue[] = [];
  let t = 3_000;
  for (const paragraph of lines) {
    for (const text of cueTexts(paragraph)) {
      const ms = Math.max(800, (text.split(" ").length / 2.8) * 1000);
      if (t + ms > SCRIPT_MS - 5_000) return cues;
      cues.push({ id: "", startMs: Math.round(t), endMs: Math.round(t + ms), text });
      t += ms + between(rng, 100, 400);
    }
    t += gapMs(rng);
  }
  return cues;
}

/** Subtitles are not verbatim: words dropped, contractions, SDH tags, speaker labels. */
export function paraphrase(text: string, rng: Rng): string {
  let out = text
    .replace(/\bdo not\b/g, "don't")
    .replace(/\bit is\b/g, "it's")
    .replace(/\bi am\b/g, "I'm")
    .replace(/\byou are\b/g, "you're")
    .replace(/\bwill not\b/g, "won't");
  const words = out.split(" ");
  if (words.length > 3 && rng() < 0.35) words.splice(Math.floor(rng() * words.length), 1);
  if (words.length > 6 && rng() < 0.2) words.splice(Math.floor(rng() * words.length), 1);
  out = words.join(" ");
  const roll = rng();
  if (roll < 0.1) out = `[sighs] ${out}`;
  else if (roll < 0.2) out = `MAN: ${out}`;
  else if (roll < 0.25) out = `${out} (laughs)`;
  return out;
}

export interface ScriptOptions {
  seed: number;
  /** The LibriSpeech film's cues (segment time) and which part of it this run reports on. */
  segment: readonly Cue[];
  part: { fromMs: number; toMs: number };
  paraphrased: boolean;
}

/** Background cues replaced: some by repeats of the part's lines, some by generic lines. */
function sprinkle(cues: Cue[], o: ScriptOptions, rng: Rng): void {
  const inPart = o.segment.filter((c) => c.startMs >= o.part.fromMs && c.endMs <= o.part.toMs);
  const pick = <T>(list: readonly T[]) => list[Math.floor(rng() * list.length)] as T;
  for (let k = 0; k < 12 && inPart.length; k++) pick(cues).text = pick(inPart).text;
  for (const cue of cues) if (rng() < 0.08) cue.text = pick(GENERIC);
  // A flashback: 4 consecutive lines of the part again, 20+ min away, same timing.
  const first = Math.floor(rng() * Math.max(1, inPart.length - 4));
  const block = inPart.slice(first, first + 4);
  const at = SEGMENT_AT_MS + 30 * 60_000 + Math.round(rng() * 20 * 60_000);
  const shift = at - (block[0]?.startMs ?? 0);
  const span = (block.at(-1)?.endMs ?? 0) - (block[0]?.startMs ?? 0);
  const kept = cues.filter((c) => c.endMs < at - 2_000 || c.startMs > at + span + 2_000);
  cues.length = 0;
  cues.push(
    ...kept,
    ...block.map((c) => ({ ...c, startMs: c.startMs + shift, endMs: c.endMs + shift })),
  );
}

/** The whole track, sorted, ids renumbered. Deterministic for a seed. */
export function buildScript(play: string[], o: ScriptOptions): Cue[] {
  const rng = createRng(o.seed);
  const segmentEnd = SEGMENT_AT_MS + (o.segment.at(-1)?.endMs ?? 0);
  const cues = background(play, rng).filter(
    (c) => c.endMs < SEGMENT_AT_MS - 2_000 || c.startMs > segmentEnd + 2_000,
  );
  sprinkle(cues, o, rng);
  const segment = o.segment.map((c) => ({
    ...c,
    startMs: c.startMs + SEGMENT_AT_MS,
    endMs: c.endMs + SEGMENT_AT_MS,
    text: o.paraphrased ? paraphrase(c.text, rng) : c.text,
  }));
  return [...cues, ...segment]
    .sort((a, b) => a.startMs - b.startMs)
    .map((c, i) => ({ ...c, id: String(i + 1) }));
}
