import type { PauseOptions } from "./pause";
import type { Verification, VerifyOptions } from "./verify";

/** Where `locate` (or the user) put the film: media time `mediaTimeMs` at wall time `atMs`. */
export interface FollowLock {
  mediaTimeMs: number;
  /** In the units of the injected `clock` (`SyncPorts.clock`, default `performance.now`). */
  atMs: number;
}

export interface FollowOptions {
  lock: FollowLock;
  /** Stops following (and the mic). `done` then resolves with `stopped`. */
  signal?: AbortSignal;
  /** Re-check cadence (ms of audio heard). ≥ `windowMs`, so two checks never share audio. */
  checkEveryMs?: number;
  /** Audio each re-check aligns (ADR-0003 "Periodic verify": ≥ 30 s). */
  windowMs?: number;
  /** Offsets this small are envelope precision (p90 ~250 ms), not drift: never applied. */
  deadBandMs?: number;
  /** Two consecutive confirmed offsets must agree this closely before one is applied. */
  agreeMs?: number;
  /** After a resume the lock is a guess: re-checks accept offsets up to this (still two agreeing). */
  resumeDriftMs?: number;
  /** Pause checks: how often and over how much of the latest audio. */
  pauseCheckEveryMs?: number;
  pauseWindowMs?: number;
  /** Frames of a cold VAD read as silence: ignore this much audio after the mic starts. */
  warmupMs?: number;
  /**
   * Language of the film audio (BCP 47) for `SyncPorts.transcriber` (M5-T4e). Without it, or
   * without a transcriber, following uses the envelope only.
   */
  language?: string;
  /** Audio per transcription (ADR-0004: 8 s). */
  asrWindowMs?: number;
  /**
   * On `lost`, search the film this far (ms) either side of the clock with a narrowed `locate`
   * (envelope + ASR) while the clock runs on (M5-T4f). 0: never search, only report `lost`.
   */
  relocateRangeMs?: number;
  /** Audio (ms heard) a search may listen to before giving up and keeping the clock. */
  relocateBudgetMs?: number;
  verify?: Partial<Omit<VerifyOptions, "frameMs">>;
  pause?: Partial<Omit<PauseOptions, "frameMs">>;
  /** Called synchronously on every decision; keep it cheap (audio path). Errors it throws are ignored. */
  onEvent?: (event: FollowEvent) => void;
}

export const DEFAULT_FOLLOW_OPTIONS = {
  checkEveryMs: 30_000,
  windowMs: 30_000,
  deadBandMs: 250,
  agreeMs: 400,
  resumeDriftMs: 10_000,
  pauseCheckEveryMs: 5_000,
  pauseWindowMs: 20_000,
  warmupMs: 5_000,
  asrWindowMs: 8_000,
  relocateRangeMs: 300_000,
  relocateBudgetMs: 120_000,
} as const;

/** Longest re-check cadence accepted (the roadmap asks for 30–60 s; 10 min caps a typo). */
export const MAX_CHECK_EVERY_MS = 600_000;

/** What the follow loop decided; `mediaTimeMs` is the clock at `heardMs` (audio heard so far). */
export type FollowEvent = FollowEventBody & { heardMs: number };

/**
 * What a transcription was asked: lock vs a mismatch's suspect, a resume guess vs no pause, or
 * (`locate`) which envelope peak of a search the words belong to (M5-T4f).
 */
export type FollowAsrCheck = "suspect" | "resume" | "locate";

/**
 * How a relocation was confirmed: by a narrow envelope check, by the words heard (ASR) between
 * the lock and a suspect, or by a search after `lost` (a narrowed `locate`, M5-T4f).
 */
export type RelocatedVia = "envelope" | "asr" | "locate";

/**
 * How a search ended: it locked (`relocated` follows unless the clock was within ±1.5 s already),
 * ran out of budget, or was cancelled (a narrow confirm, a correction or a pause).
 */
export type SearchOutcome = "locked" | "budget" | "cancelled";

/**
 * What a transcription said (M5-T4e). Hypothesis "clock" is where the clock puts the window;
 * "other" is the mismatch's suspect (`check: suspect`) or, after a resume, the position had the
 * film never paused (`check: resume`). `refuted`: enough words, and neither explains them.
 */
export type AsrVerdict = "clock" | "other" | "refuted" | "abstain" | "error";

export type FollowEventBody =
  /** A re-check ran (`wide`: right after a resume). `mediaTimeMs`: the clock before acting. */
  | { kind: "checked"; verification: Verification; wide: boolean; mediaTimeMs: number }
  /** Two agreeing re-checks moved the clock by `offsetMs` (`mediaTimeMs`: after). */
  | { kind: "corrected"; offsetMs: number; mediaTimeMs: number }
  /**
   * The envelope prefers another position (`suspectedMediaMs`, film time at `heardMs`). A hint
   * only: the clock moves there only if the next re-check confirms it (`relocated`).
   */
  | { kind: "mismatch"; suspectedMediaMs: number; mediaTimeMs: number }
  /**
   * The next re-check confirmed the suspect, not the lock: the clock jumped by `offsetMs`. That
   * re-check emits no `mismatch` (and does not count toward `lost`), and it resets the count.
   */
  | { kind: "relocated"; via: RelocatedVia; offsetMs: number; mediaTimeMs: number }
  /**
   * Mismatches kept coming without a confirm (an undetected seek or pause, or a lock off by more
   * than the local context): the clock runs on unchanged, and a search starts (`searching`)
   * unless one is already running or `relocateRangeMs` is 0 (then run `locate` again to find
   * the film).
   */
  | { kind: "lost"; mediaTimeMs: number }
  /**
   * After `lost`: a narrowed `locate` listens for the film in `[fromMs, toMs]` (film time when
   * it starts, clipped to the film) while the clock runs on (M5-T4f). A lock counts if it is
   * within the same distance of the clock at the moment it was heard.
   */
  | { kind: "searching"; fromMs: number; toMs: number; mediaTimeMs: number }
  /**
   * The search ended. `budget`: nothing locked, the clock is kept and a later run of mismatches
   * may raise `lost` (and search) again.
   */
  | { kind: "searched"; outcome: SearchOutcome; mediaTimeMs: number }
  /**
   * Re-checks from 3+ disjoint windows line up on a slope (frame-rate mismatch, e.g. 25 vs
   * 23.976 fps): the clock now runs at `rate` film ms per heard ms and moved by `offsetMs`.
   */
  | { kind: "rate"; rate: number; offsetMs: number; mediaTimeMs: number }
  /**
   * A transcription answered (`score`: best hypothesis; for `check: locate`, `other` = the
   * search locked on the words, `abstain` = no lock yet). Moves nothing by itself: `relocated`
   * (via `asr`) or `unpaused` follow when it decides. Answers to a clock that moved meanwhile
   * are reported with `moot`.
   */
  | {
      kind: "asr";
      check: FollowAsrCheck;
      verdict: AsrVerdict;
      score: number;
      moot: boolean;
      mediaTimeMs: number;
    }
  /**
   * The words heard after a resume fit "the film never paused" better than the resume guess, or
   * fit neither (then `lost` follows): the pause is undone, the clock runs as if it had never
   * frozen (`offsetMs`: the change).
   */
  | { kind: "unpaused"; offsetMs: number; mediaTimeMs: number }
  /** Expected dialogue was not heard: the clock is frozen at `mediaTimeMs`. */
  | { kind: "paused"; mediaTimeMs: number }
  /** Speech again: the clock runs again (from a guess a later re-check refines). */
  | { kind: "resumed"; mediaTimeMs: number };

export interface FollowEnd {
  /** `ended`: the audio source finished; `stopped`: `signal` aborted. */
  reason: "ended" | "stopped";
  heardMs: number;
  /** Film time on the clock when following stopped. */
  mediaTimeMs: number;
  corrections: number;
  /** Jumps to a confirmed suspect (`relocated` events). */
  relocations: number;
  pauses: number;
  /** `rate` events, and the clock's rate (film ms per heard ms) at the end. */
  rateChanges: number;
  rate: number;
  /** Transcriptions started / failed, and pauses undone by ASR (M5-T4e). */
  asrCalls: number;
  asrErrors: number;
  unpauses: number;
  /** Searches started after `lost` (M5-T4f); those that relocated count in `relocations`. */
  searches: number;
}

export interface FollowSession {
  /** Film time now (frozen while paused), from the last audio heard plus the wall clock since. */
  mediaTimeMs(): number;
  readonly paused: boolean;
  /** Resolves when following stops; rejects only if the audio source fails. */
  readonly done: Promise<FollowEnd>;
}
