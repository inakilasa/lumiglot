/** Test helpers for `AsrRuntime`: a worker that answers like speech-worker.ts. */
import { vi } from "vitest";
import { AsrRuntime } from "./asr-runtime";
import type { AsrRuntimeDeps, TranscriberHooks } from "./asr-runtime-types";
import type { BackendChoice } from "./backend-choice";
import { PROBE_CLIP } from "./probe-clip";
import type { AsrBackend } from "./whisper";
import type { WorkerLike } from "./worker-engine";
import type { ToWorker } from "./worker-protocol";

type Behaviour = {
  load?: "ok" | "fail" | "never";
  ms: number;
  text?: string;
  crashAt?: number;
  error?: "memory";
  /** Wall time each answer takes (fake timers). */
  delayMs?: number;
};

/** A worker that answers like speech-worker.ts, per backend. */
export class ScriptedWorker implements WorkerLike {
  private readonly listeners: Record<string, ((e: Event) => void)[]> = {};
  private backend: AsrBackend = "wasm";
  private windows = 0;
  terminated = false;
  constructor(
    private readonly script: Record<AsrBackend, Behaviour>,
    private readonly log: string[],
    private readonly models: string[] = [],
  ) {}
  addEventListener(type: string, listener: (e: Event) => void) {
    const list = this.listeners[type] ?? [];
    list.push(listener);
    this.listeners[type] = list;
  }
  terminate() {
    this.terminated = true;
    this.log.push(`terminate ${this.backend}`);
  }
  postMessage(message: ToWorker) {
    if (message.type === "load") {
      this.backend = message.backend;
      this.log.push(`load ${message.backend}`);
      this.models.push(message.model);
    }
    const backend = this.backend;
    const delay = this.script[backend].delayMs ?? 0;
    if (delay > 0) setTimeout(() => this.answer(message), delay);
    else queueMicrotask(() => this.answer(message));
  }
  private send(data: unknown) {
    for (const l of this.listeners.message ?? []) l(new MessageEvent("message", { data }));
  }
  private answer(message: ToWorker) {
    if (this.terminated || message.type === "cancel") return;
    if (message.type === "load") {
      if (this.script[message.backend].load === "never") return;
      this.send({ type: "stage", stage: "read-files" });
      this.send({ type: "stage", stage: "create-session" });
      const ok = this.script[message.backend].load !== "fail";
      const { backend } = message;
      this.send(
        ok
          ? { type: "loaded", backend, ms: 10 }
          : { type: "load-failed", backend, error: "failed" },
      );
      return;
    }
    const behaviour = this.script[this.backend];
    this.windows += 1;
    if (behaviour.crashAt === this.windows) {
      if (behaviour.error) {
        this.send({ type: "failed", id: message.id, error: behaviour.error });
        return;
      }
      for (const l of this.listeners.error ?? []) l(new Event("error"));
      return;
    }
    const text = behaviour.text ?? PROBE_CLIP.text;
    this.send({ type: "result", id: message.id, text, ms: behaviour.ms });
  }
}

export function setup(opts: {
  build?: "plain" | "asyncify";
  adapter?: boolean;
  saved?: BackendChoice;
  script?: Partial<Record<AsrBackend, Behaviour>>;
  idleMs?: number;
  probeAfterMs?: number;
  /** Free-up inside a session (default long: most tests are not about it). */
  sessionIdleMs?: number;
  /** The user asked for WebGPU and this is not an iPhone/iPad (default true: probe tests). */
  webgpuAllowed?: boolean;
  /** The n-th `new Worker` throws (1-based). */
  failSpawnAt?: number;
}) {
  const log: string[] = [];
  const models: string[] = [];
  const marks: string[] = [];
  const workers: ScriptedWorker[] = [];
  const script = { wasm: { ms: 2_000 }, webgpu: { ms: 400 }, ...opts.script };
  let saved = opts.saved;
  const deps: AsrRuntimeDeps = {
    spawn: () => {
      if (workers.length + 1 === opts.failSpawnAt) {
        workers.push(Object.assign(new ScriptedWorker(script, log, models), { terminated: true }));
        throw new Error("cannot create worker");
      }
      const worker = new ScriptedWorker(script, log, models);
      workers.push(worker);
      return worker;
    },
    installedBuild: async () => opts.build ?? "asyncify",
    hasWebGpuAdapter: async () => opts.adapter ?? true,
    webgpuAllowed: () => opts.webgpuAllowed ?? true,
    guard: {
      arm: (stage) => marks.push(`arm ${stage}`),
      disarm: () => {
        if (marks.at(-1) !== "disarm") marks.push("disarm");
      },
    },
    loadClip: async () => new Float32Array(8),
    choices: {
      load: () => saved,
      save: (choice) => {
        saved = choice;
      },
    },
    idleMs: opts.idleMs ?? 600_000,
    probeAfterMs: opts.probeAfterMs ?? 20_000,
    sessionIdleMs: opts.sessionIdleMs ?? 600_000,
  };
  const runtime = new AsrRuntime(deps);
  const facts: Record<string, string | number> = {};
  const hooks: TranscriberHooks = {
    onUnavailable: vi.fn(),
    onFacts: (f) => Object.assign(facts, f),
  };
  const alive = () => workers.filter((w) => !w.terminated).length;
  let maxAlive = 0;
  const watch = setInterval(() => {
    maxAlive = Math.max(maxAlive, alive());
  }, 1);
  const peak = () => {
    clearInterval(watch);
    return maxAlive;
  };
  return { runtime, log, models, marks, workers, hooks, facts, alive, peak, saved: () => saved };
}

export const signal = () => new AbortController().signal;
export const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
