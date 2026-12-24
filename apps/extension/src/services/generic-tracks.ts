// Which of a video's text tracks is the film's original language and which is the learner's, and the
// cues of a track as plain text. Pure: works on plain objects shaped like TextTrack / VTTCue.
// Cue text is untrusted page text: tags are dropped, never parsed as HTML; sizes are capped.
import type { Cue } from "@lumiglot/core";
import { z } from "../shared/zod";
import { cleanLines } from "./youtube-captions";

export interface TrackLike {
  readonly kind: string;
  readonly language: string;
  readonly mode: string;
}

export interface TrackChoice<T> {
  original: T | null;
  native: T | null;
}

const TEXT_KINDS = new Set(["subtitles", "captions"]);
const THREE_LETTER: Record<string, string> = {
  eng: "en",
  spa: "es",
  fre: "fr",
  fra: "fr",
  ger: "de",
  deu: "de",
  ita: "it",
  por: "pt",
};
const MAX_CUES = 20_000;
const MAX_RAW_CHARS = 2_000;

/** "en-US" -> "en", "spa" -> "es"; "" when unknown ("und", empty, odd). */
export function primaryLanguage(tag: string): string {
  const first = tag.trim().toLowerCase().split(/[-_]/)[0] ?? "";
  const mapped = THREE_LETTER[first] ?? first;
  return /^[a-z]{2}$/.test(mapped) ? mapped : "";
}

/**
 * The original: the track the page shows if it is not in the learner's language, else a track in another
 * language (the page's default first), else whatever there is. The native: another track in the learner's
 * language (shown, default, first).
 */
export function chooseTracks<T extends TrackLike>(
  tracks: readonly T[],
  learnerLang: string,
  isDefault: (track: T) => boolean = () => false,
): TrackChoice<T> {
  const learner = primaryLanguage(learnerLang);
  const text = tracks.filter((track) => TEXT_KINDS.has(track.kind));
  const isLearner = (track: T) => learner !== "" && primaryLanguage(track.language) === learner;
  // Nothing shown nor default: only a track that says its language. A player's old, unlabelled tracks
  // (Jellyfin cannot remove the ones it added) are not loaded when the user turned subtitles off.
  const preferred = (list: readonly T[]) =>
    list.find((track) => track.mode === "showing") ??
    list.find(isDefault) ??
    list.find((track) => primaryLanguage(track.language) !== "") ??
    null;
  const original = preferred(text.filter((track) => !isLearner(track))) ?? preferred(text);
  const native = preferred(text.filter((track) => track !== original && isLearner(track)));
  return { original, native };
}

const cueSchema = z.object({
  startTime: z.number().finite().min(0),
  endTime: z.number().finite().min(0),
  text: z.string(),
});

export interface CueLike {
  readonly startTime: number;
  readonly endTime: number;
  readonly text?: unknown;
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  lrm: "",
  rlm: "",
};

/** Drops everything from each "<" to the next ">", in one pass. A "<" that is never closed is plain text. */
function dropTags(text: string): string {
  let out = "";
  let at = 0;
  while (at < text.length) {
    const open = text.indexOf("<", at);
    const close = open === -1 ? -1 : text.indexOf(">", open);
    if (close === -1) break;
    out += text.slice(at, open);
    at = close + 1;
  }
  return out + text.slice(at);
}

/** WebVTT/HTML-ish cue text as plain lines: tags and ASS override blocks dropped, a few entities decoded. */
export function plainCueText(raw: string): string {
  const text = dropTags(raw.slice(0, MAX_RAW_CHARS).replace(/<br\s*\/?>/gi, "\n"))
    .replace(/\{\\[^}]*\}/g, "")
    .replace(/\\N/g, "\n")
    .replace(/&(#\d{1,6}|[a-z]{2,6});/gi, (whole, name: string) => {
      if (name.startsWith("#")) {
        const code = Number(name.slice(1));
        return code >= 0x20 && code <= 0x10ffff ? String.fromCodePoint(code) : " ";
      }
      return ENTITIES[name.toLowerCase()] ?? whole;
    });
  return cleanLines(text.split(/\r?\n/)).join("\n");
}

/** The cues of a track list, sorted, plain text, capped. Cues without text (images, metadata) are skipped. */
export function cuesFrom(list: ArrayLike<CueLike> | null | undefined, from = 0): Cue[] {
  if (!list) return [];
  const cues: Cue[] = [];
  const count = Math.min(list.length, MAX_CUES);
  for (let index = from; index < count; index++) {
    const parsed = cueSchema.safeParse(list[index]);
    if (!parsed.success || parsed.data.endTime < parsed.data.startTime) continue;
    const text = plainCueText(parsed.data.text);
    if (text === "") continue;
    cues.push({
      id: `t${index}`,
      startMs: Math.round(parsed.data.startTime * 1000),
      endMs: Math.round(parsed.data.endTime * 1000),
      text,
    });
  }
  return cues.sort((a, b) => a.startMs - b.startMs);
}

/** Cheap fingerprint of a cue list: re-read the cues only when it changes. */
export function cueListKey(list: ArrayLike<CueLike> | null | undefined): string {
  if (!list || list.length === 0) return "0";
  const first = list[0];
  const last = list[list.length - 1];
  return `${list.length}|${first?.startTime}|${last?.endTime}|${String(last?.text).length}`;
}
