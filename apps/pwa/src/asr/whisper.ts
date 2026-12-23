import { asrModel, WHISPER_TINY } from "@lumiglot/sync";
import {
  configureRuntime,
  dropWasmBinary,
  importRuntime,
  MODEL_DTYPE,
  type ModelTranscriber,
  type Runtime,
  type RuntimeChoice,
  SESSION_OPTIONS,
  textOf,
  type VerifiedFiles,
} from "./runtime-config";
import type { LoadStage } from "./worker-protocol";

export type {
  AsrBackend,
  ModelTranscriber,
  Runtime,
  RuntimeChoice,
  VerifiedFiles,
} from "./runtime-config";
export { importRuntime } from "./runtime-config";

/** ≤ 12 s of speech is ~40 words; the cap stops Whisper's repetition loops on noise (ADR-0004). */
const MAX_NEW_TOKENS = 96;

/** Whisper takes the language of the film; BCP 47 "en-US" → "en". */
const whisperLanguage = (tag: string): string => (tag.split("-")[0] ?? tag).toLowerCase();

/**
 * `siteBase`: absolute URL of the app root, ending in "/". WebGPU only runs on the asyncify build
 * (the plain one is CPU only); the same 66 MB model files serve both backends.
 */
export async function createWhisperTranscriber(
  bundle: VerifiedFiles,
  siteBase: string,
  choice: RuntimeChoice = { backend: "wasm", build: "plain" },
  loadRuntime: () => Promise<Runtime> = importRuntime,
  onStage: (stage: LoadStage) => void = () => undefined,
): Promise<ModelTranscriber> {
  if (choice.backend === "webgpu" && choice.build !== "asyncify") {
    throw new Error("WebGPU needs the asyncify onnxruntime build");
  }
  const model = asrModel(WHISPER_TINY);
  const runtime = await loadRuntime();
  onStage("read-files");
  await configureRuntime(runtime, model, bundle, siteBase, choice.build, onStage);
  const asr = await runtime.pipeline("automatic-speech-recognition", model.repo, {
    device: choice.backend,
    dtype: MODEL_DTYPE,
    revision: model.revision,
    session_options: SESSION_OPTIONS,
  });
  dropWasmBinary(runtime);
  return {
    async transcribe(pcm, language, signal) {
      if (signal.aborted) throw new Error("aborted");
      const output: unknown = await asr(pcm, {
        language: whisperLanguage(language),
        task: "transcribe",
        max_new_tokens: MAX_NEW_TOKENS,
      });
      if (signal.aborted) throw new Error("aborted");
      return textOf(output);
    },
    async dispose() {
      await asr.dispose();
    },
  };
}
