import { type AsrFacts, asrFacts, recentWindows } from "./asr-facts";
import {
  ASR_IDLE_MS,
  ASR_PROBE_AFTER_MS,
  type AsrRuntimeDeps,
  type TranscriberHooks,
} from "./asr-runtime-types";
import type { BackendChoice } from "./backend-choice";
import { initialChoice, probeWebGpu } from "./backend-probe";
import { PROBE_CLIP, SILENT_WINDOW } from "./probe-clip";
import type { AsrBackend, WhisperTranscriber } from "./whisper";
import {
  AsrWorkerError,
  type AsrWorkerErrorCode,
  WorkerEngine,
  workerErrorCode,
} from "./worker-engine";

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
  /** WASM time of the probe clip, measured at a warm-up while WebGPU is untested. */
  private wasmMs: number | undefined;
  private probeTimer: ReturnType<typeof setTimeout> | undefined;
  private probing = false;
  private resetPending = false;

  constructor(private readonly deps: AsrRuntimeDeps) {}

  /** Starts loading (and warming up) the model if it is not loaded; never throws. */
  warm(): void {
    if (this.probing) return; // the probe holds the only model; it reloads WASM when done
    if (this.brokenBy !== "memory") this.brokenBy = undefined; // out of memory: wait for a session
    this.ensure().catch(() => undefined);
    if (this.hooks.size === 0) this.scheduleIdle();
  }

  /** Frees the worker and its memory now (page hidden, player closed, model deleted). */
  release(): void {
    this.deps.guard?.disarm();
    clearTimeout(this.idleTimer);
    clearTimeout(this.probeTimer);
    this.probing = false;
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
    this.wasmMs = undefined;
    this.resetPending = false;
  }

  /** The ORT build changed (WebGPU runtime added): measure again, after any running session. */
  runtimeChanged(): void {
    if (this.hooks.size > 0) this.resetPending = true;
    else this.reset();
  }

  /** A session's transcriber: uses the shared model, `dispose` lets it go idle. */
  createTranscriber(hooks: TranscriberHooks): WhisperTranscriber {
    this.deps.guard?.arm("session"); // before any worker starts: survives the page being killed
    this.hooks.add(hooks);
    this.brokenBy = undefined;
    clearTimeout(this.idleTimer);
    clearTimeout(this.probeTimer);
    if (this.probing) this.release(); // a session never waits for the measurement
    hooks.onFacts?.(this.facts());
    this.ensure().catch((error: unknown) => {
      if (this.live.size === 0) this.deps.guard?.disarm(); // failed before or after a worker
      if (workerErrorCode(error) !== "closed" && this.hooks.has(hooks)) hooks.onUnavailable();
    });
    return {
      transcribe: (pcm, language, signal) => this.transcribe(pcm, language, signal),
      dispose: async () => {
        if (!this.hooks.delete(hooks)) return;
        if (this.hooks.size > 0) return;
        // A model still loading or loaded keeps the mark: the idle release (or the worker's end)
        // clears it. Clearing it here would hide a page killed during the load's memory peak.
        if (this.live.size === 0) this.deps.guard?.disarm();
        if (this.resetPending) this.reset();
        this.scheduleIdle();
        this.scheduleProbe();
      },
    };
  }

  private async transcribe(pcm: Float32Array, language: string, signal: AbortSignal) {
    const engine = await this.ensure();
    try {
      const { text, ms } = await engine.transcribe(pcm, language, signal);
      this.windows = recentWindows(this.windows, ms);
      this.emit();
      return text;
    } catch (error) {
      const code = workerErrorCode(error);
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
    this.deps.guard?.disarm(); // handled: the sessions go on without the model
    for (const hooks of this.hooks) hooks.onUnavailable();
  }

  private ensure(): Promise<WorkerEngine> {
    if (this.probing) this.release(); // a session never waits for the measurement
    if (this.brokenBy) return Promise.reject(new AsrWorkerError(this.brokenBy));
    if (!this.engine) {
      const generation = ++this.generation;
      const starting = this.start(generation);
      this.engine = starting;
      starting.catch((error: unknown) => {
        if (this.engine !== starting) return; // released meanwhile
        this.engine = undefined;
        this.brokenBy = workerErrorCode(error) ?? "failed";
      });
    }
    return this.engine;
  }

  private async start(generation: number): Promise<WorkerEngine> {
    const stillWanted = () => generation === this.generation;
    const choice = this.choice ?? (await initialChoice(this.deps));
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
    const loadMs = Math.round(performance.now() - started);
    if (stillWanted() && this.hooks.size === 0 && this.choice.why === "webgpu-untested") {
      await this.measureWasm(engine); // one more window, never before a session's
    }
    if (!stillWanted()) {
      engine.terminate(); // released while loading (normally already terminated by `release`)
      throw new AsrWorkerError("closed");
    }
    this.current = engine;
    if (this.hooks.size > 0) this.deps.guard?.arm("session");
    this.loadFacts = { "asr.loadMs": loadMs };
    this.emit();
    if (this.hooks.size === 0) this.scheduleProbe();
    return engine;
  }

  private async measureWasm(engine: WorkerEngine): Promise<void> {
    const clip = await this.deps.loadClip();
    const timed = clip && (await engine.transcribe(clip, PROBE_CLIP.language).catch(() => null));
    if (timed) this.wasmMs = timed.ms; // else measured another time
    if (!engine.alive) throw new AsrWorkerError("crashed");
  }

  private scheduleProbe(): void {
    clearTimeout(this.probeTimer);
    if (this.choice?.why !== "webgpu-untested") return;
    const after = this.deps.probeAfterMs ?? ASR_PROBE_AFTER_MS;
    this.probeTimer = setTimeout(() => void this.runProbe(), after);
  }

  /**
   * Idle and warm, WebGPU untested: frees the WASM model (never two in memory), measures WebGPU,
   * remembers the result and keeps WebGPU if it won, else loads WASM again (idle time only).
   */
  private async runProbe(): Promise<void> {
    const engine = this.current;
    if (engine && this.wasmMs === undefined) await this.measureWasm(engine).catch(() => undefined);
    const wasmMs = this.wasmMs;
    const clip = await this.deps.loadClip();
    if (!this.current || this.hooks.size > 0 || this.probing || wasmMs === undefined || !clip) {
      return;
    }
    this.release();
    const generation = this.generation;
    const stillWanted = () => generation === this.generation;
    this.probing = true;
    const spawnWebGpu = () => this.spawn("webgpu");
    const result = await probeWebGpu({ spawnWebGpu, stillWanted }, wasmMs, clip).catch(() => null);
    if (!stillWanted()) return; // interrupted by a session or a release: nothing learned
    this.probing = false;
    if (result) {
      this.choice = result.choice;
      this.deps.choices.save(result.choice);
    }
    if (result?.engine) {
      this.current = result.engine;
      this.engine = Promise.resolve(result.engine);
      this.windows = [];
      this.loadFacts = { "asr.loadMs": result.loadMs ?? 0 };
      this.emit();
    } else {
      this.ensure().catch(() => undefined); // WASM again, in this idle moment
    }
    this.scheduleIdle();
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

  /** A new worker on `backend`, tracked so that `release` ends it whatever it is doing. */
  private spawn(backend: AsrBackend): WorkerEngine {
    this.deps.guard?.arm(this.probing ? "probe" : "load"); // written before the worker exists
    const engine = new WorkerEngine(this.deps.spawn, backend, () => this.onCrash(engine));
    this.live.add(engine);
    engine.onEnd(() => {
      this.live.delete(engine);
      if (this.live.size === 0) this.deps.guard?.disarm(); // no model in memory any more
    });
    return engine;
  }

  private async spawnLoaded(backend: AsrBackend): Promise<WorkerEngine> {
    const engine = this.spawn(backend);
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
    return asrFacts(this.choice, this.loadFacts, this.windows);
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
