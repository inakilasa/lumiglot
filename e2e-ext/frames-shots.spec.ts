// Screenshots in Spanish of videos inside another site's frame (M8-T2c) for the PR (SHOTS_DIR=<dir>);
// skipped in normal runs. Our own pages on 127.0.0.1 and localhost; other.test and www.netflix.com are
// mapped to 127.0.0.1 (our own page under those names).
import type { Page } from "@playwright/test";
import { expect, test, turnOn } from "./fixture";

const dir = process.env.SHOTS_DIR;
test.skip(!dir, "set SHOTS_DIR to take screenshots");
test.use({
  extraArgs: ["--host-resolver-rules=MAP other.test 127.0.0.1, MAP www.netflix.com 127.0.0.1"],
});

const BASE = "http://127.0.0.1:4180";
const PLAYER = "http://localhost:4180";
const host = (...srcs: string[]) =>
  `${BASE}/host.html?${srcs.map((src) => `src=${encodeURIComponent(src)}`).join("&")}`;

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
  console.log(`${name}: popup ${real} px wide (content ${height} px high)`);
  await popup.screenshot({ path: `${dir}/${name}.png`, fullPage: true });
}

test("frames screenshots", async ({ context, worker, extensionId }) => {
  const page = await context.newPage();
  await page.goto(host(`${PLAYER}/generic.html`));
  const popup = await turnOn(context, worker, extensionId, page);
  await expect(popup.locator("#frames")).toBeVisible();
  await page.bringToFront();
  await page.mouse.move(0, 0);
  await expect(page.locator("lumiglot-overlay .notice")).toBeVisible();
  await page.screenshot({ path: `${dir}/01-aviso-video-en-otra-web.png` });
  await shotPopup(popup, "02-popup-pide-permiso-para-otra-web");
  await popup.getByRole("button", { name: "Permitir localhost:4180 en esta página" }).click();
  await expect(popup.locator("#frames")).toContainText("está permitido");
  await popup.locator("#mode").selectOption("native");
  await shotPopup(popup, "03-popup-web-permitida");
  const frame = page.frames().find((f) => f.url().startsWith(PLAYER));
  await frame?.evaluate(() => {
    const v = document.querySelector("video") as HTMLVideoElement;
    v.pause();
    v.currentTime = 25;
  });
  await page.bringToFront();
  await page.mouse.move(0, 0);
  const inFrame = page.frameLocator("iframe");
  await expect(inFrame.locator("lumiglot-overlay .line.native").last()).toBeVisible();
  await page.screenshot({ path: `${dir}/04-cuadro-dentro-del-marco.png` });

  const refused = await context.newPage();
  await refused.goto(host("http://www.netflix.com:4180/generic.html"));
  const second = await turnOn(context, worker, extensionId, refused);
  await expect(second.locator("#frames")).toContainText("no funciona");
  await shotPopup(second, "06-popup-web-rechazada-en-marco");

  const unseen = await context.newPage();
  await unseen.goto(
    `${BASE}/host.html?own&src=${encodeURIComponent("http://other.test:4180/generic.html")}`,
  );
  const third = await turnOn(context, worker, extensionId, unseen);
  const [picker] = await Promise.all([
    context.waitForEvent("page"),
    third.locator("#own-choose").click(),
  ]);
  await picker.locator("#pick").setInputFiles("apps/extension/test-page/generated/early.srt");
  await expect(picker.locator("#result")).toContainText("Cargado");
  await picker.close();
  await expect(third.locator("#own-audio-absent")).toContainText("otra web");
  await shotPopup(third, "07-popup-no-escucha-por-marco");
});

test("full screen inside the frame screenshot", async ({ context, worker, extensionId }) => {
  const page = await context.newPage();
  await page.goto(host(`${PLAYER}/middle.html`));
  const popup = await turnOn(context, worker, extensionId, page);
  await popup.getByRole("button", { name: "Permitir localhost:4180 en esta página" }).click();
  await page.bringToFront();
  const inner = page.frameLocator("iframe").frameLocator("iframe");
  await expect(inner.locator("lumiglot-overlay .box")).toBeVisible();
  const player = page.frames().find((f) => f.url().startsWith(`${PLAYER}/generic.html`));
  await player?.evaluate(() => {
    const v = document.querySelector("video") as HTMLVideoElement;
    v.pause();
    v.currentTime = 25;
  });
  await inner.locator("#fullscreen").click();
  await expect.poll(() => player?.evaluate(() => document.fullscreenElement !== null)).toBe(true);
  await expect(inner.locator("lumiglot-overlay .line").first()).toBeVisible();
  await page.mouse.move(0, 0);
  await page.screenshot({ path: `${dir}/05-pantalla-completa-en-el-marco.png` });
});
