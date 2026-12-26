import { expect, test } from "./fixtures";
import { openPlayer } from "./helpers";
import { openSheet } from "./nav";

// M7b-T3: auto-sync diagnostics, reached from the focus view's controls. Chromium's fake
// device (a beep, never real audio) stands in for the microphone.
test.use({
  permissions: ["microphone", "clipboard-read", "clipboard-write"],
  launchOptions: {
    args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
  },
});

test("diagnostics: live mic level from the focus view, controls stay, report copied as text", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("lumiglot.mic", '{"noticeAccepted":true,"batterySaver":false}'),
  );
  await openPlayer(page, { focus: true });
  await openSheet(page, "Sync"); // the listening tools live in «Sync»
  const hidden = page.locator("html[data-focus=hidden] .controls-hidden");
  await expect(hidden).toHaveCount(2);

  await page.locator(".player").click({ position: { x: 2, y: 2 } });
  await openSheet(page, "Sync");
  await page.getByText("Sync diagnostics").click();
  await expect(page.getByText("Let the phone listen to see what the phone hears.")).toBeVisible();
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "Let the phone listen" }).click();

  const panel = page.locator(".sync-diagnostics");
  await expect(panel.getByText(/-?\d+ dBFS/)).toBeVisible({ timeout: 10_000 });
  await expect(
    panel.getByText("Still listening: the first decision comes after 30 s."),
  ).toBeVisible();
  // Open diagnostics keep the controls on screen past the usual 8 s.
  await page.waitForTimeout(9_000);
  await expect(hidden).toHaveCount(0);

  await panel.getByRole("button", { name: "Copy report" }).click();
  await expect(panel.getByRole("status")).toHaveText(/Report copied/);
  const report = await page.evaluate(() => navigator.clipboard.readText());
  expect(report).toMatch(/^Lumiglot auto-sync report\n/);
  expect(report).toContain("asr.model: not downloaded");
  expect(report).toMatch(/audio\.contextRate: \d+/);
  expect(report).toContain("mic.echoCancellation: false");
  expect(report).toMatch(/level: mean -?\d+\.\d dBFS/);

  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "Stop listening" }).click();
  await openSheet(page, "Sync");
  await expect(page.getByRole("button", { name: "Let the phone listen" })).toBeVisible();
  // The last session's numbers stay readable after stopping.
  await expect(panel.getByText(/-?\d+ dBFS/)).toBeVisible();
});
