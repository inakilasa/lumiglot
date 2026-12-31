import { expect, test } from "./fixtures";
import { openPlayer } from "./helpers";
import { openSheet } from "./nav";

const FR = "1\n00:00:01,000 --> 00:00:04,000\nIl faut se réveiller, Neo.\n";
const FR_NATIVE = "1\n00:00:01,000 --> 00:00:04,000\nYou must wake up, Neo.\n";

test("saves a dual subtitle file for a TV from the player, at 320 px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openPlayer(page, { lang: "fr", srt: FR, nativeSrt: FR_NATIVE });
  await openSheet(page, "More");
  await page.getByText("Subtitle file for a TV").click();
  // Skipping the first use leaves the newcomer's "hard words"; this file needs the two languages.
  await page.getByRole("radio", { name: "Original + my language" }).check();
  await page.getByRole("button", { name: "Show a preview" }).click();
  const preview = page.getByRole("region", { name: "Preview of the file" });
  await expect(preview).toContainText("Il faut se réveiller, Neo.");
  await expect(preview).toContainText("You must wake up, Neo.");
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save file" }).click();
  expect((await download).suggestedFilename()).toMatch(/\.fr\.srt$/);
});
