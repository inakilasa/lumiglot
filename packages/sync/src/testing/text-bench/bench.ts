import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Cue } from "@lumiglot/core";
import { parseSubtitles } from "@lumiglot/subtitles";
import type { LocateOptions } from "../../engine-types";
import { buildScript, playLines, SEGMENT_AT_MS } from "./script";
import { runTextTrial, type TrialOutcome, type TrialSpec } from "./trial";
import { readWav16 } from "./wav-read";

/**
 * M7b-T6 bench (ADR-0006) on realistic language. `dir` holds, downloaded at run time and never
 * committed: the LibriSpeech test film (`make-testdata.py`: film-{clean,noisy,music}.wav,
 * film.srt), three Gutenberg plays (tune.txt, holdout.txt, fresh.txt) and the real Whisper tiny
 * transcripts of the windows the engine asked for (transcripts*.json, from `bench-windows.mjs`). Windows
 * without a transcript are collected in `needed` (and heard as silence meanwhile).
 */
export const CONDITIONS = ["clean", "noisy", "music"] as const;
export type Condition = (typeof CONDITIONS)[number];
/** Modelled time per transcription (ms of audio heard meanwhile): desktop 4 threads … slow phone. */
export const DELAYS_MS = [1_300, 2_400, 5_000, 8_000] as const;
export const HEARD_MS = 60_000;
/** Tune on the first half of the test film (and one play), report on the second (and another). */
export const PARTS = {
  tune: { fromMs: 0, toMs: 290_000, firstMs: 3_000, lastMs: 250_000, play: "tune.txt" },
  holdout: {
    fromMs: 300_000,
    toMs: 595_476,
    firstMs: 300_000,
    lastMs: 535_000,
    play: "holdout.txt",
  },
  /** A second hold-out (other play, seed and positions), run once after the last change. */
  fresh: {
    fromMs: 300_000,
    toMs: 595_476,
    firstMs: 307_000,
    lastMs: 542_000,
    play: "fresh.txt",
  },
} as const;
export type Part = keyof typeof PARTS;

export interface BenchData {
  film: Record<Condition, Float32Array>;
  segment: Cue[];
  plays: Record<Part, string[]>;
  transcripts: Map<string, string>;
  needed: Map<string, { condition: Condition; fromMs: number; toMs: number }>;
}

const key = (condition: string, fromMs: number, toMs: number) => `${condition}|${fromMs}|${toMs}`;

interface Transcript {
  condition: string;
  fromMs: number;
  toMs: number;
  text: string;
}

const isTranscript = (t: unknown): t is Transcript =>
  typeof t === "object" &&
  t !== null &&
  typeof (t as Transcript).condition === "string" &&
  typeof (t as Transcript).text === "string" &&
  Number.isFinite((t as Transcript).fromMs) &&
  Number.isFinite((t as Transcript).toMs);

/** `prefix`: the model's transcript files, `<prefix>.json` / `<prefix>-N.json` (ADR-0007). */
function readTranscripts(dir: string, prefix: string): Map<string, string> {
  const map = new Map<string, string>();
  const pattern = new RegExp(`^${prefix.replace(/[^a-z0-9-]/gi, "")}(-\\d+)?\\.json$`);
  for (const name of readdirSync(dir).filter((n) => pattern.test(n))) {
    let list: unknown;
    try {
      list = JSON.parse(readFileSync(join(dir, name), "utf8"));
    } catch {
      continue;
    }
    if (!Array.isArray(list)) continue;
    for (const t of list) if (isTranscript(t)) map.set(key(t.condition, t.fromMs, t.toMs), t.text);
  }
  return map;
}

export function loadBench(dir: string, prefix = "transcripts"): BenchData {
  const wav = (c: Condition) => readWav16(readFileSync(join(dir, `film-${c}.wav`))).samples;
  return {
    film: { clean: wav("clean"), noisy: wav("noisy"), music: wav("music") },
    segment: parseSubtitles(readFileSync(join(dir, "film.srt"), "utf8")).cues,
    plays: {
      tune: playLines(readFileSync(join(dir, PARTS.tune.play), "utf8")),
      holdout: playLines(readFileSync(join(dir, PARTS.holdout.play), "utf8")),
      fresh: playLines(readFileSync(join(dir, PARTS.fresh.play), "utf8")),
    },
    transcripts: readTranscripts(dir, prefix),
    needed: new Map(),
  };
}

const SEEDS: Record<Part, number> = { tune: 61, holdout: 62, fresh: 63 };

export function scriptFor(data: BenchData, part: Part, paraphrased: boolean): Cue[] {
  const p = PARTS[part];
  return buildScript(data.plays[part], {
    seed: SEEDS[part],
    segment: data.segment,
    part: p,
    paraphrased,
  });
}

export function positionsOf(part: Part, count: number): number[] {
  const p = PARTS[part];
  const step = (p.lastMs - p.firstMs) / Math.max(1, count - 1);
  return Array.from({ length: count }, (_, k) => Math.round(p.firstMs + k * step));
}

export interface BenchCase {
  part: Part;
  paraphrased: boolean;
  condition: Condition;
  /** undefined: no model (envelope only). */
  delayMs?: number;
  /**
   * Cost that follows the window's length (Moonshine, ADR-0007): desktop ms per window
   * `baseMs + perSecondMs × seconds`, scaled by `delayMs / 1300` (the device class of the row).
   */
  cost?: { baseMs: number; perSecondMs: number };
  positions: number;
  options?: Partial<LocateOptions>;
  onProbe?: TrialSpec["onProbe"];
}

export interface CaseTrial extends TrialOutcome {
  startMs: number;
}

const DESKTOP_DELAY_MS = 1_300;

function delayOf(c: BenchCase): number | ((windowMs: number) => number) {
  const fixed = c.delayMs ?? 0;
  const cost = c.cost;
  if (!cost || fixed === 0) return fixed;
  return (windowMs) =>
    Math.round((fixed / DESKTOP_DELAY_MS) * (cost.baseMs + (cost.perSecondMs * windowMs) / 1000));
}

export async function runCase(
  data: BenchData,
  c: BenchCase,
  cues?: Cue[],
  onTrial?: (startMs: number) => void,
): Promise<CaseTrial[]> {
  const script = cues ?? scriptFor(data, c.part, c.paraphrased);
  const lookup = (fromMs: number, toMs: number) => {
    const k = key(c.condition, fromMs, toMs);
    const text = data.transcripts.get(k);
    if (text === undefined) data.needed.set(k, { condition: c.condition, fromMs, toMs });
    return text ?? "";
  };
  const out: CaseTrial[] = [];
  for (const startMs of positionsOf(c.part, c.positions)) {
    onTrial?.(startMs);
    const outcome = await runTextTrial({
      film: data.film[c.condition],
      startMs,
      heardMs: HEARD_MS,
      cues: script,
      segmentAtMs: SEGMENT_AT_MS,
      delayMs: delayOf(c),
      ...(c.delayMs === undefined ? {} : { lookup }),
      ...(c.options ? { options: c.options } : {}),
      ...(c.onProbe ? { onProbe: c.onProbe } : {}),
    });
    out.push({ ...outcome, startMs });
  }
  return out;
}
