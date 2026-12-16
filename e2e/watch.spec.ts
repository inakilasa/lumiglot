import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";

// The whole flow runs against recorded-shape fixtures: no real TMDB/OpenSubtitles calls.
const providers = join(import.meta.dirname, "..", "packages", "providers", "src");
const fixture = (path: string) => readFileSync(join(providers, path), "utf8");
const RELAY = "https://lumiglot-relay.porton-7k2q.workers.dev";

async function mockApis(page: Page) {
  const json = (body: string) => ({ status: 200, contentType: "application/json", body });
  const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };
  await page.route("https://api.themoviedb.org/3/search/multi**", (r) =>
    r.fulfill({ ...json(fixture("tmdb/__fixtures__/search.json")), headers: cors }),
  );
  await page.route("https://api.themoviedb.org/3/tv/1396/season/1**", (r) =>
    r.fulfill({ ...json(fixture("tmdb/__fixtures__/tv-1396-season-1.json")), headers: cors }),
  );
  await page.route("https://api.themoviedb.org/3/tv/1396?**", (r) =>
    r.fulfill({ ...json(fixture("tmdb/__fixtures__/tv-1396.json")), headers: cors }),
  );
  await page.route("https://api.themoviedb.org/3/movie/603**", (r) =>
    r.fulfill({ ...json(fixture("tmdb/__fixtures__/movie-603.json")), headers: cors }),
  );
  await page.route(`${RELAY}/opensubtitles/api/v1/subtitles**`, (r) =>
    r.fulfill({ ...json(fixture("opensubtitles/__fixtures__/search.json")), headers: cors }),
  );
  await page.route(`${RELAY}/opensubtitles/api/v1/download`, (r) =>
    r.fulfill({ ...json(fixture("opensubtitles/__fixtures__/download.json")), headers: cors }),
  );
  await page.route(`${RELAY}/opensubtitles/file**`, (r) =>
    r.fulfill({
      status: 200,
      contentType: "text/plain",
      body: fixture("opensubtitles/__fixtures__/1954677.srt"),
      headers: cors,
    }),
  );
}

async function saveKey(page: Page, label: string, value: string, index: number) {
  await page.getByLabel(label).fill(value);
  await page.getByRole("button", { name: "Save", exact: true }).nth(index).click();
  await expect(page.getByText("Saved on this device.").nth(index)).toBeVisible();
}

test("search → film → best subtitle track is saved", async ({ page }) => {
  await mockApis(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Settings" }).click();
  await saveKey(page, "TMDB API read access token", "tmdb-e2e", 0);
  await saveKey(page, "OpenSubtitles API key", "os-e2e", 1);

  await page.getByRole("button", { name: "Watch" }).click();
  await page.getByLabel("Film or series title").fill("matrix");
  await page.getByRole("button", { name: "Search" }).click();
  await page.getByRole("button", { name: /The Matrix \(1999\)/ }).click();
  await page.getByRole("button", { name: "Find subtitles" }).click();
  await page.getByRole("button", { name: /Best match/ }).click();
  await expect(page.getByText("Subtitles ready: 1 lines.")).toBeVisible();
});

test("asks for keys before searching", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Watch" }).click();
  await page.getByLabel("Film or series title").fill("matrix");
  await page.getByRole("button", { name: "Search" }).click();
  const alert = page.getByRole("alert");
  await expect(alert).toContainText("Add your TMDB and OpenSubtitles keys in Settings first.");
  await expect(alert).toContainText('Missing user key "readAccessToken"');
});

test("series → season → episode → own uploaded file", async ({ page }) => {
  await mockApis(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Settings" }).click();
  await saveKey(page, "TMDB API read access token", "tmdb-e2e", 0);

  await page.getByRole("button", { name: "Watch" }).click();
  await page.getByLabel("Film or series title").fill("breaking bad");
  await page.getByRole("button", { name: "Search" }).click();
  await page.getByRole("button", { name: /Breaking Bad \(2008\)/ }).click();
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
  await page.getByRole("button", { name: "Settings" }).click();
  await saveKey(page, "TMDB API read access token", "tmdb-e2e", 0);
  await page.getByRole("button", { name: "Watch" }).click();
  await page.getByLabel("Film or series title").fill("matrix");
  await page.getByRole("button", { name: "Search" }).click();
  await page.getByRole("button", { name: /The Matrix \(1999\)/ }).click();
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
  await expect(page.locator(".sync blockquote")).toHaveText("Wake up, Neo.");
  await page.getByRole("button", { name: "I hear this line now" }).click();
  await expect(line).toHaveText("Wake up, Neo.");
  await expect(clock).toHaveText("1:00");

  await page.clock.runFor(3200);
  await expect(line).toHaveText("Follow the white rabbit.");
  await page.getByRole("button", { name: "Pause" }).click();
  await page.getByRole("button", { name: "Subtitles 0.5 s later" }).click();
  await page.clock.runFor(10_000);
  await expect(clock).toHaveText("1:02");
  // 62.7 s: between the two lines (the first ends at 62.0 s), so nothing is on screen.
  await expect(line).toBeEmpty();

  const jump = page.getByRole("group", { name: "Jump to time" });
  await jump.getByLabel("min").fill("1");
  await jump.getByLabel("s", { exact: true }).fill("3");
  await page.getByRole("button", { name: "Go" }).click();
  await expect(clock).toHaveText("1:03");
  await expect(line).toHaveText("Follow the white rabbit.");
  await jump.getByLabel("s", { exact: true }).fill("75");
  await page.getByRole("button", { name: "Go" }).click();
  await expect(page.getByRole("alert")).toContainText("up to 59");

  // A line picked with ‹ stays picked while the clock runs; tapping syncs to it.
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.getByRole("button", { name: "Previous line" }).click();
  await page.clock.runFor(5000);
  await expect(page.locator(".sync blockquote")).toHaveText("Wake up, Neo.");
  await page.getByRole("button", { name: "I hear this line now" }).click();
  await expect(clock).toHaveText("1:00");

  // Switching tabs keeps the sync.
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Player" }).click();
  await expect(clock).not.toHaveText("0:00");

  // Previous line is shown dimmed; tapping a word freezes the lines while time runs on.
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
  await expect(page.getByLabel("Your level")).toHaveValue("B1");
  await expect(hard).toHaveCount(0);
  await page.getByLabel("Your level").selectOption("A2");
  await expect(hard).toHaveText(["rabbit"]);
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByText("English word frequencies, adapted from")).toBeVisible();
  await page.getByRole("button", { name: "Player" }).click();
  await expect(page.getByLabel("Your level")).toHaveValue("A2");

  await page.getByRole("button", { name: "Saved", exact: true }).click();
  const saved = page.getByRole("listitem");
  await expect(saved).toHaveCount(1);
  await expect(saved).toContainText("white rabbit");
  await expect(saved).toContainText("Follow the white rabbit.");
  await expect(saved).toContainText("The Matrix (1999) · 1:03");
  await page.getByRole("button", { name: "Remove: white rabbit" }).click();
  await expect(page.getByText("Nothing saved yet.", { exact: false })).toBeVisible();

  // Display preferences apply at once (stored in the profile like the level, see profile.test.ts).
  await page.getByRole("button", { name: "Player" }).click();
  await expect(page.locator(".previous-line")).toBeVisible();
  await page.locator(".display-prefs summary").click();
  await page.getByLabel("Show the previous line").uncheck();
  await expect(page.locator(".previous-line")).toHaveCount(0);
  await page.getByLabel("Highlight words above my level").uncheck();
  await expect(page.getByLabel("Your level")).toHaveCount(0);
  await page.getByLabel("Subtitle size").fill("1.5");
  await expect(page.locator(".subtitles")).toHaveAttribute("style", /--subtitle-scale: 1.5/);
  await expect(page.locator(".display-prefs output")).toHaveText("150%");
});
