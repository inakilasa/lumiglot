import { expectFits, newSteer, pickMatrix, srt, toWatch } from "./auto-subtitles";
import { expect, test } from "./fixtures";
import { openSheet } from "./nav";

test.use({ viewport: { width: 390, height: 844 } });

const ready = (page: import("@playwright/test").Page) =>
  page.getByText(/Subtitles ready: \d+ lines/);

test("a clearly good track is picked and the film opens, with one search and one download", async ({
  page,
}) => {
  const steer = newSteer();
  await toWatch(page, steer);
  await pickMatrix(page);
  await expect(ready(page)).toBeVisible();
  // No "Find subtitles" press, and nothing to choose from: just the choice and a way to change it.
  await expect(page.getByRole("button", { name: "Find subtitles" })).toHaveCount(0);
  await expect(page.getByText("The.Matrix.1999.1080p.BluRay")).toBeVisible();
  await expect(page.getByRole("button", { name: "Change subtitles" })).toBeVisible();
  await expectFits(page, ["Change subtitles", "Start watching"]);
  expect(steer.counts.search).toEqual(["en"]);
  expect(steer.counts.download).toBe(1);

  await page.getByRole("button", { name: "Start watching" }).click();
  await expect(page.getByRole("heading", { name: /The Matrix/ })).toBeVisible();
  await openSheet(page, "More");
  await expect(page.getByRole("button", { name: "Change subtitles" })).toBeVisible();
  await expectFits(page, ["Change subtitles"]);
  // Back and forth does not repeat any request: the saved choice answers.
  await page.getByRole("button", { name: "Watch", exact: true }).click();
  await page.getByRole("button", { name: /^Search by title/ }).click();
  await pickMatrix(page);
  await expect(ready(page)).toBeVisible();
  expect(steer.counts.search).toEqual(["en"]);
  expect(steer.counts.download).toBe(1);
});

test("the change option lists the current one marked and replaces the track, from the step and from the player", async ({
  page,
}) => {
  const steer = newSteer({
    results: {
      en: [
        { id: 1, release: "The.Matrix.1999.1080p.BluRay" },
        { id: 2, release: "The.Matrix.1999.WEB-DL", downloads: 4000 },
      ],
    },
    files: [srt(125, "First", 2), srt(124, "Second", 3), srt(126, "Third", 4)],
  });
  await toWatch(page, steer);
  await pickMatrix(page);
  await expect(page.getByText("Subtitles ready: 2 lines.")).toBeVisible();

  await page.getByRole("button", { name: "Change subtitles" }).click();
  const current = page.getByRole("button", { name: /In use: .*BluRay/ });
  await expect(current).toBeVisible();
  await expectFits(page, [/In use:/, /WEB-DL/, "Keep the current ones"]);
  await page.getByRole("button", { name: /WEB-DL/ }).click();
  await expect(page.getByText("Subtitles ready: 3 lines.")).toBeVisible();
  await expect(page.getByText("The.Matrix.1999.WEB-DL")).toBeVisible();
  expect(steer.counts.search).toEqual(["en"]); // the list came from the session cache

  // From the player: the list opens with the new current one marked, and picking returns to the film.
  await page.getByRole("button", { name: "Start watching" }).click();
  await openSheet(page, "More");
  await page.getByRole("button", { name: "Change subtitles" }).click();
  await expect(page.getByRole("button", { name: /In use: .*WEB-DL/ })).toBeVisible();
  await page.getByRole("button", { name: /BluRay/ }).click();
  await expect(page.getByRole("heading", { name: /The Matrix/ })).toBeVisible();
  await expect(page.locator(".subtitle-source")).toContainText("The.Matrix.1999.1080p.BluRay");
  // That one was saved before, so choosing it again downloads nothing.
  expect(steer.counts.download).toBe(2);
});

test("a weak result shows the list with a plain explanation and downloads nothing", async ({
  page,
}) => {
  const steer = newSteer({ results: { en: [{ id: 5, release: "Some.Cam.Rip", downloads: 12 }] } });
  await toWatch(page, steer);
  await pickMatrix(page);
  await expect(page.getByText("No option is clearly good, so you choose.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Some.Cam.Rip/ })).toBeVisible();
  await expectFits(page, [/Some.Cam.Rip/]);
  expect(steer.counts.download).toBe(0);
  await page.getByRole("button", { name: /Some.Cam.Rip/ }).click();
  await expect(ready(page)).toBeVisible();
});

test("a wrong-length track is replaced once, then the list explains", async ({ page }) => {
  const steer = newSteer({
    results: {
      en: [
        { id: 1, release: "Short.Cut" },
        { id: 2, release: "Other.Cut", downloads: 8000 },
        { id: 3, release: "Third.Cut", downloads: 7000 },
      ],
    },
    files: [srt(40, "short"), srt(30, "also short"), srt(125, "never reached")],
  });
  await toWatch(page, steer);
  await pickMatrix(page);
  await expect(page.getByText(/do not fit the length of the film/)).toBeVisible();
  expect(steer.counts.download).toBe(2); // the pick and ONE retry, never a third
  await expect(page.getByRole("button", { name: /Third.Cut/ })).toBeVisible();
});

test("quota exhausted: the clear message, the list and the upload, with no retry loop", async ({
  page,
}) => {
  const steer = newSteer({ downloadStatus: 406 });
  await toWatch(page, steer);
  await pickMatrix(page);
  await expect(page.getByRole("alert")).toContainText("Daily download limit");
  await expect(page.getByRole("button", { name: /The.Matrix.1999.1080p.BluRay/ })).toBeVisible();
  await expect(page.getByLabel("Or upload a .srt / .vtt file from this device")).toBeEnabled();
  await page.waitForTimeout(1500);
  expect(steer.counts.download).toBe(1);
  await expectFits(page, [/The.Matrix/]);
  // The uploaded-file path still works.
  await page.getByLabel("Or upload a .srt / .vtt file from this device").setInputFiles({
    name: "own.srt",
    mimeType: "text/plain",
    buffer: Buffer.from(srt(120, "mine")),
  });
  await expect(page.getByText("Subtitles ready: 2 lines.")).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("a missing native track never blocks the film, and a slow one lands later", async ({
  page,
}) => {
  const steer = newSteer({ searchDelayMs: { es: 1500 } });
  await toWatch(page, steer, { es: true });
  await pickMatrix(page, true);
  await expect(page.getByText(/Subtítulos listos: \d+ líneas/)).toBeVisible();
  // The Spanish search is still running: the film opens anyway.
  await expect(page.getByText("Buscando también subtítulos en tu idioma…")).toBeVisible();
  await expect(page.getByRole("button", { name: "Empezar a ver" })).toBeEnabled();
  await expectFits(page, ["Cambiar subtítulos", "Empezar a ver"]);
  await expect(
    page.getByText("No hay subtítulos en tu idioma. Puedes añadirlos más abajo."),
  ).toBeVisible();
  expect(steer.counts.search.sort()).toEqual(["en", "es"]);
  expect(steer.counts.download).toBe(1);
  await page.getByRole("button", { name: "Empezar a ver" }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("a native track found in parallel is paired without any click", async ({ page }) => {
  const steer = newSteer({
    results: {
      en: [{ id: 1, release: "Matrix.EN" }],
      es: [{ id: 2, release: "Matrix.ES", lang: "es" }],
    },
    files: [srt(125, "Wake up"), srt(125, "Despierta")],
  });
  await toWatch(page, steer, { es: true });
  await pickMatrix(page, true);
  await expect(page.getByText(/Subtítulos en tu idioma añadidos/)).toBeVisible();
  expect(steer.counts.download).toBe(2); // one study track, one native track
});

test("changing film quickly never saves or opens the previous film's subtitles", async ({
  page,
}) => {
  const steer = newSteer({
    files: [srt(125, "MATRIX-LINE"), srt(50, "BREAKING-LINE")],
    fileDelayMs: 1200,
  });
  await toWatch(page, steer);
  await pickMatrix(page);
  await expect(page.getByText(/Downloading/)).toBeVisible();
  await page.getByRole("button", { name: "Change", exact: true }).click(); // leaves the film while it downloads
  await page.getByLabel("Film or series title").fill("breaking bad");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page
    .getByRole("main")
    .getByRole("button", { name: /Breaking Bad \(2008\)/ })
    .click();
  await page.getByRole("button", { name: "1. Pilot" }).click();
  await page.waitForTimeout(2500); // the first film's download has answered by now
  const titles = await page.evaluate(
    () =>
      new Promise<string[]>((resolve) => {
        const open = indexedDB.open("lumiglot");
        open.onsuccess = () => {
          const all = open.result.transaction("tracks").objectStore("tracks").getAll();
          all.onsuccess = () =>
            resolve((all.result as { title?: string }[]).map((t) => t.title ?? ""));
        };
      }),
  );
  expect(titles.some((title) => title.includes("The Matrix"))).toBe(false);
  await expect(page.getByText("Breaking Bad · S01E01 · Pilot")).toBeVisible();
});

test("the search can be cancelled and then offers the list and the upload", async ({ page }) => {
  const steer = newSteer({ searchDelayMs: { en: 3000 } });
  await toWatch(page, steer);
  await pickMatrix(page);
  await expect(page.getByText(/Looking for subtitles in/)).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText("Search cancelled.")).toBeVisible();
  await page.waitForTimeout(3500);
  await expect(ready(page)).toHaveCount(0);
  expect(steer.counts.download).toBe(0);
  await expect(page.getByLabel("Or upload a .srt / .vtt file from this device")).toBeEnabled();
});

test("a narrow phone with a long unbroken release name: the list never scrolls sideways", async ({
  page,
}) => {
  await page.setViewportSize({ width: 340, height: 700 });
  const release = `The.Matrix.${"VeryLongReleaseName".repeat(5)}`;
  await toWatch(page, newSteer({ results: { en: [{ id: 1, release, downloads: 10 }] } }));
  await pickMatrix(page);
  await expect(page.getByRole("button", { name: /VeryLongReleaseName/ })).toBeVisible();
  await expectFits(page, [/VeryLongReleaseName/]);
});
