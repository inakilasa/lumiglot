// Screenshots in Spanish of the linked tab (M8-T5a) for the PR (SHOTS_DIR=<dir>); skipped in normal
// runs. Our own clip and .srt files; the phone is the real PWA through the local relay.
import { resolve } from "node:path";
import type { BrowserContext, Page } from "@playwright/test";
import { expect, test, turnOn } from "./fixture";
import { OWN_DIR } from "./own-audio";

const dir = process.env.SHOTS_DIR;
test.skip(!dir, "set SHOTS_DIR to take screenshots");
test.setTimeout(180_000);

const BASE = "http://127.0.0.1:4180";
const PHONE = { width: 390, height: 844 };

async function shot(page: Page, name: string, fullPage = true) {
  await page.screenshot({ path: `${dir}/${name}.png`, fullPage });
}

async function shotPopup(popup: Page, name: string) {
  await popup.setViewportSize({ width: 340, height: 600 });
  await shot(popup, name);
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

test("shots: popup, link page with QR and short code, phone as remote", async ({
  context,
  worker,
  extensionId,
}) => {
  const page = await context.newPage();
  await page.goto(`${BASE}/own.html`);
  await page.waitForFunction(() => (document.querySelector("video")?.readyState ?? 0) >= 1);
  await page.evaluate(() => {
    (document.querySelector("video") as HTMLVideoElement).currentTime = 1;
  });
  const popup = await turnOn(context, worker, extensionId, page);
  await loadFile(context, popup, "match.srt");
  await shotPopup(popup, "01-popup-sin-vincular");

  // Short code: the phone (PWA) types the code shown on the link page; both show six digits.
  const linkPage = await context.newPage();
  await linkPage.setViewportSize({ width: 900, height: 900 });
  await linkPage.goto(`chrome-extension://${extensionId}/link.html`);
  await expect(linkPage.locator("#link-text")).toHaveValue(/#link=1/);
  await shot(linkPage, "02-pagina-vincular-qr");
  await linkPage.getByRole("button", { name: "Mostrar un código corto" }).click();
  const codeText = (await linkPage.locator("#code").textContent()) ?? "";
  const code = codeText.replace(/\D/g, "");
  const phone = await context.newPage();
  await phone.setViewportSize(PHONE);
  await phone.goto("http://localhost:4173/");
  await phone.getByRole("button", { name: "Ajustes" }).click();
  await phone.getByRole("button", { name: /^Dispositivos vinculados/ }).click();
  await phone.getByRole("button", { name: "Escribir un código" }).click();
  await phone.getByLabel("Código (10 cifras)").fill(code);
  await phone.getByRole("button", { name: "Continuar" }).click();
  await expect(linkPage.locator("#compare")).toBeVisible({ timeout: 30_000 });
  await shot(linkPage, "03-pagina-vincular-comparar-cifras");
  await shot(phone, "04-movil-comparar-cifras");
  await linkPage.getByRole("button", { name: "Sí, coinciden" }).click();
  await phone.getByRole("button", { name: "Sí, es el mismo" }).click();
  await expect(linkPage.locator("#code-state")).toHaveText("Móvil vinculado.", { timeout: 30_000 });

  await popup.reload();
  await shotPopup(popup, "05-popup-vinculado");
  await popup.getByRole("button", { name: "Compartir esta pestaña con mi móvil" }).click();
  await expect(popup.locator("#phone-state")).toHaveText("Esta pestaña se comparte con tu móvil.");
  await shotPopup(popup, "06-popup-compartiendo");
  await linkPage.reload();
  await expect(linkPage.locator("#devices")).toContainText("Conectado ahora", { timeout: 30_000 });
  await shot(linkPage, "07-pagina-vincular-compartiendo");

  await phone.goto("http://localhost:4173/");
  await phone.getByRole("button", { name: /Usar este dispositivo como pantalla/ }).click({
    timeout: 30_000,
  });
  await expect(phone.locator(".current-line")).toContainText("The table", { timeout: 30_000 });
  await shot(phone, "08-movil-mando-pausado", false);
  await phone.getByRole("button", { name: "Reproducir", exact: true }).click();
  await expect(phone.getByRole("button", { name: "Pausar", exact: true })).toBeVisible();
  await phone.locator(".current-line").getByRole("button", { name: "table" }).click();
  await phone.getByRole("button", { name: "Guardar palabra" }).click();
  await expect(phone.getByRole("button", { name: "Guardada ✓" })).toBeVisible();
  await shot(phone, "09-movil-palabra-guardada", false);
  await phone.getByRole("button", { name: "Volver a los subtítulos en directo" }).click();
  await page.close();
  await expect(phone.getByText(/ha dejado de enviar la película/)).toBeVisible({ timeout: 30_000 });
  await shot(phone, "10-movil-pestana-cerrada", false);
});
