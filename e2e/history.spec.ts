import type { Page } from "@playwright/test";
import { expectFits, newSteer, pickMatrix, srt, toWatch } from "./auto-subtitles";
import { mockCatalog } from "./catalog";
import { expect, test } from "./fixtures";
import { go, openSheet, toFilm } from "./nav";

test.use({ viewport: { width: 390, height: 844 } });

const steerTwo = () =>
  newSteer({
    results: {
      en: [{ id: 1, release: "The.Matrix.1999.1080p.BluRay" }],
    },
    files: [srt(125, "Wake up"), srt(45, "Pilot line", 3)],
  });

async function openMatrix(page: Page) {
  const steer = steerTwo();
  await toWatch(page, steer);
  await pickMatrix(page);
  await page.getByRole("button", { name: "Start watching" }).click();
  await expect(page.getByRole("heading", { name: /^The Matrix/ })).toBeVisible();
  await historySaved(page);
  return steer;
}

/** The history row is written a moment after the player opens: wait for it before reloading. */
const historySaved = (page: Page) =>
  expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<number>((resolve) => {
            const open = indexedDB.open("lumiglot");
            open.onsuccess = () => {
              const count = open.result.transaction("history").objectStore("history").count();
              count.onsuccess = () => {
                open.result.close();
                resolve(count.result);
              };
            };
          }),
      ),
    )
    .toBeGreaterThan(0);

/** What is rarely needed on a title (from the beginning, remove) waits behind its dots. */
const options = (page: Page) =>
  page.getByRole("button", { name: /^Options for The Matrix/ }).click();

const toWatchScreen = (page: Page) => go(page, "Watch");

test("a title opened once is listed first, and one tap resumes it with no request at all", async ({
  page,
}) => {
  await openMatrix(page);
  await page.reload();
  await toWatchScreen(page);
  const list = page.getByRole("list", { name: "Recently watched titles" });
  await expect(list.getByRole("button", { name: /^The Matrix.*1999/ })).toBeVisible();
  // The history comes before the ways to choose a film (redesign: the search is one of them).
  const historyBox = await page.getByRole("heading", { name: "Recently watched" }).boundingBox();
  const searchBox = await page
    .getByRole("button", { name: /^Explore films and series/ })
    .boundingBox();
  expect((historyBox?.y ?? 1) < (searchBox?.y ?? 0)).toBe(true);
  await expectFits(page, [/^The Matrix/, /^Options for The Matrix/, "Clear the list"]);

  await page.context().setOffline(true);
  const requests: string[] = [];
  page.on("request", (r) => {
    // The app's own code chunks come from the page's origin (cached by the service worker in use).
    if (!/^(data|blob):/.test(r.url()) && new URL(r.url()).origin !== "http://localhost:4173")
      requests.push(r.url());
  });
  await list.getByRole("button", { name: /^The Matrix/ }).click();
  await expect(page.getByRole("heading", { name: /^The Matrix/ })).toBeVisible();
  await openSheet(page, "More");
  await expect(page.getByRole("button", { name: "Change subtitles" })).toBeVisible();
  expect(requests).toEqual([]);
  await page.context().setOffline(false);
});

test("Change subtitles still works for a film opened from the history, after a reload", async ({
  page,
}) => {
  const steer = steerTwo();
  steer.results.en = [
    { id: 1, release: "The.Matrix.1999.1080p.BluRay" },
    { id: 2, release: "The.Matrix.1999.WEB-DL", downloads: 4000 },
  ];
  await toWatch(page, steer);
  await pickMatrix(page);
  await page.getByRole("button", { name: "Start watching" }).click();
  await historySaved(page);
  await page.reload();
  await toWatchScreen(page);
  await page.getByRole("button", { name: /^The Matrix/ }).click();
  await openSheet(page, "More");
  await page.getByRole("button", { name: "Change subtitles" }).click();
  await expect(page.getByRole("button", { name: /In use: .*BluRay/ })).toBeVisible();
  await page.getByRole("button", { name: /WEB-DL/ }).click();
  await expect(page.getByRole("heading", { name: /^The Matrix/ })).toBeVisible();
});

test("a saved position can be continued or started from the beginning; 'Continue' only appears with one", async ({
  page,
}) => {
  await openMatrix(page);
  await go(page, "Watch");
  await expect(page.getByText(/Continue/)).toHaveCount(0);
  await toFilm(page);
  await openSheet(page, "Sync");
  const jump = page.getByRole("group", { name: "Jump to time" });
  await jump.getByLabel("min").fill("30");
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "Go" }).click();
  await expect(page.locator(".clock time")).toHaveText("30:00");
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<number | undefined>((resolve) => {
            const open = indexedDB.open("lumiglot");
            open.onsuccess = () => {
              const all = open.result.transaction("history").objectStore("history").getAll();
              all.onsuccess = () => resolve(all.result[0]?.positionMs);
            };
          }),
      ),
    )
    .toBe(1_800_000);
  await page.reload();
  await toWatchScreen(page);
  const item = page.getByRole("button", { name: /^The Matrix.*Continue/ });
  await expect(item).toBeVisible();
  await expect(item).toContainText("Continue from 30:00");
  await item.click();
  await expect(page.locator(".clock time")).toHaveText("30:00");

  await toWatchScreen(page);
  await options(page);
  await page.getByRole("button", { name: "From the beginning" }).click();
  await expect(page.locator(".clock time")).toHaveText("0:00");
  await toWatchScreen(page);
  await expect(page.getByText(/Continue/)).toHaveCount(0);
});

test("a series offers the next episode through the automatic pick; a missing one says so", async ({
  page,
}) => {
  const steer = newSteer({ files: [srt(58, "Pilot line", 3)] });
  await toWatch(page, steer);
  await page.getByLabel("Film or series title").fill("breaking bad");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page
    .getByRole("main")
    .getByRole("button", { name: /Breaking Bad \(2008\)/ })
    .click();
  await page.getByRole("button", { name: "1. Pilot" }).click();
  await page.getByRole("button", { name: "Start watching" }).click();
  await toWatchScreen(page);
  await expect(
    page.getByRole("button", { name: /^(Back to the film: )?Breaking Bad.*S01E01/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Next: S01E02" }).click();
  await expect(page.getByText(/Breaking Bad · S01E02/)).toBeVisible();
  await expect(page.getByText(/Subtitles ready/)).toBeVisible();
  await page.getByRole("button", { name: "Start watching" }).click();
  await toWatchScreen(page);
  // The season list says S01E03 exists but the mocked season has two episodes: a clear message, nothing breaks.
  await page.getByRole("button", { name: "Next: S01E03" }).click();
  await expect(page.getByText("That episode was not found.")).toBeVisible();
  await expect(
    page.getByRole("button", { name: /^(Back to the film: )?Breaking Bad.*S01E02/ }),
  ).toBeVisible();
  // Nothing breaks: the other ways to choose a film are still there (the search among them).
  await expect(page.getByRole("button", { name: /^Explore films and series/ })).toBeVisible();
});

test("remove with undo, then clear everything after a confirmation; saved subtitles stay", async ({
  page,
}) => {
  await openMatrix(page);
  await toWatchScreen(page);
  await options(page);
  await page.getByRole("button", { name: "Remove The Matrix from the list" }).click();
  await expect(page.getByText(/saved subtitles stay on this device/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Recently watched" })).toBeFocused();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(
    page.getByRole("button", { name: /^(Back to the film: )?The Matrix/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Clear the list" }).click();
  await expect(page.getByText(/saved subtitles, words and cards stay/)).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(
    page.getByRole("button", { name: /^(Back to the film: )?The Matrix/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Clear the list" }).click();
  await page.getByRole("button", { name: "Yes, clear it" }).click();
  await expect(page.getByText(/Nothing here yet/)).toBeVisible();
  const tracks = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const open = indexedDB.open("lumiglot");
        open.onsuccess = () => {
          const count = open.result.transaction("tracks").objectStore("tracks").count();
          count.onsuccess = () => resolve(count.result);
        };
      }),
  );
  expect(tracks).toBe(1);
});

test("a very long unbroken title never causes sideways scroll at 340 px", async ({ page }) => {
  await openMatrix(page);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const open = indexedDB.open("lumiglot");
        open.onsuccess = () => {
          const store = open.result.transaction("history", "readwrite").objectStore("history");
          const all = store.getAll();
          all.onsuccess = () => {
            const row = all.result[0];
            store.put({ ...row, title: "W".repeat(290), id: `${row.id}-long` });
            resolve();
          };
        };
      }),
  );
  for (const width of [340, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await page.reload();
    await toWatchScreen(page);
    await expect(page.getByRole("button", { name: /^WWWWWWWW/ })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  }
});

test("the home screen shows a short list", async ({ page }) => {
  await openMatrix(page);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Recently watched" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: /^(Back to the film: )?The Matrix/ }),
  ).toBeVisible();
});

test("removing the only entry on the home screen keeps the undo", async ({ page }) => {
  await openMatrix(page);
  await page.reload();
  await options(page);
  await page.getByRole("button", { name: "Remove The Matrix from the list" }).click();
  await expect(page.getByText(/saved subtitles stay on this device/)).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(
    page.getByRole("button", { name: /^(Back to the film: )?The Matrix/ }),
  ).toBeVisible();
});

test("a title saved before the catalog had posters gets its own, on the cover and for good", async ({
  page,
}) => {
  await openMatrix(page);
  const asked = await mockCatalog(page);
  // As saved by an earlier version.
  const poster = (forget: boolean) =>
    page.evaluate(
      (drop) =>
        new Promise<string | undefined>((resolve) => {
          const open = indexedDB.open("lumiglot");
          open.onsuccess = () => {
            const saving = open.result.transaction("history", "readwrite");
            const store = saving.objectStore("history");
            const all = store.getAll();
            all.onsuccess = () => {
              const [{ poster, ...rest }] = all.result;
              if (drop) store.put(rest);
              saving.oncomplete = () => {
                open.result.close();
                resolve(poster);
              };
            };
          };
        }),
      forget,
    );
  await poster(true);
  await page.reload();
  const cover = page.locator(".history-item.cover");
  await expect(cover.locator("img")).toHaveJSProperty("complete", true);
  expect(await poster(false)).toBe("/p3.jpg");
  await expectFits(page, [/^The Matrix/, /^Options for The Matrix/]);

  const details = () => asked.filter((call) => call.startsWith("movie/603")).length;
  expect(details()).toBe(1);
  await page.reload();
  await expect(cover.locator("img")).toBeVisible();
  expect(details()).toBe(1);
});
