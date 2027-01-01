import type { Page, Worker } from "@playwright/test";
import { parseBackup } from "../packages/core/src/index";
import { box, expect, openFilm, overlayBox, pickMode, test, turnOn, videoBox } from "./fixture";

const panel = (page: Page) => page.locator("lumiglot-overlay .panel");
const word = (page: Page, text: string) =>
  page.locator("lumiglot-overlay .w", { hasText: new RegExp(`^${text}$`) }).first();
const counter = (page: Page, id: string) => page.locator(`#${id}`).textContent();

async function setSettings(worker: Worker, patch: Record<string, unknown>) {
  await worker.evaluate(async (next) => {
    const stored = await chrome.storage.local.get("settings");
    await chrome.storage.local.set({ settings: { ...(stored.settings ?? {}), ...next } });
  }, patch);
}

async function ready(
  context: Parameters<typeof turnOn>[0],
  worker: Worker,
  extensionId: string,
  query = "",
) {
  const page = await openFilm(context, query);
  const popup = await turnOn(context, worker, extensionId, page);
  await expect(overlayBox(page)).toContainText("I think we should talk");
  await page.bringToFront(); // the popup was opened as a tab; keys and full screen need the film's tab
  return { page, popup };
}

test("the three modes: original, + my language (both readable), + hard words", async ({
  context,
  worker,
  extensionId,
}) => {
  const { page, popup } = await ready(context, worker, extensionId);
  await expect(page.locator("lumiglot-overlay .line.native")).toHaveCount(0);

  await pickMode(popup, "native");
  const native = page.locator("lumiglot-overlay .line.native");
  await expect(native).toHaveText("Creo que deberíamos hablar de ello mañana.");
  await expect(overlayBox(page)).toContainText("I think we should talk about it tomorrow.");
  // Readable at once: neither line is blurred, faded or hidden.
  for (const line of [native, page.locator("lumiglot-overlay .line.original")]) {
    const style = await line.evaluate((el) => {
      const css = getComputedStyle(el);
      return { filter: css.filter, opacity: css.opacity, visibility: css.visibility };
    });
    expect(style).toEqual({ filter: "none", opacity: "1", visibility: "visible" });
  }
  const [b, v] = [await box(page), await videoBox(page)];
  expect(b.x).toBeGreaterThanOrEqual(v.x);
  expect(b.x + b.width).toBeLessThanOrEqual(v.x + v.width + 1);
  expect(b.y).toBeGreaterThan(v.y);
  expect(v.y + v.height - (b.y + b.height)).toBeGreaterThanOrEqual(48 + 8);

  await popup.locator("#level").selectOption("A1");
  await pickMode(popup, "hardWords");
  await page.evaluate(() => {
    (document.querySelector("video") as HTMLVideoElement).currentTime = 25;
  });
  await expect(page.locator("lumiglot-overlay .line.gloss")).toContainText("punctual = puntual");
  await expect(page.locator("lumiglot-overlay .line.native")).toHaveCount(0);
  await expect(overlayBox(page)).toContainText("She said that she would be late.");
  const [hb, hv] = [await box(page), await videoBox(page)];
  expect(hv.y + hv.height - (hb.y + hb.height)).toBeGreaterThanOrEqual(48 + 8);
});

test("a French film: its own level, meanings and expressions", async ({
  context,
  worker,
  extensionId,
}) => {
  await worker.evaluate(() => chrome.storage.local.set({ settings: { level: "C2" } }));
  const page = await openFilm(context, "?lang=fr");
  const popup = await turnOn(context, worker, extensionId, page);
  await pickMode(popup, "hardWords");
  await expect(popup.locator("#level-label")).toHaveText("Mi nivel en las películas en francés");
  await expect(popup.locator("#level")).toHaveValue("A1"); // not the one in English
  await popup.locator("#level").selectOption("B1");
  const gloss = page.locator("lumiglot-overlay .line.gloss");
  await expect(gloss).toContainText("lanterne = ");
  await expect(gloss).toContainText("en ai marre = estar harto");
  const level = await worker.evaluate(
    async () => (await chrome.storage.local.get("settings")).settings,
  );
  expect(level).toMatchObject({ level: "C2", levelFr: "B1" });
});

test("an Italian film: its own level, meanings and expressions", async ({
  context,
  worker,
  extensionId,
}) => {
  await worker.evaluate(() => chrome.storage.local.set({ settings: { level: "C2" } }));
  const page = await openFilm(context, "?lang=it");
  const popup = await turnOn(context, worker, extensionId, page);
  await pickMode(popup, "hardWords");
  await expect(popup.locator("#level-label")).toHaveText("Mi nivel en las películas en italiano");
  await expect(popup.locator("#level")).toHaveValue("A1"); // not the one in English
  const gloss = page.locator("lumiglot-overlay .line.gloss");
  await expect(gloss).toContainText("scimmia = mono");
  await expect(gloss).toContainText("ce la faccio = ");
  await popup.locator("#level").selectOption("B1");
  const level = await worker.evaluate(
    async () => (await chrome.storage.local.get("settings")).settings,
  );
  expect(level).toMatchObject({ level: "C2", levelIt: "B1" });
});

test("a missing second track is said briefly and the original stays", async ({
  context,
  worker,
  extensionId,
}) => {
  const { page } = await ready(context, worker, extensionId, "?nonative");
  await setSettings(worker, { mode: "native" });
  await expect(page.locator("lumiglot-overlay .notice")).toHaveText(
    "Este vídeo no tiene subtítulos en tu idioma.",
  );
  await expect(overlayBox(page)).toContainText("I think we should talk about it tomorrow.");
});

test("clicking a word opens the panel, pauses the film, closing resumes it", async ({
  context,
  worker,
  extensionId,
}) => {
  const { page } = await ready(context, worker, extensionId);
  await page.evaluate(() => (document.querySelector("video") as HTMLVideoElement).play());
  await expect.poll(() => page.evaluate(() => !document.querySelector("video")?.paused)).toBe(true);
  await word(page, "think").click();
  await expect(panel(page)).toBeVisible();
  await expect(panel(page)).toContainText("think");
  await expect(panel(page)).toContainText("pensar");
  expect(await page.evaluate(() => document.querySelector("video")?.paused)).toBe(true);
  // Nothing of that click reached the player.
  expect(await counter(page, "clicks")).toBe("0");
  // The panel stays inside the picture.
  const [p, v] = [await panel(page).boundingBox(), await videoBox(page)];
  expect(p).not.toBeNull();
  if (!p) return;
  expect(p.x).toBeGreaterThanOrEqual(v.x);
  expect(p.y).toBeGreaterThanOrEqual(v.y);
  expect(p.x + p.width).toBeLessThanOrEqual(v.x + v.width + 1);
  expect(p.y + p.height).toBeLessThanOrEqual(v.y + v.height + 1);

  await panel(page).getByRole("button", { name: "Cerrar" }).click();
  await expect(panel(page)).toBeHidden();
  await expect.poll(() => page.evaluate(() => document.querySelector("video")?.paused)).toBe(false);
});

test("a film that was already paused stays paused, and the option can be turned off", async ({
  context,
  worker,
  extensionId,
}) => {
  const { page } = await ready(context, worker, extensionId);
  await word(page, "think").click();
  await panel(page).getByRole("button", { name: "Cerrar" }).click();
  expect(await page.evaluate(() => document.querySelector("video")?.paused)).toBe(true);

  await setSettings(worker, { pauseOnWord: false });
  await page.evaluate(() => (document.querySelector("video") as HTMLVideoElement).play());
  await word(page, "talk").click();
  await expect(panel(page)).toBeVisible();
  expect(await page.evaluate(() => document.querySelector("video")?.paused)).toBe(false);
});

test("dragging from a word moves the box and opens nothing; a still click opens the word", async ({
  context,
  worker,
  extensionId,
}) => {
  const { page } = await ready(context, worker, extensionId);
  const before = await box(page);
  const target = await word(page, "talk").boundingBox();
  if (!target) throw new Error("no word");
  const [x, y] = [target.x + target.width / 2, target.y + target.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 120, y - 100, { steps: 8 });
  await page.mouse.up();
  await expect(panel(page)).toBeHidden();
  const after = await box(page);
  expect(Math.abs(after.y - before.y)).toBeGreaterThan(50);
  expect(await counter(page, "clicks")).toBe("0");

  const moved = await word(page, "talk").boundingBox();
  if (!moved) throw new Error("no word");
  await page.mouse.click(moved.x + moved.width / 2, moved.y + moved.height / 2);
  await expect(panel(page)).toBeVisible();
});

test("saving a word: the panel says so, the options page counts and exports it", async ({
  context,
  worker,
  extensionId,
}) => {
  const { page } = await ready(context, worker, extensionId);
  await word(page, "tomorrow").click();
  await panel(page).getByRole("button", { name: "Guardar palabra" }).click();
  await expect(panel(page).getByRole("button", { name: /Guardada/ })).toBeDisabled();

  const options = await context.newPage();
  await options.goto(`chrome-extension://${extensionId}/options.html`);
  await expect(options.locator("#saved-count")).toHaveText("Palabras guardadas: 1");
  const [download] = await Promise.all([
    options.waitForEvent("download"),
    options.locator("#export").click(),
  ]);
  const path = await download.path();
  const file = JSON.parse(await (await import("node:fs/promises")).readFile(path, "utf8"));
  const saved = parseBackup(file).tables.saved;
  expect(saved).toHaveLength(1);
  expect(saved[0]).toMatchObject({ lang: "en", kind: "word", text: "tomorrow" });
  expect(saved[0]?.sentence).toContain("I think we should talk about it tomorrow.");
  expect(saved[0]?.titleRef?.title).toBe("Lumiglot test page");

  // Delete asks first; "keep" keeps, "yes" deletes.
  await options.locator("#delete").click();
  await expect(options.locator("#confirm")).toBeVisible();
  await options.locator("#confirm-no").click();
  await expect(options.locator("#saved-count")).toHaveText("Palabras guardadas: 1");
  await options.locator("#delete").click();
  await options.locator("#confirm-yes").click();
  await expect(options.locator("#saved-count")).toHaveText("Palabras guardadas: 0");
});

test("with the keyboard: Enter opens a word, Escape closes it, the player sees none of it", async ({
  context,
  worker,
  extensionId,
}) => {
  const { page } = await ready(context, worker, extensionId);
  await word(page, "think").focus();
  await page.keyboard.press("Enter");
  await expect(panel(page)).toBeVisible();
  await expect(panel(page).getByRole("button", { name: "Guardar palabra" })).toBeFocused();
  await page.keyboard.press("Space"); // activates the focused Save button, not the player
  await expect(panel(page).getByRole("button", { name: /Guardada/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel(page)).toBeHidden();
  await expect(word(page, "think")).toBeFocused();
  expect(await counter(page, "keys")).toBe("0");
});

test("full screen: the word panel works and stays inside the picture", async ({
  context,
  worker,
  extensionId,
}) => {
  const { page } = await ready(context, worker, extensionId);
  await page.locator("#fullscreen").click();
  await expect
    .poll(() => page.evaluate(() => document.fullscreenElement?.id ?? null))
    .toBe("player");
  await expect(overlayBox(page)).toBeVisible();
  await word(page, "think").click();
  await expect(panel(page)).toBeVisible();
  await expect(panel(page)).toContainText("pensar");
  const [p, v] = [await panel(page).boundingBox(), await videoBox(page)];
  if (!p) throw new Error("no panel");
  expect(p.y).toBeGreaterThanOrEqual(v.y);
  expect(p.y + p.height).toBeLessThanOrEqual(v.y + v.height + 1);
  await panel(page).getByRole("button", { name: "Cerrar" }).click();
  await expect(panel(page)).toBeHidden();
});

test("synthetic events from the page do nothing", async ({ context, worker, extensionId }) => {
  const { page } = await ready(context, worker, extensionId);
  await page.evaluate(() => {
    const target = document.querySelector("lumiglot-overlay")?.shadowRoot?.querySelector(".w");
    if (!target) throw new Error("no word");
    for (const type of ["pointerdown", "pointerup", "click"]) {
      target.dispatchEvent(new PointerEvent(type, { bubbles: true, composed: true, button: 0 }));
    }
    target.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true, composed: true }),
    );
  });
  await expect(panel(page)).toBeHidden();

  await word(page, "think").click();
  await expect(panel(page)).toBeVisible();
  await page.evaluate(() => {
    const root = document.querySelector("lumiglot-overlay")?.shadowRoot;
    root?.querySelector<HTMLButtonElement>(".panel-actions button")?.click(); // not a real click
    root
      ?.querySelector(".panel")
      ?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true, composed: true }),
      );
  });
  await page.waitForTimeout(300);
  await expect(panel(page)).toBeVisible();
  const options = await context.newPage();
  await options.goto(`chrome-extension://${extensionId}/options.html`);
  await expect(options.locator("#saved-count")).toHaveText("Palabras guardadas: 0");
});

test("a bare video in full screen: the popup explains what to do", async ({
  context,
  worker,
  extensionId,
}) => {
  const { page, popup } = await ready(context, worker, extensionId);
  await page.locator("#fullscreen-video").click();
  await expect
    .poll(() => page.evaluate(() => document.fullscreenElement?.tagName ?? null))
    .toBe("VIDEO");
  await page.evaluate(() => document.exitFullscreen());
  await popup.reload();
  await expect(popup.locator("#bare")).toBeVisible();
  await expect(popup.locator("#bare")).toContainText("pantalla completa");
});
