import { expect, openFilm, test, turnOn, videoBox } from "./fixture";

test.use({ root: "closed" });

test("in the real build the page cannot look inside the box, and it still works", async ({
  context,
  worker,
  extensionId,
}) => {
  const page = await openFilm(context);
  await turnOn(context, worker, extensionId, page);
  await page.bringToFront();
  await page.evaluate(() => (document.querySelector("video") as HTMLVideoElement).play());
  await expect(page.locator("lumiglot-overlay")).toHaveCount(1);
  // The page sees the element but neither its words nor its panel.
  const seen = await page.evaluate(() => {
    const host = document.querySelector("lumiglot-overlay");
    return { shadowRoot: host?.shadowRoot ?? null, text: host?.textContent ?? "" };
  });
  expect(seen).toEqual({ shadowRoot: null, text: "" });
  // It still works: a click on the words (bottom centre, above the controls) pauses the film.
  const v = await videoBox(page);
  await page.mouse.click(v.x + v.width / 2, v.y + v.height - 48 - 42);
  await expect.poll(() => page.evaluate(() => document.querySelector("video")?.paused)).toBe(true);
  expect(await page.locator("#clicks").textContent()).toBe("0");
});
