import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CLIP_RATE, CLIPS, renderClip, syntheticFilm } from "../packages/sync/src/testing/clips";
import { encodeWav } from "../packages/sync/src/testing/wav";
import { expect, test } from "./fixtures";
import { becomeScreen, phoneAndScreen } from "./link-helpers";
import { openSheet } from "./nav";

// M7b-T5: "Identify again". The fake microphone plays our own synthetic film (no third-party
// audio) whose subtitles are uploaded, so listening really locks before the button is used.
const film = syntheticFilm();
const START_MS = 387_754;
const wavDir = mkdtempSync(join(tmpdir(), "lumiglot-screen-listen-"));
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
  launchOptions: {
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      `--use-file-for-fake-audio-capture=${wavPath}`,
    ],
  },
});

// M7c-T5: the phone listens to the (fake) TV and is the source; the tablet is the screen. "Identify
// again" holds the subtitles on the screen too, until there is a new lock (or a manual sync).
test("identify again holds the screen's subtitles until the phone knows the time again", async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const { phone, tablet } = await phoneAndScreen(
    browser,
    { phone: { width: 390, height: 844 }, tablet: { width: 1180, height: 820 } },
    { srt, lang: "en", sync: false, microphone: true },
  );
  await becomeScreen(tablet);
  // The phone knows nothing yet: the screen says it is waiting, it does not invent a time.
  await expect(
    tablet.getByRole("status").filter({ hasText: "Waiting for a linked device" }),
  ).toBeVisible();
  await openSheet(phone, "Sync");
  await phone.getByRole("button", { name: "Let the phone listen" }).click();
  await openSheet(phone, "Sync");
  await phone.getByRole("button", { name: "Understood, start" }).click();
  await expect(
    phone.getByRole("status").filter({ hasText: "subtitles follow the film" }),
  ).toBeVisible({
    timeout: 75_000,
  });
  await expect(tablet.locator(".current-line")).not.toBeEmpty({ timeout: 20_000 });
  await expect(tablet.locator(".screen-clock time")).toBeVisible();

  await openSheet(phone, "Sync");
  await phone.getByRole("button", { name: "Identify again" }).click();
  await expect(
    tablet.getByRole("status").filter({ hasText: "looking for the film again" }),
  ).toBeVisible({
    timeout: 15_000,
  });
  await expect(tablet.locator(".subtitles")).toHaveCount(0);
  // The phone says the linked screen waits too (only because a screen follows).
  await expect(phone.getByText("The linked screen waits too.")).toBeVisible();
  const held = await tablet.locator(".screen-clock time").textContent();
  await tablet.waitForTimeout(2_500);
  await expect(tablet.locator(".screen-clock time")).toHaveText(held ?? "");

  // A manual sync on the phone ends the search: the screen shows lines again.
  await openSheet(phone, "Sync");
  await phone.getByRole("button", { name: "I hear this line now" }).click();
  await expect(tablet.locator(".subtitles")).toBeVisible({ timeout: 15_000 });
  await expect(
    tablet.getByRole("status").filter({ hasText: "looking for the film again" }),
  ).toBeHidden();

  // The diagnostics report carries the link's state, never the key, the room or the subtitle text.
  await openSheet(phone, "Sync");
  await phone.getByText("Sync diagnostics").click();
  await phone.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await phone.getByRole("button", { name: "Copy report" }).click();
  const report = await phone.evaluate(() => navigator.clipboard.readText());
  expect(report).toMatch(/link\.state: linked/);
  expect(report).toMatch(/link\.role: source/);
  expect(report).toMatch(/link\.lastCorrection: /);
  const stored = await phone.evaluate(() => localStorage.getItem("lumiglot.link") ?? "{}");
  const { secret, deviceId } = JSON.parse(stored) as { secret: string; deviceId: string };
  expect(secret).toHaveLength(43);
  expect(report).not.toContain(secret);
  expect(report).not.toContain(deviceId);
  expect(report).not.toContain(film.cues[0]?.text ?? "never");
});
