// M7b-T6: transcribes the windows the Node text-first bench asked for (needed.json → answers).
// Usage (inside the Playwright docker image, page served as in README.md):
//   node scripts/asr-spike/bench-windows.mjs http://localhost:4317/ needed.json out.json [configId]
// Each line of progress goes to stderr; out.json gets [{ condition, fromMs, toMs, text, ms }].
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const [url, neededPath, outPath, configId = "tiny-fp32enc-wasm"] = process.argv.slice(2);
if (!url || !neededPath || !outPath) throw new Error("usage: url needed.json out.json [config]");
const windows = JSON.parse(readFileSync(neededPath, "utf8"));
const threads = Number(process.env.ASR_THREADS ?? 4);
const batch = Number(process.env.ASR_BATCH ?? 200);

const browser = await chromium.launch();
const out = [];
try {
  const page = await (await browser.newContext()).newPage();
  page.on("console", (m) => m.type() === "error" && console.error(m.text()));
  await page.goto(url);
  for (let i = 0; i < windows.length; i += batch) {
    const part = windows.slice(i, i + batch);
    const started = Date.now();
    const done = await page.evaluate((input) => globalThis.asrBench.runWindows(input), {
      configId,
      threads,
      base: `${url}testdata/`,
      windows: part,
    });
    out.push(...done);
    writeFileSync(outPath, JSON.stringify(out));
    console.error(
      `${out.length}/${windows.length} (${Math.round((Date.now() - started) / 1000)} s)`,
    );
  }
} finally {
  await browser.close();
}
