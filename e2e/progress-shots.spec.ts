import { mkdirSync } from "node:fs";
import { expect, test } from "@playwright/test";
import es from "../apps/pwa/src/i18n/es.json" with { type: "json" };
import { seedStats } from "./progress";

// Spanish screenshots for a human look (M9-T3). Only when SHOTS_DIR is set.
const dir = process.env.SHOTS_DIR;
test.skip(!dir, "set SHOTS_DIR to take the screenshots");
test.use({ deviceScaleFactor: 2 });

for (const size of [
  { name: "iphone13", width: 390, height: 844 },
  { name: "320", width: 320, height: 640 },
]) {
  test(`progress shots ${size.name}`, async ({ page }) => {
    mkdirSync(dir as string, { recursive: true });
    await page.setViewportSize(size);
    const shot = (name: string) =>
      page.screenshot({ path: `${dir}/m9-t3-${size.name}-${name}.png`, fullPage: true });
    await page.goto("/");
    await page.getByRole("button", { name: "Español" }).click();
    await expect(page.getByText(es["progress.empty"])).toBeVisible();
    await shot("1-vacio");
    await seedStats(page, 14);
    await page.getByRole("button", { name: "Español" }).click(); // the language is not kept over a reload
    const section = page.getByRole("region", { name: es["progress.title"] });
    await expect(section.getByText(/Días seguidos: \d+\./)).toBeVisible();
    await section.getByText(es["progress.chartList"]).click();
    await shot("2-dos-semanas");
    await section.getByRole("button", { name: es["progress.erase"] }).click();
    await shot("3-confirmar-borrado");
  });
}
