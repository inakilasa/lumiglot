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
  await page.getByRole("button", { name: "Save" }).nth(index).click();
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
