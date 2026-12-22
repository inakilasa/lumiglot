import type { TextCandidate, TextMatch } from "./text-search";

/**
 * Evidence across transcribed windows (M7b-T6, ADR-0006). A hypothesis is a film offset
 * (film time − audio heard): if the film played on, every window's words sit at the same
 * offset. Each window adds, to every hypothesis, the bits of its best candidate there; a lock
 * needs one hypothesis clearly ahead of every other place in the film.
 */
export interface TextHypothesis {
  /** Film time − audio heard (ms). */
  offsetMs: number;
  /** Sum over windows of the best candidate's bits at this offset. */
  bits: number;
  /** Windows that found words here. */
  windows: number;
  /** Different track words matched here, over all windows. */
  words: number;
  /** Matches of the newest window that found words here (capped). */
  matches: TextMatch[];
}

export interface TextLockRule {
  /** Evidence (bits) the best place needs. */
  minBits: number;
  /** Lead (bits) over the best place more than `rivalDistanceMs` away. */
  minMarginBits: number;
  /**
   * Windows that must find words at the place. One window never locks: on the bench its end is
   * off by > 3 s now and then (music read as speech) and a Whisper hallucination is one window.
   */
  minWindows: number;
  /** Different words matched at the best place. */
  minWords: number;
}

/**
 * Calibrated on the tuning half of the M7b-T6 bench (ADR-0006): a wrong scene never led by more
 * than 4.7 bits there, so the lead needed is twice that. See the hold-out tables.
 */
export const DEFAULT_TEXT_RULE: TextLockRule = {
  minBits: 12,
  minMarginBits: 10,
  minWindows: 2,
  minWords: 4,
};

/**
 * Lock on the words and the envelope together: weaker text evidence suffices when the
 * envelope's best peak over the whole film (with its usual margin) names the same place.
 */
export interface AgreementRule {
  minBits: number;
  minMarginBits: number;
  /** Audio heard before the envelope is asked (shorter windows have chance peaks). */
  minHeardMs: number;
  envelopeMargin: number;
  /** How close (ms) the envelope peak must be to the text place. */
  toleranceMs: number;
}

export const DEFAULT_AGREEMENT: AgreementRule = {
  minBits: 8,
  minMarginBits: 4,
  minHeardMs: 10_000,
  envelopeMargin: 0.05,
  toleranceMs: 1_500,
};

/**
 * Offsets this close are one place: a window's end is estimated to ~0.6 s (p90) but up to
 * ~1.2 s (p99) on the bench, so two windows of the same place may differ by twice that.
 */
export const SAME_PLACE_MS = 2_500;
/** Places this close share words (same scene): never rivals; the envelope splits them. */
export const RIVAL_DISTANCE_MS = 5_000;
const MAX_HYPOTHESES = 64;
const MAX_MATCHES = 8;

export type TextReason = "chosen" | "few-words" | "low-score" | "low-margin" | "more-windows";

export interface TextDecision {
  lock: boolean;
  reason: TextReason;
  best: TextHypothesis | undefined;
  /** Best minus best rival (bits); the best's bits when there is no rival. */
  marginBits: number;
}

interface Place {
  offsetMs: number;
  /** Per window: its best candidate here (bits and matched words). */
  byWindow: Map<number, { bits: number; words: readonly string[] }>;
  matches: TextMatch[];
}

const total = (p: Place) => [...p.byWindow.values()].reduce((s, w) => s + w.bits, 0);
const wordsAt = (p: Place) => new Set([...p.byWindow.values()].flatMap((w) => w.words)).size;

export class TextEvidence {
  private places: Place[] = [];
  private windows = 0;

  /** One window's candidates; `heardEndMs` is the audio heard at the window end. */
  add(candidates: readonly TextCandidate[], heardEndMs: number): void {
    const window = this.windows++;
    for (const c of candidates) {
      const offsetMs = c.mediaEndMs - heardEndMs;
      const entry = { bits: c.bits, words: c.matches.map((m) => m.word) };
      const place = this.nearest(offsetMs);
      if (!place) {
        const byWindow = new Map([[window, entry]]);
        this.places.push({ offsetMs, byWindow, matches: c.matches.slice(0, MAX_MATCHES) });
        continue;
      }
      const same = place.byWindow.get(window);
      if (same && same.bits >= c.bits) continue;
      // A better candidate of this window replaces its own earlier one, never adds to it.
      const before = total(place) - (same?.bits ?? 0);
      place.byWindow.set(window, entry);
      // The offset follows the evidence: estimates from more bits weigh more.
      place.offsetMs += ((offsetMs - place.offsetMs) * c.bits) / Math.max(1e-9, before + c.bits);
      place.matches = c.matches.slice(0, MAX_MATCHES);
    }
    this.places.sort((a, b) => total(b) - total(a));
    this.places.length = Math.min(this.places.length, MAX_HYPOTHESES);
  }

  private nearest(offsetMs: number): Place | undefined {
    let found: Place | undefined;
    for (const p of this.places)
      if (Math.abs(p.offsetMs - offsetMs) <= SAME_PLACE_MS)
        if (!found || Math.abs(p.offsetMs - offsetMs) < Math.abs(found.offsetMs - offsetMs))
          found = p;
    return found;
  }

  /** Best first. */
  ranked(count = MAX_HYPOTHESES): TextHypothesis[] {
    return this.places.slice(0, count).map((p) => ({
      offsetMs: p.offsetMs,
      bits: total(p),
      windows: p.byWindow.size,
      words: wordsAt(p),
      matches: p.matches,
    }));
  }

  /** Best place and its lead over every place more than `RIVAL_DISTANCE_MS` away. */
  leader(): { best: TextHypothesis | undefined; marginBits: number } {
    const [best, ...others] = this.ranked();
    if (!best) return { best, marginBits: 0 };
    const rival = others.find((h) => Math.abs(h.offsetMs - best.offsetMs) > RIVAL_DISTANCE_MS);
    return { best, marginBits: best.bits - (rival?.bits ?? 0) };
  }

  /** The rule on the evidence so far; `strict` (near a rejected position, M7b-T5): one more window. */
  decide(rule: TextLockRule, strict = false): TextDecision {
    const { best, marginBits } = this.leader();
    const verdict = (lock: boolean, reason: TextReason) => ({ lock, reason, best, marginBits });
    if (!best || best.words < rule.minWords) return verdict(false, "few-words");
    if (best.bits < rule.minBits) return verdict(false, "low-score");
    if (marginBits < rule.minMarginBits) return verdict(false, "low-margin");
    if (best.windows < rule.minWindows + (strict ? 1 : 0)) return verdict(false, "more-windows");
    return verdict(true, "chosen");
  }
}
