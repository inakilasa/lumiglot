/// Same-origin module worker that runs the speech model (Whisper, ADR-0004; Moonshine, ADR-0007;
/// Citrinet, ADR-0022) off the main thread (M7b-T7). One model per worker: the page starts a new worker to switch.
/// It reads model bytes only through the verifying `ModelStore` (re-hashed on every read), never
/// downloads, and cannot create blob: scripts or nested workers (`worker-lockdown.ts`).
// biome-ignore assist/source/organizeImports: the lockdown must be the first module evaluated.
import "./worker-lockdown-run";
import { type AsrModelId, asrModel } from "@lumiglot/sync";
import { AsrBundle } from "./asr-bundle";
import { cacheStoragePort } from "./cache-storage";
import { createCitrinetTranscriber } from "./citrinet";
import { createMoonshineTranscriber } from "./moonshine";
import { sha256Hex } from "./sha256";
import { type AsrBackend, createWhisperTranscriber, type ModelTranscriber } from "./whisper";
import {
  type FromWorker,
  failureOf,
  type LoadStage,
  type ToWorker,
  toWorker,
} from "./worker-protocol";

interface WorkerScope {
  postMessage(message: FromWorker): void;
  addEventListener(type: "message", listener: (event: MessageEvent<unknown>) => void): void;
}
const scope = globalThis as unknown as WorkerScope;
const siteBase = new URL(import.meta.env.BASE_URL, globalThis.location.href).href;

let model: Promise<ModelTranscriber> | undefined;
/** One job at a time: onnxruntime sessions are not re-entrant. */
let queue: Promise<unknown> = Promise.resolve();
/** Windows the page gave up on before they started (bounded: ids are removed when reached). */
const cancelled = new Set<number>();

async function load(backend: AsrBackend, id: AsrModelId): Promise<ModelTranscriber> {
  const bundle = new AsrBundle(
    {
      fetch: () => Promise.reject(new Error("the speech worker never downloads")),
      cache: cacheStoragePort(),
      sha256: sha256Hex,
    },
    siteBase,
  );
  const build = await bundle.installedBuild();
  if (!build) throw new Error("speech runtime not downloaded");
  if (backend === "webgpu" && build !== "asyncify") throw new Error("no WebGPU runtime");
  const files = { model: bundle.model(id), runtime: bundle.runtime(build) };
  const stage = (at: LoadStage) => scope.postMessage({ type: "stage", stage: at });
  const { family } = asrModel(id);
  if (family !== "whisper" && backend !== "wasm") throw new Error(`${family} runs on WASM only`);
  if (family === "moonshine") {
    return createMoonshineTranscriber(files, siteBase, build, undefined, stage);
  }
  if (family === "citrinet") {
    return createCitrinetTranscriber(id, files, siteBase, build, undefined, stage);
  }
  return createWhisperTranscriber(files, siteBase, { backend, build }, undefined, stage);
}

async function handle(message: Exclude<ToWorker, { type: "cancel" }>): Promise<void> {
  const started = performance.now();
  if (message.type === "load") {
    if (model) return; // one backend per worker: the page starts a new worker to switch
    model = load(message.backend, message.model);
    try {
      await model;
      scope.postMessage({ type: "loaded", backend: message.backend, ms: elapsed(started) });
    } catch (error) {
      scope.postMessage({ type: "load-failed", backend: message.backend, error: failureOf(error) });
    }
    return;
  }
  const { id, pcm, language } = message;
  if (cancelled.delete(id)) return;
  try {
    if (!model) throw new Error("model not loaded");
    const text = await (await model).transcribe(pcm, language, new AbortController().signal);
    scope.postMessage({ type: "result", id, text: text.slice(0, 4_000), ms: elapsed(started) });
  } catch (error) {
    scope.postMessage({ type: "failed", id, error: failureOf(error) });
  }
}

const elapsed = (since: number) => Math.max(0, performance.now() - since);

scope.addEventListener("message", (event) => {
  const parsed = toWorker.safeParse(event.data);
  if (!parsed.success) return; // only our page talks to this worker; ignore anything malformed
  const message = parsed.data;
  if (message.type === "cancel") {
    if (cancelled.size < 1_000) cancelled.add(message.id);
    return;
  }
  queue = queue.then(() => handle(message));
});
