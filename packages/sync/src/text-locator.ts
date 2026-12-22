import type { Cue } from "@lumiglot/core";
import type { AsrReason, ProbeAsr, ProbeCandidate } from "./engine-types";
import type { Listener } from "./listener";
import { PROBE_TEXT_CHARS } from "./probe";
import type { NearRejected } from "./rejection";
import {
  type AgreementRule,
  DEFAULT_AGREEMENT,
  DEFAULT_TEXT_RULE,
  TextEvidence,
  type TextHypothesis,
  type TextLockRule,
} from "./text-evidence";
import { buildTextIndex, type TextIndex } from "./text-index";
import { searchText } from "./text-search";
import {
  DEFAULT_TEXT_WINDOWS,
  pickWindow,
  spreadWords,
  type TextWindowPolicy,
} from "./text-windows";
import { transcriptWords } from "./transcript-match";
import { DEFAULT_VAD_OPTIONS } from "./vad";

const FRAME_MS = DEFAULT_VAD_OPTIONS.frameMs;

/** Envelope audio for agreement and refinement (the lock policy's longest window). */
const ENVELOPE_MS = 45_000;
/** The envelope refines a text place within this radius when its local peak is clear. */
export const REFINE = { radiusMs: 1_000, minScore: 0.3 };

export interface TextLocateSetup {
  cues: readonly Cue[];
  searchFromMs: number;
  searchToMs: number;
  rule?: Partial<TextLockRule>;
  agreement?: Partial<AgreementRule>;
  windows?: Partial<TextWindowPolicy>;
  near?: NearRejected;
}

/** A window cut for transcription: heard times and its PCM. */
export interface TextWindow {
  fromMs: number;
  toMs: number;
  pcm: Float32Array;
  frames: Float32Array;
}

export interface TextAnswer {
  /** Film time at the newest frame heard, when locked. */
  lock?: { mediaEndMs: number; atHeardMs: number; bits: number; marginBits: number };
  probe: ProbeAsr;
}

const PROBE_WORDS = 24;
const PROBE_WORD_CHARS = 24;
const PROBE_CANDIDATES = 5;
const PROBE_MATCHES = 6;
/** Candidates kept per window: the truth is rarely below the top few. */
const CANDIDATES_PER_WINDOW = 8;

/**
 * Text-first locate (M7b-T6, ADR-0006): cuts windows of fresh speech, looks their words up
 * in an index of the whole track, accumulates the evidence and decides; the envelope refines
 * the exact offset. Synchronous; the caller runs the transcriptions (one at a time).
 */
export class TextLocator {
  private readonly index: TextIndex;
  private readonly evidence = new TextEvidence();
  private readonly rule: TextLockRule;
  private readonly agreement: AgreementRule;
  private readonly windows: TextWindowPolicy;
  private freshFromMs = 0;

  constructor(private readonly setup: TextLocateSetup) {
    this.index = buildTextIndex(setup.cues);
    this.rule = { ...DEFAULT_TEXT_RULE, ...setup.rule };
    this.agreement = { ...DEFAULT_AGREEMENT, ...setup.agreement };
    this.windows = { ...DEFAULT_TEXT_WINDOWS, ...setup.windows };
  }

  /** PCM to keep for windows. */
  get maxWindowMs(): number {
    return this.windows.maxWindowMs + this.windows.pauseSearchMs;
  }

  /** The next window of fresh speech, if there is one; it is then no longer fresh. */
  nextWindow(listener: Listener): TextWindow | undefined {
    const fresh = listener.vadSince(this.freshFromMs);
    const freshFrom = listener.frameEndMs - fresh.length * FRAME_MS;
    const pick = pickWindow(fresh, freshFrom, this.windows);
    if (!pick) return undefined;
    this.freshFromMs = pick.toMs;
    const first = Math.round((pick.fromMs - freshFrom) / FRAME_MS);
    const frames = fresh.subarray(first, first + Math.round((pick.toMs - pick.fromMs) / FRAME_MS));
    return { ...pick, pcm: listener.pcmBetween(pick.fromMs, pick.toMs), frames };
  }

  /** The words of `window`: evidence added, then the lock rule (and the envelope) decide. */
  answer(window: TextWindow, text: string, listener: Listener): TextAnswer {
    const words = transcriptWords(text);
    const windowMs = window.toMs - window.fromMs;
    // The range bounds the film time now; the window ended `lateMs` ago (transcription).
    const lateMs = listener.frameEndMs - window.toMs;
    const fromMs = Math.max(0, this.setup.searchFromMs - lateMs);
    const toMs = Math.max(0, this.setup.searchToMs - lateMs);
    const candidates = searchText(this.index, spreadWords(words, window.frames), windowMs, {
      searchFromMs: fromMs,
      searchToMs: toMs,
      count: CANDIDATES_PER_WINDOW,
    }).filter((c) => c.mediaEndMs >= fromMs && c.mediaEndMs <= toMs);
    this.evidence.add(candidates, window.toMs);
    const nowMs = listener.frameEndMs;
    const leader = this.evidence.leader();
    const strict = leader.best !== undefined && this.isNear(leader.best, nowMs);
    const decision = this.evidence.decide(this.rule, strict);
    let lock = decision.lock && decision.best ? decision.best : undefined;
    if (!lock && !strict && this.agrees(leader, listener)) lock = leader.best;
    const probe = this.describe(window, text, words, decision.reason, leader, !!lock);
    if (!lock) return { probe };
    return {
      lock: {
        mediaEndMs: this.refine(lock, listener),
        atHeardMs: nowMs,
        bits: lock.bits,
        marginBits: leader.marginBits,
      },
      probe,
    };
  }

  private isNear(h: TextHypothesis, nowMs: number): boolean {
    return this.setup.near?.(h.offsetMs + nowMs, nowMs) === true;
  }

  /** The envelope's whole-film best peak names the text leader's place. */
  private agrees(leader: ReturnType<TextEvidence["leader"]>, listener: Listener): boolean {
    const a = this.agreement;
    const best = leader.best;
    if (!best || best.bits < a.minBits || leader.marginBits < a.minMarginBits) return false;
    if (best.words < this.rule.minWords || listener.frameEndMs < a.minHeardMs) return false;
    const envelope = listener.envelopeNow(ENVELOPE_MS);
    const textEnd = best.offsetMs + listener.frameEndMs;
    return (
      envelope !== undefined &&
      envelope.margin >= a.envelopeMargin &&
      Math.abs(envelope.mediaEndMs - textEnd) <= a.toleranceMs
    );
  }

  /** Film time now: the envelope's local peak near the text place when clear, else the text's. */
  private refine(h: TextHypothesis, listener: Listener): number {
    const textEnd = h.offsetMs + listener.frameEndMs;
    const local = listener.envelopeNow(ENVELOPE_MS, { endMs: textEnd, radiusMs: REFINE.radiusMs });
    return local && local.score >= REFINE.minScore ? local.mediaEndMs : textEnd;
  }

  private describe(
    window: TextWindow,
    text: string,
    words: string[],
    reason: AsrReason,
    leader: ReturnType<TextEvidence["leader"]>,
    locked: boolean,
  ): ProbeAsr {
    const candidates: ProbeCandidate[] = this.evidence.ranked(PROBE_CANDIDATES).map((h) => ({
      mediaEndMs: Math.round(h.offsetMs + window.toMs),
      bits: round(h.bits),
      windows: h.windows,
      words: h.words,
      matches: h.matches.slice(0, PROBE_MATCHES).map((m) => ({
        word: m.word.slice(0, PROBE_WORD_CHARS),
        cue: m.cue,
      })),
    }));
    return {
      kind: "asr",
      heardMs: window.toMs,
      windowMs: window.toMs - window.fromMs,
      snippet: text.replace(/\s+/g, " ").trim().slice(0, PROBE_TEXT_CHARS),
      heard: words.slice(0, PROBE_WORDS).map((w) => w.slice(0, PROBE_WORD_CHARS)),
      words: new Set(words).size,
      score: round(leader.best?.bits ?? 0),
      margin: round(leader.marginBits),
      candidates,
      reason: locked ? "chosen" : reason,
      locked,
    };
  }
}

const round = (value: number) => Math.round(value * 100) / 100;
