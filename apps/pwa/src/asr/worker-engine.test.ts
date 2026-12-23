import { WHISPER_TINY } from "@lumiglot/sync";
import { describe, expect, it, vi } from "vitest";
import { AsrWorkerError, WorkerEngine, type WorkerLike } from "./worker-engine";
import type { ToWorker } from "./worker-protocol";

type Listener = (event: Event) => void;

class FakeWorker implements WorkerLike {
  readonly sent: { message: ToWorker; transfer: Transferable[] }[] = [];
  readonly listeners: Record<string, Listener[]> = {};
  terminated = false;
  postMessage(message: ToWorker, transfer: Transferable[]) {
    this.sent.push({ message, transfer });
  }
  terminate() {
    this.terminated = true;
  }
  addEventListener(type: string, listener: Listener) {
    const list = this.listeners[type] ?? [];
    list.push(listener);
    this.listeners[type] = list;
  }
  emit(type: string, event: Event) {
    for (const listener of this.listeners[type] ?? []) listener(event);
  }
  reply(data: unknown) {
    this.emit("message", new MessageEvent("message", { data }));
  }
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function setup(timeoutMs = 1_000) {
  const worker = new FakeWorker();
  const onCrash = vi.fn();
  const engine = new WorkerEngine(() => worker, "wasm", onCrash, timeoutMs);
  return { worker, engine, onCrash };
}

describe("WorkerEngine", () => {
  it("passes load stages on (crash guard) and rejects an unknown stage as a crash", async () => {
    const { worker, engine, onCrash } = setup();
    const stages: string[] = [];
    engine.onStage((stage) => stages.push(stage));
    const loaded = engine.load(WHISPER_TINY);
    worker.reply({ type: "stage", stage: "read-files" });
    worker.reply({ type: "stage", stage: "create-session" });
    worker.reply({ type: "loaded", backend: "wasm", ms: 5 });
    expect(await loaded).toBe(5);
    expect(stages).toEqual(["read-files", "create-session"]);
    worker.reply({ type: "stage", stage: "<img>" });
    expect(onCrash).toHaveBeenCalledWith("crashed");
  });

  it("loads, then transcribes a transferred copy of the samples", async () => {
    const { worker, engine } = setup();
    const loaded = engine.load(WHISPER_TINY);
    expect(worker.sent[0]?.message).toEqual({ type: "load", backend: "wasm", model: WHISPER_TINY });
    worker.reply({ type: "loaded", backend: "wasm", ms: 120 });
    expect(await loaded).toBe(120);

    const pcm = new Float32Array([0.1, 0.2]);
    const result = engine.transcribe(pcm, "en");
    const sent = worker.sent[1];
    expect(sent?.message).toMatchObject({ type: "transcribe", id: 1, language: "en" });
    expect(sent?.transfer[0]).not.toBe(pcm.buffer); // the caller keeps its own samples
    expect(pcm.length).toBe(2);
    worker.reply({ type: "result", id: 1, text: " hello", ms: 900 });
    expect(await result).toEqual({ text: " hello", ms: 900 });
  });

  it("reports a load failure by code", async () => {
    const { worker, engine } = setup();
    const loaded = engine.load(WHISPER_TINY);
    worker.reply({ type: "load-failed", backend: "wasm", error: "memory" });
    await expect(loaded).rejects.toMatchObject({ code: "memory" });
  });

  it("rejects an aborted request at once and ignores its late answer", async () => {
    const { worker, engine } = setup();
    const stop = new AbortController();
    const result = engine.transcribe(new Float32Array(1), "en", stop.signal);
    stop.abort();
    await expect(result).rejects.toMatchObject({ code: "aborted" });
    expect(worker.sent.at(-1)?.message).toEqual({ type: "cancel", id: 1 });
    worker.reply({ type: "result", id: 1, text: "late", ms: 1 });
    expect(engine.alive).toBe(true);
    await expect(
      engine.transcribe(new Float32Array(1), "en", AbortSignal.abort()),
    ).rejects.toBeInstanceOf(AsrWorkerError);
  });

  it("a crash fails every pending request and fires onCrash once", async () => {
    const { worker, engine, onCrash } = setup();
    const a = engine.transcribe(new Float32Array(1), "en");
    const b = engine.transcribe(new Float32Array(1), "en");
    worker.emit("error", new Event("error"));
    worker.emit("messageerror", new Event("messageerror"));
    await expect(a).rejects.toMatchObject({ code: "crashed" });
    await expect(b).rejects.toMatchObject({ code: "crashed" });
    expect(onCrash).toHaveBeenCalledTimes(1);
    expect(worker.terminated).toBe(true);
    await expect(engine.transcribe(new Float32Array(1), "en")).rejects.toMatchObject({
      code: "crashed",
    });
  });

  it("treats a malformed or oversized reply as a crash", async () => {
    const { worker, engine, onCrash } = setup();
    const result = engine.transcribe(new Float32Array(1), "en");
    worker.reply({ type: "result", id: 1, text: "x".repeat(10_000), ms: 1 });
    await expect(result).rejects.toMatchObject({ code: "crashed" });
    expect(onCrash).toHaveBeenCalledWith("crashed");
  });

  it("a hung worker times out and is terminated", async () => {
    vi.useFakeTimers();
    try {
      const { worker, engine, onCrash } = setup(5_000);
      const result = engine.transcribe(new Float32Array(1), "en");
      const settled = result.catch((error: unknown) => error);
      await vi.advanceTimersByTimeAsync(5_001);
      expect(await settled).toMatchObject({ code: "timeout" });
      expect(worker.terminated).toBe(true);
      expect(onCrash).toHaveBeenCalledWith("timeout");
    } finally {
      vi.useRealTimers();
    }
  });

  it("terminate frees the worker and fails pending requests as closed, without onCrash", async () => {
    const { worker, engine, onCrash } = setup();
    const result = engine.transcribe(new Float32Array(1), "en");
    engine.terminate();
    await expect(result).rejects.toMatchObject({ code: "closed" });
    await tick();
    expect(worker.terminated).toBe(true);
    expect(onCrash).not.toHaveBeenCalled();
  });

  it("the time-out counts from the last reply, so queued windows do not add up", async () => {
    vi.useFakeTimers();
    try {
      const { worker, engine, onCrash } = setup(5_000);
      const a = engine.transcribe(new Float32Array(1), "en");
      const b = engine.transcribe(new Float32Array(1), "en");
      await vi.advanceTimersByTimeAsync(4_000);
      worker.reply({ type: "result", id: 1, text: "a", ms: 4_000 });
      await vi.advanceTimersByTimeAsync(4_000); // 8 s after b was posted, 4 s after progress
      worker.reply({ type: "result", id: 2, text: "b", ms: 4_000 });
      expect((await a).text).toBe("a");
      expect((await b).text).toBe("b");
      expect(onCrash).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
