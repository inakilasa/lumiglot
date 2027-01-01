import {
  type AsrModelId,
  asrModel,
  ctcText,
  logMel,
  MEL_BANDS,
  MOONSHINE_MIN_AUDIO_MS,
  MOONSHINE_TEXT_WINDOWS,
  parsePieces,
} from "@lumiglot/sync";
import type { OrtBuild } from "./asr-bundle";
import {
  configureWasm,
  type ModelTranscriber,
  SESSION_OPTIONS,
  type VerifiedFiles,
  type WasmSettings,
} from "./runtime-config";
import type { LoadStage } from "./worker-protocol";

/** onnxruntime-web by itself (the same version transformers.js uses), loaded on demand. */
export type Ort = Pick<
  typeof import("onnxruntime-web/wasm"),
  "env" | "InferenceSession" | "Tensor"
>;
const importOrt = (): Promise<Ort> => import("onnxruntime-web/wasm");

const MIN_SAMPLES = MOONSHINE_MIN_AUDIO_MS * 16;
const primary = (tag: string): string => (tag.split("-")[0] ?? "").toLowerCase();

/**
 * Citrinet (ADR-0022): one light model per language (French, Italian, Spanish), on WASM only. A plain
 * convolutional network whose cost and memory follow the window's length; its text cannot run
 * longer than the audio. A film in another language abstains, as does a window under 1 s.
 */
export async function createCitrinetTranscriber(
  id: AsrModelId,
  bundle: VerifiedFiles,
  siteBase: string,
  build: OrtBuild = "plain",
  loadOrt: () => Promise<Ort> = importOrt,
  onStage: (stage: LoadStage) => void = () => undefined,
): Promise<ModelTranscriber> {
  const { languages } = asrModel(id);
  const ort = await loadOrt();
  onStage("read-files");
  const wasm = ort.env.wasm as WasmSettings;
  await configureWasm(wasm, bundle, siteBase, build);
  const pieces = parsePieces(new TextDecoder().decode(await bundle.model.read("pieces.txt")));
  const model = await bundle.model.read("model.onnx");
  onStage("create-session");
  const session = await ort.InferenceSession.create(model, {
    ...SESSION_OPTIONS,
    executionProviders: ["wasm"],
  });
  delete wasm.wasmBinary; // compiled: holding the bytes keeps 14 MB for nothing
  return {
    windows: MOONSHINE_TEXT_WINDOWS,
    async transcribe(pcm, language, signal) {
      if (signal.aborted) throw new Error("aborted");
      if (pcm.length < MIN_SAMPLES || !languages.includes(primary(language))) return "";
      const { data, frames } = logMel(pcm);
      const { logprobs } = await session.run({
        audio_signal: new ort.Tensor("float32", data, [1, MEL_BANDS, frames]),
        length: new ort.Tensor("int64", BigInt64Array.from([BigInt(frames)]), [1]),
      });
      if (signal.aborted) throw new Error("aborted");
      if (!(logprobs?.data instanceof Float32Array)) throw new Error("unexpected model output");
      return ctcText(logprobs.data, pieces);
    },
    dispose: () => session.release(),
  };
}
