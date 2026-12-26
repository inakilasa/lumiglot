import { expect, test } from "./fixtures";
import { openPlayer } from "./helpers";
import { openSheet } from "./nav";

const SRT = [
  "1\n00:00:00,000 --> 00:00:04,000\nAlpha secret words.\n",
  "2\n00:00:06,000 --> 00:00:10,000\nBravo hidden phrase.\n",
  "3\n00:01:00,000 --> 00:01:04,000\nCharlie later line.\n",
].join("\n");

const html = (page: import("@playwright/test").Page) => page.content();

test("blind listening: text is not in the page until asked, then hides, count is honest", async ({
  page,
}) => {
  await page.clock.install();
  await openPlayer(page, { srt: SRT });
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "Previous line" }).click();
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "I hear this line now" }).click();
  await openSheet(page, "More");
  await page.getByRole("checkbox", { name: "Listen without subtitles" }).check();

  // Hidden: no cue text anywhere (lines, sync help, recent lines, accessibility tree).
  const placeholder = page.getByRole("button", { name: "Show the line", exact: true });
  await expect(placeholder).toBeVisible();
  expect(await html(page)).not.toMatch(/Alpha|Bravo|Charlie/);
  await expect(page.locator("body")).not.toContainText("Alpha secret");

  // Asked: the line on now, as the normal view shows it (tappable words); the next one stays hidden.
  await placeholder.click();
  await expect(page.locator(".current-line")).toContainText("Alpha secret words.");
  await expect(page.getByRole("button", { name: "secret", exact: true })).toBeVisible();
  await expect(page.getByText("You asked for 1 of 1 lines")).toBeVisible();
  expect(await html(page)).not.toMatch(/Bravo|Charlie/);

  // Later it covers itself again; the next line was never shown.
  await page.clock.runFor(10_000);
  await expect(placeholder).toBeVisible();
  expect(await html(page)).not.toMatch(/Alpha|Bravo|Charlie/);
  await expect(page.getByText("You asked for 1 of 2 lines")).toBeVisible();

  // Black view: still black, a dim placeholder in the line's place, tapping it asks for the line.
  await page.getByRole("button", { name: "Black view" }).click();
  await expect(page.locator("html[data-focus=hidden]")).toBeAttached();
  await page.getByRole("button", { name: "Show the line", exact: true }).click();
  await expect(page.locator(".current-line")).toContainText("Bravo hidden phrase.");
  await expect(page.getByRole("button", { name: "Hide the line", exact: true })).toHaveCSS(
    "opacity",
    "0",
  );
  await expect(page.locator("html[data-focus=hidden]")).toBeAttached();
});
