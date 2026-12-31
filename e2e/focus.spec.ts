import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { openPlayer } from "./helpers";
import { enterBlack, go, openSheet } from "./nav";

// Hidden = visually clipped but still in the page (screen readers keep them).
const controlsHidden = (page: Page) => page.locator("html[data-focus=hidden] .controls-hidden");

test("focus view: manual, off on open, button in and out, never stored", async ({ page }) => {
  await openPlayer(page);
  await expect(page.locator("html[data-focus]")).toHaveCount(0);
  await expect(page.locator(".controls-hidden")).toHaveCount(0);

  await enterBlack(page);
  await expect(page.locator("html[data-focus=hidden]")).toBeAttached();
  await page.locator(".player").click({ position: { x: 2, y: 2 } });
  await page.getByRole("button", { name: "Leave black view" }).click();
  await expect(page.locator("html[data-focus]")).toHaveCount(0);

  // Not remembered: entering, then reopening the player, starts in the normal view.
  await enterBlack(page);
  await page.reload();
  await go(page, "Watch");
  await expect(page.locator("html[data-focus]")).toHaveCount(0);
});

test("focus view: pure black, controls on tap, word tap opens its panel", async ({ page }) => {
  await page.clock.install();
  await openPlayer(page, { focus: true });
  const play = page.getByRole("button", { name: /^(Start|Pause)$/ });
  const hidden = controlsHidden(page);

  await expect(page.locator(":root")).toHaveCSS("background-color", "rgb(0, 0, 0)");
  await expect(hidden).toHaveCount(2);
  await expect(play).toBeAttached();
  // The film has the screen for itself: the destinations are not there, on black or not.
  await expect(page.locator(".tabbar")).toHaveCount(0);

  // Tapping empty space shows the controls, which hide again after a few seconds.
  await page.locator(".player").click({ position: { x: 2, y: 2 } });
  await expect(hidden).toHaveCount(0);
  await page.clock.runFor(9000);
  await expect(hidden).toHaveCount(2);

  // Keyboard: focusing a hidden control reveals it and keeps a visible focus ring.
  await page.locator(".dock button").first().focus();
  await expect(hidden).toHaveCount(0);
  await expect(page.locator(".dock button:focus")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(hidden).toHaveCount(2);

  // The way back to Watch is hidden too, but tabbing into it shows it.
  await page.getByRole("button", { name: "Back to Watch" }).focus();
  await expect(hidden).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Back to Watch" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(hidden).toHaveCount(2);

  // A word tap opens the detail panel without revealing the controls.
  await page.locator(".player").click({ position: { x: 2, y: 2 } });
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "I hear this line now" }).click();
  await page.getByRole("button", { name: "Hide controls" }).click();
  await page.getByRole("button", { name: "Neo", exact: true }).click();
  await expect(page.getByRole("region", { name: "Selected word" })).toContainText("Neo");
  await expect(hidden).toHaveCount(2);
});
