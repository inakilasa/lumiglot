import type { OrtBuild } from "./asr-bundle";
import { type BackendChoice, type ChoiceStore, decideBackend } from "./backend-choice";
import { matchesProbe, PROBE_CLIP } from "./probe-clip";
import type { AsrBackend } from "./whisper";
import { AsrWorkerError, type WorkerEngine } from "./worker-engine";

export interface ProbeContext {
  installedBuild(): Promise<OrtBuild | undefined>;
  hasWebGpuAdapter(): Promise<boolean>;
  loadClip(): Promise<Float32Array | undefined>;
  choices: ChoiceStore;
  spawnLoaded(backend: AsrBackend): Promise<WorkerEngine>;
  /** False once the runtime was released: stop, free, remember nothing. */
  stillWanted(): boolean;
}

const check = (ctx: ProbeContext) => {
  if (!ctx.stillWanted()) throw new AsrWorkerError("closed");
};

/**
 * Where the model runs on this device. WebGPU is measured only with the asyncify build and an
 * adapter: WASM first, then WebGPU, one worker at a time (never two models in memory). Only a
 * completed measurement is remembered (per browser version, `ChoiceStore`).
 */
export async function chooseBackend(ctx: ProbeContext): Promise<BackendChoice> {
  const build = await ctx.installedBuild();
  if (build !== "asyncify") return { backend: "wasm", why: "no-webgpu-runtime" };
  const saved = ctx.choices.load();
  if (saved) return saved;
  if (!(await ctx.hasWebGpuAdapter())) return { backend: "wasm", why: "no-webgpu" };
  const clip = await ctx.loadClip();
  if (!clip) return { backend: "wasm", why: "probe-unavailable" };
  check(ctx);
  const wasm = await measure(ctx, "wasm", clip);
  if (!wasm) throw new AsrWorkerError("failed");
  const webgpu = await measure(ctx, "webgpu", clip);
  const choice = decideBackend({
    wasmMs: wasm.ms,
    webgpuMs: webgpu?.ms,
    webgpuCorrect: webgpu?.correct ?? false,
  });
  ctx.choices.save(choice);
  return choice;
}

/** Load, one warm-up window, then the timed one; the worker is freed before the next probe. */
async function measure(ctx: ProbeContext, backend: AsrBackend, clip: Float32Array) {
  let engine: WorkerEngine | undefined;
  try {
    engine = await ctx.spawnLoaded(backend);
    await engine.transcribe(clip, PROBE_CLIP.language);
    const timed = await engine.transcribe(clip, PROBE_CLIP.language);
    return { ms: timed.ms, correct: matchesProbe(timed.text) };
  } catch {
    check(ctx); // released mid-probe: not a WebGPU failure
    return undefined;
  } finally {
    engine?.terminate();
    check(ctx);
  }
}
