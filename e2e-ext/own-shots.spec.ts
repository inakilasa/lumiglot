// Screenshots in Spanish of M8-T4 for the PR (SHOTS_DIR=<dir>); skipped in normal runs. Same fake
// microphone as own.spec.ts. The popup is shot at the width Chrome would give it (its content's
// preferred width, at most 800 px), measured on the page.
import { resolve } from "node:path";
import type { BrowserContext, Page, Worker } from "@playwright/test";
import { expect, test, turnOn } from "./fixture";
import { CLIP_MS, OWN_DIR } from "./own-audio";

const dir = process.env.SHOTS_DIR;
test.skip(!dir, "set SHOTS_DIR to take screenshots");
test.use({
  extraArgs: [
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
    `--use-file-for-fake-audio-capture=${resolve(OWN_DIR, "speech.wav")}`,
  ],
});

const shot = (page: Page, name: string) => page.screenshot({ path: `${dir}/${name}.png` });
const banner = (page: Page) => page.locator("lumiglot-overlay .banner");

/** Chrome sizes a popup to its content (300 px minimum here, 800 px maximum). */
async function shotPopup(popup: Page, name: string) {
  const width = await popup.evaluate(() => {
    document.documentElement.style.width = "max-content";
    const w = document.documentElement.getBoundingClientRect().width;
    document.documentElement.style.width = "";
    return Math.ceil(w);
  });
  const real = Math.min(800, Math.max(300, width));
  await popup.setViewportSize({ width: real, height: 600 });
  const height = await popup.evaluate(() => document.documentElement.scrollHeight);
  await popup.setViewportSize({ width: real, height: Math.min(600, height) });
  console.log(`${name}: popup ${real}×${Math.min(600, height)} px (content ${height} px, scrolls)`);
  // Whole content: Chrome shows at most 600 px and scrolls the rest.
  await popup.screenshot({ path: `${dir}/${name}.png`, fullPage: true });
}

async function open(context: BrowserContext, worker: Worker, id: string, query = "") {
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:4180/own.html${query}`);
  await page.waitForFunction(() => (document.querySelector("video")?.readyState ?? 0) >= 1);
  const popup = await turnOn(context, worker, id, page);
  return { page, popup };
}

async function loadFile(context: BrowserContext, popup: Page, file: string, name?: string) {
  const [picker] = await Promise.all([
    context.waitForEvent("page"),
    popup.locator("#own-choose").click(),
  ]);
  await picker.setViewportSize({ width: 900, height: 420 });
  await picker.locator("#pick").setInputFiles(resolve(OWN_DIR, file));
  await expect(picker.locator("#result")).toContainText("Cargado");
  if (name) await shot(picker, name);
  await picker.close();
}

const video = (page: Page, run: "play" | "pause", at?: number) =>
  page.evaluate(
    ([r, s]) => {
      const v = document.querySelector("video") as HTMLVideoElement;
      if (typeof s === "number") v.currentTime = s;
      return r === "play" ? v.play() : v.pause();
    },
    [run, at] as const,
  );

test("own file and listening screenshots", async ({ context, worker, extensionId }) => {
  test.setTimeout(160_000);
  const { page, popup } = await open(context, worker, extensionId);
  await shotPopup(popup, "01-popup-sin-archivo");
  await loadFile(context, popup, "early.srt", "02-pagina-cargar-archivo");
  await expect(popup.locator("#own-name")).toBeVisible();
  await shotPopup(popup, "03-popup-archivo-cargado");
  await page.bringToFront();
  await video(page, "pause", 0);
  await Promise.all([popup.locator("#own-listen").click(), video(page, "play")]);
  await page.bringToFront();
  await expect(banner(page)).toContainText("Escuchando esta pestaña");
  await page.waitForTimeout(4_000);
  await page.mouse.move(0, 0);
  await shot(page, "04-cuadro-escuchando");
  await shotPopup(popup, "05-popup-escuchando");
  await expect(banner(page)).toContainText("Desfase encontrado", { timeout: CLIP_MS });
  await page.waitForTimeout(1_500);
  await page.mouse.move(0, 0);
  await shot(page, "06-cuadro-desfase-encontrado");
  await video(page, "pause");
  await shotPopup(popup, "07-popup-desfase-encontrado");
});

test("not found screenshots", async ({ context, worker, extensionId }) => {
  test.setTimeout(240_000);
  const { page, popup } = await open(context, worker, extensionId);
  await loadFile(context, popup, "other.srt");
  await page.evaluate(() => {
    (document.querySelector("video") as HTMLVideoElement).loop = true; // 90 s clip, 150 s limit
  });
  await video(page, "pause", 0);
  await Promise.all([popup.locator("#own-listen").click(), video(page, "play")]);
  await page.bringToFront();
  await expect(banner(page)).toContainText("No se ha encontrado", { timeout: 200_000 });
  await video(page, "pause");
  await page.mouse.move(0, 0);
  await shot(page, "08-cuadro-no-encontrado");
  // A real popup is visible while open; this test tab was hidden and its timers throttled.
  await popup.bringToFront();
  await expect(popup.locator("#own-listen")).toBeVisible();
  await shotPopup(popup, "09-popup-no-encontrado");
});

test("protected video and speed screenshots", async ({ context, worker, extensionId }) => {
  const { page, popup } = await open(context, worker, extensionId, "?protected");
  await expect(page.locator("body")).toHaveAttribute("data-keys", "set");
  await loadFile(context, popup, "match.srt");
  await expect(popup.locator("#own-audio-absent")).toBeVisible();
  await shotPopup(popup, "10-popup-video-protegido");

  const other = await open(context, worker, extensionId);
  await loadFile(context, other.popup, "match.srt");
  await other.popup.locator("#own-listen").click();
  await other.page.bringToFront();
  await other.page.evaluate(() => {
    const v = document.querySelector("video") as HTMLVideoElement;
    v.playbackRate = 1.5;
    void v.play();
  });
  await expect(banner(other.page)).toContainText("velocidad 1×");
  await other.page.mouse.move(0, 0);
  await shot(other.page, "11-cuadro-esperando-velocidad-1x");
  await other.page.evaluate(() => (document.querySelector("video") as HTMLVideoElement).pause());
});
