import { mkdirSync } from "node:fs";
import es from "../apps/pwa/src/i18n/es.json" with { type: "json" };
import { expect, test } from "./fixtures";
import { openPlayer } from "./helpers";
import { openSheet } from "./nav";

// Spanish screenshots for a human look (M9-T2). Only when SHOTS_DIR is set.
const dir = process.env.SHOTS_DIR;
test.skip(!dir, "set SHOTS_DIR to take the screenshots");
test.use({ deviceScaleFactor: 2 });

const SRT = "1\n00:00:00,000 --> 00:10:00,000\nIl faut se réveiller, Neo.\n";

for (const size of [
  { name: "iphone13", width: 390, height: 844 },
  { name: "320", width: 320, height: 640 },
]) {
  test(`blind shots ${size.name}`, async ({ page }) => {
    mkdirSync(dir as string, { recursive: true });
    await page.setViewportSize(size);
    const shot = (name: string) =>
      page.screenshot({ path: `${dir}/m9-t2-${size.name}-${name}.png`, fullPage: true });
    await openPlayer(page, { lang: "fr", srt: SRT });
    await page.getByRole("button", { name: "Español" }).click();
    await openSheet(page, "Sync");
    await page.getByRole("button", { name: es["player.hearNow"] }).click();
    await openSheet(page, "More");
    await page.getByRole("checkbox", { name: es["blind.switch"] }).check();
    await shot("1-oculta");
    await page.getByRole("button", { name: es["blind.show"], exact: true }).click();
    await expect(page.locator(".current-line")).toContainText("Il faut");
    await shot("2-revelada");
    await page.getByRole("button", { name: es["blind.hide"] }).click();
    await shot("3-controles-con-cuenta");
    await page.getByRole("button", { name: es["player.focusEnter"] }).click();
    await shot("4-negro-oculta");
    await page.getByRole("button", { name: es["blind.show"], exact: true }).click();
    await shot("5-negro-revelada");
  });
}
