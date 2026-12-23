import {
  asrModel,
  guardMoonshineText,
  MOONSHINE_TEXT_WINDOWS,
  MOONSHINE_TINY,
  moonshineTokenCap,
} from "@lumiglot/sync";
import type { OrtBuild } from "./asr-bundle";
import {
  configureRuntime,
  dropWasmBinary,
  importRuntime,
  MODEL_DTYPE,
  type ModelTranscriber,
  type Runtime,
  SESSION_OPTIONS,
  textOf,
  type VerifiedFiles,
} from "./runtime-config";
import type { LoadStage } from "./worker-protocol";

/** Moonshine tiny is English only (ADR-0007): any other film language abstains. */
const isEnglish = (tag: string): boolean => (tag.split("-")[0] ?? "").toLowerCase() === "en";

/**
 * Moonshine tiny (ADR-0007) in the same runtime and with the same verified files path as Whisper.
 * WASM only (no WebGPU measurement for it). Its encoder reads only the audio it gets, so the peak
 * and the time per window follow the window's length; the guards stop its known failures: windows
 * under 1 s are not transcribed, generation is capped at 6 tokens per second of audio, loops are
 * collapsed and text too long for the audio (invented on noise or music) abstains.
 */
export async function createMoonshineTranscriber(
  bundle: VerifiedFiles,
  siteBase: string,
  build: OrtBuild = "plain",
  loadRuntime: () => Promise<Runtime> = importRuntime,
  onStage: (stage: LoadStage) => void = () => undefined,
): Promise<ModelTranscriber> {
  const model = asrModel(MOONSHINE_TINY);
  const runtime = await loadRuntime();
  onStage("read-files");
  await configureRuntime(runtime, model, bundle, siteBase, build, onStage);
  const asr = await runtime.pipeline("automatic-speech-recognition", model.repo, {
    device: "wasm",
    dtype: MODEL_DTYPE,
    revision: model.revision,
    session_options: SESSION_OPTIONS,
  });
  dropWasmBinary(runtime);
  return {
    windows: MOONSHINE_TEXT_WINDOWS,
    async transcribe(pcm, language, signal) {
      if (signal.aborted) throw new Error("aborted");
      const cap = moonshineTokenCap(pcm.length);
      if (cap === 0 || !isEnglish(language)) return "";
      const output: unknown = await asr(pcm, { max_new_tokens: cap });
      if (signal.aborted) throw new Error("aborted");
      return guardMoonshineText(textOf(output), pcm.length);
    },
    async dispose() {
      await asr.dispose();
    },
  };
}
