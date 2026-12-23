import { describe, expect, it } from "vitest";
import {
  ASR_MODEL_IDS,
  type AsrManifestJson,
  MOONSHINE_TINY,
  type ModelJson,
  parseAsrManifest,
  WHISPER_TINY,
} from "./asr-manifest";
import manifestJson from "./asr-manifest.json";

const file = { path: "a.json", sha256: "a".repeat(64), bytes: 1 };
const model = (over: Partial<ModelJson> = {}): ModelJson => ({
  id: WHISPER_TINY,
  family: "whisper",
  languages: "*",
  dir: "model",
  repo: "org/repo",
  revision: "0".repeat(40),
  files: [file],
  ...over,
});
const moon = (over: Partial<ModelJson> = {}) =>
  model({ id: MOONSHINE_TINY, family: "moonshine", languages: ["en"], dir: "models/m", ...over });
const parse = (models: ModelJson[]) =>
  parseAsrManifest({ models, runtime: { files: [file] } } satisfies AsrManifestJson);

describe("parseAsrManifest", () => {
  it("parses the bundled manifest: every known model once", () => {
    const parsed = parseAsrManifest(manifestJson);
    expect(parsed.models.map((m) => m.id).sort()).toEqual([...ASR_MODEL_IDS].sort());
  });

  it("accepts a well-formed pair", () => {
    expect(parse([model(), moon()]).models).toHaveLength(2);
  });

  it("rejects duplicate, missing and unknown ids", () => {
    expect(() => parse([model(), moon(), moon({ dir: "models/n" })])).toThrow("Duplicate");
    expect(() => parse([model()])).toThrow("lacks");
    expect(() => parse([model(), moon(), moon({ id: "other", dir: "x" })])).toThrow("Unknown");
  });

  it("rejects unknown families and bad language lists", () => {
    expect(() => parse([model({ family: "wav2vec" }), moon()])).toThrow("family");
    for (const languages of ["en", [], ["EN"], [1], ["english"]]) {
      expect(() => parse([model(), moon({ languages })]), String(languages)).toThrow("languages");
    }
  });

  it("rejects unsafe, reserved and overlapping folders", () => {
    for (const dir of ["../x", "models/..", "/abs", "Models", "models//m"]) {
      expect(() => parse([model(), moon({ dir })]), dir).toThrow("Unsafe");
    }
    expect(() => parse([model(), moon({ dir: "ort" })])).toThrow("Reserved");
    expect(() => parse([model(), moon({ dir: "licenses/m" })])).toThrow("Reserved");
    expect(() => parse([model(), moon({ dir: "model/m" })])).toThrow("overlap");
  });

  it("rejects an unpinned revision", () => {
    for (const revision of ["main", "abc123", "G".repeat(40)]) {
      expect(() => parse([model(), moon({ revision })]), revision).toThrow("Unpinned");
    }
  });
});
