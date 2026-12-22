import type { OrtBuild } from "./asr-bundle";
import { type BackendChoice, type ChoiceStore, describeChoice } from "./backend-choice";
import { chooseBackend } from "./backend-probe";
import { PROBE_CLIP, SILENT_WINDOW } from "./probe-clip";
import type { AsrBackend, WhisperTranscriber } from "./whisper";
import {
  AsrWorkerError,
  type AsrWorkerErrorCode,
  WorkerEngine,
  type WorkerLike,
} from "./worker-engine";

export interface AsrRuntimeDeps {
  spawn(): WorkerLike;
  installedBuild(): Promise<OrtBuild | undefined>;
  hasWebGpuAdapter(): Promise<boolean>;
  loadClip(): Promise<Float32Array | undefined>;
  choices: ChoiceStore;
  /** Free the model this long after the last session ended (or after an unused warm-up). */
  idleMs?: number;
}

export type AsrFacts = Readonly<Record<string, string | number>>;

export interface TranscriberHooks {
  /** The model could not load or the worker died: the session falls back to the envelope. */
  onUnavailable(): void;
  /** Backend, load time and time per window, for the diagnostics report. */
  onFacts?(facts: AsrFacts): void;
}

export const ASR_IDLE_MS = 120_000;
const RECENT_WINDOWS = 20;

const codeOf = (error: unknown) => (error instanceof AsrWorkerError ? error.code : undefined);

const median = (values: readonly number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? (sorted[mid] ?? 0) : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
};

/**
 * The speech model in its worker, shared by listening sessions (M7b-T7): loaded early by `warm`,
 * kept while sessions use it, freed after `idleMs` without one or on `release`. Picks WebGPU only
 * after measuring it on this device; a WebGPU failure later switches to WASM for good.
 */
export class AsrRuntime {
  private engine: Promise<WorkerEngine> | undefined;
  /** The loaded engine, once `engine` resolved (a failure is handled once, for this one only). */
  private current: WorkerEngine | undefined;
  private choice: BackendChoice | undefined;
  private loadFacts: AsrFacts = {};
  private windows: number[] = [];
  private readonly hooks = new Set<TranscriberHooks>();
  private idleTimer: ReturnType<typeof setTimeout> | undefined;
  /** Bumped on every start and release: a load that finishes after a release is dropped. */
  private generation = 0;
  /** Why the last load or the model failed; set: no reload per window until a new session. */
  private brokenBy: AsrWorkerErrorCode | undefined;
  /** Every worker not yet terminated (loading, probing or current): `release` ends them all. */
  private readonly live = new Set<WorkerEngine>();

  constructor(private readonly deps: AsrRuntimeDeps) {}

  /** Starts loading (and warming up) the model if it is not loaded; never throws. */
  warm(): void {
    if (this.brokenBy !== "memory") this.brokenBy = undefined; // out of memory: wait for a session

    this.ensure().catch(() => undefined);
    if (this.hooks.size === 0) this.scheduleIdle();
  }

  /** Frees the worker and its memory now (page hidden, player closed, model deleted). */
  release(): void {
    clearTimeout(this.idleTimer);
    this.generation += 1;
    this.current = undefined;
    this.engine = undefined;
    for (const engine of this.live) engine.terminate();
    this.live.clear();
  }

  /** The model files were deleted: free the worker and measure again after a new download. */
  reset(): void {
    this.release();
    this.choice = undefined;
    this.loadFacts = {};
    this.windows = [];
  }

  /** A session's transcriber: uses the shared model, `dispose` lets it go idle. */
  createTranscriber(hooks: TranscriberHooks): WhisperTranscriber {
    this.hooks.add(hooks);
    this.brokenBy = undefined;
    clearTimeout(this.idleTimer);
    hooks.onFacts?.(this.facts());
    this.ensure().catch((error: unknown) => {
      if (codeOf(error) !== "closed" && this.hooks.has(hooks)) hooks.onUnavailable();
    });
    return {
      transcribe: (pcm, language, signal) => this.transcribe(pcm, language, signal),
      dispose: async () => {
        if (!this.hooks.delete(hooks)) return;
        if (this.hooks.size === 0) this.scheduleIdle();
      },
    };
  }

  private async transcribe(pcm: Float32Array, language: string, signal: AbortSignal) {
    const engine = await this.ensure();
    try {
      const { text, ms } = await engine.transcribe(pcm, language, signal);
      this.windows = [...this.windows.slice(1 - RECENT_WINDOWS), ms];
      this.emit();
      return text;
    } catch (error) {
      const code = codeOf(error);
      if (code !== "aborted" && code !== "closed") this.failed(engine, code);
      throw error;
    }
  }

  /** WebGPU failing is remembered and WASM takes over; WASM failing ends ASR for the sessions. */
  private failed(engine: WorkerEngine, code: AsrWorkerErrorCode | undefined): void {
    if (engine !== this.current) return; // already replaced or released
    if (engine.alive && engine.backend === "wasm" && code === "failed") return; // one bad window
    this.release();
    if (engine.backend === "webgpu") {
      this.forgetWebGpu();
      this.ensure().catch(() => this.unavailable());
      return;
    }
    this.brokenBy = code ?? "failed";
    this.unavailable();
  }

  private unavailable(): void {
    for (const hooks of this.hooks) hooks.onUnavailable();
  }

  private ensure(): Promise<WorkerEngine> {
    if (this.brokenBy) return Promise.reject(new AsrWorkerError(this.brokenBy));
    if (!this.engine) {
      const generation = ++this.generation;
      const starting = this.start(generation);
      this.engine = starting;
      starting.catch((error: unknown) => {
        if (this.engine !== starting) return; // released meanwhile
        this.engine = undefined;
        this.brokenBy = codeOf(error) ?? "failed";
      });
    }
    return this.engine;
  }

  private async start(generation: number): Promise<WorkerEngine> {
    const stillWanted = () => generation === this.generation;
    const spawnLoaded = (backend: AsrBackend) => this.spawnLoaded(backend);
    const choice = this.choice ?? (await chooseBackend({ ...this.deps, spawnLoaded, stillWanted }));
    this.choice = choice;
    const started = performance.now();
    let engine: WorkerEngine;
    try {
      engine = await this.warmedUp(choice.backend);
    } catch (error) {
      if (choice.backend !== "webgpu" || !stillWanted()) throw error;
      this.forgetWebGpu();
      engine = await this.warmedUp("wasm");
    }
    if (!stillWanted()) {
      engine.terminate(); // released while loading (normally already terminated by `release`)
      throw new AsrWorkerError("closed");
    }
    this.current = engine;
    this.loadFacts = { "asr.loadMs": Math.round(performance.now() - started) };
    this.emit();
    return engine;
  }

  /** Loads the model and runs one window, so shaders and caches are ready for the first real one. */
  private async warmedUp(backend: AsrBackend): Promise<WorkerEngine> {
    const engine = await this.spawnLoaded(backend);
    try {
      const clip = (await this.deps.loadClip()) ?? SILENT_WINDOW;
      await engine.transcribe(clip, PROBE_CLIP.language);
      return engine;
    } catch (error) {
      engine.terminate();
      throw error;
    }
  }

  private forgetWebGpu(): void {
    this.choice = { ...this.choice, backend: "wasm", why: "webgpu-failed" };
    this.deps.choices.save(this.choice);
  }

  private async spawnLoaded(backend: AsrBackend): Promise<WorkerEngine> {
    const engine = new WorkerEngine(this.deps.spawn, backend, () => this.onCrash(engine));
    this.live.add(engine);
    engine.onEnd(() => this.live.delete(engine));
    try {
      await engine.load();
      return engine;
    } catch (error) {
      engine.terminate();
      throw error;
    }
  }

  private onCrash(engine: WorkerEngine): void {
    this.failed(engine, "crashed");
  }

  private facts(): AsrFacts {
    const windows = this.windows;
    const last = windows.at(-1);
    return {
      ...(this.choice ? { "asr.backend": describeChoice(this.choice) } : {}),
      ...this.loadFacts,
      ...(last === undefined
        ? {}
        : {
            "asr.windowMs": `last ${Math.round(last)}, median ${Math.round(median(windows))} (${windows.length})`,
          }),
    };
  }

  private emit(): void {
    const facts = this.facts();
    for (const hooks of this.hooks) hooks.onFacts?.(facts);
  }

  private scheduleIdle(): void {
    clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => this.release(), this.deps.idleMs ?? ASR_IDLE_MS);
  }
}
