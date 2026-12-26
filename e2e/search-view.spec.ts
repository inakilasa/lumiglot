import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { CLIP_RATE, CLIPS, renderClip, wordyFilm } from "../packages/sync/src/testing/clips";
import { encodeWav } from "../packages/sync/src/testing/wav";
import { expect, test } from "./fixtures";
import { openPlayer } from "./helpers";
import { openSheet } from "./nav";

// M7b-T8: the search view. The fake microphone plays our own synthetic film (made-up words) and
// the fake speech model "hears" the lines of that stretch, so real engine events drive the view.
const film = wordyFilm();
const START_MS = 387_754;
const wavDir = mkdtempSync(join(tmpdir(), "lumiglot-search-view-"));
const wavPath = join(wavDir, "film.wav");
const clip = {
  ...(CLIPS[0] as (typeof CLIPS)[number]),
  mediaStartMs: START_MS,
  durationMs: 120_000,
};
writeFileSync(wavPath, encodeWav(renderClip(film, clip), CLIP_RATE));
test.afterAll(() => rmSync(wavDir, { recursive: true, force: true }));

const pad = (n: number, w = 2) => String(n).padStart(w, "0");
const srtTime = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)},${pad(ms % 1000, 3)}`;
};
const srt = film.cues
  .map((c, i) => `${i + 1}\n${srtTime(c.startMs)} --> ${srtTime(c.endMs)}\n${c.text}\n`)
  .join("\n");
const script = Array.from({ length: 30 }, (_, k) =>
  film.cues
    .filter((c) => c.startMs >= START_MS + k * 8_000 && c.startMs < START_MS + (k + 1) * 8_000)
    .map((c) => c.text)
    .join(" "),
);
const shots = process.env.SHOTS_DIR;

test.use({
  permissions: ["microphone"],
  launchOptions: {
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      `--use-file-for-fake-audio-capture=${wavPath}`,
    ],
  },
});

async function setup(page: Page, model: boolean) {
  await page.addInitScript(
    ([withModel, lines]) => {
      localStorage.setItem("lumiglot.mic", '{"noticeAccepted":true,"batterySaver":false}');
      if (withModel) localStorage.setItem("lumiglot.fake-asr", "1");
      localStorage.setItem("lumiglot.fake-asr-script", lines ?? "[]");
    },
    [model, JSON.stringify(script)] as const,
  );
  await openPlayer(page, { srt });
  await openSheet(page, "Sync"); // the listening tools live in «Sync»
}

/** Visible text outside the search view and the subtitle stage (must be none in the black view). */
const strayText = (page: Page) =>
  page.evaluate(() => {
    const visible = (el: Element) => {
      for (let node: Element | null = el; node; node = node.parentElement) {
        const style = getComputedStyle(node);
        if (style.visibility !== "visible" || style.clipPath !== "none") return false;
      }
      const box = el.getBoundingClientRect();
      return box.width > 2 && box.height > 2;
    };
    return [...document.querySelectorAll("#root *")]
      .filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim()))
      .filter((el) => visible(el) && !el.closest(".search-view, .stage, [aria-hidden=true]"))
      .map((el) => el.textContent?.trim().slice(0, 40));
  });

const noSideScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

async function shot(page: Page, name: string) {
  if (!shots) return;
  mkdirSync(shots, { recursive: true });
  await page.screenshot({ path: join(shots, `${name}.png`), fullPage: true });
}

test("search: words and places appear, it locks, subtitles follow; identify again searches anew", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 360, height: 780 });
  await setup(page, true);
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "Let the phone listen" }).click();
  const view = page.locator(".search-view");
  await expect(view).toBeVisible();
  await expect(page.locator(".search-word").first()).toBeVisible({ timeout: 60_000 });
  await expect(page.locator(".search-bar").first()).toBeVisible({ timeout: 60_000 });
  await expect(page.locator(".search-line .hit").first()).toBeVisible({ timeout: 60_000 });
  await shot(page, "360-normal-searching");
  await page.setViewportSize({ width: 1024, height: 800 });
  await shot(page, "1024-normal-searching");
  await page.setViewportSize({ width: 360, height: 780 });

  await expect(page.locator(".search-view[data-status=locked]")).toBeVisible({ timeout: 100_000 });
  await shot(page, "360-normal-locked");
  await expect(page.locator(".current-line")).not.toBeEmpty();
  await expect(view).toBeHidden({ timeout: 5_000 });
  expect(await noSideScroll(page)).toBe(true); // 360 px: the top nav wraps, the page does not scroll sideways

  // Black view while following: only subtitles + glossary are rendered.
  await page.getByRole("button", { name: "Black view" }).click();
  await expect(page.locator("html[data-focus=hidden]")).toBeAttached({ timeout: 12_000 });
  expect(await strayText(page)).toEqual([]);
  await page.locator(".player").click({ position: { x: 2, y: 2 } });

  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "Identify again" }).click();
  await expect(view).toBeVisible();
  await expect(page.locator(".stage")).toBeHidden();
  await expect(page.locator(".search-word").first()).toBeVisible({ timeout: 60_000 });
  // Still in the black view: the controls hide again by themselves.
  await expect(page.locator("html[data-focus=hidden]")).toBeAttached({ timeout: 12_000 });
  expect(await strayText(page)).toEqual([]);
  await shot(page, "360-black-searching");
  await page.setViewportSize({ width: 1024, height: 800 });
  await shot(page, "1024-black-searching");
});

test("reduced motion: same information, nothing flies", async ({ page }) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await setup(page, true);
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "Let the phone listen" }).click();
  await expect(page.locator(".search-word.matched").first()).toBeVisible({ timeout: 60_000 });
  await expect(page.locator(".search-bar").first()).toBeVisible();
  expect(await page.locator(".search-flyer").count()).toBe(0);
});

test("without the speech model: says so, offers the download before the first search", async ({
  page,
}) => {
  await setup(page, false);
  await openSheet(page, "Sync");
  await expect(page.getByText("You can download it before the first search")).toBeVisible();
  await openSheet(page, "Sync");
  await expect(page.getByRole("button", { name: /Download speech model/ })).toContainText("69 MB");
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "Let the phone listen" }).click();
  await expect(page.locator(".search-note")).toContainText("slower and less reliable");
  await expect(page.locator(".search-word")).toHaveCount(0);
  await shot(page, "1024-nomodel");
});
