// M5-T1 spike: runs the VAD + envelope alignment benchmark in headless Chromium.
// Usage (from the repo root, inside the Playwright docker image, see docs/adr/0003-*):
//   pnpm --filter @lumiglot/pwa exec vite build --config ../../scripts/sync-spike/vite.bench.config.mjs
//   node scripts/sync-spike/bench-browser.mjs > scripts/sync-spike/dist/browser-results.json
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const root = join(import.meta.dirname, "..", "..");
const fixtures = join(root, "packages", "sync", "fixtures", "spike");
const FILM_MS = 120 * 60_000;
const clips = JSON.parse(readFileSync(join(fixtures, "clips.json"), "utf8"));
const srt = readFileSync(join(fixtures, "film.en.srt"), "utf8");

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.addScriptTag({ path: join(import.meta.dirname, "dist", "bench.js") });
  const runs = [];
  for (const clip of clips) {
    const base64 = readFileSync(join(fixtures, `${clip.id}.ogg`)).toString("base64");
    for (const windowSec of [10, 20, 30, clip.durationMs / 1000]) {
      if (
        windowSec * 1000 > clip.durationMs ||
        runs.some((r) => r.id === clip.id && r.windowSec === windowSec)
      )
        continue;
      const input = {
        id: clip.id,
        base64,
        srt,
        truthMs: clip.mediaStartMs,
        filmMs: FILM_MS,
        windowSec,
      };
      runs.push(await page.evaluate((arg) => globalThis.syncBench.runClip(arg), input));
    }
  }
  const grid = await page.evaluate(() => globalThis.syncBench.runGrid(20));
  const userAgent = await page.evaluate(() => navigator.userAgent);
  console.log(JSON.stringify({ userAgent, runs, grid }, null, 2));
} finally {
  await browser.close();
}
