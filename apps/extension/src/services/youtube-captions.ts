// Builds timed cues from the captions YouTube's own player puts on screen (what the user already sees
// in their tab). Pure: no DOM. Every text here is untrusted page text, cleaned and capped.
import type { Cue } from "@lumiglot/core";

/** What the player shows right now: its visible caption lines, and whether it rolls them (auto captions). */
export interface CaptionSnapshot {
  lines: readonly string[];
  rolling: boolean;
}

export interface CaptionTrack {
  /** Call often (every poll) with what is on screen and the film time. */
  ingest(snapshot: CaptionSnapshot, nowMs: number): void;
  /** The film jumped (seek) or the picture changed: the line on screen ended where it was last seen. */
  jump(): void;
  reset(): void;
  /** The cues seen so far, sorted by start. Same array every time (mutated in place). */
  cues(): readonly Cue[];
}

const POLL_SLACK_MS = 250; // a line seen now is still there until the next look
const GAP_HOLD_MS = 300; // an empty moment shorter than this is a re-render, not the end of a line
const REUSE_SLACK_MS = 1_500; // the same text again this close to a known cue is that cue (seek, replay)
const MAX_CUES = 4_000;
const MAX_LINES = 4;
const MAX_LINE_CHARS = 300;

/** Control, zero-width and bidi-override characters become spaces (they can hide or reorder text). */
const isInvisible = (char: string): boolean => {
  const code = char.codePointAt(0) ?? 0;
  return (
    code < 0x20 ||
    (code >= 0x7f && code <= 0x9f) ||
    (code >= 0x200b && code <= 0x200f) ||
    (code >= 0x2028 && code <= 0x202e) ||
    (code >= 0x2060 && code <= 0x206f) ||
    code === 0xad ||
    code === 0x61c ||
    code === 0xfeff
  );
};

export function cleanLines(lines: readonly string[]): string[] {
  const clean: string[] = [];
  for (const raw of lines.slice(0, MAX_LINES)) {
    const line = [...raw.slice(0, MAX_LINE_CHARS * 4)]
      .map((char) => (isInvisible(char) ? " " : char))
      .join("")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, MAX_LINE_CHARS);
    if (line !== "") clean.push(line);
  }
  return clean;
}

/** Two-line rolling captions: the lower line moved up and a new one started below. */
function scrolled(before: readonly string[], now: readonly string[]): boolean {
  return before.length >= 2 && now.length >= 2 && now[0] === before[before.length - 1];
}

/** One growing line is the same line: the newer text extends (or trims) the older one. */
const sameGrowingLine = (older: string, newer: string) =>
  newer.startsWith(older) || older.startsWith(newer);

class Track implements CaptionTrack {
  private readonly list: Cue[] = [];
  private open: Cue | null = null;
  private gapSince: number | null = null;
  private rolling = false;
  private previous: readonly string[] = [];
  private counter = 0;

  cues = (): readonly Cue[] => this.list;

  ingest(snapshot: CaptionSnapshot, nowMs: number): void {
    const lines = cleanLines(snapshot.lines);
    if (!this.rolling && (snapshot.rolling || scrolled(this.previous, lines))) this.rolling = true;
    this.previous = lines;
    const text = this.rolling ? (lines[lines.length - 1] ?? "") : lines.join("\n");
    if (text === "") {
      this.gap(nowMs);
      return;
    }
    this.gapSince = null;
    if (this.open && this.continues(this.open.text, text)) {
      if (text.length > this.open.text.length) this.open.text = text;
      this.open.endMs = Math.max(this.open.endMs, nowMs + POLL_SLACK_MS);
      return;
    }
    const finished = lines[lines.length - 2];
    if (this.open && this.rolling && finished?.startsWith(this.open.text))
      this.open.text = finished;
    if (this.open) this.open.endMs = Math.min(this.open.endMs, nowMs - 1);
    this.begin(text, nowMs);
  }

  jump(): void {
    this.open = null;
    this.gapSince = null;
    this.previous = [];
  }

  reset(): void {
    this.list.length = 0;
    this.jump();
    this.rolling = false;
  }

  /** The same line again (pop-on) or the same line growing (rolling). */
  private continues(older: string, newer: string): boolean {
    return older === newer || (this.rolling && sameGrowingLine(older, newer));
  }

  private gap(nowMs: number): void {
    this.gapSince ??= nowMs;
    if (this.open && nowMs - this.gapSince >= GAP_HOLD_MS) this.open = null;
  }

  private insert(cue: Cue): void {
    let at = this.list.length;
    while (at > 0 && (this.list[at - 1]?.startMs ?? 0) > cue.startMs) at--;
    this.list.splice(at, 0, cue);
    const before = this.list[at - 1];
    if (before && before.endMs >= cue.startMs) before.endMs = cue.startMs - 1;
    if (this.list.length > MAX_CUES) this.list.splice(0, this.list.length - MAX_CUES);
  }

  private begin(text: string, nowMs: number): void {
    const known = this.list.find(
      (cue) =>
        nowMs >= cue.startMs - REUSE_SLACK_MS &&
        nowMs <= cue.endMs + REUSE_SLACK_MS &&
        this.continues(cue.text, text),
    );
    if (known) {
      if (text.length > known.text.length) known.text = text;
      known.endMs = Math.max(known.endMs, nowMs + POLL_SLACK_MS);
      this.open = known;
      return;
    }
    const next = this.list.find((c) => c.startMs > nowMs);
    const cue: Cue = {
      id: `yt-${++this.counter}`,
      startMs: nowMs,
      endMs: nowMs + POLL_SLACK_MS,
      text,
    };
    if (next && cue.endMs >= next.startMs) cue.endMs = next.startMs - 1;
    this.insert(cue);
    this.open = cue;
  }
}

export const createCaptionTrack = (): CaptionTrack => new Track();
