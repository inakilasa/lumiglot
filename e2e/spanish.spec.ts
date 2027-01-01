import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { openPlayer } from "./helpers";
import { closeSheet, openSheet, toWords } from "./nav";

// Learning Spanish, explained in English, with everything English has.
const SCENE = "1\n00:00:00,000 --> 00:10:00,000\nMe di cuenta tarde: el mono metió la pata.\n";

// Screenshots for a human look, only when SHOTS_DIR is set.
async function shot(page: Page, name: string) {
  const dir = process.env.SHOTS_DIR;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: join(dir, `${name}.png`) });
}

test.describe("first use in English", () => {
  test.use({
    uiStart: "new",
    locale: "en-GB",
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
  });

  test("choose Spanish, take its level test and open the example in Spanish", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /Spanish/ }).click();
    await shot(page, "1-choose-spanish");
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByRole("button", { name: /test/i }).click();
    await page.getByRole("button", { name: "Start" }).click();
    const know = page.getByRole("button", { name: "I know it", exact: true });
    await expect(know).toBeVisible();
    await shot(page, "2-level-test");
    for (let guard = 0; guard < 60 && (await know.isVisible()); guard++) await know.click();
    await expect(page.getByRole("status")).toContainText("A1");
    await page.getByRole("button", { name: /choose a film/i }).click();
    await page.getByRole("button", { name: /example/i }).click();
    await expect(page.getByText(/Date prisa/).first()).toBeVisible();
    await shot(page, "3-example");
  });
});

test("hard words, expressions and the word card in Spanish", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openPlayer(page, { lang: "es", srt: SCENE });
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "I hear this line now" }).click();
  await openSheet(page, "Subtitles");
  await page.getByRole("radio", { name: /^\+ Hard words/ }).click();
  const strip = page.getByRole("region", { name: "Highlighted words and expressions" });
  await expect(strip).toContainText("put one's foot in it");
  await expect(strip).toContainText("monkey");
  await shot(page, "4-hard-words");

  await closeSheet(page);
  await page.getByRole("button", { name: "cuenta", exact: true }).click();
  const panel = page.getByRole("region", { name: "Selected word" });
  await expect(panel).toContainText("darse cuenta");
  await expect(panel).toContainText("to realise");
  await expect(panel.getByText(/English Wiktionary/)).toBeVisible();
  await shot(page, "5-expression");
  await page.getByRole("button", { name: "Save “Me di cuenta”" }).click();
  await toWords(page, "Saved");
  await expect(page.getByRole("listitem")).toContainText("Me di cuenta");
});
