import type { Page } from "@playwright/test";
import { expect, prepare, test } from "./fixtures";
import { openPlayer } from "./helpers";
import { becomeScreen, FR, FR_NATIVE } from "./link-helpers";
import { go, openSheet } from "./nav";

// Linking is one tap away: first in Settings, an icon on Watch, and a panel over the film.
test.use({ uiStart: "simple", viewport: { width: 390, height: 844 } });

const icon = (page: Page) => page.getByRole("button", { name: "Link a device", exact: true });

test("first in Settings and an icon on Watch, in the simple mode too", async ({ page }) => {
  await go(page, "Settings");
  await expect(page.locator(".settings h3").first()).toHaveText("Linked devices");
  await go(page, "Watch");
  await icon(page).click();
  await expect(page.getByRole("button", { name: "Show QR" })).toBeVisible();
  await page.getByRole("main").getByRole("button", { name: "Back to Watch" }).click();
  await expect(icon(page)).toBeVisible();
});

test("links from the film without leaving it, and the film goes on", async ({ page, browser }) => {
  await openPlayer(page, { lang: "fr", srt: FR, nativeSrt: FR_NATIVE });
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "I hear this line now" }).click();
  await icon(page).click();
  const sheet = page.locator("#sheet-link");
  await sheet.getByRole("button", { name: "Show QR" }).click();
  await expect(page.locator(".current-line")).toContainText("Il faut se réveiller");
  await sheet.getByText("Show the link as text").click();
  const field = sheet.getByRole("textbox");
  await expect(field).toHaveValue(/#link=1&k=/);
  const link = await field.inputValue();

  const tablet = await (await browser.newContext()).newPage();
  await prepare(tablet, "simple");
  await tablet.goto(link);
  await tablet.getByRole("button", { name: "Link", exact: true }).click();
  await sheet.getByRole("button", { name: "Done" }).click();
  await expect(sheet.getByText("Linked and working.")).toBeVisible({ timeout: 20_000 });
  await sheet.locator(".sheet-close").click();
  await expect(page.getByRole("button", { name: "Linked devices, connected" })).toBeFocused();
  await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();

  await becomeScreen(tablet);
  await expect(tablet.locator(".current-line")).toContainText("Il faut se réveiller", {
    timeout: 20_000,
  });
});

test("the black view keeps the panel while linking; closing it stops the code", async ({
  page,
}) => {
  await openPlayer(page, { focus: true });
  await page.clock.install();
  await page.locator(".stage").click({ position: { x: 5, y: 5 } });
  await icon(page).click();
  await page.locator("#sheet-link").getByRole("button", { name: "Show a code" }).click();
  await expect(page.getByText("Waiting for the other device…")).toBeVisible();
  await page.clock.runFor(12_000);
  await expect(page.locator(".code-big")).toBeInViewport();
  await page.keyboard.press("Escape");
  await expect(page.locator(".code-big")).toHaveCount(0);
  await expect(icon(page)).toBeFocused();
  await page.clock.runFor(9_000);
  await expect(page.locator(".controls-hidden").first()).toBeAttached();

  // Hiding the controls by hand takes the panel, and its code, with them.
  await page.locator(".stage").click({ position: { x: 5, y: 5 } });
  await icon(page).click();
  await page.locator("#sheet-link").getByRole("button", { name: "Show a code" }).click();
  await expect(page.locator(".code-big")).toBeVisible();
  await page.getByRole("button", { name: "Hide controls" }).dispatchEvent("click");
  await expect(page.locator(".code-big")).toHaveCount(0);
  await expect(page.locator(".controls-hidden").first()).toBeAttached();
});
