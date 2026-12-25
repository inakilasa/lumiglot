// M8-T2c on OUR local pages, two origins: the page on 127.0.0.1, the player in frames on localhost
// (the e2e build holds both host permissions, so the browser's prompt is skipped; allowing the frame
// inside the page is still the popup press). Test hosts are mapped to 127.0.0.1: other.test has no
// permission at all, www.netflix.com is our own page under a refused name. No third-party content.
import type { Frame, FrameLocator, Page } from "@playwright/test";
import { type Box, expect, test, turnOn } from "./fixture";

const BASE = "http://127.0.0.1:4180";
const PLAYER = "http://localhost:4180";
test.use({
  extraArgs: ["--host-resolver-rules=MAP other.test 127.0.0.1, MAP www.netflix.com 127.0.0.1"],
});

const host = (...srcs: string[]) =>
  `${BASE}/host.html?${srcs.map((src) => `src=${encodeURIComponent(src)}`).join("&")}`;
const boxIn = (frame: FrameLocator) => frame.locator("lumiglot-overlay .box");
async function overlaysIn(page: Page): Promise<number> {
  let count = 0;
  for (const frame of page.frames())
    count += await frame
      .locator("lumiglot-overlay")
      .count()
      .catch(() => 0);
  return count;
}
const frameAt = (page: Page, url: string): Frame => {
  const found = page.frames().find((frame) => frame.url().startsWith(url));
  if (!found) throw new Error(`no frame ${url}`);
  return found;
};
const seek = (frame: Frame, at: number) =>
  frame.evaluate((s) => {
    const v = document.querySelector("video") as HTMLVideoElement;
    v.pause();
    v.currentTime = s;
  }, at);
const inside = (inner: Box, outer: Box) => {
  expect(inner.x).toBeGreaterThanOrEqual(outer.x - 1);
  expect(inner.y).toBeGreaterThanOrEqual(outer.y - 1);
  expect(inner.x + inner.width).toBeLessThanOrEqual(outer.x + outer.width + 1);
  expect(inner.y + inner.height).toBeLessThanOrEqual(outer.y + outer.height + 1);
};

async function allowPlayer(popup: Page) {
  const section = popup.locator("#frames");
  await expect(section).toContainText("El vídeo de esta página lo pone otra web: localhost:4180.");
  await expect(section).toContainText("Solo lo usará dentro de 127.0.0.1:4180");
  await section.getByRole("button", { name: "Permitir localhost:4180 en esta página" }).click();
  await expect(section).toContainText("localhost:4180 está permitido dentro de esta página.");
}

test("a frame's site: asked in plain words, allowed in this page only, one box with two frames", async ({
  context,
  worker,
  extensionId,
}) => {
  const page = await context.newPage();
  await page.goto(host(`${PLAYER}/generic.html`, `${PLAYER}/generic.html?second`));
  const popup = await turnOn(context, worker, extensionId, page);
  // Turning the page on does not turn the frame's site on: the top page only explains.
  await expect(page.locator("lumiglot-overlay .notice")).toContainText(
    "dentro de un marco de otra web",
  );
  expect(await overlaysIn(page)).toBe(1);
  await allowPlayer(popup);
  const first = page.frameLocator("iframe").first();
  await expect(boxIn(first)).toBeVisible();
  await expect(page.locator("lumiglot-overlay")).toHaveCount(0);
  expect(await overlaysIn(page)).toBe(1); // one box, even with two frames of the player
  // Subtitles of the frame's own tracks, in two languages, and the word panel.
  await popup.locator("#mode").selectOption("native");
  await seek(frameAt(page, `${PLAYER}/generic.html`), 25);
  await expect(first.locator("lumiglot-overlay .line.native").last()).toHaveText(
    "pero nunca es puntual.",
  );
  await first
    .locator("lumiglot-overlay .w", { hasText: /^punctual$/ })
    .first()
    .click();
  await expect(first.locator("lumiglot-overlay .panel")).toBeVisible();
  await first
    .locator("lumiglot-overlay .panel")
    .getByRole("button", { name: /Guardar/ })
    .click();
  await expect(first.locator("lumiglot-overlay .panel")).toContainText(/Guardada/);
  // The same site as a page of its own, or inside another page: nothing runs there.
  const alone = await context.newPage();
  await alone.goto(`${PLAYER}/generic.html`);
  const elsewhere = await context.newPage();
  await elsewhere.goto(
    `http://other.test:4180/host.html?src=${encodeURIComponent(`${PLAYER}/generic.html`)}`,
  );
  await expect(elsewhere.frameLocator("iframe").locator("video")).toBeVisible();
  await page.bringToFront(); // a moment for any wrong start to show
  await expect(boxIn(first)).toBeVisible();
  expect(await overlaysIn(alone)).toBe(0);
  expect(await overlaysIn(elsewhere)).toBe(0);
  // Easy to take back: the frame's box goes, the page explains again.
  await popup.getByRole("button", { name: "Quitar localhost:4180" }).click();
  await expect(page.locator("lumiglot-overlay .notice")).toContainText(
    "dentro de un marco de otra web",
  );
  await expect(first.locator("lumiglot-overlay")).toHaveCount(0);
  // Turning the page off forgets its frames: on again, the frame is not allowed without a new press.
  await allowPlayer(popup);
  await expect(boxIn(first)).toBeVisible();
  await popup.locator("#toggle").uncheck();
  await expect(first.locator("lumiglot-overlay")).toHaveCount(0);
  await popup.locator("#toggle").check();
  await expect(page.locator("lumiglot-overlay .notice")).toContainText("dentro de un marco");
  await expect(
    popup.getByRole("button", { name: "Permitir localhost:4180 en esta página" }),
  ).toBeVisible();
  expect(await first.locator("lumiglot-overlay").count()).toBe(0);
});

test("nested frame: follows scroll and resize, full screen inside the frame, clicks reach the player", async ({
  context,
  worker,
  extensionId,
}) => {
  const page = await context.newPage();
  await page.goto(host(`${PLAYER}/middle.html`));
  const popup = await turnOn(context, worker, extensionId, page);
  await allowPlayer(popup);
  await page.bringToFront();
  const inner = page.frameLocator("iframe").frameLocator("iframe");
  await expect(boxIn(inner)).toBeVisible();
  const video = () => inner.locator("video").boundingBox();
  const check = async () => {
    await expect.poll(async () => (await boxIn(inner).boundingBox())?.y ?? -1).toBeGreaterThan(-1);
    const [b, v] = [await boxIn(inner).boundingBox(), await video()];
    if (!b || !v) throw new Error("no geometry");
    inside(b, v);
  };
  await check();
  const before = await boxIn(inner).boundingBox();
  await page.mouse.wheel(0, 200);
  await expect
    .poll(async () => (await boxIn(inner).boundingBox())?.y)
    .toBeLessThan((before?.y ?? 0) - 150);
  await check();
  await page.evaluate(() => {
    for (const frame of document.querySelectorAll("iframe")) frame.style.width = "560px";
  });
  await frameAt(page, `${PLAYER}/middle.html`).evaluate(() => {
    (document.querySelector("iframe") as HTMLIFrameElement).style.width = "540px";
  });
  await expect.poll(async () => (await video())?.width ?? 0).toBeLessThan(560);
  await check();
  // Clicks on the picture, away from the box, still reach the player.
  const v = await video();
  if (!v) throw new Error("no video");
  await page.mouse.click(v.x + 20, v.y + 20);
  await expect(inner.locator("#clicks")).toHaveText("1");
  // Full screen started inside the frame: the box goes with it.
  const player = frameAt(page, `${PLAYER}/generic.html`);
  await inner.locator("#fullscreen").click();
  await expect.poll(() => player.evaluate(() => document.fullscreenElement !== null)).toBe(true);
  await expect(boxIn(inner)).toBeVisible();
  const full = await boxIn(inner).boundingBox();
  expect(full?.width ?? 0).toBeGreaterThan(0);
  expect((full?.y ?? 0) + (full?.height ?? 0)).toBeLessThanOrEqual(720 + 1);
  await player.evaluate(() => document.exitFullscreen());
  expect(await overlaysIn(page)).toBe(1);
});

test("refused site as a frame at any depth, and hostile pages cannot drive the box", async ({
  context,
  worker,
  extensionId,
}) => {
  const netflix = "http://www.netflix.com:4180";
  const page = await context.newPage();
  await page.goto(
    host(
      `${netflix}/middle.html?src=${encodeURIComponent(`${PLAYER}/generic.html?under`)}`,
      `${PLAYER}/generic.html`,
    ),
  );
  const popup = await turnOn(context, worker, extensionId, page);
  await expect(popup.locator("#frames")).toContainText(
    "El vídeo de esta página viene de www.netflix.com:4180, donde Lumiglot no funciona",
  );
  await expect(popup.locator("#frames").getByRole("button", { name: /netflix/ })).toHaveCount(0);
  await allowPlayer(popup);
  const direct = page.frameLocator(`iframe[src^="${PLAYER}"]`);
  await expect(boxIn(direct)).toBeVisible();
  // The page and its frames try to talk to the extension: they have no way in.
  const tries = await page.evaluate(() => {
    window.postMessage({ type: "owner", yours: true }, location.origin);
    for (const frame of Array.from(document.querySelectorAll("iframe")))
      frame.contentWindow?.postMessage({ type: "welcome", page: "http://localhost:4180" }, "*");
    const runtime = (globalThis as { chrome?: { runtime?: { connect?: unknown } } }).chrome
      ?.runtime;
    return { connect: typeof runtime?.connect };
  });
  expect(tries.connect).toBe("undefined");
  await frameAt(page, `${PLAYER}/generic.html?under`).evaluate(() => {
    window.parent.postMessage({ type: "claim", video: true }, "*");
    document.dispatchEvent(new CustomEvent("lumiglot", { detail: { type: "owner", yours: true } }));
  });
  expect(await overlaysIn(page)).toBe(1);
  // The allowed frame goes away: the box comes back to the page, never to the frame under netflix.com.
  await page.evaluate((src) => document.querySelector(`iframe[src^="${src}"]`)?.remove(), PLAYER);
  await expect(page.locator("lumiglot-overlay .notice")).toBeVisible();
  const under = frameAt(page, `${PLAYER}/generic.html?under`);
  await expect(under.locator("video")).toBeVisible();
  expect(await under.locator("lumiglot-overlay").count()).toBe(0);
  expect(await overlaysIn(page)).toBe(1);
});
