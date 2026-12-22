import type { AsrReason, ProbeAsr, ProbeEvent } from "@lumiglot/sync";

/**
 * View state of the search (M7b-T8), built only from what the engine reports through the probe
 * (ADR-0006 decision 7). Pure and bounded: every list has a cap, ids are stable across windows.
 * Nothing here is invented: no words, places or percentages beyond the events.
 */
export const MAX_WORDS = 48;
export const MAX_PLACES = 5;
export const MAX_PEAKS = 6;
export const MAX_FLIGHTS = 8;
const MAX_MATCHED = 8;
const MAX_HEARD = 24;
const MAX_WORD_CHARS = 24;
/** Same distance the engine uses to call two estimates the same place (text-evidence). */
export const SAME_PLACE_MS = 2_500;
/** Evidence (bits) at which strength is full: the engine's lock threshold for a first search. */
export const FULL_STRENGTH_BITS = 12;

export type SearchStatus = "listening" | "searching" | "locked" | "not-found";
/** `ready`: the speech model transcribes; `none`: no model; `failing`: it stopped working. */
export type ModelState = "ready" | "none" | "failing";

export interface HeardWord {
  id: string;
  /** Folded word the engine heard. Untrusted text: render as text. */
  text: string;
  /** The place it matched on its window (the best-ranked one that has it), or null. */
  place: string | null;
}

export interface SearchPlace {
  id: string;
  /** Film position of this place at the end of the newest window. */
  mediaMs: number;
  /** Stable identity: film time minus audio heard (moves only with the evidence). */
  offsetMs: number;
  bits: number;
  windows: number;
  words: number;
  /** 0..1 from `bits`: how much of the lock threshold the evidence reaches. */
  strength: number;
  /** 0 is the leader. */
  rank: number;
  /** Cue of its newest matched word, for the subtitle line shown (index into the track). */
  cue: number | null;
  /** Folded matched words, newest first. */
  matched: string[];
  /** Lost its place in the ranking: shown fading for one window, then gone. */
  fading: boolean;
}

export interface EnvelopePeak {
  mediaMs: number;
  score: number;
}

/** A word that just matched a place: the view flies it from the heard list to the place. */
export interface Flight {
  id: string;
  wordId: string;
  placeId: string;
  text: string;
}

export interface SearchLock {
  mediaMs: number;
  via: "envelope" | "asr";
  /** The place that won (words only); the others are gone. */
  placeId: string | null;
}

export interface SearchState {
  status: SearchStatus;
  model: ModelState;
  filmMs: number;
  /** Latest input level (dBFS), null before the first one. */
  levelDb: number | null;
  /** Windows transcribed so far. */
  windows: number;
  transcribing: boolean;
  reason: AsrReason | null;
  words: HeardWord[];
  places: SearchPlace[];
  /** Envelope peaks of the newest checkpoint: the only evidence without the model. */
  peaks: EnvelopePeak[];
  flights: Flight[];
  /** Changes whenever `flights` is replaced, so the view runs each batch once. */
  flightSeq: number;
  lock: SearchLock | null;
  wordSeq: number;
  placeSeq: number;
}

export type SearchAction =
  { type: "start"; filmMs: number; model: boolean } | { type: "probe"; event: ProbeEvent };

export function initialSearchState(filmMs = 0, model = false): SearchState {
  return {
    status: "listening",
    model: model ? "ready" : "none",
    filmMs,
    levelDb: null,
    windows: 0,
    transcribing: false,
    reason: null,
    words: [],
    places: [],
    peaks: [],
    flights: [],
    flightSeq: 0,
    lock: null,
    wordSeq: 0,
    placeSeq: 0,
  };
}

export function searchReducer(state: SearchState, action: SearchAction): SearchState {
  if (action.type === "start") {
    return { ...initialSearchState(action.filmMs, action.model), flightSeq: state.flightSeq + 1 };
  }
  const event = action.event;
  if (state.status === "locked" || state.status === "not-found") return state;
  switch (event.kind) {
    case "level":
      return { ...state, levelDb: Number.isFinite(event.rmsDbfs) ? event.rmsDbfs : null };
    case "checkpoint":
      return { ...state, peaks: peaksOf(event.candidates, state.filmMs) };
    case "asr-start":
      return { ...state, transcribing: true };
    case "asr-skipped":
      return { ...state, ...skipped(event.why, state.model), transcribing: false };
    case "asr-error":
      return { ...state, transcribing: false };
    case "asr":
      return withWindow(state, event);
    case "result":
      return withResult(state, event.result);
    default:
      return state;
  }
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

function peaksOf(
  candidates: readonly { mediaEndMs: number; score: number }[],
  filmMs: number,
): EnvelopePeak[] {
  return candidates
    .filter((c) => Number.isFinite(c.mediaEndMs) && Number.isFinite(c.score))
    .slice(0, MAX_PEAKS)
    .map((c) => ({
      mediaMs: clamp(c.mediaEndMs, 0, Math.max(filmMs, c.mediaEndMs)),
      score: c.score,
    }));
}

function skipped(why: string, model: ModelState): { model?: ModelState } {
  if (why === "no-model") return { model: "none" };
  return why === "failing" ? { model: "failing" } : model === "ready" ? {} : { model };
}

function withResult(
  state: SearchState,
  result: { kind: string; mediaTimeMs?: number; via?: string },
) {
  if (result.kind !== "locked" || result.mediaTimeMs === undefined) {
    return { ...state, status: "not-found" as const, transcribing: false };
  }
  const leader = state.places.find((p) => !p.fading && p.rank === 0);
  const asr = result.via === "asr" && leader !== undefined && state.reason === "chosen";
  const mediaMs = result.mediaTimeMs;
  const winner = asr ? [{ ...leader, mediaMs, strength: 1 }] : [];
  return {
    ...state,
    status: "locked" as const,
    transcribing: false,
    places: winner,
    flights: [],
    flightSeq: state.flightSeq + 1,
    lock: {
      mediaMs,
      via: asr ? ("asr" as const) : ("envelope" as const),
      placeId: asr ? leader.id : null,
    },
  };
}

function withWindow(state: SearchState, event: ProbeAsr): SearchState {
  const merged = mergePlaces(state.places, event, state.placeSeq);
  const heard = heardWords(state, event, merged.places);
  return {
    ...state,
    status: "searching",
    model: "ready",
    transcribing: false,
    windows: state.windows + 1,
    reason: event.reason,
    places: merged.places,
    placeSeq: merged.seq,
    words: heard.words,
    wordSeq: heard.seq,
    flights: heard.flights,
    flightSeq: state.flightSeq + 1,
  };
}

function mergePlaces(prev: readonly SearchPlace[], event: ProbeAsr, seq: number) {
  const places: SearchPlace[] = [];
  const taken = new Set<string>();
  let next = seq;
  event.candidates
    .filter((c) => Number.isFinite(c.mediaEndMs) && Number.isFinite(c.bits))
    .slice(0, MAX_PLACES)
    .forEach((c, rank) => {
      const offsetMs = c.mediaEndMs - event.heardMs;
      const same = nearest(prev, offsetMs, taken);
      const id = same?.id ?? `p${next++}`;
      taken.add(id);
      const last = c.matches[0];
      places.push({
        id,
        mediaMs: Math.max(0, c.mediaEndMs),
        offsetMs,
        bits: c.bits,
        windows: c.windows,
        words: c.words,
        strength: clamp(c.bits / FULL_STRENGTH_BITS, 0, 1),
        rank,
        cue: last && last.cue >= 0 ? last.cue : (same?.cue ?? null),
        matched: c.matches.slice(0, MAX_MATCHED).map((m) => m.word.slice(0, MAX_WORD_CHARS)),
        fading: false,
      });
    });
  // A place that left the ranking fades for one window, then is gone (never more than one batch).
  const leaving = prev.filter((p) => !p.fading && !taken.has(p.id));
  places.push(...leaving.map((p) => ({ ...p, fading: true, rank: MAX_PLACES + p.rank })));
  return { places: places.slice(0, MAX_PLACES * 2), seq: next };
}

function nearest(prev: readonly SearchPlace[], offsetMs: number, taken: ReadonlySet<string>) {
  let found: SearchPlace | undefined;
  for (const p of prev) {
    if (p.fading || taken.has(p.id)) continue;
    const distance = Math.abs(p.offsetMs - offsetMs);
    if (distance > SAME_PLACE_MS) continue;
    if (!found || distance < Math.abs(found.offsetMs - offsetMs)) found = p;
  }
  return found;
}

function heardWords(state: SearchState, event: ProbeAsr, places: readonly SearchPlace[]) {
  let seq = state.wordSeq;
  const flights: Flight[] = [];
  const fresh: HeardWord[] = event.heard.slice(0, MAX_HEARD).map((rawText) => {
    const text = rawText.slice(0, MAX_WORD_CHARS);
    const home = places.find((p) => !p.fading && p.matched.includes(text));
    const word = { id: `w${seq++}`, text, place: home?.id ?? null };
    if (home && flights.length < MAX_FLIGHTS) {
      flights.push({ id: `f${word.id}`, wordId: word.id, placeId: home.id, text });
    }
    return word;
  });
  // Earlier words that now match a place of the current ranking keep their link; others go dim.
  const ids = new Set(places.map((p) => p.id));
  const older = state.words.map((w) => (w.place && !ids.has(w.place) ? { ...w, place: null } : w));
  return { words: [...older, ...fresh].slice(-MAX_WORDS), seq, flights };
}
