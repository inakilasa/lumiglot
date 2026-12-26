import { test as base, expect, type Page } from "@playwright/test";

export type UiStart = "advanced" | "simple" | "new";

/**
 * Gets a fresh browser past the first use, in the given interface mode, through the real UI:
 * skip the three questions, then (advanced) switch the mode on in Settings. The profile stays in
 * IndexedDB, so the test's own navigation starts from there. "new": leave the first use alone.
 */
export async function prepare(page: Page, start: UiStart = "advanced") {
  if (start === "new") return;
  await page.goto("/");
  await page.getByRole("button", { name: "Skip and choose a film" }).click();
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
  if (start === "advanced") {
    await page.getByRole("button", { name: "Settings" }).click();
    await page.getByRole("checkbox", { name: "Advanced mode" }).check();
    await expect(page.getByText(/^Advanced mode is on/)).toBeVisible();
    await page.getByRole("button", { name: "Watch" }).click();
  }
}

/**
 * The suite's `test`: every page starts past the first use, in the advanced mode, so the tests
 * written before the redesign reach every function. `test.use({ uiStart: "simple" })` or
 * `"new"` start elsewhere.
 */
export const test = base.extend<{ uiStart: UiStart }>({
  uiStart: ["advanced", { option: true }],
  page: async ({ page, uiStart }, use) => {
    await prepare(page, uiStart);
    await use(page);
  },
});

export { expect };
