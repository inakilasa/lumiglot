import { box, expect, openFilm, overlayBox, test, turnOn, videoBox } from "./fixture";

test("nothing is injected before the user turns it on", async ({ context, worker }) => {
  const page = await openFilm(context);
  await page.waitForTimeout(600);
  expect(await page.locator("lumiglot-overlay").count()).toBe(0);
  const registered = await worker.evaluate(() => chrome.scripting.getRegisteredContentScripts());
  expect(registered).toEqual([]);
});

test("once on, the box sits bottom centre, clear of the controls", async ({
  context,
  worker,
  extensionId,
}) => {
  const page = await openFilm(context);
  await turnOn(context, worker, extensionId, page);
  await expect(overlayBox(page)).toBeVisible();
  await expect(overlayBox(page)).toContainText("I think we should talk about it tomorrow.");
  const [b, v] = [await box(page), await videoBox(page)];
  expect(Math.abs(b.x + b.width / 2 - (v.x + v.width / 2))).toBeLessThan(2);
  const controls = 48;
  expect(v.y + v.height - (b.y + b.height)).toBeGreaterThanOrEqual(controls + 8);
  expect(b.y).toBeGreaterThan(v.y);
  expect(b.x).toBeGreaterThanOrEqual(v.x);
  expect(b.x + b.width).toBeLessThanOrEqual(v.x + v.width + 1);
});

async function on(
  context: Parameters<typeof turnOn>[0],
  worker: Parameters<typeof turnOn>[1],
  id: string,
  query = "",
) {
  const page = await openFilm(context, query);
  const popup = await turnOn(context, worker, id, page);
  await expect(overlayBox(page)).toBeVisible();
  await page.bringToFront();
  return { page, popup };
}

test("it can be moved with the mouse, stays in the window and is remembered after a reload", async ({
  context,
  worker,
  extensionId,
}) => {
  const { page } = await on(context, worker, extensionId);
  const before = await box(page);
  await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
  await page.mouse.down();
  await page.mouse.move(before.x + before.width / 2 - 120, before.y + before.height / 2 - 150, {
    steps: 6,
  });
  await page.mouse.up();
  const moved = await box(page);
  expect(Math.abs(moved.x - (before.x - 120))).toBeLessThan(3);
  expect(Math.abs(moved.y - (before.y - 150))).toBeLessThan(3);
  // Dragged far outside: it stops at the video's edge.
  await page.mouse.move(moved.x + moved.width / 2, moved.y + moved.height / 2);
  await page.mouse.down();
  await page.mouse.move(-500, -500, { steps: 6 });
  await page.mouse.up();
  const edge = await box(page);
  const video = await videoBox(page);
  expect(edge.x).toBeGreaterThanOrEqual(video.x - 1);
  expect(edge.y).toBeGreaterThanOrEqual(video.y - 1);

  await page.reload(); // straight away: the place is written on page hide, not only after a pause
  await page.evaluate(() => {
    const v = document.querySelector("video") as HTMLVideoElement;
    v.pause();
    v.currentTime = 1;
  });
  await expect(overlayBox(page)).toBeVisible();
  const after = await box(page);
  expect(Math.abs(after.x - edge.x)).toBeLessThan(2);
  expect(Math.abs(after.y - edge.y)).toBeLessThan(2);
});

test("the place is relative to the video: another window size keeps it proportional", async ({
  context,
  worker,
  extensionId,
}) => {
  const { page } = await on(context, worker, extensionId);
  const before = await box(page);
  await page.mouse.move(before.x + 10, before.y + 10);
  await page.mouse.down();
  await page.mouse.move(before.x - 40, before.y - 60, { steps: 4 });
  await page.mouse.up();
  const v1 = await videoBox(page);
  const b1 = await box(page);
  await page.setViewportSize({ width: 600, height: 700 });
  await expect.poll(async () => (await videoBox(page)).width).toBeLessThan(v1.width);
  await expect
    .poll(async () => {
      const [v2, b2] = [await videoBox(page), await box(page)];
      return Math.abs((b2.x - v2.x) / v2.width - (b1.x - v1.x) / v1.width);
    })
    .toBeLessThan(0.03);
  const [v2, b2] = [await videoBox(page), await box(page)];
  expect(b2.x + b2.width).toBeLessThanOrEqual(v2.x + v2.width + 1);
});

test("keyboard moves and resizes it, Home goes back to the usual place, and the page does not see those keys", async ({
  context,
  worker,
  extensionId,
}) => {
  const { page } = await on(context, worker, extensionId);
  const usual = await box(page);
  await overlayBox(page).focus();
  const keysBefore = await page.locator("#keys").textContent();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Shift+ArrowLeft");
  const moved = await box(page);
  expect(moved.y).toBeLessThan(usual.y);
  expect(moved.x).toBeLessThan(usual.x);
  await page.keyboard.press("Alt+ArrowRight");
  expect((await box(page)).width).toBeGreaterThan(moved.width - 1);
  await page.keyboard.press("Alt+ArrowLeft");
  await page.keyboard.press("Alt+ArrowLeft");
  expect((await box(page)).width).toBeLessThan(moved.width);
  expect(await page.locator("#keys").textContent()).toBe(keysBefore);
  await page.keyboard.press("Home");
  const back = await box(page);
  expect(Math.abs(back.x - usual.x)).toBeLessThan(2);
  expect(Math.abs(back.y - usual.y)).toBeLessThan(2);
  expect(Math.abs(back.width - usual.width)).toBeLessThan(2);
});

test("the edge handle resizes with the mouse and the reset button returns", async ({
  context,
  worker,
  extensionId,
}) => {
  const { page } = await on(context, worker, extensionId);
  const start = await box(page);
  await overlayBox(page).hover();
  const handle = page.locator("lumiglot-overlay .edge[data-side='right']");
  const h = await handle.boundingBox();
  if (!h) throw new Error("no handle");
  await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
  await page.mouse.down();
  await page.mouse.move(h.x - 150, h.y + h.height / 2, { steps: 5 });
  await page.mouse.up();
  const narrower = await box(page);
  expect(narrower.width).toBeLessThan(start.width - 100);
  expect(Math.abs(narrower.x - start.x)).toBeLessThan(2);
  await overlayBox(page).hover();
  await page.locator("lumiglot-overlay .tools button").click();
  const back = await box(page);
  expect(Math.abs(back.width - start.width)).toBeLessThan(2);
});

test("clicks and keys outside the box reach the player; clicks on the box do not", async ({
  context,
  worker,
  extensionId,
}) => {
  const { page } = await on(context, worker, extensionId);
  const clicks = page.locator("#clicks");
  const v = await videoBox(page);
  await page.mouse.click(v.x + 40, v.y + 40);
  await expect(clicks).toHaveText("1");
  const b = await box(page);
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await expect(clicks).toHaveText("1");
  // The fake control bar under the box is still clickable.
  await page.locator("#playpause").click();
  await page.locator("body").press("k");
  await expect(page.locator("#keys")).toHaveText("1");
});

test("it follows the video when the page scrolls", async ({ context, worker, extensionId }) => {
  const { page } = await on(context, worker, extensionId);
  const [b0, v0] = [await box(page), await videoBox(page)];
  await page.evaluate(() => window.scrollBy(0, 120));
  await expect.poll(async () => Math.round((await videoBox(page)).y)).toBe(Math.round(v0.y - 120));
  await expect.poll(async () => Math.round((await box(page)).y)).toBe(Math.round(b0.y - 120));
});

test("a page that tries to hide everything does not hide the box", async ({
  context,
  worker,
  extensionId,
}) => {
  const { page } = await on(context, worker, extensionId, "?hostile");
  const b = await box(page);
  expect(b.width).toBeGreaterThan(200);
  const hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.tagName, {
    x: b.x + b.width / 2,
    y: b.y + b.height / 2,
  });
  expect(hit).toBe("LUMIGLOT-OVERLAY");
});

test("in full screen the box is still on top of the picture", async ({
  context,
  worker,
  extensionId,
}) => {
  const { page } = await on(context, worker, extensionId);
  await page.locator("#fullscreen").click();
  await expect
    .poll(() => page.evaluate(() => document.fullscreenElement?.id ?? null))
    .toBe("player");
  await expect(overlayBox(page)).toBeVisible();
  await expect.poll(async () => (await videoBox(page)).width).toBeGreaterThan(1000);
  const [b, fv] = [await box(page), await videoBox(page)];
  expect(b.y + b.height).toBeLessThanOrEqual(fv.y + fv.height);
  expect(Math.abs(b.x + b.width / 2 - (fv.x + fv.width / 2))).toBeLessThan(3);
  // Playwright's own hit-target check: a real click lands on the box, not on the full-screen video.
  await overlayBox(page).click({ trial: true });
  await page.evaluate(() => document.exitFullscreen());
  await expect.poll(async () => (await videoBox(page)).width).toBeLessThan(900);
  await expect(overlayBox(page)).toBeVisible();
});

test("turning it off removes the box and the registration", async ({
  context,
  worker,
  extensionId,
}) => {
  const { page, popup } = await on(context, worker, extensionId);
  await popup.locator("#toggle").uncheck();
  await expect(page.locator("lumiglot-overlay")).toHaveCount(0);
  await expect
    .poll(() =>
      worker.evaluate(async () => (await chrome.scripting.getRegisteredContentScripts()).length),
    )
    .toBe(0);
});

test("the popup speaks Spanish with a Spanish browser", async ({
  context,
  worker,
  extensionId,
}) => {
  const { popup } = await on(context, worker, extensionId);
  await expect(popup.locator("#toggle-label")).toHaveText("Cuadro de subtítulos en esta web");
});
