import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { openPlayer } from "./helpers";
import { closeSheet, openSheet, toFilm } from "./nav";

const FR = "1\n00:00:00,000 --> 00:10:00,000\nIl faut se réveiller, Neo.\n";
const FR_NATIVE = "1\n00:00:00,000 --> 00:10:00,000\nYou must wake up, Neo.\n";
const EN_HARD = "1\n00:00:00,000 --> 00:10:00,000\nThe meticulous Neo will vanquish them.\n";

// Screenshots for a human look (desktop and iPhone 13 size), only when SHOTS_DIR is set.
async function shot(page: Page, name: string) {
  const dir = process.env.SHOTS_DIR;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: join(dir, `${name}.png`), fullPage: true });
}

const pick = async (page: Page, name: RegExp | string) => {
  await closeSheet(page); // an open panel covers the mode picker on a tall screen
  await page.getByRole("radio", { name }).click();
};
const original = (page: Page) => page.locator(".current-line");

async function startPlaying(page: Page) {
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "I hear this line now" }).click();
}

for (const size of [
  { name: "desktop", width: 1280, height: 800 },
  { name: "iphone13", width: 390, height: 844 },
]) {
  test(`modes with a native track, ${size.name}`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await openPlayer(page, { lang: "fr", srt: FR, nativeSrt: FR_NATIVE });
    await startPlaying(page);
    const native = page.locator(".native-line");

    // Mode 1: original only.
    await pick(page, /^Original/);
    await expect(original(page)).toContainText("Il faut se réveiller");
    await expect(native).toHaveCount(0);
    await shot(page, `${size.name}-1-original`);

    // Mode 2: the line in the learner's language at the same time; the original stays.
    await pick(page, /^\+ My language/);
    await expect(original(page)).toContainText("Il faut se réveiller");
    await expect(native).toContainText("You must wake up");
    await expect(native.locator(".blurred")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Show translation" })).toHaveCount(0);
    await shot(page, `${size.name}-2-native`);

    // Mode 3 has no dictionary for French: it says so and still shows the original.
    await pick(page, /^\+ Hard words/);
    await expect(page.getByRole("status")).toContainText("no offline dictionary");
    await expect(original(page)).toContainText("Il faut se réveiller");
    await expect(native).toHaveCount(0);
    // The same words sit where the words would be, so the black view is honest too.
    await expect(page.locator(".glossary")).toContainText("no offline dictionary");
    await shot(page, `${size.name}-3-no-dictionary`);

    // The choice is kept when leaving and coming back to the player.
    await page.getByRole("button", { name: "Watch", exact: true }).click();
    await toFilm(page);
    await expect(page.getByRole("radio", { name: /^\+ Hard words/ })).toBeChecked();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      size.width,
    );
  });
}

test("mode 2 without a native track says so and keeps the original", async ({ page }) => {
  await openPlayer(page, { lang: "fr", srt: FR });
  await startPlaying(page);
  await pick(page, /^\+ My language/);
  await expect(page.getByRole("status")).toContainText("no subtitles in your language");
  await expect(original(page)).toContainText("Il faut se réveiller");
  await expect(page.locator(".native-line")).toHaveCount(0);
  await shot(page, "no-native-track");
});

test("mode 3 translates only the words above the level", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openPlayer(page, { srt: EN_HARD });
  await startPlaying(page);
  await pick(page, /^\+ Hard words/);
  const strip = page.getByRole("region", { name: "Highlighted words" });
  await expect(strip).toContainText("meticulous");
  await expect(strip).toContainText("meticuloso");
  await expect(strip).not.toContainText("Neo");
  await expect(original(page)).toContainText("The meticulous Neo will vanquish them.");
  // The English-speaking test browser has no Spanish glosses to match: it says so.
  await expect(page.getByRole("status")).toContainText("only translates into Spanish");
  await shot(page, "iphone13-3-hard-words");

  await pick(page, /^Original/);
  await expect(page.locator(".glossary")).toHaveCount(0);
});

test("black view follows the mode and stays manual", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openPlayer(page, { lang: "fr", srt: FR, nativeSrt: FR_NATIVE });
  await startPlaying(page);
  await pick(page, /^\+ My language/);
  await expect(page.locator("html[data-focus]")).toHaveCount(0);

  await page.getByRole("button", { name: "Black view" }).click();
  await expect(page.locator("html[data-focus=hidden]")).toBeAttached();
  await expect(page.locator(".native-line")).toContainText("You must wake up");
  await expect(page.locator(".native-line .blurred")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Show translation" })).toHaveCount(0);
  await shot(page, "iphone13-black-native");

  await page.locator(".player").click({ position: { x: 2, y: 2 } });
  await page.getByRole("button", { name: "Leave black view" }).click();
  await pick(page, /^Original/);
  await page.getByRole("button", { name: "Black view" }).click();
  await expect(page.locator(".native-line")).toHaveCount(0);
  await expect(original(page)).toContainText("Il faut se réveiller");
  await shot(page, "iphone13-black-original");
});

test("black view shows the translated hard words", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openPlayer(page, { srt: EN_HARD });
  await startPlaying(page);
  await pick(page, /^\+ Hard words/);
  await page.getByRole("button", { name: "Black view" }).click();
  await expect(page.locator(".glossary")).toContainText("meticuloso");
  await shot(page, "iphone13-black-hard-words");
});

test("a later Display choice for the native line survives leaving and coming back", async ({
  page,
}) => {
  await openPlayer(page, { lang: "fr", srt: FR, nativeSrt: FR_NATIVE });
  await startPlaying(page);
  await pick(page, /^\+ My language/);
  await expect(page.locator(".native-line .blurred")).toHaveCount(0);

  await openSheet(page, "More");
  await page.getByLabel("Native-language line").selectOption("blur");
  await expect(page.locator(".native-line .blurred")).toHaveCount(1);

  // Clicking the radio that is already selected must not overwrite it.
  await pick(page, /^\+ My language/);
  await expect(page.locator(".native-line .blurred")).toHaveCount(1);
  await page.getByRole("button", { name: "Watch", exact: true }).click();
  await toFilm(page);
  await expect(page.locator(".native-line .blurred")).toHaveCount(1);
});
