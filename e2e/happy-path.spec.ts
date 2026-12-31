import { expect, test } from "./fixtures";
import { mockApis, saveKey } from "./helpers";
import { go, openSheet, toWords } from "./nav";

// The v0.1 promise in one go: find a film, get its subtitles, sync with the TV, keep a word.
// Providers are mocked (e2e/helpers.ts); the clock is faked so line timing is deterministic.
test("happy path: film → subtitles → sync → save a word → review it", async ({ page }) => {
  await page.clock.install();
  await mockApis(page);
  await page.goto("/");

  await go(page, "Settings");
  await saveKey(page, "TMDB API read access token", "tmdb-e2e", 0);
  await saveKey(page, "OpenSubtitles API key", "os-e2e", 1);

  await go(page, "Watch");

  await page.getByRole("button", { name: /^Explore films and series/ }).click();
  await page.getByLabel("Film or series title").fill("matrix");
  await page.getByRole("button", { name: "Search" }).click();
  await page
    .getByRole("main")
    .getByRole("button", { name: /The Matrix \(1999\)/ })
    .click();
  await page.getByRole("button", { name: "Find subtitles", exact: true }).click();
  await page.getByRole("button", { name: /Best match/ }).click();
  await page.getByRole("button", { name: "Start watching" }).click();
  await expect(page.locator("html[data-focus]")).toHaveCount(0); // opens in the normal view

  // Sync: the learner taps when the first line is heard on the TV.
  await openSheet(page, "Sync");
  await expect(page.locator(".sync blockquote")).toHaveText("Wake up, Neo...");
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "I hear this line now" }).click();
  await expect(page.locator(".current-line")).toHaveText("Wake up, Neo...");

  // Tap a word: the line freezes while the film goes on, and the word is saved with its line.
  // The dictionary is precached by the service worker: the gloss must appear with no network.
  await expect
    .poll(() =>
      page.evaluate(async () =>
        (await Promise.all((await caches.keys()).map(async (k) => (await caches.open(k)).keys())))
          .flat()
          .some((request) => /dictionary-.*\.json$/.test(request.url)),
      ),
    )
    .toBe(true);
  await page.context().setOffline(true);
  await page.getByRole("button", { name: "Wake", exact: true }).click();
  const panel = page.getByRole("region", { name: "Selected word" });
  await expect(panel).toContainText("despertar");
  await expect(panel.getByRole("link", { name: "FreeDict" })).toBeVisible();
  await expect(panel.getByText("CC BY-SA 4.0").first()).toBeVisible();
  await page.context().setOffline(false);
  await page.clock.runFor(5000);
  await expect(page.locator(".current-line")).toHaveText("Wake up, Neo...");
  await page.getByRole("button", { name: "Save word" }).click();
  await expect(page.getByRole("button", { name: "Saved ✓" })).toBeVisible();
  await page.getByRole("button", { name: "Back to live subtitles" }).click();
  // The fixture's only line (1–3 s) has ended during the 5 s freeze.
  await expect(page.locator(".current-line")).toBeEmpty();

  await toWords(page, "Saved");
  const saved = page.getByRole("listitem");
  await expect(saved).toHaveCount(1);
  await expect(saved).toContainText("Wake");
  await expect(saved).toContainText("Wake up, Neo...");
  await expect(saved).toContainText("The Matrix (1999) · 0:01");

  // Review: the word is hidden in its line until revealed, then graded.
  await toWords(page, "Review");
  await expect(page.getByText("_____ up, Neo...")).toBeVisible();
  await page.getByRole("button", { name: "Show answer" }).click();
  await expect(page.getByText("Wake", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Good" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Done for now" })).toBeVisible();
});
