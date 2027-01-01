// What the box says right now: the original line, plus (by mode) the line in the learner's
// language and the hard words with their translation, plus a short honest notice when the mode
// lacks something. The original line never goes away. Pure apart from asking `data` for glosses.
import type { Cue } from "@lumiglot/core";
import { type ModeNotice, modeLayers, modeNotice } from "@lumiglot/nlp";
import { activeCueIndex } from "@lumiglot/subtitles";
import type { AdapterNotice, AdapterSession } from "../services/adapter";
import type { GlossesReply } from "../shared/messages";
import type { Settings } from "../shared/settings";
import type { DataClient } from "./data-client";

export interface BoxContent {
  original: readonly string[];
  native: readonly string[];
  glosses: ReadonlyArray<{ surface: string; gloss: string }>;
  notice: string | null;
}

export const EMPTY_CONTENT: BoxContent = { original: [], native: [], glosses: [], notice: null };

export type NoticeTexts = Record<NonNullable<ModeNotice> | AdapterNotice, string>;

export interface Presented {
  content: BoxContent;
  /** The whole original cue (lines joined by a newline), for saving a word with its line. */
  cueText: string;
  /** Changes when what is shown changes. */
  key: string;
  timeMs: number | null;
}

export interface Presenter {
  present(settings: Settings): Presented;
  /** Forget what was asked: the level or the language changed. */
  reset(): void;
  /** Late answers are dropped from now on. */
  dispose(): void;
}

const MAX_CACHED = 200;
/** A dictionary that failed (the worker was asleep, a file did not load) is asked again after this long. */
const RETRY_FAILED_MS = 5_000;
type Entry = "pending" | GlossesReply;

function activeText(cues: readonly Cue[] | undefined, time: number | null): string[] {
  if (!cues || time === null) return [];
  const index = activeCueIndex(cues, time);
  const text = index >= 0 ? (cues[index]?.text ?? "") : "";
  return text === "" ? [] : text.split("\n");
}

function nothingToShow(
  why: AdapterNotice | null,
  notices: NoticeTexts,
  timeMs: number | null,
): Presented {
  if (why === null) return { content: EMPTY_CONTENT, cueText: "", key: "", timeMs };
  const content: BoxContent = { ...EMPTY_CONTENT, notice: notices[why] };
  return { content, cueText: "", key: JSON.stringify(content), timeMs };
}

export function createPresenter(
  session: AdapterSession,
  data: DataClient,
  notices: NoticeTexts,
  onAsync: () => void,
): Presenter {
  const cache = new Map<string, Entry>();
  const failedAt = new Map<string, number>();
  let disposed = false;
  const glossesFor = (settings: Settings, line: string): Entry => {
    const key = `${settings.level}|${line}`;
    const known = cache.get(key);
    const retry = failedAt.has(key) && Date.now() - (failedAt.get(key) ?? 0) > RETRY_FAILED_MS;
    if (known !== undefined && !retry) return known;
    if (cache.size >= MAX_CACHED) cache.clear();
    failedAt.delete(key);
    cache.set(key, "pending");
    void data.glosses(session.language(), line).then((reply) => {
      if (disposed) return;
      cache.set(key, reply);
      if (reply.status === "failed") failedAt.set(key, Date.now());
      onAsync();
    });
    return "pending";
  };
  return {
    reset() {
      cache.clear();
      failedAt.clear();
    },
    dispose() {
      disposed = true;
    },
    present(settings) {
      const timeMs = session.timeMs();
      const original = activeText(session.cues(), timeMs);
      if (original.length === 0) return nothingToShow(session.notice?.() ?? null, notices, timeMs);
      const layers = modeLayers(settings.mode, { nativeLineOff: false, highlight: false });
      const nativeTrack = session.nativeCues?.() ?? [];
      const entry = layers.wordGlosses
        ? glossesFor(settings, original.join(" ").slice(0, 2_000))
        : null;
      const notice = modeNotice(layers, {
        hasNativeTrack: nativeTrack.length > 0,
        dictionary: entry === null ? "ready" : entry === "pending" ? "loading" : entry.status,
        learnerLang: settings.nativeLang,
        studyLang: session.language(),
      });
      const content: BoxContent = {
        original,
        native: layers.nativeLine ? activeText(nativeTrack, timeMs) : [],
        glosses: entry !== null && entry !== "pending" ? entry.items : [],
        notice: notice === null ? null : notices[notice],
      };
      return { content, cueText: original.join("\n"), key: JSON.stringify(content), timeMs };
    },
  };
}
