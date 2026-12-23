import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "vitest";
import { MOONSHINE_TEXT_WINDOWS } from "../../asr-guards";
import type { LocateOptions } from "../../engine-types";
import {
  type BenchCase,
  type BenchData,
  CONDITIONS,
  DELAYS_MS,
  loadBench,
  type Part,
  runCase,
} from "./bench";
import { summarize } from "./summary";

// M7b-T6 bench on realistic language and real Whisper tiny output (ADR-0006). Needs the data
// described in bench.ts: LUMIGLOT_TEXT_BENCH=<dir> pnpm test -- packages/sync/src/testing/text-bench
// Optional: LUMIGLOT_TEXT_PART=tune|holdout (default both), LUMIGLOT_TEXT_POSITIONS (16),
// LUMIGLOT_TEXT_TRACE=1 (dumps every window's ranked places to <dir>/trace-<part>.json),
// LUMIGLOT_TEXT_NEEDED (file name for the windows still to transcribe, default needed.json),
// LUMIGLOT_TEXT_NO_MODEL=1 (blind rows only), LUMIGLOT_TEXT_POLICY (lock policy JSON).
const dir = process.env.LUMIGLOT_TEXT_BENCH ?? "";
const parts: Part[] = process.env.LUMIGLOT_TEXT_PART
  ? [process.env.LUMIGLOT_TEXT_PART as Part]
  : ["tune", "holdout"];
const positions = Number(process.env.LUMIGLOT_TEXT_POSITIONS ?? 16);
const trace = process.env.LUMIGLOT_TEXT_TRACE === "1";
const noModelOnly = process.env.LUMIGLOT_TEXT_NO_MODEL === "1";
// LUMIGLOT_TEXT_TRANSCRIPTS (transcript file prefix, default "transcripts"; "moonshine" for ADR-0007),
// LUMIGLOT_TEXT_COST ('{"baseMs":…,"perSecondMs":…}': per-window cost that follows the length).
const prefix = process.env.LUMIGLOT_TEXT_TRANSCRIPTS ?? "transcripts";
const cost = process.env.LUMIGLOT_TEXT_COST
  ? JSON.parse(process.env.LUMIGLOT_TEXT_COST)
  : undefined;
/** Lock policy variants for the blind rows, e.g. {"firstLockMs":30000,"strongMargin":0.05}. */
// Moonshine's own windows (what the app's transcriber carries) unless the policy names others.
const modelWindows = prefix === "moonshine" ? { textWindows: MOONSHINE_TEXT_WINDOWS } : {};
const policy: Partial<LocateOptions> = {
  ...modelWindows,
  ...JSON.parse(process.env.LUMIGLOT_TEXT_POLICY ?? "{}"),
};

/** Never locks on words: the evidence of every window is traced up to the end of the clip. */
const NEVER: Partial<LocateOptions> = {
  textRule: { minBits: Number.POSITIVE_INFINITY },
  agreement: { minBits: Number.POSITIVE_INFINITY },
  modelMinMargin: 9,
};

async function tracedCase(data: BenchData, c: BenchCase) {
  const steps: unknown[] = [];
  let startMs = 0;
  const onProbe: BenchCase["onProbe"] = (e, nowMs) => {
    if (e.kind === "asr")
      steps.push({ startMs, nowMs, ...e, snippet: undefined, heard: undefined });
  };
  const trials = await runCase(data, { ...c, options: NEVER, onProbe }, undefined, (s) => {
    startMs = s;
  });
  return { trials: trials.length, steps };
}

describe.runIf(dir !== "")("text-first locate bench (real Whisper tiny)", () => {
  it("rows per part × subtitles × condition × transcription delay", async () => {
    const data = loadBench(dir, prefix);
    const rows = [];
    const traces: Record<string, unknown> = {};
    for (const part of parts)
      for (const paraphrased of [false, true])
        for (const condition of CONDITIONS)
          for (const delayMs of [undefined, ...DELAYS_MS]) {
            const c = {
              part,
              paraphrased,
              condition,
              positions,
              ...(delayMs ? { delayMs } : {}),
              ...(cost ? { cost } : {}),
            };
            if (trace && delayMs) {
              traces[`${part}|${paraphrased}|${condition}|${delayMs}`] = await tracedCase(data, c);
              continue;
            }
            if (noModelOnly && (delayMs || paraphrased)) continue;
            const trials = await runCase(data, { ...c, options: policy });
            rows.push({
              part,
              subs: paraphrased ? "para" : "verb",
              condition,
              delay: delayMs ?? "no model",
              ...summarize(trials),
            });
          }
    if (trace) writeFileSync(join(dir, `trace-${parts.join("-")}.json`), JSON.stringify(traces));
    else writeFileSync(join(dir, `rows-${prefix}-${parts.join("-")}.json`), JSON.stringify(rows));
    const needed = process.env.LUMIGLOT_TEXT_NEEDED ?? "needed.json";
    writeFileSync(join(dir, needed), JSON.stringify([...data.needed.values()]));
    if (data.needed.size > 0) throw new Error(`${data.needed.size} windows lack a transcript`);
  }, 7_200_000);
});
