import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { openPlayer } from "./helpers";
import { closeSheet, openSheet, toWords } from "./nav";

// Learning Italian, explained in Spanish, with everything English has.
const SCENE = "1\n00:00:00,000 --> 00:10:00,000\nNon ce la faccio più con questa scimmia.\n";

// Screenshots for a human look, only when SHOTS_DIR is set.
async function shot(page: Page, name: string) {
  const dir = process.env.SHOTS_DIR;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: join(dir, `${name}.png`) });
}

test.describe("first use in Spanish", () => {
  test.use({
    uiStart: "new",
    locale: "es-ES",
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
  });

  test("choose Italian, take its level test and open the example in Italian", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /Italiano/ }).click();
    await shot(page, "1-elegir-italiano");
    await page.getByRole("button", { name: "Siguiente" }).click();
    await page.getByRole("button", { name: "Siguiente" }).click();
    await page.getByRole("button", { name: /test/i }).click();
    await page.getByRole("button", { name: "Empezar" }).click();
    const know = page.getByRole("button", { name: "La conozco", exact: true });
    await expect(know).toBeVisible();
    await shot(page, "2-test-de-nivel");
    for (let guard = 0; guard < 60 && (await know.isVisible()); guard++) await know.click();
    await expect(page.getByRole("status")).toContainText("A1");
    await page.getByRole("button", { name: /elegir película/ }).click();
    await page.getByRole("button", { name: /ejemplo/i }).click();
    await expect(page.getByText(/Sbrigati/).first()).toBeVisible();
    await shot(page, "3-ejemplo");
  });
});

test("hard words, expressions and the word card in Italian", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openPlayer(page, { lang: "it", srt: SCENE });
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "I hear this line now" }).click();
  await openSheet(page, "Subtitles");
  await page.getByRole("radio", { name: /^\+ Hard words/ }).click();
  const strip = page.getByRole("region", { name: "Highlighted words and expressions" });
  await expect(strip).toContainText("conseguirlo");
  await expect(strip).toContainText("mono");
  await shot(page, "4-palabras-dificiles");

  await closeSheet(page);
  await page.getByRole("button", { name: "faccio", exact: true }).click();
  const panel = page.getByRole("region", { name: "Selected word" });
  await expect(panel).toContainText("farcela");
  await expect(panel).toContainText("conseguirlo");
  await expect(panel.getByText(/Morph-it! 0\.4\.8/)).toBeVisible();
  await shot(page, "5-expresion");
  await page.getByRole("button", { name: "Save “ce la faccio”" }).click();
  await toWords(page, "Saved");
  await expect(page.getByRole("listitem")).toContainText("ce la faccio");
});
