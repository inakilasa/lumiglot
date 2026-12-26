import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { CLIP_RATE, CLIPS, renderClip, syntheticFilm } from "../packages/sync/src/testing/clips";
import { encodeWav } from "../packages/sync/src/testing/wav";
import { expect, test } from "./fixtures";
import { openPlayer } from "./helpers";
import { openSheet } from "./nav";

// M7b-T5: "Identify again". The fake microphone plays our own synthetic film (no third-party
// audio) whose subtitles are uploaded, so listening really locks before the button is used.
const film = syntheticFilm();
const START_MS = 387_754;
const wavDir = mkdtempSync(join(tmpdir(), "lumiglot-identify-again-"));
const wavPath = join(wavDir, "film.wav");
const clip = {
  ...(CLIPS[0] as (typeof CLIPS)[number]),
  mediaStartMs: START_MS,
  durationMs: 180_000,
};
writeFileSync(wavPath, encodeWav(renderClip(film, clip), CLIP_RATE));

const srtTime = (ms: number) => {
  const pad = (n: number, w = 2) => String(n).padStart(w, "0");
  const s = Math.floor(ms / 1000);
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)},${pad(ms % 1000, 3)}`;
};
const srt = film.cues
  .map((c, i) => `${i + 1}\n${srtTime(c.startMs)} --> ${srtTime(c.endMs)}\n${c.text}\n`)
  .join("\n");

test.afterAll(() => rmSync(wavDir, { recursive: true, force: true }));

test.use({
  permissions: ["microphone", "clipboard-read", "clipboard-write"],
  launchOptions: {
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      `--use-file-for-fake-audio-capture=${wavPath}`,
    ],
  },
});

const clockMs = async (page: Page) => {
  const text = (await page.locator(".clock time").textContent()) ?? "";
  return text.split(":").reduce((total, part) => total * 60 + Number(part), 0) * 1000;
};

test("identify again: subtitles hold at once, a manual sync wins, the report keeps the lock", async ({
  page,
}) => {
  test.setTimeout(150_000);
  await page.addInitScript(() =>
    localStorage.setItem("lumiglot.mic", '{"noticeAccepted":true,"batterySaver":false}'),
  );
  await openPlayer(page, { srt });
  await openSheet(page, "Sync"); // the listening tools live in «Sync»
  await expect(page.getByRole("button", { name: "Identify again" })).toBeHidden();
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "Let the phone listen" }).click();
  // The button only appears once listening follows the film.
  await expect(page.getByRole("button", { name: "Identify again" })).toBeHidden();
  // Once found, «Sync» folds away by itself and the head line says how time is kept.
  const following = page.locator(".player-state");
  await expect(following).toHaveText("Listening… subtitles follow the film", { timeout: 75_000 });
  await expect(page.locator("#sheet-sync")).toBeHidden();
  expect(Math.abs((await clockMs(page)) - START_MS)).toBeLessThan(90_000);

  // From the black view's controls.
  await page.getByRole("button", { name: "Black view" }).click();
  await page.locator(".player").click({ position: { x: 2, y: 2 } });
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "Identify again" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Identifying again" })).toBeVisible();
  const held = await clockMs(page);
  await page.waitForTimeout(2_500);
  expect(await clockMs(page)).toBe(held); // on hold, while the search listens to fresh audio
  await expect(page.getByRole("button", { name: "Identify again" })).toBeHidden();

  // Stopping the search keeps the hold and offers a retry (no second rejection is recorded).
  await page.locator(".player").click({ position: { x: 2, y: 2 } });
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "Stop listening" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Search stopped" })).toBeVisible();
  expect(await clockMs(page)).toBe(held);
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "Identify again" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Identifying again" })).toBeVisible();
  expect(await clockMs(page)).toBe(held);

  // A manual sync during the search wins: the search stops, the clock is the learner's.
  await page.locator(".player").click({ position: { x: 2, y: 2 } });
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "I hear this line now" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "You synced by hand" })).toBeVisible();
  await openSheet(page, "Sync");
  await expect(page.getByRole("button", { name: "Let the phone listen" })).toBeVisible();
  const manual = await clockMs(page);
  await page.waitForTimeout(2_500);
  expect(await clockMs(page)).toBeGreaterThan(manual); // the clock runs from the manual sync

  await openSheet(page, "Sync");
  await page.getByText("Sync diagnostics").click();
  await page.getByRole("button", { name: "Copy report" }).click();
  const report = await page.evaluate(() => navigator.clipboard.readText());
  expect(report).toMatch(/#1 lock via (envelope|asr) at \d+:\d\d/);
  expect(report).toMatch(/#1 rejected by the learner at \d+:\d\d/);
  expect(report.match(/rejected by the learner/g)).toHaveLength(1);
  expect(report).toContain("#3 manual sync ended the search");
  expect(report).toMatch(/earlier session #1: result: locked via/);
});
