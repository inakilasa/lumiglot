import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { openPlayer } from "./helpers";
import { openSheet } from "./nav";

// What the redesign's screenshot walk found: panels opened under the tab bar on a phone on its
// side, and a black view that kept the old scroll and ignored taps at the edges.

/** The element is inside the part of the screen the tab bar leaves free. */
async function expectInSight(page: Page, selector: string) {
  await expect
    .poll(() =>
      page.evaluate((css) => {
        const box = document.querySelector(css)?.getBoundingClientRect();
        const bar = document.querySelector(".tabbar")?.getBoundingClientRect();
        if (!box || !bar || box.height === 0) return "missing";
        return box.top >= 0 && box.bottom <= bar.top + 1 ? "in sight" : `${box.top}-${box.bottom}`;
      }, selector),
    )
    .toBe("in sight");
}

test.describe("a phone on its side", () => {
  test.use({ viewport: { width: 780, height: 360 } });

  test("a panel opens in sight, above the tab bar", async ({ page }) => {
    await openPlayer(page);
    await openSheet(page, "Timing");
    await expectInSight(page, "#sheet-timing");
    await openSheet(page, "Text size");
    await expectInSight(page, "#sheet-size");
    await openSheet(page, "Sync");
    await expectInSight(page, "#sheet-sync .sheet-head");
    await openSheet(page, "More");
    await expectInSight(page, "#sheet-more .sheet-head");
  });
});

test("the black view starts at its top and answers a tap at the very edge", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 500 });
  await openPlayer(page);
  const enter = page.getByRole("button", { name: "Black view", exact: true });
  await enter.scrollIntoViewIfNeeded();
  await enter.click();
  await expect(page.locator(":root")).toHaveAttribute("data-focus", "hidden");
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await page.mouse.click(2, 40);
  await expect(page.locator(":root")).toHaveAttribute("data-focus", "open");
});
