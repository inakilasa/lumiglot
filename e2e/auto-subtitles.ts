// Shared bits for the automatic-subtitle e2e (M7d-T1): a mocked OpenSubtitles whose answers a test can steer.
import { expect, type Page } from "@playwright/test";
import { mockApis, saveKey } from "./helpers";
import { go, openSheet, settled } from "./nav";

const RELAY = "https://lumiglot-relay.porton-7k2q.workers.dev";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };

export const srt = (endMin: number, text: string, lines = 2) =>
  Array.from({ length: lines }, (_, i) => {
    const start = i === lines - 1 ? endMin * 60 - 2 : 10 + i * 3;
    const stamp = (s: number) =>
      `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")},000`;
    return `${i + 1}\n${stamp(start)} --> ${stamp(start + 2)}\n${text} ${i + 1}\n`;
  }).join("\n");

interface Candidate {
  id: number;
  lang?: string;
  downloads?: number;
  hi?: boolean;
  release: string;
}

const item = (c: Candidate, lang: string) => ({
  id: String(c.id),
  type: "subtitle",
  attributes: {
    language: c.lang ?? lang,
    download_count: c.downloads ?? 9000,
    ratings: 8,
    hearing_impaired: c.hi ?? false,
    release: c.release,
    files: [{ file_id: c.id, cd_number: 1, file_name: `${c.release}.srt` }],
  },
});

export interface Steer {
  /** Candidates per requested language; missing language = no results. */
  results: Record<string, Candidate[]>;
  /** Body of each downloaded file, in order of request; the last one repeats. */
  files: string[];
  downloadStatus?: number;
  fileDelayMs?: number;
  searchDelayMs?: Record<string, number>;
  counts: { search: string[]; download: number; file: number };
}

export async function steerOpenSubtitles(page: Page, steer: Steer) {
  await page.route(`${RELAY}/opensubtitles/api/v1/subtitles**`, async (r) => {
    const lang = new URL(r.request().url()).searchParams.get("languages") ?? "en";
    steer.counts.search.push(lang);
    await new Promise((done) => setTimeout(done, steer.searchDelayMs?.[lang] ?? 0));
    const data = (steer.results[lang] ?? []).map((c) => item(c, lang));
    await r.fulfill({
      status: 200,
      contentType: "application/json",
      headers: cors,
      body: JSON.stringify({ total_count: data.length, data }),
    });
  });
  await page.route(`${RELAY}/opensubtitles/api/v1/download`, async (r) => {
    steer.counts.download += 1;
    if (steer.downloadStatus) {
      return r.fulfill({
        status: steer.downloadStatus,
        contentType: "application/json",
        headers: cors,
        body: JSON.stringify({ message: "quota" }),
      });
    }
    await r.fulfill({
      status: 200,
      contentType: "application/json",
      headers: cors,
      body: JSON.stringify({
        link: "https://www.opensubtitles.com/download/ABCDEF/subfile/x.srt",
        file_name: "x.srt",
        requests: 1,
        remaining: 9,
      }),
    });
  });
  await page.route(`${RELAY}/opensubtitles/file**`, async (r) => {
    const index = steer.counts.file;
    steer.counts.file += 1;
    await new Promise((done) => setTimeout(done, steer.fileDelayMs ?? 0));
    const body = steer.files[Math.min(index, steer.files.length - 1)] ?? "";
    await r.fulfill({ status: 200, contentType: "text/plain", headers: cors, body });
  });
}

export const newSteer = (partial: Partial<Steer> = {}): Steer => ({
  results: { en: [{ id: 1, release: "The.Matrix.1999.1080p.BluRay" }] },
  files: [srt(125, "Wake up")],
  counts: { search: [], download: 0, file: 0 },
  ...partial,
});

/** Keys saved, on Watch → Search by title, ready to search. `es` switches the interface and the learner's own language to Spanish. */
export async function toWatch(page: Page, steer: Steer, { es = false } = {}) {
  await mockApis(page);
  await steerOpenSubtitles(page, steer);
  await page.goto("/");
  if (es) {
    // A newcomer starts in "+ Hard words", which needs no track in their language: pick
    // "+ My language" once (on the example), so the search looks for one too.
    await page.getByRole("button", { name: /^Try an example/ }).click();
    await openSheet(page, "Subtitles");
    await page.getByRole("radio", { name: /^\+ My language/ }).click();
    await go(page, "Watch");
  }
  await go(page, "Settings");
  await saveKey(page, "TMDB API read access token", "tmdb-e2e", 0);
  await saveKey(page, "OpenSubtitles API key", "os-e2e", 1);
  if (es) {
    // Redesign: the native language is chosen in the first use or in Settings, not taken from
    // the interface language once the profile is stored.
    await page.getByRole("button", { name: "Español" }).click();
    await page.getByLabel("Mi idioma", { exact: true }).selectOption("es");
  }
  await page.getByRole("button", { name: es ? "Ver" : "Watch", exact: true }).click();
  await page
    .getByRole("button", {
      name: es ? /^Explorar películas y series/ : /^Explore films and series/,
    })
    .click();
}

export async function pickMatrix(page: Page, es = false) {
  await page
    .getByLabel(es ? "Título de la película o serie" : "Film or series title")
    .fill("matrix");
  await page.getByRole("button", { name: es ? "Buscar" : "Search", exact: true }).click();
  await page
    .getByRole("main")
    .getByRole("button", { name: /The Matrix \(1999\)/ })
    .click();
  await page.getByRole("button", { name: /^(Find subtitles|Buscar subtítulos)$/ }).click();
}

/** Nothing cut off or covered: no sideways scroll, and every named control sits inside the viewport. */
export async function expectFits(page: Page, names: (string | RegExp)[]) {
  await settled(page);
  const scroll = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(scroll).toBeLessThanOrEqual(0);
  const view = page.viewportSize();
  for (const name of names) {
    const box = await page.getByRole("button", { name }).first().boundingBox();
    expect(box, String(name)).not.toBeNull();
    if (!box || !view) continue;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(view.width);
    expect(box.height).toBeGreaterThanOrEqual(40);
    // The topmost element at the centre of the button is the button itself (nothing covers it).
    const covered = await page.evaluate(
      ([cx, cy]) => {
        const el = document.elementFromPoint(cx as number, cy as number);
        return el?.closest("button")?.textContent ?? null;
      },
      [box.x + box.width / 2, box.y + box.height / 2],
    );
    expect(covered, `${String(name)} is covered`).not.toBeNull();
  }
}
