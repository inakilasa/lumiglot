// Store pictures (M8-T6), 1280x800, from our own test page (own clip, invented lines, no real service).
// Skipped in normal runs: SHOTS_DIR=<dir> pnpm exec playwright test -c playwright.ext.config.ts store-shots
import type { Page } from "@playwright/test";
import { expect, openFilm, test, turnOn } from "./fixture";

const dir = process.env.SHOTS_DIR;
test.skip(!dir, "set SHOTS_DIR to take store pictures");

const TEXTS = {
  es: { locale: "es-ES", save: "Guardar palabra", saved: /Guardada/ },
  en: { locale: "en-US", save: "Save word", saved: /Saved/ },
} as const;

for (const [lang, texts] of Object.entries(TEXTS)) {
  test.describe(lang, () => {
    test.use({ locale: texts.locale });

    test(`store pictures ${lang}`, async ({ context, worker, extensionId }) => {
      const shot = (page: Page, name: string) =>
        page.screenshot({ path: `${dir}/${lang}-${name}.png` });
      const page = await openFilm(context, "", 25);
      await page.setViewportSize({ width: 1280, height: 800 });
      const popup = await turnOn(context, worker, extensionId, page);
      await popup.locator("#level").selectOption("A2");
      await popup.locator("#mode").selectOption("native");
      await page.bringToFront();
      await page.mouse.move(0, 0);
      await expect(page.locator("lumiglot-overlay .line.native").first()).toBeVisible();
      await shot(page, "1-two-lines");

      await popup.locator("#mode").selectOption("hardWords");
      await page.bringToFront();
      await expect(page.locator("lumiglot-overlay .line.gloss").first()).toBeVisible();
      await shot(page, "2-hard-words");

      await popup.locator("#mode").selectOption("native");
      await page.bringToFront();
      await page.locator("lumiglot-overlay .w", { hasText: /^reluctant$/ }).click();
      await expect(page.locator("lumiglot-overlay .panel")).toBeVisible();
      await page.locator("lumiglot-overlay .panel button", { hasText: texts.save }).click();
      await expect(page.locator("lumiglot-overlay .panel")).toContainText(texts.saved);
      await shot(page, "3-word-panel");
    });
  });
}
