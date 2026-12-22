import { existsSync, readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { openPlayer } from "../e2e/helpers";

// M7b-T7: while Whisper transcribes, the page keeps drawing frames. Measures the longest gap
// between animation frames during real transcriptions (real model, real runtime, fake mic
// playing a speech file). Before T7 the model ran on the main thread: gaps of whole windows.
const wav = process.env.ASR_SPEECH_WAV ?? "";
const srt = process.env.ASR_SPEECH_SRT ?? "";
/** The text locate needs ~2 agreeing windows on clean speech, then the follow loop asks rarely. */
const WINDOWS = Number(process.env.ASR_WINDOWS ?? "2");
/** One dropped frame or two is fine; a transcription on the main thread blocks for seconds. */
const MAX_GAP_MS = 250;

test.skip(!existsSync(wav) || !existsSync(srt), "set ASR_SPEECH_WAV and ASR_SPEECH_SRT");
test.use({
  permissions: ["microphone", "clipboard-read", "clipboard-write"],
  launchOptions: {
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      `--use-file-for-fake-audio-capture=${wav}`,
      // ASR_WEBGPU=1: SwiftShader's CPU-emulated adapter, to run the WebGPU probe and fallback.
      ...(process.env.ASR_WEBGPU === "1"
        ? ["--enable-unsafe-webgpu", "--use-webgpu-adapter=swiftshader"]
        : []),
    ],
  },
});

/** Longest gap between two animation frames since the last reset, in ms. */
async function watchFrames(page: Page) {
  await page.evaluate(() => {
    const state = { last: performance.now(), max: 0, frames: 0 };
    (globalThis as unknown as { frameGaps: typeof state }).frameGaps = state;
    const tick = (now: number) => {
      state.max = Math.max(state.max, now - state.last);
      state.last = now;
      state.frames += 1;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  return {
    reset: () =>
      page.evaluate(() => {
        const s = (globalThis as unknown as { frameGaps: { max: number; frames: number } })
          .frameGaps;
        s.max = 0;
        s.frames = 0;
      }),
    read: () =>
      page.evaluate(
        () => (globalThis as unknown as { frameGaps: { max: number; frames: number } }).frameGaps,
      ),
  };
}

async function report(page: Page): Promise<string> {
  await page.locator(".sync-diagnostics").getByRole("button", { name: "Copy report" }).click();
  return page.evaluate(() => navigator.clipboard.readText());
}

test("the main thread keeps drawing while the speech model transcribes", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("lumiglot.mic", '{"noticeAccepted":true,"batterySaver":false}'),
  );
  await openPlayer(page, { srt: readFileSync(srt, "utf8") });
  const download = page.getByRole("button", { name: /Download speech model/ });
  const ready = page.getByText("Speech model ready on this device");
  await expect(download.or(ready)).toBeVisible();
  if (await download.isVisible()) {
    await download.click();
    await page.getByRole("button", { name: "Download", exact: true }).click();
  }
  await expect(ready).toBeVisible({
    timeout: 120_000,
  });
  if (process.env.ASR_WEBGPU === "1") {
    // The warm-up measures WASM and WebGPU once (emulated WebGPU is very slow) and remembers it.
    const choice = () => page.evaluate(() => localStorage.getItem("lumiglot.asr-backend"));
    await expect.poll(choice, { timeout: 900_000, intervals: [10_000] }).not.toBeNull();
    console.log(`backend choice: ${await choice()}`);
  }
  const frames = await watchFrames(page);
  await page.getByText("Sync diagnostics").click();
  await page.getByRole("button", { name: "Start listening" }).click();
  await frames.reset();
  const started = Date.now();
  let text = "";
  await expect
    .poll(
      async () => {
        text = await report(page);
        return Number(/asr: (\d+) started/.exec(text)?.[1] ?? "0");
      },
      { timeout: Number(process.env.ASR_WAIT_MS ?? "180000"), intervals: [5_000] },
    )
    .toBeGreaterThanOrEqual(WINDOWS);
  await page.waitForTimeout(5_000); // the window that just started finishes inside the watch
  text = await report(page);
  const gaps = await frames.read();
  const seconds = (Date.now() - started) / 1000;
  console.log(
    `frames ${gaps.frames} in ${seconds.toFixed(1)} s, longest gap ${Math.round(gaps.max)} ms\n${text}`,
  );
  expect(gaps.max).toBeLessThan(MAX_GAP_MS);
  await page.getByRole("button", { name: "Stop listening" }).click();
});
