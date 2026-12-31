import { mkdirSync } from "node:fs";
import es from "../apps/pwa/src/i18n/es.json" with { type: "json" };
import { test } from "./fixtures";
import { openPlayer } from "./helpers";
import { openSheet } from "./nav";

// Spanish screenshots for a human look (M9-T4). Only when SHOTS_DIR is set; SHOTS_TAG = before|after.
const dir = process.env.SHOTS_DIR;
const tag = process.env.SHOTS_TAG ?? "after";
test.skip(!dir, "set SHOTS_DIR to take the screenshots");
test.use({ deviceScaleFactor: 2 });

for (const size of [
  { name: "iphone13", width: 390, height: 844 },
  { name: "320", width: 320, height: 640 },
]) {
  test(`a11y shots ${size.name}`, async ({ page }) => {
    mkdirSync(dir as string, { recursive: true });
    await page.setViewportSize(size);
    const shot = (name: string) =>
      page.screenshot({ path: `${dir}/m9-t4-${tag}-${size.name}-${name}.png`, fullPage: true });
    await openPlayer(page);
    await page.getByRole("button", { name: "Español" }).click();
    await openSheet(page, "Sync");
    await page.getByRole("button", { name: es["player.hearNow"] }).click();
    await shot("1-reproductor");
    await openSheet(page, "More");
    await page.getByRole("checkbox", { name: es["blind.switch"] }).check();
    await shot("2-sin-subtitulos-controles");
    await page.getByRole("button", { name: es["nav.home"], exact: true }).click();
    await shot("3-inicio");
    await page.getByRole("button", { name: es["nav.watch"], exact: true }).click();
    await shot("4-ver");
    await page.getByRole("button", { name: es["nav.settings"], exact: true }).click();
    await shot("5-ajustes");
  });
}
