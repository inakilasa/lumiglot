// M8-T4 on OUR local fixtures: a video with no subtitle track, our own synthetic speech, our own .srt
// files (e2e-ext/own-audio.ts). Real tab capture needs a press on the toolbar button, which a test
// cannot make: the e2e build listens to a FAKE MICROPHONE playing the same sound instead (see
// __FAKE_CAPTURE__). Everything after the sound source is the real path: offscreen document,
// speech detector, messages, the page's clock and the offset search, and every way of stopping.
import { resolve } from "node:path";
import type { BrowserContext, Page, Worker } from "@playwright/test";
import { expect, overlayBox, test, turnOn } from "./fixture";
import { CLIP_MS, EARLY_MS, OWN_DIR } from "./own-audio";

const BASE = "http://127.0.0.1:4180";
test.use({
  extraArgs: [
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
    `--use-file-for-fake-audio-capture=${resolve(OWN_DIR, "speech.wav")}`,
  ],
});

const banner = (page: Page) => page.locator("lumiglot-overlay .banner");
const offscreenCount = (worker: Worker) =>
  worker.evaluate(
    async () =>
      (
        await chrome.runtime.getContexts({
          contextTypes: ["OFFSCREEN_DOCUMENT" as chrome.runtime.ContextType],
        })
      ).length,
  );

async function open(context: BrowserContext, worker: Worker, id: string, query = "") {
  const page = await context.newPage();
  await page.goto(`${BASE}/own.html${query}`);
  await page.waitForFunction(() => (document.querySelector("video")?.readyState ?? 0) >= 1);
  const popup = await turnOn(context, worker, id, page);
  return { page, popup };
}

async function loadFile(context: BrowserContext, popup: Page, file: string) {
  const [picker] = await Promise.all([
    context.waitForEvent("page"),
    popup.locator("#own-choose").click(),
  ]);
  await picker.locator("#pick").setInputFiles(resolve(OWN_DIR, file));
  await expect(picker.locator("#result")).toContainText(/Cargado|Loaded/);
  await picker.close();
}

const at = (page: Page, seconds: number) =>
  page.evaluate((s) => {
    const video = document.querySelector("video") as HTMLVideoElement;
    video.pause();
    video.currentTime = s;
  }, seconds);

const offsetSeconds = async (popup: Page) => {
  const text = (await popup.locator("#own-offset").textContent()) ?? "";
  const match = /([+−-]?)(\d+)[,.](\d)/.exec(text);
  if (!match) throw new Error(`no offset in ${text}`);
  return (match[1] === "−" || match[1] === "-" ? -1 : 1) * Number(`${match[2]}.${match[3]}`);
};

test("own file: shown on the video's clock, moved by hand, removed", async ({
  context,
  worker,
  extensionId,
}) => {
  const { page, popup } = await open(context, worker, extensionId);
  await expect(popup.locator("#own-none")).toBeVisible();
  await loadFile(context, popup, "match.srt");
  await expect(popup.locator("#own-name")).toContainText("match.srt");
  // The beta notice recommends the button that is right below it, by its real name.
  const byHand = (await popup.locator("#own-line-now").textContent()) ?? "";
  await expect(popup.locator("#own-beta")).toContainText(`«${byHand}»`);
  await expect(popup.locator("#own-offset")).toHaveText("Desfase: 0,0 s");
  await expect(popup.locator("#status")).toHaveText(/Mostrando tu archivo/);
  // The first line of our file, from the page's own clock (no audio involved).
  await page.bringToFront();
  await at(page, 0);
  const cues = await page.evaluate(async () => (await fetch("/generated/match.srt")).text());
  const first = /\n(\d\d):(\d\d):(\d\d),(\d{3}) --> .*\n(.*)\n/.exec(cues);
  if (!first) throw new Error("fixture");
  const startS = Number(first[2]) * 60 + Number(first[3]) + Number(first[4]) / 1000;
  await at(page, startS + 0.3);
  await expect(overlayBox(page)).toContainText(first[5] ?? "");
  await popup.locator("#own-later").click();
  await expect(popup.locator("#own-offset")).toHaveText("Desfase: +0,5 s");
  await popup.locator("#own-earlier").click();
  await popup.locator("#own-earlier").click();
  await expect(popup.locator("#own-offset")).toHaveText("Desfase: −0,5 s");
  // "This line is being said now": the chosen line starts at the video's current time.
  await at(page, 40);
  const line = await popup.locator("#own-line").textContent();
  await popup.locator("#own-line-now").click();
  await page.waitForTimeout(300);
  await expect(overlayBox(page)).toContainText(line ?? "");
  await popup.locator("#own-remove").click();
  await expect(popup.locator("#own-none")).toBeVisible();
  await expect(overlayBox(page)).not.toContainText(line ?? "");
});

test("protected video: no listening offered, and why", async ({ context, worker, extensionId }) => {
  const { page, popup } = await open(context, worker, extensionId, "?protected");
  await expect(page.locator("body")).toHaveAttribute("data-keys", "set");
  await loadFile(context, popup, "early.srt");
  await expect(popup.locator("#own-audio-absent")).toContainText("protegido (DRM)");
  await expect(popup.locator("#own-listen")).toBeHidden();
  // Even asked directly, the background refuses before any capture starts.
  const reply = await popup.evaluate(
    (tabId) => chrome.runtime.sendMessage({ type: "listen-start", tabId }),
    Number(new URL(popup.url()).searchParams.get("tabId")),
  );
  expect(reply).toEqual({ ok: false, problem: "protected" });
  expect(await offscreenCount(worker)).toBe(0);
});

/** Wall time (ms) at which the video was at 0, read from its own clock while it plays. */
const videoZeroWallMs = (page: Page) =>
  page.evaluate(async () => {
    const video = document.querySelector("video") as HTMLVideoElement;
    const samples: number[] = [];
    for (let i = 0; i < 9; i++) {
      samples.push(Date.now() - video.currentTime * 1000);
      await new Promise((done) => setTimeout(done, 110));
    }
    return samples.sort((a, b) => a - b)[4] ?? 0;
  });

/** When the fake microphone's file started, as the e2e background noted it (capture.ts). */
const fakeMicStartWallMs = (worker: Worker) =>
  worker.evaluate(
    () =>
      (globalThis as { lumiglotFakeMicStart?: { wallMs: number } }).lumiglotFakeMicStart?.wallMs ??
      null,
  );

/** Listens from the video's start; returns the offset found and the true one (s). */
async function listenFromStart(page: Page, popup: Page, worker: Worker) {
  await at(page, 0);
  await Promise.all([
    popup.locator("#own-listen").click(),
    page.evaluate(() => (document.querySelector("video") as HTMLVideoElement).play()),
  ]);
  await expect(popup.locator("#own-stop")).toBeVisible();
  expect(await offscreenCount(worker)).toBe(1);
  await expect(banner(page)).toContainText("Escuchando esta pestaña");
  const zeroWallMs = await videoZeroWallMs(page);
  await expect(banner(page)).toContainText("Desfase encontrado", { timeout: CLIP_MS });
  await expect.poll(() => offscreenCount(worker)).toBe(0); // stopped by itself, nothing left open
  await expect(popup.locator("#own-listen")).toBeVisible();
  await page.evaluate(() => (document.querySelector("video") as HTMLVideoElement).pause());
  const micStartWallMs = await fakeMicStartWallMs(worker);
  if (micStartWallMs === null) throw new Error("the fake microphone's start was not noted");
  // The fake microphone plays its file from when the capture opens, not from when the video started:
  // the file's speech is heard (micStart − videoZero) late on the video's clock, so the true offset of
  // the early file is that lag plus EARLY_MS.
  const truth = EARLY_MS / 1000 + (micStartWallMs - zeroWallMs) / 1000;
  return { found: await offsetSeconds(popup), truth };
}

test("listening finds the 3 s offset, stops by itself, leaves nothing open", async ({
  context,
  worker,
  extensionId,
}) => {
  test.setTimeout(150_000);
  const { page, popup } = await open(context, worker, extensionId);
  await loadFile(context, popup, "early.srt");
  const { found, truth } = await listenFromStart(page, popup, worker);
  console.log(`early file: found ${found} s, true ${truth.toFixed(2)} s`);
  // Same bar as the simulated benchmark's "wrong lock" (packages/sync tab-offset.test.ts: 500 ms),
  // plus the popup's 0.1 s rounding.
  expect(Math.abs(found - truth)).toBeLessThanOrEqual(0.55);
});

test("a file of another part of the film: not found, the previous offset stays", async ({
  context,
  worker,
  extensionId,
}) => {
  test.setTimeout(240_000);
  const { page, popup } = await open(context, worker, extensionId);
  await loadFile(context, popup, "other.srt");
  // Our clip is 90 s: looping keeps it playing past the 150 s listening limit (otherwise its end
  // counts as a pause and "paused too long" races "not found").
  await page.evaluate(() => {
    (document.querySelector("video") as HTMLVideoElement).loop = true;
  });
  await popup.locator("#own-later").click();
  await expect(popup.locator("#own-offset")).toHaveText("Desfase: +0,5 s");
  await at(page, 0);
  await Promise.all([
    popup.locator("#own-listen").click(),
    page.evaluate(() => (document.querySelector("video") as HTMLVideoElement).play()),
  ]);
  await expect(banner(page)).toContainText("Escuchando esta pestaña");
  await expect(banner(page)).toContainText("No se ha encontrado el desfase", { timeout: 200_000 });
  await expect.poll(() => offscreenCount(worker)).toBe(0);
  await expect(popup.locator("#own-offset")).toHaveText("Desfase: +0,5 s");
  // The popup keeps saying it after the box has gone quiet.
  await expect(popup.locator("#own-listen-state")).toHaveText(/No se ha encontrado el desfase/);
});

test("stop button, another speed, tab closed, navigation: capture always closed", async ({
  context,
  worker,
  extensionId,
}) => {
  test.setTimeout(90_000);
  const { page, popup } = await open(context, worker, extensionId);
  await loadFile(context, popup, "early.srt");
  const listen = async () => {
    await popup.locator("#own-listen").click();
    await expect(popup.locator("#own-stop")).toBeVisible();
    expect(await offscreenCount(worker)).toBe(1);
  };
  await listen();
  await page.evaluate(() => {
    const video = document.querySelector("video") as HTMLVideoElement;
    video.playbackRate = 1.5;
    void video.play();
  });
  await expect(banner(page)).toContainText("velocidad 1×");
  await banner(page).locator(".stop").click();
  await expect(banner(page)).toContainText("Escucha parada");
  await expect.poll(() => offscreenCount(worker)).toBe(0);
  await expect(popup.locator("#own-offset")).toHaveText("Desfase: 0,0 s"); // nothing moved

  await listen();
  await popup.locator("#own-stop").click();
  await expect.poll(() => offscreenCount(worker)).toBe(0);

  await listen();
  await page.goto(`${BASE}/own.html?again`);
  await expect.poll(() => offscreenCount(worker)).toBe(0);

  const second = await open(context, worker, extensionId);
  await loadFile(context, second.popup, "early.srt");
  await second.popup.locator("#own-listen").click();
  await expect.poll(() => offscreenCount(worker)).toBe(1);
  await second.page.close();
  await expect.poll(() => offscreenCount(worker)).toBe(0);
});
