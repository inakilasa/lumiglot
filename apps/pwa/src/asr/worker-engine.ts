import type { AsrModelId } from "@lumiglot/sync";
import type { AsrBackend } from "./whisper";
import {
  type FromWorker,
  fromWorker,
  type LoadStage,
  type ToWorker,
  type WorkerFailure,
} from "./worker-protocol";

/** The parts of `Worker` used here (a fake in tests). */
export interface WorkerLike {
  postMessage(message: ToWorker, transfer: Transferable[]): void;
  terminate(): void;
  addEventListener(type: "message" | "error" | "messageerror", listener: (e: Event) => void): void;
}

export type AsrWorkerErrorCode = WorkerFailure | "crashed" | "timeout" | "aborted" | "closed";

export class AsrWorkerError extends Error {
  constructor(readonly code: AsrWorkerErrorCode) {
    super(`speech worker: ${code}`);
    this.name = "AsrWorkerError";
  }
}

/**
 * No reply at all for this long while requests wait = a hung worker (phones: ~5 s per window).
 * Measured from the last reply, so a queue of windows does not add up against one budget.
 */
export const WORKER_TIMEOUT_MS = 90_000;

interface Pending {
  resolve(value: FromWorker): void;
  reject(error: AsrWorkerError): void;
}

/**
 * One worker holding one loaded model on one backend. Requests are answered by id; the worker's
 * replies are validated. A crash (error event, unreadable message, time-out) ends the worker:
 * every pending request fails with `crashed`/`timeout` and `onCrash` fires once. An aborted
 * request is rejected at once and cancelled in the worker if it has not started yet.
 */
export class WorkerEngine {
  private readonly worker: WorkerLike;
  private readonly pending = new Map<number, Pending>();
  private nextId = 1;
  private dead: AsrWorkerErrorCode | undefined;
  private watchdog: ReturnType<typeof setTimeout> | undefined;
  private readonly endListeners: (() => void)[] = [];
  private stageListener: ((stage: LoadStage) => void) | undefined;

  constructor(
    spawn: () => WorkerLike,
    readonly backend: AsrBackend,
    private readonly onCrash: (code: AsrWorkerErrorCode) => void = () => undefined,
    private readonly timeoutMs = WORKER_TIMEOUT_MS,
  ) {
    this.worker = spawn();
    this.worker.addEventListener("message", (event) => this.receive(event));
    this.worker.addEventListener("error", (event) => {
      event.preventDefault?.(); // reported as a fallback, not as an uncaught page error
      this.end("crashed");
    });
    this.worker.addEventListener("messageerror", () => this.end("crashed"));
  }

  /** Loads `model`; resolves with the load time in ms. Load uses request id 0. */
  async load(model: AsrModelId): Promise<number> {
    const reply = await this.request(0, { type: "load", backend: this.backend, model }, []);
    if (reply.type === "loaded") return reply.ms;
    throw new AsrWorkerError(reply.type === "load-failed" ? reply.error : "failed");
  }

  /** Transcribes a copy of `pcm` (the copy's buffer is transferred, the caller keeps its own). */
  async transcribe(
    pcm: Float32Array,
    language: string,
    signal?: AbortSignal,
  ): Promise<{ text: string; ms: number }> {
    if (signal?.aborted) throw new AsrWorkerError("aborted");
    const id = this.nextId++;
    const copy = pcm.slice();
    const reply = this.request(id, { type: "transcribe", id, pcm: copy, language }, [copy.buffer]);
    const onAbort = () => {
      this.settle(id, new AsrWorkerError("aborted"));
      if (!this.dead) this.worker.postMessage({ type: "cancel", id }, []);
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    try {
      const answer = await reply;
      if (answer.type === "result") return { text: answer.text, ms: answer.ms };
      throw new AsrWorkerError(answer.type === "failed" ? answer.error : "failed");
    } finally {
      signal?.removeEventListener("abort", onAbort);
    }
  }

  get alive(): boolean {
    return this.dead === undefined;
  }

  /** Called once when the worker ends (terminated, crashed or timed out). */
  onEnd(listener: () => void): void {
    if (this.dead) listener();
    else this.endListeners.push(listener);
  }

  /** Told where a load is (files read, ONNX sessions being created). */
  onStage(listener: (stage: LoadStage) => void): void {
    this.stageListener = listener;
  }

  /** Frees the worker and its model memory; pending requests fail with `closed`. */
  terminate(): void {
    this.stop("closed");
  }

  private request(id: number, message: ToWorker, transfer: Transferable[]): Promise<FromWorker> {
    if (this.dead) return Promise.reject(new AsrWorkerError(this.dead));
    return new Promise<FromWorker>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      if (!this.watchdog) this.arm();
      this.worker.postMessage(message, transfer);
    });
  }

  private receive(event: Event): void {
    const parsed = fromWorker.safeParse((event as MessageEvent<unknown>).data);
    if (!parsed.success) {
      this.end("crashed"); // our own worker never sends this
      return;
    }
    const reply = parsed.data;
    if (reply.type === "stage") {
      this.stageListener?.(reply.stage);
      this.arm(); // progress
      return;
    }
    const id = reply.type === "loaded" || reply.type === "load-failed" ? 0 : reply.id;
    this.settle(id, reply);
    this.arm(); // the worker made progress
  }

  private arm(): void {
    clearTimeout(this.watchdog);
    this.watchdog =
      this.pending.size > 0 && !this.dead
        ? setTimeout(() => this.end("timeout"), this.timeoutMs)
        : undefined;
  }

  private settle(id: number, outcome: FromWorker | AsrWorkerError): void {
    const waiting = this.pending.get(id);
    if (!waiting) return;
    this.pending.delete(id);
    if (this.pending.size === 0) this.arm();
    if (outcome instanceof AsrWorkerError) waiting.reject(outcome);
    else waiting.resolve(outcome);
  }

  private end(code: AsrWorkerErrorCode): void {
    if (this.stop(code)) this.onCrash(code);
  }

  /** Ends the worker once: false if it had already ended. */
  private stop(code: AsrWorkerErrorCode): boolean {
    if (this.dead) return false;
    this.dead = code;
    clearTimeout(this.watchdog);
    this.worker.terminate();
    const error = new AsrWorkerError(code);
    for (const id of [...this.pending.keys()]) this.settle(id, error);
    for (const listener of this.endListeners.splice(0)) listener();
    return true;
  }
}

/** The code of a worker error, undefined for anything else. */
export const workerErrorCode = (error: unknown): AsrWorkerErrorCode | undefined =>
  error instanceof AsrWorkerError ? error.code : undefined;
