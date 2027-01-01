import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page } from "@playwright/test";
import { enterBlack, go } from "./nav";

// The whole flow runs against recorded-shape fixtures: no real TMDB/OpenSubtitles calls.
const providers = join(import.meta.dirname, "..", "packages", "providers", "src");
const fixture = (path: string) => readFileSync(join(providers, path), "utf8");
const RELAY = "https://lumiglot-relay.porton-7k2q.workers.dev";

export async function mockApis(page: Page) {
  const json = (body: string) => ({ status: 200, contentType: "application/json", body });
  const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };
  const empty = JSON.stringify({ page: 1, total_pages: 1, results: [] });
  await page.route(/api\.themoviedb\.org\/3\/(?:trending|discover)\//, (r) =>
    r.fulfill({ ...json(empty), headers: cors }),
  );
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

const WAKE_UP_SRT = "1\n00:01:00,000 --> 00:01:02,000\nWake up, Neo.\n";

/** `lang`: the subtitle language picked before the upload (the film's language). `nativeSrt`: a native-language track to add (the film language must differ from the UI language). */
export async function openPlayer(
  page: Page,
  { focus = false, srt = WAKE_UP_SRT, lang = "en", nativeSrt = "" } = {},
) {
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
  // Other languages are not offered: the name of the file says them.
  if (["fr", "it", "es"].includes(lang))
    await page.getByLabel("Subtitle language").selectOption(lang);
  await page.getByLabel("Or upload a .srt / .vtt file from this device").setInputFiles({
    name: `matrix.${lang}.srt`,
    mimeType: "text/plain",
    buffer: Buffer.from(srt),
  });
  if (nativeSrt !== "") {
    await page.getByLabel("Or upload a native-language .srt / .vtt file").setInputFiles({
      name: "matrix.native.srt",
      mimeType: "text/plain",
      buffer: Buffer.from(nativeSrt),
    });
    await expect(page.getByText("Native-language subtitles added:")).toBeVisible();
  }
  await page.getByRole("button", { name: "Start watching" }).click();
  if (focus) await enterBlack(page);
}
