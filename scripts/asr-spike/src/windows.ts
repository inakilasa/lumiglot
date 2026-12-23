// M7b-T6 bench: transcribe a given list of windows of the test films (text-first locate bench,
// ADR-0006). The Node bench asks for the windows its engine cuts; this page answers them.
import { configureRuntime, decode16k, loadModel, type ModelConfig } from "./engine";
import { round } from "./metrics";

const RATE = 16_000;

export interface WindowRequest {
  condition: string;
  fromMs: number;
  toMs: number;
}

const isRequest = (w: unknown): w is WindowRequest =>
  typeof w === "object" &&
  w !== null &&
  /^[a-z]+$/.test(String((w as WindowRequest).condition)) &&
  Number.isFinite((w as WindowRequest).fromMs) &&
  Number.isFinite((w as WindowRequest).toMs) &&
  (w as WindowRequest).toMs > (w as WindowRequest).fromMs &&
  (w as WindowRequest).toMs - (w as WindowRequest).fromMs <= 30_000;

/** Transcribes each window (one model load); returns its text and time. */
export async function transcribeWindows(input: {
  config: ModelConfig;
  ortBase: string;
  threads: number;
  base: string;
  windows: unknown[];
}) {
  configureRuntime(input.ortBase, input.threads);
  const requests = input.windows.filter(isRequest);
  const model = await loadModel(input.config);
  const films = new Map<string, Float32Array>();
  const out = [];
  for (const w of requests) {
    let audio = films.get(w.condition);
    if (!audio) {
      const bytes = await (await fetch(`${input.base}film-${w.condition}.wav`)).arrayBuffer();
      audio = await decode16k(bytes);
      films.set(w.condition, audio);
    }
    const pcm = audio.slice(
      Math.round((w.fromMs * RATE) / 1000),
      Math.round((w.toMs * RATE) / 1000),
    );
    const { text, raw, ms } = await model.transcribe(pcm);
    out.push({ ...w, text, ...(raw === text ? {} : { raw }), ms: round(ms) });
  }
  await model.dispose();
  return out;
}
