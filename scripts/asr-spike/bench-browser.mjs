// M5-T2 spike: runs the Whisper benchmark page headless (Playwright Chromium), one fresh
// browser context per config so every config starts with a cold model cache.
// Usage (inside the Playwright docker image, see README.md):
//   node scripts/asr-spike/bench-browser.mjs http://localhost:4317/ [configId ...] > results.json
// Test data (film-*.wav, film.srt, manifest.json from make-testdata.py) must be served at
// <url>testdata/. Env: ASR_THREADS (4), ASR_POSITIONS (10), ASR_WINDOWS ("5,8,12"; "" = none),
// ASR_WER (12 utterances), ASR_WEBGPU=1 (software WebGPU).
import { chromium } from "@playwright/test";

const [url = "http://localhost:4317/", ...configs] = process.argv.slice(2);
const ids = configs.length > 0 ? configs : ["tiny-q8-wasm", "base-q8-wasm"];
const plan = {
  windowsSec: (process.env.ASR_WINDOWS ?? "5,8,12").split(",").filter(Boolean).map(Number),
  positions: Number(process.env.ASR_POSITIONS ?? 10),
  werUtterances: Number(process.env.ASR_WER ?? 12),
  seed: 20261216,
};
const threads = Number(process.env.ASR_THREADS ?? 4);

// ASR_WEBGPU=1 tries software WebGPU (SwiftShader): proves the code path, not phone speed.
const webgpuArgs = ["--enable-unsafe-webgpu", "--use-webgpu-adapter=swiftshader"];
const browser = await chromium.launch({ args: process.env.ASR_WEBGPU === "1" ? webgpuArgs : [] });
const results = [];
try {
  for (const configId of ids) {
    const context = await browser.newContext();
    const page = await context.newPage();
    page.on("console", (m) => {
      if (m.type() === "error") console.error(`[${configId}] ${m.text()}`);
    });
    await page.goto(url);
    const info = await page.evaluate(async () => ({
      ...globalThis.asrBench.backendInfo(),
      webgpuAdapter: await globalThis.asrBench.webgpuAdapter(),
    }));
    console.error(`[${configId}] start`, JSON.stringify(info));
    const started = Date.now();
    const result = await page.evaluate((input) => globalThis.asrBench.runHeadless(input), {
      configId,
      threads,
      base: `${url}testdata/`,
      plan,
    });
    console.error(`[${configId}] done in ${Math.round((Date.now() - started) / 1000)} s`);
    results.push({ info, ...result });
    await context.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify({ plan, results }, null, 2));
