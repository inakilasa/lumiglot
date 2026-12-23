import { type AsrModelId, asrModel, WHISPER_TINY } from "@lumiglot/sync";
import type { OrtBuild } from "./asr-bundle";
import {
  type BackendChoice,
  type ChoiceStore,
  decideBackend,
  WEBGPU_MIN_SPEEDUP,
} from "./backend-choice";
import { matchesProbe, PROBE_CLIP } from "./probe-clip";
import { AsrWorkerError, type WorkerEngine } from "./worker-engine";

/** Most a WebGPU load + shader warm-up may take in the probe (WASM loads in ~1–4 s). */
export const PROBE_CAP_MS = 20_000;

export interface ChoiceContext {
  installedBuild(): Promise<OrtBuild | undefined>;
  hasWebGpuAdapter(): Promise<boolean>;
  webgpuAllowed(): boolean;
  loadClip(): Promise<Float32Array | undefined>;
  choices: ChoiceStore;
}

/**
 * The backend to start on. WASM unless the user asked for WebGPU (never on iPhone/iPad; a saved
 * WebGPU choice is ignored otherwise). A device that could use WebGPU but has not measured it yet
 * starts on WASM (`webgpu-untested`): no session ever waits for the measurement, done when idle.
 * Moonshine runs on WASM only (ADR-0007): no WebGPU check, no probe.
 */
export async function initialChoice(
  ctx: ChoiceContext,
  model: AsrModelId = WHISPER_TINY,
): Promise<BackendChoice> {
  if (asrModel(model).family !== "whisper") return { backend: "wasm", why: "wasm-only-model" };
  const build = await ctx.installedBuild();
  if (build !== "asyncify") return { backend: "wasm", why: "no-webgpu-runtime" };
  if (!ctx.webgpuAllowed()) return { backend: "wasm", why: "webgpu-off" };
  const saved = ctx.choices.load();
  if (saved) return saved;
  if (!(await ctx.hasWebGpuAdapter())) return { backend: "wasm", why: "no-webgpu" };
  if (!(await ctx.loadClip())) return { backend: "wasm", why: "probe-unavailable" };
  return { backend: "wasm", why: "webgpu-untested" };
}

export interface ProbeContext {
  /** A new WebGPU worker, tracked by the runtime (a release terminates it). */
  spawnWebGpu(): WorkerEngine;
  /** False once a session or a release interrupted the probe: stop, remember nothing. */
  stillWanted(): boolean;
}

const LATE = Symbol("late");

/** The timed window can no longer win; the margin covers message overhead (wall vs worker ms). */
const CUT_MARGIN_MS = 250;
const cutAfter = (wasmMs: number) => wasmMs / WEBGPU_MIN_SPEEDUP + CUT_MARGIN_MS;

/** `promise`, or `LATE` once `ms` passed (the promise's later rejection is swallowed). */
async function within<T>(promise: Promise<T>, ms: number): Promise<T | typeof LATE> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<typeof LATE>((resolve) => {
    timer = setTimeout(() => resolve(LATE), ms);
  });
  try {
    return await Promise.race([promise, late]);
  } finally {
    clearTimeout(timer);
    promise.catch(() => undefined);
  }
}

const check = (ctx: ProbeContext) => {
  if (!ctx.stillWanted()) throw new AsrWorkerError("closed");
};

/**
 * Measures WebGPU against the WASM time already measured (`wasmMs`), on the probe clip: load +
 * warm-up within `PROBE_CAP_MS`, then one timed window that is cut as soon as it can no longer
 * win (`wasmMs / WEBGPU_MIN_SPEEDUP`). Returns the WebGPU engine only when it won.
 * Throws `closed` when interrupted: that is not a result and must not be remembered.
 */
export async function probeWebGpu(
  ctx: ProbeContext,
  wasmMs: number,
  clip: Float32Array,
): Promise<{ choice: BackendChoice; engine?: WorkerEngine; loadMs?: number }> {
  const slower: BackendChoice = { backend: "wasm", why: "webgpu-slower", wasmMs };
  let engine: WorkerEngine | undefined;
  let keep = false;
  const started = performance.now();
  try {
    const own = ctx.spawnWebGpu();
    engine = own;
    const warm = async () => {
      await own.load(WHISPER_TINY); // WebGPU is measured for Whisper only (ADR-0007)
      await own.transcribe(clip, PROBE_CLIP.language);
    };
    const ready = await within(warm(), PROBE_CAP_MS);
    check(ctx);
    if (ready === LATE) return { choice: slower };
    const loadMs = Math.round(performance.now() - started);
    const timed = await within(own.transcribe(clip, PROBE_CLIP.language), cutAfter(wasmMs));
    check(ctx);
    if (timed === LATE) return { choice: slower };
    const webgpuCorrect = matchesProbe(timed.text);
    const choice = decideBackend({ wasmMs, webgpuMs: timed.ms, webgpuCorrect });
    keep = choice.backend === "webgpu";
    return keep ? { choice, engine: own, loadMs } : { choice };
  } catch (error) {
    check(ctx);
    if (error instanceof AsrWorkerError && error.code === "closed") throw error;
    return { choice: { backend: "wasm", why: "webgpu-failed", wasmMs } };
  } finally {
    if (!keep) engine?.terminate();
  }
}
