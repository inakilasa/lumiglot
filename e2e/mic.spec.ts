import { expect, type Page, test } from "@playwright/test";
import { mockApis, saveKey } from "./helpers";

// M5-T5: mic UX. Chromium's fake device (a beep, never real audio) stands in for the microphone.
test.use({
  permissions: ["microphone"],
  launchOptions: {
    args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
  },
});

declare global {
  interface Window {
    __streams: MediaStream[];
  }
}

async function openPlayer(page: Page) {
  await mockApis(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Settings" }).click();
  await saveKey(page, "TMDB API read access token", "tmdb-e2e", 0);
  await page.getByRole("button", { name: "Watch" }).click();
  await page.getByLabel("Film or series title").fill("matrix");
  await page.getByRole("button", { name: "Search" }).click();
  await page.getByRole("button", { name: /The Matrix \(1999\)/ }).click();
  await page.getByLabel("Or upload a .srt / .vtt file from this device").setInputFiles({
    name: "matrix.en.srt",
    mimeType: "text/plain",
    buffer: Buffer.from("1\n00:01:00,000 --> 00:01:02,000\nWake up, Neo.\n"),
  });
  await page.getByRole("button", { name: "Start watching" }).click();
}

const liveTracks = (page: Page) =>
  page.evaluate(
    () =>
      (window.__streams ?? []).flatMap((s) => s.getTracks()).filter((t) => t.readyState === "live")
        .length,
  );

test("privacy notice first, then a visible indicator; stop releases the microphone", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.__streams = [];
    const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (c) => {
      const stream = await original(c);
      window.__streams.push(stream);
      return stream;
    };
  });
  await openPlayer(page);
  await page.getByRole("button", { name: "Start listening" }).click();
  // Nothing listens before the notice is accepted.
  await expect(page.getByText("never sent anywhere", { exact: false }).first()).toBeVisible();
  expect(await page.evaluate(() => window.__streams.length)).toBe(0);
  await page.getByRole("button", { name: "Understood, start" }).click();

  const indicator = page.getByRole("status").filter({ hasText: "Listening" });
  await expect(indicator).toBeVisible();
  await expect.poll(() => liveTracks(page)).toBeGreaterThan(0);
  // Manual sync stays available while listening.
  await expect(page.getByRole("button", { name: "I hear this line now" })).toBeVisible();

  await page.getByRole("button", { name: "Stop listening" }).click();
  await expect(indicator).toBeHidden();
  await expect.poll(() => liveTracks(page)).toBe(0);
  await expect(page.getByRole("button", { name: "Start listening" })).toBeVisible();

  // The notice is remembered: the second start goes straight to listening.
  await page.getByRole("button", { name: "Start listening" }).click();
  await expect(indicator).toBeVisible();
  await page.getByRole("button", { name: "Stop listening" }).click();
});

test("permission denied is explained and manual sync still works", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () =>
      Promise.reject(new DOMException("denied", "NotAllowedError"));
    localStorage.setItem("lumiglot.mic", '{"noticeAccepted":true,"batterySaver":false}');
  });
  await openPlayer(page);
  await page.getByRole("button", { name: "Start listening" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Microphone access was denied" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Start listening" })).toBeVisible();
  await page.getByRole("button", { name: "I hear this line now" }).click();
  await expect(page.locator(".clock time")).not.toHaveText("0:00");
});

test("battery saver is remembered", async ({ page }) => {
  await openPlayer(page);
  const saver = page.getByLabel("Battery saver");
  await saver.check();
  await page.reload();
  expect(await page.evaluate(() => localStorage.getItem("lumiglot.mic"))).toContain(
    '"batterySaver":true',
  );
});
