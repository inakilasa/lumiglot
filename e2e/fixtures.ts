import { test as base, expect, type Page } from "@playwright/test";

export type UiStart = "advanced" | "simple" | "new";

/**
 * Gets a fresh browser past the first use, in the given interface mode, through the real UI:
 * skip the three questions, then (advanced) switch the mode on in Settings. Safe to repeat
 * on a page already past them; works in English and Spanish. The profile stays in
 * IndexedDB, so the test's own navigation starts from there. "new": leave the first use alone.
 */
export async function prepare(page: Page, start: UiStart = "advanced") {
  await withoutCatalog(page);
  if (start === "new") return;
  await page.goto("/");
  const skip = page.getByRole("button", {
    name: /^(Skip and choose a film|Saltar y elegir película)$/,
  });
  const nav = page.getByRole("navigation", { name: /^(Main|Principal)$/ });
  await expect(skip.or(nav)).toBeVisible();
  if (await skip.isVisible()) await skip.click();
  await expect(nav).toBeVisible();
  if (start === "advanced") {
    await nav.getByRole("button", { name: /^(Settings|Ajustes)$/ }).click();
    await page.getByRole("checkbox", { name: /^(Advanced mode|Modo avanzado)$/ }).check();
    await expect(page.getByText(/^(Everything is shown:|Se ve todo:)/)).toBeVisible();
    await nav.getByRole("button", { name: /^(Watch|Ver)$/ }).click();
  }
}

/**
 * No test reaches the real catalog: by default the relay offers none (404) and TMDB answers nothing.
 * `mockApis` and `mockCatalog` put their own answers over this.
 */
async function withoutCatalog(page: Page) {
  const headers = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };
  const none = { status: 404, headers, body: "not found" };
  await page.route("https://lumiglot-relay.porton-7k2q.workers.dev/tmdb/**", (r) =>
    r.fulfill(none),
  );
  await page.route("https://api.themoviedb.org/**", (r) => r.fulfill(none));
  await page.route("https://image.tmdb.org/**", (r) => r.fulfill(none));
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
