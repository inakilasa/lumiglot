import manifestJson from "./asr-manifest.json";

/** One pinned file of the on-device ASR bundle (ADR-0004 decision 5). */
export interface AsrFile {
  /** Path below the bundle's own folder, e.g. `onnx/encoder_model.onnx`. */
  readonly path: string;
  readonly sha256: string;
  readonly bytes: number;
}

/** Ids of the speech models the app can download (ADR-0004 Whisper, 0007 Moonshine, 0022 Citrinet). */
export const ASR_MODEL_IDS = [
  "whisper-tiny-fp32enc-q8dec",
  "moonshine-tiny-fp32enc-q8dec",
  "citrinet-fr-int8w",
  "citrinet-it-int8w",
  "citrinet-es-int8w",
] as const;
export type AsrModelId = (typeof ASR_MODEL_IDS)[number];
export const WHISPER_TINY = "whisper-tiny-fp32enc-q8dec" satisfies AsrModelId;
export const MOONSHINE_TINY = "moonshine-tiny-fp32enc-q8dec" satisfies AsrModelId;
export const CITRINET_FR = "citrinet-fr-int8w" satisfies AsrModelId;
export const CITRINET_IT = "citrinet-it-int8w" satisfies AsrModelId;
export const CITRINET_ES = "citrinet-es-int8w" satisfies AsrModelId;
const ASR_FAMILIES = ["whisper", "moonshine", "citrinet"] as const;
export type AsrFamily = (typeof ASR_FAMILIES)[number];

export interface AsrModel {
  readonly id: AsrModelId;
  readonly family: AsrFamily;
  /** Primary language subtags it transcribes, or "*" (multilingual). */
  readonly languages: "*" | readonly string[];
  /**
   * Folder below `<base>/asr/`: Whisper keeps `model` (where installs before ADR-0007 stored it,
   * so they keep working without a new download); every other model has its own folder.
   */
  readonly dir: string;
  readonly repo: string;
  readonly revision: string;
  readonly files: readonly AsrFile[];
}

export interface AsrManifest {
  readonly models: readonly AsrModel[];
  /** onnxruntime-web files, served from `<base>/asr/ort/`, shared by every model. */
  readonly runtimeFiles: readonly AsrFile[];
}

const SHA256 = /^[0-9a-f]{64}$/;
/** Allowlist: plain segments only (no "%2e%2e", "//", leading "." or "/"). */
const SAFE_PATH = /^[A-Za-z0-9_][A-Za-z0-9_.-]*(?:\/[A-Za-z0-9_][A-Za-z0-9_.-]*)*$/;
const SAFE_DIR = /^[a-z0-9-]+(?:\/[a-z0-9.-]+)*$/;

export function toFiles(files: readonly AsrFile[]): AsrFile[] {
  const paths = new Set(files.map((file) => file.path));
  if (paths.size !== files.length) throw new Error("Duplicate ASR manifest path");
  return files.map(({ path, sha256, bytes }) => {
    if (!SHA256.test(sha256) || !Number.isInteger(bytes) || bytes <= 0) {
      throw new Error(`Invalid ASR manifest entry: ${path}`);
    }
    if (!SAFE_PATH.test(path) || path.split("/").includes("..")) {
      throw new Error(`Unsafe ASR manifest path: ${path}`);
    }
    return { path, sha256, bytes };
  });
}

export interface ModelJson {
  readonly id: string;
  readonly family: string;
  readonly languages: string | readonly unknown[];
  readonly dir: string;
  readonly repo: string;
  readonly revision: string;
  readonly files: readonly AsrFile[];
}

/** Primary subtags such as "en": a non-empty list of lowercase 2–3 letter codes. */
function toLanguages(languages: unknown): string[] | undefined {
  if (!Array.isArray(languages) || languages.length === 0) return undefined;
  const codes: string[] = [];
  for (const code of languages) {
    if (typeof code !== "string" || !/^[a-z]{2,3}$/.test(code)) return undefined;
    codes.push(code);
  }
  return codes;
}

const isModelId = (id: string): id is AsrModelId =>
  (ASR_MODEL_IDS as readonly string[]).includes(id);

const isFamily = (family: string): family is AsrFamily =>
  (ASR_FAMILIES as readonly string[]).includes(family);

function toModel(json: ModelJson): AsrModel {
  const { id, family, languages, dir } = json;
  if (!isModelId(id)) throw new Error(`Unknown ASR model: ${id}`);
  if (!isFamily(family)) throw new Error(`Unknown family: ${family}`);
  const langs = languages === "*" ? "*" : toLanguages(languages);
  if (!langs) throw new Error(`Bad languages: ${id}`);
  if (!SAFE_DIR.test(dir) || dir.split("/").some((part) => part === "." || part === "..")) {
    throw new Error(`Unsafe ASR model folder: ${dir}`);
  }
  if (!/^[0-9a-f]{40}$/.test(json.revision)) throw new Error(`Unpinned revision: ${id}`);
  return {
    id,
    family,
    languages: langs,
    dir,
    repo: json.repo,
    revision: json.revision,
    files: toFiles(json.files),
  };
}

/** Folders must not nest or reuse the runtime's (deleting one model never touches other files). */
function checkFolders(models: readonly AsrModel[]): void {
  const reserved = ["ort", "licenses"];
  for (const a of models) {
    if (reserved.includes(a.dir.split("/")[0] ?? "")) throw new Error(`Reserved folder: ${a.dir}`);
    for (const b of models)
      if (a !== b && `${b.dir}/`.startsWith(`${a.dir}/`)) {
        throw new Error(`ASR model folders overlap: ${a.dir}, ${b.dir}`);
      }
  }
}

export interface AsrManifestJson {
  readonly models: readonly ModelJson[];
  readonly runtime: { readonly files: readonly AsrFile[] };
}

/** Checks `json` (ids known, unique and all present; safe paths; pinned revisions). */
export function parseAsrManifest(json: AsrManifestJson): AsrManifest {
  const models = json.models.map(toModel);
  const ids = new Set(models.map((model) => model.id));
  if (ids.size !== models.length) throw new Error("Duplicate ASR model id");
  const missing = ASR_MODEL_IDS.filter((id) => !ids.has(id));
  if (missing.length > 0) throw new Error(`ASR manifest lacks ${missing.join(", ")}`);
  checkFolders(models);
  return { models, runtimeFiles: toFiles(json.runtime.files) };
}

/** Hashes pinned in git (`asr-manifest.json`); the Pages build and the app both check them. */
export const ASR_MANIFEST: AsrManifest = parseAsrManifest(manifestJson);

/** The model `id` of `manifest` (throws if absent: ids are a closed set). */
export function asrModel(id: AsrModelId, manifest: AsrManifest = ASR_MANIFEST): AsrModel {
  const model = manifest.models.find((candidate) => candidate.id === id);
  if (!model) throw new Error(`ASR manifest lacks ${id}`);
  return model;
}

export function totalBytes(files: readonly AsrFile[]): number {
  return files.reduce((sum, file) => sum + file.bytes, 0);
}
