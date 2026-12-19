// Build-time mirror of the on-device ASR bundle (ADR-0004 decision 5, M5-T6).
// Usage: node scripts/fetch-asr-model.mjs <outDir>   (outDir = apps/pwa/dist)
// Downloads the pinned model files, the onnxruntime-web WASM and the licence notices, checks every
// SHA-256 and size against packages/sync/src/asr-manifest.json, and writes them under
// <outDir>/asr/{model,ort,licenses}. Any mismatch aborts: nothing unverified is ever published.
// Nothing is committed to git; tests and CI test jobs never run this.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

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

function safeRelative(path) {
  if (path.startsWith("/") || path.startsWith("-") || path.split("/").includes("..")) {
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

for (const file of manifest.model.files) {
  const bytes = await download(file.url);
  check(file.path, bytes, file);
  write("model", file.path, bytes);
  console.log(`model/${file.path} ok`);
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

writeFileSync(
  join(outDir, "asr", "licenses", "NOTICE.txt"),
  [
    "On-device speech recognition files mirrored unmodified from their upstream releases.",
    `Whisper tiny weights: (c) 2022 OpenAI, MIT licence (whisper-LICENSE.txt); also tagged Apache-2.0 on Hugging Face (openai/whisper-tiny).`,
    `ONNX conversion: Xenova/whisper-tiny rev ${manifest.model.revision}, Apache-2.0 (transformers.js-LICENSE.txt has the Apache text).`,
    `transformers.js: (c) Hugging Face, Apache-2.0. ${manifest.runtime.package}: (c) Microsoft, MIT (onnxruntime-LICENSE.txt); third-party notices in onnxruntime-ThirdPartyNotices.txt.`,
    "",
  ].join("\n"),
);
console.log("asr bundle verified");
