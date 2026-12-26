import { mkdirSync } from "node:fs";
import { expect, test } from "@playwright/test";
import es from "../apps/pwa/src/i18n/es.json" with { type: "json" };

// Spanish screenshots for a human look (M9-T5): a screen still loading, and its file gone. Only when SHOTS_DIR is set.
const dir = process.env.SHOTS_DIR;
test.skip(!dir, "set SHOTS_DIR to take the screenshots");
test.use({ deviceScaleFactor: 2, serviceWorkers: "block" });

for (const size of [
  { name: "iphone13", width: 390, height: 844 },
  { name: "320", width: 320, height: 640 },
]) {
  test(`chunk shots ${size.name}`, async ({ page }) => {
    mkdirSync(dir as string, { recursive: true });
    await page.setViewportSize(size);
    const shot = (name: string) =>
      page.screenshot({ path: `${dir}/m9-t5-${size.name}-${name}.png`, fullPage: true });
    await page.goto("/");
    await page.getByRole("button", { name: "Español" }).click();
    await page.route(/\/assets\/SavedScreen-[^/]+\.js$/, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 3000));
      return route.continue();
    });
    await page.getByRole("navigation").getByRole("button", { name: "Guardadas" }).click();
    await expect(page.getByRole("status").filter({ hasText: es["link.loading"] })).toBeVisible();
    await shot("1-cargando");
    await expect(page.getByRole("heading", { name: es["saved.title"] })).toBeVisible();

    await page.route(/\/assets\/ReviewScreen-[^/]+\.js$/, (route) =>
      route.fulfill({ status: 404, body: "gone" }),
    );
    await page.getByRole("navigation").getByRole("button", { name: "Repasar" }).click();
    await expect(page.getByRole("alert")).toContainText(es["chunk.failed"]);
    await shot("2-no-carga");
  });
}
