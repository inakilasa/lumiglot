import { describe, expect, it, vi } from "vitest";
import { AsrRuntime, type AsrRuntimeDeps, type TranscriberHooks } from "./asr-runtime";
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
};

/** A worker that answers like whisper-worker.ts, per backend. */
class ScriptedWorker implements WorkerLike {
  private readonly listeners: Record<string, ((e: Event) => void)[]> = {};
  private backend: AsrBackend = "wasm";
  private windows = 0;
  terminated = false;
  constructor(
    private readonly script: Record<AsrBackend, Behaviour>,
    private readonly log: string[],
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
    queueMicrotask(() => this.answer(message));
  }
  private send(data: unknown) {
    for (const l of this.listeners.message ?? []) l(new MessageEvent("message", { data }));
  }
  private answer(message: ToWorker) {
    if (this.terminated || message.type === "cancel") return;
    if (message.type === "load") {
      this.backend = message.backend;
      this.log.push(`load ${message.backend}`);
      if (this.script[message.backend].load === "never") return;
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

function setup(opts: {
  build?: "plain" | "asyncify";
  adapter?: boolean;
  saved?: BackendChoice;
  script?: Partial<Record<AsrBackend, Behaviour>>;
  idleMs?: number;
}) {
  const log: string[] = [];
  const workers: ScriptedWorker[] = [];
  const script = { wasm: { ms: 2_000 }, webgpu: { ms: 400 }, ...opts.script };
  let saved = opts.saved;
  const deps: AsrRuntimeDeps = {
    spawn: () => {
      const worker = new ScriptedWorker(script, log);
      workers.push(worker);
      return worker;
    },
    installedBuild: async () => opts.build ?? "asyncify",
    hasWebGpuAdapter: async () => opts.adapter ?? true,
    loadClip: async () => new Float32Array(8),
    choices: {
      load: () => saved,
      save: (choice) => {
        saved = choice;
      },
    },
    idleMs: opts.idleMs ?? 60_000,
  };
  const runtime = new AsrRuntime(deps);
  const facts: Record<string, string | number> = {};
  const hooks: TranscriberHooks = {
    onUnavailable: vi.fn(),
    onFacts: (f) => Object.assign(facts, f),
  };
  const alive = () => workers.filter((w) => !w.terminated).length;
  return { runtime, log, workers, hooks, facts, alive, saved: () => saved };
}

const signal = () => new AbortController().signal;
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("AsrRuntime", () => {
  it("without the WebGPU build: WASM, warmed up with one window before any session", async () => {
    const { runtime, log, hooks, facts } = setup({ build: "plain" });
    runtime.warm();
    await vi.waitFor(() => expect(log).toEqual(["load wasm"]));
    const transcriber = runtime.createTranscriber(hooks);
    expect(await transcriber.transcribe(new Float32Array(4), "en", signal())).toBe(PROBE_CLIP.text);
    expect(facts["asr.backend"]).toBe("wasm (no-webgpu-runtime)");
    expect(facts["asr.loadMs"]).toEqual(expect.any(Number));
    expect(facts["asr.windowMs"]).toBe("last 2000, median 2000 (1)");
    expect(log).toEqual(["load wasm"]); // one load, no probe
  });

  it("measures both backends once, one worker at a time, and keeps WebGPU when it wins", async () => {
    const { runtime, log, hooks, facts, saved } = setup({});
    const transcriber = runtime.createTranscriber(hooks);
    await transcriber.transcribe(new Float32Array(4), "en", signal());
    expect(log).toEqual([
      "load wasm",
      "terminate wasm",
      "load webgpu",
      "terminate webgpu",
      "load webgpu",
    ]);
    expect(saved()).toMatchObject({
      backend: "webgpu",
      why: "webgpu-faster",
      wasmMs: 2_000,
      webgpuMs: 400,
    });
    expect(facts["asr.backend"]).toBe("webgpu (webgpu-faster: webgpu 400 vs wasm 2000 ms)");
  });

  it("stays on WASM when WebGPU is wrong or there is no adapter", async () => {
    const wrong = setup({ script: { webgpu: { ms: 100, text: " you you you" } } });
    await wrong.runtime
      .createTranscriber(wrong.hooks)
      .transcribe(new Float32Array(1), "en", signal());
    expect(wrong.saved()).toMatchObject({ backend: "wasm", why: "webgpu-wrong" });
    expect(wrong.log.at(-1)).toBe("load wasm");

    const none = setup({ adapter: false });
    await none.runtime
      .createTranscriber(none.hooks)
      .transcribe(new Float32Array(1), "en", signal());
    expect(none.log).toEqual(["load wasm"]);
    expect(none.saved()).toBeUndefined(); // not a measurement: checked again next time
  });

  it("a remembered choice skips the probe", async () => {
    const { runtime, log, hooks } = setup({ saved: { backend: "webgpu", why: "webgpu-faster" } });
    await runtime.createTranscriber(hooks).transcribe(new Float32Array(1), "en", signal());
    expect(log).toEqual(["load webgpu"]);
  });

  it("WebGPU crashing later falls back to WASM for good, the session keeps its model", async () => {
    const { runtime, log, hooks, saved } = setup({
      saved: { backend: "webgpu", why: "webgpu-faster" },
      script: { webgpu: { ms: 400, crashAt: 2 } }, // window 1 = warm-up, 2 = first real one
    });
    const transcriber = runtime.createTranscriber(hooks);
    await expect(transcriber.transcribe(new Float32Array(1), "en", signal())).rejects.toMatchObject(
      {
        code: "crashed",
      },
    );
    expect(await transcriber.transcribe(new Float32Array(1), "en", signal())).toBe(PROBE_CLIP.text);
    expect(saved()).toMatchObject({ backend: "wasm", why: "webgpu-failed" });
    expect(log).toEqual(["load webgpu", "terminate webgpu", "load wasm"]);
    expect(hooks.onUnavailable).not.toHaveBeenCalled();
  });

  it("WebGPU failing to load falls back to WASM too", async () => {
    const { runtime, log, hooks } = setup({
      saved: { backend: "webgpu", why: "webgpu-faster" },
      script: { webgpu: { ms: 1, load: "fail" } },
    });
    await runtime.createTranscriber(hooks).transcribe(new Float32Array(1), "en", signal());
    expect(log).toEqual(["load webgpu", "terminate webgpu", "load wasm"]);
  });

  it("WASM crashing ends speech recognition for the session: says so, no reload per window", async () => {
    const { runtime, log, hooks } = setup({
      build: "plain",
      script: { wasm: { ms: 1, crashAt: 2 } },
    });
    const transcriber = runtime.createTranscriber(hooks);
    await expect(transcriber.transcribe(new Float32Array(1), "en", signal())).rejects.toThrow();
    await settle();
    expect(hooks.onUnavailable).toHaveBeenCalled();
    await expect(transcriber.transcribe(new Float32Array(1), "en", signal())).rejects.toThrow();
    expect(log).toEqual(["load wasm", "terminate wasm"]);
  });

  it("a model that cannot load says so", async () => {
    const { runtime, hooks } = setup({ build: "plain", script: { wasm: { ms: 1, load: "fail" } } });
    const transcriber = runtime.createTranscriber(hooks);
    await vi.waitFor(() => expect(hooks.onUnavailable).toHaveBeenCalled());
    await expect(transcriber.transcribe(new Float32Array(1), "en", signal())).rejects.toThrow();
  });

  it("frees the worker when idle after the last session, and on release", async () => {
    vi.useFakeTimers();
    try {
      const { runtime, hooks, alive } = setup({ build: "plain", idleMs: 1_000 });
      const transcriber = runtime.createTranscriber(hooks);
      await transcriber.transcribe(new Float32Array(1), "en", signal());
      await vi.advanceTimersByTimeAsync(5_000);
      expect(alive()).toBe(1); // a session holds it
      await transcriber.dispose();
      await vi.advanceTimersByTimeAsync(1_001);
      expect(alive()).toBe(0);

      runtime.warm();
      await vi.advanceTimersByTimeAsync(10);
      expect(alive()).toBe(1);
      runtime.release();
      await vi.advanceTimersByTimeAsync(10);
      expect(alive()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("a release during loading drops the late model", async () => {
    const { runtime, alive } = setup({ build: "plain" });
    runtime.warm();
    runtime.release();
    await settle();
    await settle();
    expect(alive()).toBe(0);
  });

  it("a release in the middle of the probe frees every worker and remembers nothing", async () => {
    const { runtime, log, alive, saved } = setup({ script: { webgpu: { ms: 1, load: "never" } } });
    runtime.warm();
    await vi.waitFor(() => expect(log).toContain("load webgpu"));
    expect(alive()).toBe(1);
    runtime.release();
    await settle();
    expect(alive()).toBe(0);
    expect(saved()).toBeUndefined(); // not mistaken for a WebGPU failure
  });

  it("deleting the model during a session is not reported as a failure", async () => {
    const { runtime, hooks } = setup({
      build: "plain",
      script: { wasm: { ms: 1, load: "never" } },
    });
    runtime.createTranscriber(hooks);
    await settle();
    runtime.reset();
    await settle();
    expect(hooks.onUnavailable).not.toHaveBeenCalled();
  });

  it("out of memory: no reload on warm-up (page shown again), only for a new session", async () => {
    const { runtime, log, hooks } = setup({
      build: "plain",
      script: { wasm: { ms: 1, crashAt: 2, error: "memory" } },
    });
    const transcriber = runtime.createTranscriber(hooks);
    await expect(transcriber.transcribe(new Float32Array(1), "en", signal())).rejects.toMatchObject(
      {
        code: "memory",
      },
    );
    expect(hooks.onUnavailable).toHaveBeenCalled();
    runtime.warm();
    await settle();
    expect(log).toEqual(["load wasm", "terminate wasm"]);
    runtime.createTranscriber(hooks);
    await vi.waitFor(() => expect(log.at(-1)).toBe("load wasm"));
  });
});
