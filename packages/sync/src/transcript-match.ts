import type { Cue } from "@lumiglot/core";

/**
 * ASR confirmation (ADR-0004): which candidate film position explains what Whisper heard?
 * Language-agnostic and pure: words are compared after accent/case folding, in order (LCS),
 * weighted by length so "the"/"de" count less than content words.
 */
export interface TranscriptMatchOptions {
  /** Length of the transcribed audio window. */
  windowMs: number;
  /** Extra media time on both sides (subtitle timing is loose, ±0.5 s, plus envelope error). */
  slackMs: number;
  /**
   * Fewer DIFFERENT heard words than this: not enough evidence, abstain. Distinct words so
   * Whisper's loops on noise ("you you you", "the best of the best…") cannot pass.
   */
  minWords: number;
  /** Best candidate below this score: none of them matches, abstain. */
  minScore: number;
  /**
   * Best minus second best below this: two candidates explain the words equally (e.g. starts
   * a few seconds apart share the same cues), abstain and let the envelope decide.
   */
  minMargin: number;
}

export interface CandidateScore {
  mediaStartMs: number;
  /** 0..1, share of heard (length-weighted) words found in order in the candidate's cues. */
  score: number;
}

export interface TranscriptMatch {
  /** Chosen media time of the window start, or null to abstain. Accept it as is. */
  mediaStartMs: number | null;
  /** Best candidate score. */
  score: number;
  /** Best minus second best score (the best score when there is a single candidate). */
  margin: number;
  /** One entry per candidate, in the order given. */
  scores: CandidateScore[];
  /** Different words heard (what `minWords` is compared with). */
  distinctWords: number;
}

export const DEFAULT_MATCH_OPTIONS: Omit<TranscriptMatchOptions, "windowMs"> = {
  slackMs: 2000,
  minWords: 3,
  minScore: 0.5,
  minMargin: 0.2,
};

const CLOSING: Readonly<Record<string, string>> = { "[": "]", "(": ")" };
const WORD = /[\p{L}\p{N}]+(?:'[\p{L}\p{N}]+)*/gu;

/**
 * Replaces "[...]" and "(...)" with a space; an unclosed bracket stays as is. One linear scan
 * (a regex like /\[[^\]]*\]/g is quadratic on many unclosed brackets: subtitles are untrusted).
 */
function dropBracketTags(text: string): string {
  const parts: string[] = [];
  const noCloserFrom: Record<string, number> = { "]": Infinity, ")": Infinity };
  let from = 0;
  for (let i = 0; i < text.length; i++) {
    const closer = CLOSING[text[i] ?? ""];
    if (!closer || i > (noCloserFrom[closer] ?? Infinity)) continue;
    const end = text.indexOf(closer, i + 1);
    if (end < 0) {
      noCloserFrom[closer] = i; // none further on: never search for this closer again
      continue;
    }
    parts.push(text.slice(from, i), " ");
    from = end + 1;
    i = end;
  }
  parts.push(text.slice(from));
  return parts.join("");
}

/** Lowercase words without accents or punctuation; drops Whisper tags like "[Music]". */
export function transcriptWords(text: string): string[] {
  const folded = dropBracketTags(text)
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[’`]/g, "'")
    .toLowerCase();
  return folded.match(WORD) ?? [];
}

function withinOneEdit(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

/** One typo allowed from this length on ("quilter"/"quilters"); shorter words collide ("work"/"word"). */
const FUZZY_MIN_LENGTH = 5;

function sameWord(a: string, b: string): boolean {
  return (
    a === b || (a.length >= FUZZY_MIN_LENGTH && b.length >= FUZZY_MIN_LENGTH && withinOneEdit(a, b))
  );
}

const weight = (word: string): number => Math.min(word.length, 6);

/** Length-weighted longest common subsequence of `heard` in `expected`, over heard weight. */
export function wordOverlap(heard: readonly string[], expected: readonly string[]): number {
  const total = heard.reduce((sum, w) => sum + weight(w), 0);
  if (total === 0) return 0;
  let previous = new Float64Array(expected.length + 1);
  for (const word of heard) {
    const row = new Float64Array(expected.length + 1);
    for (let j = 1; j <= expected.length; j++) {
      const diagonal = sameWord(word, expected[j - 1] ?? "")
        ? (previous[j - 1] ?? 0) + weight(word)
        : 0;
      row[j] = Math.max(diagonal, previous[j] ?? 0, row[j - 1] ?? 0);
    }
    previous = row;
  }
  return (previous[expected.length] ?? 0) / total;
}

function cueWordsBetween(cues: readonly Cue[], fromMs: number, toMs: number): string[] {
  return cues
    .filter((cue) => cue.endMs > fromMs && cue.startMs < toMs)
    .flatMap((cue) => transcriptWords(cue.text));
}

/**
 * Scores each candidate window start against the transcript of that window and picks the
 * best. Abstains when too few different words were heard, nothing matches well enough, or
 * the best is not clearly ahead of the next one (thresholds measured in ADR-0004).
 */
export function matchTranscript(
  transcript: string,
  cues: readonly Cue[],
  candidates: readonly number[],
  options: Partial<TranscriptMatchOptions> & Pick<TranscriptMatchOptions, "windowMs">,
): TranscriptMatch {
  const opts = { ...DEFAULT_MATCH_OPTIONS, ...options };
  if (!(opts.windowMs > 0)) throw new RangeError("matchTranscript: windowMs must be > 0");
  const heard = transcriptWords(transcript);
  const scores = candidates.map((mediaStartMs) => {
    const expected = cueWordsBetween(
      cues,
      mediaStartMs - opts.slackMs,
      mediaStartMs + opts.windowMs + opts.slackMs,
    );
    return { mediaStartMs, score: wordOverlap(heard, expected) };
  });
  const [best, second] = [...scores].sort((a, b) => b.score - a.score);
  if (!best) throw new RangeError("matchTranscript: no candidates");
  const margin = best.score - (second?.score ?? 0);
  const distinctWords = new Set(heard).size;
  const confident =
    distinctWords >= opts.minWords && best.score >= opts.minScore && margin >= opts.minMargin;
  return {
    mediaStartMs: confident ? best.mediaStartMs : null,
    score: best.score,
    margin,
    scores,
    distinctWords,
  };
}
