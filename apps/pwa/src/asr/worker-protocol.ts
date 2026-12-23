import { ASR_MODEL_IDS } from "@lumiglot/sync";
import { z } from "zod";

/**
 * Messages between the page and the speech worker (`speech-worker.ts`). Both sides validate what
 * they receive: the worker's output is treated like any port output (bounded text, known codes).
 */
const backend = z.enum(["wasm", "webgpu"]);
const model = z.enum(ASR_MODEL_IDS);
const id = z.number().int().nonnegative();
/** BCP 47-ish film language ("en", "pt-BR"); the worker keeps only the primary subtag. */
const language = z.string().regex(/^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/);
/** ≤ 60 s of 16 kHz audio: windows are 1–12 s, the probe clip ~6 s. */
export const MAX_PCM_SAMPLES = 16_000 * 60;
const pcm = z.instanceof(Float32Array).refine((samples) => samples.length <= MAX_PCM_SAMPLES);
const ms = z.number().finite().nonnegative().max(3_600_000);

/** Failure codes only, never messages (they could carry paths or runtime internals). */
export const failure = z.enum(["memory", "no-webgpu", "failed"]);
export type WorkerFailure = z.infer<typeof failure>;

export const toWorker = z.discriminatedUnion("type", [
  z.object({ type: z.literal("load"), backend, model }),
  z.object({ type: z.literal("transcribe"), id, pcm, language }),
  /** The page gave up on a window: skip it if it has not started. */
  z.object({ type: z.literal("cancel"), id }),
]);
export type ToWorker = z.infer<typeof toWorker>;

/** Transcripts are capped again by the engine (`MAX_TRANSCRIPT_CHARS`); this bounds the message. */
const MAX_TEXT = 4_000;

/** Where a load is (crash guard: the stage a killed page reached). */
export const loadStage = z.enum(["read-files", "create-session"]);
export type LoadStage = z.infer<typeof loadStage>;

export const fromWorker = z.discriminatedUnion("type", [
  z.object({ type: z.literal("stage"), stage: loadStage }),
  z.object({ type: z.literal("loaded"), backend, ms }),
  z.object({ type: z.literal("load-failed"), backend, error: failure }),
  z.object({ type: z.literal("result"), id, text: z.string().max(MAX_TEXT), ms }),
  z.object({ type: z.literal("failed"), id, error: failure }),
]);
export type FromWorker = z.infer<typeof fromWorker>;

/** Out-of-memory as onnxruntime/WASM reports it (RangeError on grow, "allocation" aborts). */
export function failureOf(error: unknown): WorkerFailure {
  if (error instanceof RangeError) return "memory";
  const message = error instanceof Error ? error.message : String(error);
  if (/out of memory|allocation|memory access out of bounds|cannot enlarge/i.test(message)) {
    return "memory";
  }
  if (/webgpu|adapter|gpu device/i.test(message)) return "no-webgpu";
  return "failed";
}
