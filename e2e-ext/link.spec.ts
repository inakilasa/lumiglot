// M8-T5a: the shared tab is the source, the real PWA (local preview) is the phone, linked through
// the relay Worker on local workerd (playwright.ext.config.ts). Our own fixtures only: own.html (a
// muted clip of our synthetic speech) and our own .srt files.
import { resolve } from "node:path";
import type { BrowserContext, Page } from "@playwright/test";
import { expect, test, turnOn } from "./fixture";
import { OWN_DIR } from "./own-audio";

const BASE = "http://127.0.0.1:4180";
const PHONE = { width: 390, height: 844 };
/** The phone shows whole seconds; one step of display plus the anchor's latency. */
const TOLERANCE_S = 1.5;

test.setTimeout(120_000);

const video = (page: Page) => page.locator("video");
const videoTime = (page: Page) =>
  page.evaluate(() => (document.querySelector("video") as HTMLVideoElement).currentTime);
const phoneSeconds = async (phone: Page) => {
  const stamp = await phone.locator(".screen-clock time").getAttribute("datetime");
  return Number(/^PT(\d+)S$/.exec(stamp ?? "")?.[1] ?? Number.NaN);
};

async function loadFile(context: BrowserContext, popup: Page, file: string) {
  const [picker] = await Promise.all([
    context.waitForEvent("page"),
    popup.locator("#own-choose").click(),
  ]);
  await picker.locator("#pick").setInputFiles(resolve(OWN_DIR, file));
  await expect(picker.locator("#result")).toContainText(/Cargado|Loaded/);
  await picker.close();
}

/** Our clip, loaded and paused on the first line of match.srt (0.5–4.7 s). */
async function openClip(context: BrowserContext): Promise<Page> {
  const page = await context.newPage();
  await page.goto(`${BASE}/own.html`);
  await page.waitForFunction(() => (document.querySelector("video")?.readyState ?? 0) >= 1);
  await page.evaluate(() => {
    (document.querySelector("video") as HTMLVideoElement).currentTime = 1;
  });
  return page;
}

/** The link page shows the QR link; the phone opens it and links (as after a scan). */
async function pairPhone(context: BrowserContext, extensionId: string): Promise<Page> {
  const linkPage = await context.newPage();
  await linkPage.goto(`chrome-extension://${extensionId}/link.html`);
  const field = linkPage.locator("#link-text");
  await expect(field).toHaveValue(/^http:\/\/localhost:4173\/#link=1&k=[\w-]{43}&c=[\w-]{6}$/);
  const link = await field.inputValue();
  const phone = await context.newPage();
  await phone.setViewportSize(PHONE);
  await phone.goto(link);
  await phone.getByRole("button", { name: "Vincular", exact: true }).click();
  await linkPage.close();
  return phone;
}

test("the phone follows the shared tab, pauses and jumps it, gets a new file, and lets go", async ({
  context,
  worker,
  extensionId,
}) => {
  const page = await openClip(context);
  const popup = await turnOn(context, worker, extensionId, page);
  await loadFile(context, popup, "match.srt");
  const phone = await pairPhone(context, extensionId);

  await popup.reload(); // the popup is opened again, as a user would
  await popup.getByRole("button", { name: "Compartir esta pestaña con mi móvil" }).click();
  await expect(popup.locator("#phone-state")).toHaveText("Esta pestaña se comparte con tu móvil.");
  await phone.getByRole("button", { name: /Usar este dispositivo como pantalla/ }).click({
    timeout: 30_000,
  });
  await expect(phone.locator(".current-line")).toContainText("The table where is nobody", {
    timeout: 20_000,
  });

  // Time: the clip plays on the PC; the phone's clock stays with it.
  await page.evaluate(() => (document.querySelector("video") as HTMLVideoElement).play());
  await expect(phone.getByRole("button", { name: "Pausar", exact: true })).toBeVisible({
    timeout: 10_000,
  });
  await page.waitForFunction(
    () => (document.querySelector("video") as HTMLVideoElement).currentTime > 3,
  );
  const [onPc, onPhone] = await Promise.all([videoTime(page), phoneSeconds(phone)]);
  expect(Math.abs(onPhone - onPc)).toBeLessThanOrEqual(TOLERANCE_S);

  // Commands from the phone reach this video only.
  await phone.getByRole("button", { name: "Pausar", exact: true }).click();
  await expect.poll(() => video(page).evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
  const before = await videoTime(page);
  await phone.getByRole("button", { name: "Adelante 10 s" }).click();
  await expect.poll(() => videoTime(page)).toBeGreaterThan(before + 8);
  await expect.poll(() => phoneSeconds(phone)).toBeGreaterThan(before + 8);

  // A new offset: the phone gets the moved lines. At 4.75 s match.srt has a gap (4.703–4.879 s).
  const at = (seconds: number) =>
    page.evaluate((t) => {
      (document.querySelector("video") as HTMLVideoElement).currentTime = t;
    }, seconds);
  await at(4.75);
  await expect(phone.locator(".current-line")).toHaveText("", { timeout: 10_000 });
  await popup.locator("#own-later").click();
  await expect(phone.locator(".current-line")).not.toHaveText("", { timeout: 20_000 });

  // Another file: the phone gets its lines.
  await popup.locator("#own-remove").click();
  await at(4);
  await loadFile(context, popup, "other.srt");
  await expect(phone.locator(".current-line")).toContainText("Tomorrow she map", {
    timeout: 20_000,
  });

  // A word tapped on the phone is saved on the phone (a tab source is not a remote).
  await expect(phone.getByText(/guardarla en este dispositivo/)).toBeAttached();
  await phone.locator(".current-line").getByRole("button", { name: "Tomorrow" }).click();
  await phone.getByRole("button", { name: "Guardar palabra" }).click();
  await expect(phone.getByRole("button", { name: "Guardada ✓" })).toBeVisible();

  // Chrome stops the worker (as when it sleeps): the page script's next message wakes it, it shares
  // the same tab again and the phone can play the video again without doing anything.
  const cdp = await context.newCDPSession(popup);
  await cdp.send("ServiceWorker.enable");
  await cdp.send("ServiceWorker.stopAllWorkers");
  await expect(async () => {
    await phone.getByRole("button", { name: "Reproducir", exact: true }).click({ timeout: 2_000 });
    expect(await video(page).evaluate((v: HTMLVideoElement) => v.paused)).toBe(false);
  }).toPass({ timeout: 45_000 });

  // Closing the tab ends the share; the phone says the source left.
  await page.close();
  await expect(phone.getByText(/ha dejado de enviar la película/)).toBeVisible({ timeout: 30_000 });
  await expect(popup.locator("#phone-state")).not.toHaveText(
    "Esta pestaña se comparte con tu móvil.",
  );
});

test("nothing connects before pairing; unlink deletes the link and stops sharing", async ({
  context,
  worker,
  extensionId,
}) => {
  const sockets: string[] = [];
  context.on("page", (p) => p.on("websocket", (ws) => sockets.push(ws.url())));
  const page = await openClip(context);
  const popup = await turnOn(context, worker, extensionId, page);
  await expect(popup.locator("#phone-state")).toContainText("Vincula tu móvil");
  await expect(
    popup.getByRole("button", { name: "Compartir esta pestaña con mi móvil" }),
  ).toBeHidden();
  expect(sockets).toEqual([]);

  await loadFile(context, popup, "match.srt"); // the phone is offered a film once it has lines
  const phone = await pairPhone(context, extensionId);
  await popup.reload();
  await popup.getByRole("button", { name: "Compartir esta pestaña con mi móvil" }).click();
  await expect(popup.locator("#phone-state")).toHaveText("Esta pestaña se comparte con tu móvil.");
  await phone.getByRole("button", { name: /Usar este dispositivo como pantalla/ }).click();
  await expect(phone.locator(".current-line")).toContainText("The table where is nobody", {
    timeout: 30_000,
  });

  const linkPage = await context.newPage();
  await linkPage.goto(`chrome-extension://${extensionId}/link.html`);
  await linkPage.getByRole("button", { name: "Desvincular este navegador" }).click();
  await linkPage.getByRole("button", { name: "Sí, desvincular" }).click();
  await expect(linkPage.locator("#state")).toContainText("Desvinculado");
  await expect(phone.getByText(/ha dejado de enviar la película/)).toBeVisible({ timeout: 30_000 });
  await popup.reload();
  await expect(popup.locator("#phone-state")).toContainText("Vincula tu móvil");
});
