import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { openPlayer } from "./helpers";
import { openSheet } from "./nav";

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
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "Let the phone listen" }).click();
  // Nothing listens before the notice is accepted.
  await expect(page.getByText("never sent anywhere", { exact: false }).first()).toBeVisible();
  expect(await page.evaluate(() => window.__streams.length)).toBe(0);
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "Understood, start" }).click();

  const indicator = page.getByRole("status").filter({ hasText: "Listening" });
  await expect(indicator).toBeVisible();
  await expect.poll(() => liveTracks(page)).toBeGreaterThan(0);
  // Manual sync stays available while listening.
  await openSheet(page, "Sync");
  await expect(page.getByRole("button", { name: "I hear this line now" })).toBeVisible();

  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "Stop listening" }).click();
  await expect(indicator).toBeHidden();
  await expect.poll(() => liveTracks(page)).toBe(0);
  await openSheet(page, "Sync");
  await expect(page.getByRole("button", { name: "Let the phone listen" })).toBeVisible();

  // The notice is remembered: the second start goes straight to listening.
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "Let the phone listen" }).click();
  await expect(indicator).toBeVisible();
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "Stop listening" }).click();
});

test("permission denied is explained and manual sync still works", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () =>
      Promise.reject(new DOMException("denied", "NotAllowedError"));
    localStorage.setItem("lumiglot.mic", '{"noticeAccepted":true,"batterySaver":false}');
  });
  await openPlayer(page);
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "Let the phone listen" }).click();
  const denied = page.getByRole("alert").filter({ hasText: "Microphone access was denied" });
  await expect(denied).toBeInViewport({ ratio: 1 });
  await openSheet(page, "Sync");
  await expect(page.getByRole("button", { name: "Let the phone listen" })).toBeVisible();
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "I hear this line now" }).click();
  await expect(page.locator(".clock time")).not.toHaveText("0:00");
});

test("battery saver is remembered", async ({ page }) => {
  await openPlayer(page);
  await openSheet(page, "Sync");
  const saver = page.getByLabel("Battery saver");
  await saver.check();
  await page.reload();
  expect(await page.evaluate(() => localStorage.getItem("lumiglot.mic"))).toContain(
    '"batterySaver":true',
  );
});
