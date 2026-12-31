import { mkdirSync } from "node:fs";
import type { Page } from "@playwright/test";
import es from "../apps/pwa/src/i18n/es.json" with { type: "json" };
import { expect, test } from "./fixtures";
import { mockApis } from "./helpers";
import { FAKE_MIC, prepare, seedSavedLines } from "./shadow-helpers";

// Spanish screenshots for a human look (M9-T1). Only when SHOTS_DIR is set.
const dir = process.env.SHOTS_DIR;
test.skip(!dir, "set SHOTS_DIR to take the screenshots");
test.use({ ...FAKE_MIC, locale: "es-ES", deviceScaleFactor: 2 });

async function open(page: Page) {
  await mockApis(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Guardadas", exact: true }).click();
  await seedSavedLines(page, es["saved.add.title"], es["saved.add.choose"]);
  await page.getByRole("button", { name: es["saved.add.confirm"] }).click();
  await page.getByRole("button", { name: `${es["shadow.open"]}: harbour` }).click();
  await expect(page.getByRole("heading", { name: es["shadow.title"] })).toBeVisible();
}

for (const size of [
  { name: "iphone13", width: 390, height: 844 },
  { name: "320", width: 320, height: 640 },
]) {
  test(`shadowing shots ${size.name}`, async ({ page }) => {
    mkdirSync(dir as string, { recursive: true });
    await page.setViewportSize(size);
    const shot = (name: string) =>
      page.screenshot({ path: `${dir}/m9-t1-${size.name}-${name}.png`, fullPage: true });
    await prepare(page, {
      model: true,
      heard: "I never said I would leave",
      voices: [{ lang: "en-GB", local: true }],
    });
    await open(page);
    await shot("1-antes");
    await page.getByRole("button", { name: es["shadow.record"] }).click();
    await expect(page.locator(".listening-indicator")).toHaveText(/Grabando… 1 s/);
    await shot("2-grabando");
    await page.getByRole("button", { name: es["shadow.stop"] }).click();
    await expect(page.getByText("Palabras entendidas: 5 de 7")).toBeVisible();
    await shot("3-resultado");
  });

  test(`shadowing shots no model no voice ${size.name}`, async ({ page }) => {
    await page.setViewportSize(size);
    await prepare(page, { model: false, voices: [] });
    await open(page);
    await page.screenshot({
      path: `${dir}/m9-t1-${size.name}-4-sin-modelo-sin-voz.png`,
      fullPage: true,
    });
  });
}
