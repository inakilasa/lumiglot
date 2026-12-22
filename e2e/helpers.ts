import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page } from "@playwright/test";

// The whole flow runs against recorded-shape fixtures: no real TMDB/OpenSubtitles calls.
const providers = join(import.meta.dirname, "..", "packages", "providers", "src");
const fixture = (path: string) => readFileSync(join(providers, path), "utf8");
const RELAY = "https://lumiglot-relay.porton-7k2q.workers.dev";

export async function mockApis(page: Page) {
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

export async function saveKey(page: Page, label: string, value: string, index: number) {
  await page.getByLabel(label).fill(value);
  await page.getByRole("button", { name: "Save", exact: true }).nth(index).click();
  await expect(page.getByText("Saved on this device.").nth(index)).toBeVisible();
}

export async function openPlayer(page: Page, { focus = false } = {}) {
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
    buffer: Buffer.from("1\n00:01:00,000 --> 00:01:02,000\nWake up, Neo.\n"),
  });
  await page.getByRole("button", { name: "Start watching" }).click();
  if (!focus) await leaveFocusView(page);
}

/** The player opens in focus view; most flows need the controls, so turn the view off. */
export async function leaveFocusView(page: Page) {
  await page.locator(".player").click({ position: { x: 2, y: 2 } });
  await page.locator(".display-prefs summary").click();
  await page.getByLabel("Focus view (black screen, controls hidden)").uncheck();
  await page.locator(".display-prefs summary").click();
}
