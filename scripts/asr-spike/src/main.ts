// M5-T2 spike page: phone UI (mic) + `globalThis.asrBench` for the headless run. Benchmark only:
// audio stays in this tab, model weights come from huggingface.co (see README.md).
import {
  backendInfo,
  CONFIGS,
  configureRuntime,
  decode16k,
  type LoadedModel,
  loadModel,
  type ModelConfig,
  webgpuAdapter,
} from "./engine";
import { type FilmPlan, parseFilm, runFilm, type Utterance } from "./film";
import { median, round, wordErrorRate } from "./metrics";
import { recordSeconds } from "./record";
import { transcribeWindows } from "./windows";

const ORT_BASE = new URL("./ort/", document.baseURI).href;
export const READ_ALOUD =
  "The old lighthouse keeper climbed the narrow stairs every evening, lit the lamp, and wrote " +
  "a short note about the weather, the ships and the birds he had seen that day.";

function configById(id: string): ModelConfig {
  const config = CONFIGS.find((c) => c.id === id);
  if (!config) throw new Error(`unknown config ${id}`);
  return config;
}

/** Cold load (first download), then a warm load from the browser cache. */
async function loadTwice(config: ModelConfig) {
  const cold = await loadModel(config);
  await cold.dispose();
  const warm = await loadModel(config);
  return {
    model: warm,
    coldLoadMs: round(cold.loadMs),
    warmLoadMs: round(warm.loadMs),
    modelMB: round(warm.modelBytes / 1e6, 1),
  };
}

async function fetchFilm(base: string, condition: string, srt: string, utterances: Utterance[]) {
  const bytes = await (await fetch(`${base}film-${condition}.wav`)).arrayBuffer();
  return parseFilm(condition, await decode16k(bytes), srt, utterances);
}

interface Manifest {
  conditions: string[];
  utterances: Utterance[];
}

/** Test data is ours (make-testdata.py) but still a file boundary: check its shape. */
function isManifest(value: unknown): value is Manifest {
  if (typeof value !== "object" || value === null) return false;
  const { conditions, utterances } = value as Partial<Record<keyof Manifest, unknown>>;
  return (
    Array.isArray(conditions) &&
    conditions.every((c) => typeof c === "string" && /^[a-z]+$/.test(c)) &&
    Array.isArray(utterances) &&
    utterances.every(
      (u: unknown) =>
        typeof u === "object" &&
        u !== null &&
        typeof (u as Utterance).startMs === "number" &&
        typeof (u as Utterance).endMs === "number" &&
        typeof (u as Utterance).text === "string",
    )
  );
}

async function runHeadless(input: {
  configId: string;
  threads: number;
  base: string;
  plan: FilmPlan;
}) {
  configureRuntime(ORT_BASE, input.threads);
  const config = configById(input.configId);
  if (config.device === "webgpu" && !(await webgpuAdapter()))
    return { config: config.id, skipped: "no WebGPU adapter" };
  const { model, ...load } = await loadTwice(config);
  const manifest: unknown = await (await fetch(`${input.base}manifest.json`)).json();
  if (!isManifest(manifest)) throw new Error("testdata/manifest.json: unexpected shape");
  const srt = await (await fetch(`${input.base}film.srt`)).text();
  const films = [];
  for (const condition of manifest.conditions) {
    films.push(
      await runFilm(
        model,
        await fetchFilm(input.base, condition, srt, manifest.utterances),
        input.plan,
      ),
    );
  }
  await model.dispose();
  return { config: config.id, threads: input.threads, ...load, films };
}

/** Phone run: windows of 5/8/12 s cut from one recording, 3 runs each. */
async function speedTest(model: LoadedModel, audio: Float32Array) {
  const windows = [];
  for (const sec of [5, 8, 12]) {
    const clip = audio.subarray(0, Math.min(audio.length, sec * 16_000));
    const runs: number[] = [];
    let text = "";
    for (let i = 0; i < 3; i++) {
      const result = await model.transcribe(clip);
      runs.push(result.ms);
      text = result.text;
    }
    windows.push({
      windowSec: sec,
      medianMs: round(median(runs)),
      runsMs: runs.map((r) => round(r)),
      text,
    });
  }
  const full = windows[windows.length - 1]?.text ?? "";
  return { windows, werReadAloud: round(wordErrorRate(READ_ALOUD, full), 3) };
}

/** M7b-T6: the windows the Node bench asked for (`bench-windows.mjs`). */
const runWindows = (input: {
  configId: string;
  threads: number;
  base: string;
  windows: unknown[];
}) => transcribeWindows({ ...input, config: configById(input.configId), ortBase: ORT_BASE });

Object.assign(globalThis, { asrBench: { runHeadless, runWindows, backendInfo, webgpuAdapter } });

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} missing`);
  return el as T;
}

function show(result: unknown): void {
  byId("out").textContent = JSON.stringify(result, null, 2);
}

async function phoneRun(): Promise<void> {
  const status = byId("status");
  const config = configById(byId<HTMLSelectElement>("config").value);
  const threads = Number(byId<HTMLInputElement>("threads").value) || 1;
  configureRuntime(ORT_BASE, threads);
  const info = { ...backendInfo(), webgpuAdapter: await webgpuAdapter(), threads };
  if (config.device === "webgpu" && !info.webgpuAdapter)
    return show({ info, config: config.id, skipped: "no WebGPU adapter" });
  status.textContent = "Recording 12 s: read the text aloud now…";
  const audio = await recordSeconds(12);
  status.textContent = "Downloading and loading the model (twice: cold, then warm)…";
  const { model, ...load } = await loadTwice(config);
  status.textContent = "Transcribing…";
  const speed = await speedTest(model, audio);
  await model.dispose();
  status.textContent = "Done. Copy the result below into PROGRESS.md / the PR.";
  show({ info, config: config.id, ...load, ...speed });
}

function setupUi(): void {
  const select = byId<HTMLSelectElement>("config");
  for (const c of CONFIGS) select.append(new Option(c.id, c.id));
  const isolated = globalThis.crossOriginIsolated === true;
  byId<HTMLInputElement>("threads").value = String(
    isolated ? Math.min(4, navigator.hardwareConcurrency) : 1,
  );
  byId("read").textContent = READ_ALOUD;
  show(backendInfo());
  byId("run").addEventListener("click", () => {
    phoneRun().catch((error: unknown) => show({ error: String(error) }));
  });
  byId("copy").addEventListener("click", () => {
    void navigator.clipboard.writeText(byId("out").textContent ?? "");
  });
}

setupUi();
