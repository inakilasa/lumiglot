import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { openPlayer } from "./helpers";
import { enterBlack, openSheet } from "./nav";

// What the screenshot walks found: panels opened out of sight on a phone on its side, and a black view that kept the old scroll and ignored taps at the edges.

/** The whole element is inside the window. */
async function expectInSight(page: Page, selector: string) {
  await expect
    .poll(() =>
      page.evaluate((css) => {
        const box = document.querySelector(css)?.getBoundingClientRect();
        if (!box || box.height === 0) return "missing";
        return box.top >= 0 && box.bottom <= window.innerHeight + 1
          ? "in sight"
          : `${box.top}-${box.bottom}`;
      }, selector),
    )
    .toBe("in sight");
}

test.describe("a phone on its side", () => {
  test.use({ viewport: { width: 780, height: 360 } });

  test("the dock and every panel open in sight", async ({ page }) => {
    await openPlayer(page);
    await expectInSight(page, ".dock");
    await openSheet(page, "Sync");
    await expectInSight(page, "#sheet-sync");
    await openSheet(page, "Subtitles");
    await expectInSight(page, "#sheet-view");
    await openSheet(page, "Sync");
    await expectInSight(page, "#sheet-sync .sheet-head");
    await openSheet(page, "More");
    await expectInSight(page, "#sheet-more .sheet-head");
  });
});

test("the black view starts at its top and answers a tap at the very edge", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 500 });
  await openPlayer(page);
  await enterBlack(page);
  await expect(page.locator(":root")).toHaveAttribute("data-focus", "hidden");
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await page.mouse.click(2, 40);
  await expect(page.locator(":root")).toHaveAttribute("data-focus", "open");
});
