// Build-time mirror of the on-device ASR bundle (ADR-0004 decision 5, M5-T6).
// Usage: node scripts/fetch-asr-model.mjs <outDir>   (outDir = apps/pwa/dist)
// Downloads the pinned files of every speech model (and makes the Citrinet files from theirs, ADR-0022), the onnxruntime-web WASM and the licence
// notices, checks every SHA-256 and size against packages/sync/src/asr-manifest.json, and writes them
// under <outDir>/asr/<model dir> (Whisper: model/, Moonshine: models/moonshine-tiny/, ADR-0007),
// <outDir>/asr/ort and <outDir>/asr/licenses. Any mismatch aborts: nothing unverified is published.
// Nothing is committed to git; tests and CI test jobs never run this.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { sentencePieces, shrinkOnnx } from "./lib/shrink-onnx.ts";

const manifest = JSON.parse(
  readFileSync(new URL("../packages/sync/src/asr-manifest.json", import.meta.url), "utf8"),
);
const outDir = process.argv[2];
if (!outDir) throw new Error("usage: node scripts/fetch-asr-model.mjs <outDir>");

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

async function downloadOnce(url) {
  const response = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(180_000) });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

/** Retries transient network errors only; a hash mismatch (checked by the caller) is never retried. */
async function download(url) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await downloadOnce(url);
    } catch (error) {
      if (attempt === 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, 2000 * attempt));
    }
  }
}

const SAFE_DIR = /^[a-z0-9-]+(?:\/[a-z0-9.-]+)*$/;
function safeDir(dir) {
  if (!SAFE_DIR.test(dir) || dir.split("/").some((part) => part === "." || part === "..")) {
    throw new Error(`unsafe model folder: ${dir}`);
  }
  if (["ort", "licenses"].includes(dir.split("/")[0])) throw new Error(`reserved folder: ${dir}`);
  return dir;
}

const SAFE_PATH = /^[A-Za-z0-9_][A-Za-z0-9_.-]*(?:\/[A-Za-z0-9_][A-Za-z0-9_.-]*)*$/;
function safeRelative(path) {
  if (!SAFE_PATH.test(path) || path.split("/").includes("..")) {
    throw new Error(`unsafe manifest path: ${path}`);
  }
  return path;
}

function check(label, bytes, entry) {
  if (bytes.length !== entry.bytes)
    throw new Error(`${label}: size ${bytes.length} != ${entry.bytes}`);
  if (sha256(bytes) !== entry.sha256) throw new Error(`${label}: SHA-256 mismatch`);
}

function write(dir, path, bytes) {
  const target = join(outDir, "asr", dir, safeRelative(path));
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, bytes);
}

/** Files the app does not use as published: made here from the pinned original (ADR-0022). */
const BUILDS = { "shrink-onnx": shrinkOnnx, "sentence-pieces": sentencePieces };
function built(file, source) {
  const build = BUILDS[file.build];
  if (!build) throw new Error(`${file.path}: unknown build step ${file.build}`);
  check(`${file.path} (original)`, source, { bytes: file.sourceBytes, sha256: file.sourceSha256 });
  return build(source);
}

for (const a of manifest.models)
  for (const b of manifest.models)
    if (a !== b && `${b.dir}/`.startsWith(`${a.dir}/`))
      throw new Error(`folders overlap: ${a.dir}`);

for (const model of manifest.models) {
  const dir = safeDir(model.dir);
  for (const file of model.files) {
    if (!file.url.includes(`/${model.repo}/resolve/${model.revision}/`)) {
      throw new Error(
        `${model.id}/${file.path}: URL not pinned to ${model.repo}@${model.revision}`,
      );
    }
    const source = await download(file.url);
    const bytes = file.build ? built(file, source) : source;
    check(file.path, bytes, file);
    write(dir, file.path, bytes);
    console.log(`${dir}/${file.path} ok`);
  }
}

for (const file of manifest.notices) {
  const bytes = await download(file.url);
  check(file.path, bytes, file);
  write("licenses", file.path, bytes);
}

const scratch = mkdtempSync(join(tmpdir(), "asr-ort-"));
try {
  const tarball = await download(manifest.runtime.tarball);
  if (sha256(tarball) !== manifest.runtime.tarballSha256)
    throw new Error("onnxruntime-web tarball: SHA-256 mismatch");
  writeFileSync(join(scratch, "ort.tgz"), tarball);
  const members = manifest.runtime.files.map((file) => file.member);
  for (const member of members) {
    if (!member.startsWith("package/dist/")) throw new Error(`unexpected tar member: ${member}`);
    safeRelative(member);
  }
  execFileSync("tar", [
    "-xzf",
    join(scratch, "ort.tgz"),
    "-C",
    scratch,
    "--no-same-owner",
    "--",
    ...members,
  ]);
  for (const file of manifest.runtime.files) {
    const extracted = join(scratch, file.member);
    if (!lstatSync(extracted).isFile()) throw new Error(`${file.member}: not a regular file`);
    const bytes = new Uint8Array(readFileSync(extracted));
    check(file.path, bytes, file);
    write("ort", file.path, bytes);
    console.log(`ort/${file.path} ok`);
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
}

const whisper = manifest.models.find((m) => m.family === "whisper");
const moonshine = manifest.models.find((m) => m.family === "moonshine");
const citrinet = manifest.models.filter((m) => m.family === "citrinet");
if (!whisper || !moonshine || citrinet.length === 0)
  throw new Error("manifest lacks a model the notice names");
writeFileSync(
  join(outDir, "asr", "licenses", "NOTICE.txt"),
  [
    "On-device speech recognition files mirrored from their upstream releases, unmodified except Citrinet (see below).",
    `Whisper tiny weights: (c) 2022 OpenAI, MIT licence (whisper-LICENSE.txt); also tagged Apache-2.0 on Hugging Face (openai/whisper-tiny).`,
    `ONNX conversion: Xenova/whisper-tiny rev ${whisper.revision}, Apache-2.0 (transformers.js-LICENSE.txt has the Apache text).`,
    "Moonshine tiny (English) weights: (c) 2025 Useful Sensors, Inc. (dba Moonshine AI), MIT licence (moonshine-LICENSE.txt, SECTION 1; English Tiny is not on its Community License list; model card moonshine-tiny-README.md: license mit).",
    `ONNX conversion: onnx-community/moonshine-tiny-ONNX rev ${moonshine.revision}, MIT (model card moonshine-tiny-ONNX-README.md: license mit, base_model UsefulSensors/moonshine-tiny).`,
    ...citrinet.map(
      (m) =>
        `Citrinet 512 (${m.languages.join(", ")}): ${m.repo} rev ${m.revision}, (c) Neongecko.com Inc., BSD-3-Clause (citrinet-LICENSE.txt, model card citrinet-${m.languages[0]}-README.md). Fine-tuned from stt_en_citrinet_512_gamma_0_25 by NVIDIA, CC-BY-4.0 (https://creativecommons.org/licenses/by/4.0/). Changed here: convolution weights stored as 8-bit integers, tokenizer reduced to its list of word pieces (scripts/lib/shrink-onnx.ts).`,
    ),
    `transformers.js: (c) Hugging Face, Apache-2.0. ${manifest.runtime.package}: (c) Microsoft, MIT (onnxruntime-LICENSE.txt); third-party notices in onnxruntime-ThirdPartyNotices.txt.`,
    "",
  ].join("\n"),
);
console.log("asr bundle verified");
