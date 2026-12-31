import type { Page } from "@playwright/test";
import { giveKey, mockCatalog } from "./catalog";
import { expect, test } from "./fixtures";

const explore = (page: Page) =>
  page.getByRole("button", { name: /^Explore films and series/ }).click();
const search = (page: Page) => page.getByRole("searchbox", { name: "Film or series title" });
const grid = (page: Page) => page.locator(".poster-grid");

test.use({ uiStart: "simple" });

test("browse: rows, a film's page, back to the same place, its subtitles", async ({ page }) => {
  await mockCatalog(page);
  await giveKey(page);
  await explore(page);
  await expect(page.getByRole("heading", { name: "Explore", exact: true })).toBeVisible();
  const row = page.getByRole("region", { name: "Films made in English" });
  await expect(row.getByRole("listitem")).toHaveCount(12);
  await expect(row.locator("img").first()).toHaveJSProperty("complete", true);
  expect(
    await row
      .locator("img")
      .first()
      .evaluate((i: HTMLImageElement) => i.naturalWidth),
  ).toBe(342);
  // A title without a poster still says its name.
  await expect(row.getByRole("button", { name: /^The Winters/ })).toContainText("The Winters");

  await page.getByRole("region", { name: "Best rated series" }).scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => window.scrollY);
  expect(before).toBeGreaterThan(0);
  await row.getByRole("button", { name: "Northern Light (2024), film" }).click();
  await expect(page.getByRole("heading", { name: "Northern Light" })).toBeFocused();
  await expect(page.getByText("2024 · 112 min · ★ 8.4")).toBeVisible();
  await expect(page.getByText(/^A retired lighthouse keeper/)).toBeVisible();
  await page.getByRole("button", { name: "Back to the catalog" }).click();
  await expect(row.getByRole("button", { name: "Northern Light (2024), film" })).toBeFocused();
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);

  await row.getByRole("button", { name: "Northern Light (2024), film" }).click();
  await page.getByRole("button", { name: "Find subtitles", exact: true }).click();
  await expect(page.getByText("Northern Light (2024)", { exact: false }).first()).toBeVisible();
});

test("search while typing, films or series only, and clear", async ({ page }) => {
  const calls = await mockCatalog(page);
  await giveKey(page);
  await explore(page);
  await search(page).fill("glass");
  await expect(page.getByRole("heading", { name: "Results for “glass”" })).toBeVisible();
  await expect(grid(page).getByRole("listitem")).toHaveCount(1);
  await page.getByRole("radio", { name: "Series" }).check();
  await expect(grid(page).getByRole("button", { name: /The Glass Garden .*series/ })).toBeVisible();
  expect(calls.some((call) => call.startsWith("search/tv"))).toBe(true);
  await search(page).fill("zzz");
  await expect(page.getByText("Nothing found. Try another title.")).toBeVisible();
  await search(page).fill("");
  await expect(page.getByRole("region", { name: "Series made in English" })).toBeVisible();
});

test("search at hand on Watch: its results, and without text the whole catalog", async ({
  page,
}) => {
  await mockCatalog(page);
  await giveKey(page);
  await search(page).fill("glass");
  await search(page).press("Enter");
  await expect(page.getByRole("heading", { name: "Results for “glass”" })).toBeVisible();
  await expect(search(page)).toHaveValue("glass");
  await expect(grid(page).getByRole("button", { name: /^The Glass Garden/ })).toBeVisible();
  await page.getByRole("button", { name: "Watch", exact: true }).click();
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByRole("region", { name: "Best rated films" })).toBeVisible();
});

test("a genre holds everything: more pages come near the end", async ({ page }) => {
  const calls = await mockCatalog(page);
  await giveKey(page);
  await explore(page);
  await page.getByRole("button", { name: "Comedy", exact: true }).click();
  await expect(grid(page).getByRole("button").first()).toBeVisible();
  await expect(async () => {
    await page.mouse.wheel(0, 5000);
    await expect(grid(page).getByRole("listitem")).toHaveCount(72, { timeout: 500 });
  }).toPass();
  await expect(page.getByRole("button", { name: "Show more" })).toHaveCount(0);
  await page.getByRole("checkbox", { name: "Only made in English" }).check();
  await expect
    .poll(() => calls.filter((c) => c.includes("with_original_language=en")).at(-1))
    .toContain("with_genres=35");
});

test("series: from a poster on Watch to an episode; back returns to Watch", async ({ page }) => {
  await mockCatalog(page);
  await giveKey(page);
  const row = page.getByRole("region", { name: "Popular this week" });
  await row
    .getByRole("button", { name: /, series$/ })
    .first()
    .click();
  await expect(page.getByText("2 seasons")).toBeVisible();
  await page.getByRole("button", { name: "Back to Watch", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Watch", exact: true })).toBeVisible();
  await row
    .getByRole("button", { name: /, series$/ })
    .first()
    .click();
  await page.getByLabel("Season").selectOption("2");
  await page.getByRole("button", { name: /^2\. The Signal 2/ }).click();
  await expect(page.getByText(/· S02E02 · The Signal 2/)).toBeVisible();
});

test("a title that does not load says so on its page, and back works", async ({ page }) => {
  await mockCatalog(page);
  await page.route(/\/3\/movie\//, (r) =>
    r.fulfill({ status: 502, headers: { "Access-Control-Allow-Origin": "*" }, body: "" }),
  );
  await giveKey(page);
  await explore(page);
  const row = page.getByRole("region", { name: "Best rated films" });
  await row.getByRole("button", { name: /^High Tide/ }).click();
  await expect(page.getByRole("heading", { name: "High Tide" })).toBeVisible();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByRole("button", { name: "Find subtitles", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Back to the catalog" }).click();
  await expect(row).toBeInViewport();
});

test("no connection: said once, and trying again brings the catalog", async ({ page }) => {
  await mockCatalog(page);
  await giveKey(page);
  await expect(page.getByRole("region", { name: "Popular this week" })).toBeVisible();
  const down = /\/3\/(?:discover|search)\//;
  await page.route(down, (r) => r.abort());
  await explore(page);
  await expect(page.getByRole("alert")).toHaveCount(1);
  await search(page).fill("glass");
  await expect(page.getByRole("heading", { name: "Results for “glass”" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(1);
  await page.unroute(down);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(grid(page).getByRole("listitem")).toHaveCount(1);
  await search(page).fill("");
  await page.getByRole("button", { name: "See all: Best rated films" }).click();
  await expect(page.getByRole("heading", { name: "Best rated films" })).toBeFocused();
  await page.getByRole("button", { name: "Back to the whole catalog" }).click();
  await expect(page.getByRole("region", { name: "Best rated films" })).toBeVisible();
});

test("without a key: Watch shows no posters, Explore explains the key, then the catalog", async ({
  page,
}) => {
  const asked = await mockCatalog(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Choose a film" })).toBeVisible();
  await explore(page);
  await page.getByLabel("TMDB API read access token").fill("tmdb-e2e");
  expect(asked).toEqual([]);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("region", { name: "Best rated films" })).toBeVisible();
});

for (const width of [320, 390]) {
  test(`nothing scrolls sideways at ${width} px with 200 % text`, async ({ page }) => {
    await mockCatalog(page);
    await page.setViewportSize({ width, height: 844 });
    await giveKey(page);
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    const wide = () =>
      page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    await explore(page);
    await expect(page.getByRole("region", { name: "Best rated films" })).toBeVisible();
    expect(await wide()).toBeLessThanOrEqual(0);
    await page
      .getByRole("button", { name: /^Northern Light/ })
      .first()
      .click();
    await expect(page.getByRole("button", { name: "Find subtitles", exact: true })).toBeVisible();
    expect(await wide()).toBeLessThanOrEqual(0);
  });
}
