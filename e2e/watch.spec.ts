import { expect, test } from "./fixtures";
import { mockApis, saveKey } from "./helpers";
import { closeSheet, go, openSheet, toFilm, toWords } from "./nav";

test("search → film → best subtitle track is saved", async ({ page }) => {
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
  await expect(page.getByText("Subtitles ready: 1 lines.")).toBeVisible();
});

test("asks for keys before searching", async ({ page }) => {
  // Redesign: without a TMDB key, "Search by title" explains the key step by step instead of
  // failing after a search; the own file and the example never ask for one.
  await page.goto("/");
  await go(page, "Watch");
  await expect(page.getByRole("button", { name: /^I have a subtitle file/ })).toBeVisible();
  await page.getByRole("button", { name: /^Explore films and series/ }).click();
  await expect(page.getByLabel("Film or series title")).toHaveCount(0);
  await expect(page.getByText("Open themoviedb.org and create a free account.")).toBeVisible();
  await expect(page.getByLabel("TMDB API read access token")).toBeVisible();
  await expect(page.getByRole("button", { name: "Test", exact: true })).toBeVisible();
  await page.getByLabel("TMDB API read access token").fill("tmdb-e2e");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  // Saved: the steps give way to the search itself.
  await expect(page.getByLabel("Film or series title")).toBeVisible();
});

test("a missing OpenSubtitles key is explained where it is needed, with its detail", async ({
  page,
}) => {
  await mockApis(page);
  await page.goto("/");
  await go(page, "Settings");
  await saveKey(page, "TMDB API read access token", "tmdb-e2e", 0);
  await go(page, "Watch");
  await page.getByRole("button", { name: /^Explore films and series/ }).click();
  await page.getByLabel("Film or series title").fill("matrix");
  await page.getByRole("button", { name: "Search" }).click();
  await page
    .getByRole("main")
    .getByRole("button", { name: /The Matrix \(1999\)/ })
    .click();
  await page.getByRole("button", { name: "Find subtitles", exact: true }).click();
  const alert = page.getByRole("alert").filter({ hasText: "A key this search needs" });
  await expect(alert).toContainText('Missing user key "apiKey"'); // advanced mode shows the detail
  await expect(page.getByLabel("OpenSubtitles API key")).toBeVisible();
});

test("settings: learning my own language swaps the two", async ({ page }) => {
  await page.goto("/");
  await go(page, "Settings");
  await page.getByLabel("My language", { exact: true }).selectOption("fr");
  await expect(page.getByLabel("Language I am learning").locator("option")).toHaveText([
    "English",
    "French",
    "Italian",
    "Spanish",
  ]);
  await page.getByLabel("Language I am learning").selectOption("fr");
  await expect(page.getByLabel("My language", { exact: true })).toHaveValue("en");
});

test.describe("a newcomer", () => {
  test.use({ uiStart: "new" });

  test("skipping after switching the interface to Spanish keeps Spanish as my language", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Español" }).click();
    await page.getByRole("button", { name: "Saltar y elegir película" }).click();
    await page.getByRole("button", { name: "Ajustes", exact: true }).click();
    await expect(page.getByLabel("Mi idioma", { exact: true })).toHaveValue("es");
  });

  test("the simple mode shows the plain error without its code", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Skip and choose a film" }).click();
    await page.getByRole("button", { name: /^I have a subtitle file/ }).click();
    await page
      .locator('input[type="file"]')
      .first()
      .setInputFiles({
        name: "x.srt",
        mimeType: "text/plain",
        buffer: Buffer.from("nothing here"),
      });
    await expect(page.getByRole("alert")).toHaveText("That file has no readable subtitles.");
  });
});

test("series → season → episode → own uploaded file", async ({ page }) => {
  await mockApis(page);
  await page.goto("/");
  await go(page, "Settings");
  await saveKey(page, "TMDB API read access token", "tmdb-e2e", 0);

  await go(page, "Watch");

  await page.getByRole("button", { name: /^Explore films and series/ }).click();
  await page.getByLabel("Film or series title").fill("breaking bad");
  await page.getByRole("button", { name: "Search" }).click();
  await page
    .getByRole("main")
    .getByRole("button", { name: /Breaking Bad \(2008\)/ })
    .click();
  await page.getByRole("button", { name: "1. Pilot" }).click();
  await expect(page.getByText("Breaking Bad · S01E01 · Pilot")).toBeVisible();

  await page.getByLabel("Or upload a .srt / .vtt file from this device").setInputFiles({
    name: "Breaking.Bad.S01E01.es.srt",
    mimeType: "text/plain",
    buffer: Buffer.from(
      "1\n00:00:01,000 --> 00:00:02,000\nHola\n\n2\n00:00:03,000 --> 00:00:04,000\nAdiós\n",
    ),
  });
  await expect(page.getByText("Subtitles ready: 2 lines.")).toBeVisible();
});

test("player: sync to a line, follow time, nudge and pause", async ({ page }) => {
  await page.clock.install();
  await mockApis(page);
  await page.goto("/");
  await go(page, "Settings");
  await saveKey(page, "TMDB API read access token", "tmdb-e2e", 0);
  await go(page, "Watch");
  await page.getByRole("button", { name: /^Explore films and series/ }).click();
  await page.getByLabel("Film or series title").fill("matrix");
  await page.getByRole("button", { name: "Search" }).click();
  await page
    .getByRole("main")
    .getByRole("button", { name: /The Matrix \(1999\)/ })
    .click();
  await page.getByRole("button", { name: "Find subtitles", exact: true }).click();
  await page.getByLabel("Or upload a .srt / .vtt file from this device").setInputFiles({
    name: "matrix.en.srt",
    mimeType: "text/plain",
    buffer: Buffer.from(
      "1\n00:01:00,000 --> 00:01:02,000\nWake up, Neo.\n\n2\n00:01:03,000 --> 00:01:05,000\nFollow the white rabbit.\n",
    ),
  });
  await page.getByRole("button", { name: "Start watching" }).click();

  const clock = page.locator(".clock time");
  const line = page.locator(".current-line");
  await expect(clock).toHaveText("0:00");
  await openSheet(page, "Sync");
  await expect(page.locator(".sync blockquote")).toHaveText("Wake up, Neo.");
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "I hear this line now" }).click();
  await expect(line).toHaveText("Wake up, Neo.");
  await expect(clock).toHaveText("1:00");

  await page.clock.runFor(3200);
  await expect(line).toHaveText("Follow the white rabbit.");
  await page.getByRole("button", { name: "Pause" }).click();
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "Subtitles 0.5 s later" }).click();
  await page.clock.runFor(10_000);
  await expect(clock).toHaveText("1:02");
  // 62.7 s: between the two lines (the first ends at 62.0 s), so nothing is on screen.
  await expect(line).toBeEmpty();

  await openSheet(page, "Sync");
  const jump = page.getByRole("group", { name: "Jump to time" });
  await jump.getByLabel("min").fill("1");
  await jump.getByLabel("s", { exact: true }).fill("3");
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "Go" }).click();
  await expect(clock).toHaveText("1:03");
  await expect(line).toHaveText("Follow the white rabbit.");
  await openSheet(page, "Sync");
  await jump.getByLabel("s", { exact: true }).fill("75");
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "Go" }).click();
  await expect(page.getByRole("alert")).toContainText("up to 59");

  // A line picked with ‹ stays picked while the clock runs; tapping syncs to it.
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "Previous line" }).click();
  await page.clock.runFor(5000);
  await openSheet(page, "Sync");
  await expect(page.locator(".sync blockquote")).toHaveText("Wake up, Neo.");
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "I hear this line now" }).click();
  await expect(clock).toHaveText("1:00");

  // Switching tabs keeps the sync.
  await go(page, "Settings");
  await toFilm(page);
  await expect(clock).not.toHaveText("0:00");

  // Previous line (an advanced option, off for newcomers) is shown dimmed once switched on;
  // tapping a word freezes the lines while time runs on.
  await openSheet(page, "Subtitles");
  await page.getByRole("checkbox", { name: "Show the previous line" }).check();
  await closeSheet(page);
  // Timeline: synced at 60.0 s → 63.5 s (line 2 on, 63–65 s) → frozen → 66.5 s (silence).
  await page.clock.runFor(3500);
  await expect(line).toHaveText("Follow the white rabbit.");
  await expect(page.locator(".previous-line")).toHaveText("Wake up, Neo.");
  await page.getByRole("button", { name: "rabbit", exact: true }).click();
  await page.clock.runFor(3000);
  await expect(line).toHaveText("Follow the white rabbit.");
  await expect(page.getByRole("region", { name: "Selected word" })).toContainText("rabbit");
  await expect(page.getByRole("button", { name: "Save word" })).toBeFocused();
  // A second word extends the selection to a phrase, which is saved with its line.
  await page.getByRole("button", { name: "white", exact: true }).click();
  await expect(page.locator(".word-title")).toHaveText("white rabbit");
  await page.getByRole("button", { name: "Save phrase" }).click();
  await expect(page.getByRole("button", { name: "Saved ✓" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Back to live subtitles" })).toBeFocused();
  await page.getByRole("button", { name: "Back to live subtitles" }).click();
  await expect(line).toBeEmpty();
  await expect(page.locator(".previous-line")).toHaveText("Follow the white rabbit.");

  // Highlighting: "rabbit" (rank ~3k) is above A2 but not B1 (default); the level is remembered.
  const hard = page.locator(".previous-line .hard");
  await openSheet(page, "Subtitles");
  await expect(page.getByLabel("Your level")).toHaveValue("B1");
  await expect(hard).toHaveCount(0);
  await openSheet(page, "Subtitles");
  await page.getByLabel("Your level").selectOption("A2");
  await expect(hard).toHaveText(["rabbit"]);
  await go(page, "Settings");
  await expect(
    page.getByText(/^English, French, Italian and Spanish words by frequency/),
  ).toBeVisible();
  await toFilm(page);
  await openSheet(page, "Subtitles");
  await expect(page.getByLabel("Your level")).toHaveValue("A2");

  await toWords(page, "Saved");
  const saved = page.getByRole("listitem");
  await expect(saved).toHaveCount(1);
  await expect(saved).toContainText("white rabbit");
  await expect(saved).toContainText("Follow the white rabbit.");
  await expect(saved).toContainText("The Matrix (1999) · 1:03");
  await page.getByRole("button", { name: "Remove: white rabbit" }).click();
  await expect(page.getByText("Nothing saved yet.", { exact: false })).toBeVisible();

  // Display preferences apply at once (stored in the profile like the level, see profile.test.ts).
  await toFilm(page);
  await expect(page.locator(".previous-line")).toBeVisible();
  await openSheet(page, "Subtitles");
  await page.getByLabel("Show the previous line").uncheck();
  await expect(page.locator(".previous-line")).toHaveCount(0);
  await openSheet(page, "Subtitles");
  // The level still matters while hard words are glossed (the newcomer's mode): go back to the original only.
  await page.getByRole("radio", { name: /^Original/ }).check();
  await page.getByLabel("Highlight words above my level").uncheck();
  await expect(page.getByLabel("Your level")).toHaveCount(0);
  await openSheet(page, "Subtitles");
  await page.getByLabel("Subtitle size").fill("1.5");
  await expect(page.locator(".subtitles")).toHaveAttribute("style", /--subtitle-scale: 1.5/);
  await expect(page.locator("#sheet-view output")).toHaveText("150%");
});
