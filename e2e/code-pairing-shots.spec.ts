import { mkdirSync } from "node:fs";
import type { Browser, Page } from "@playwright/test";
import { expect, test } from "./fixtures";

// Screenshots for a human look, in Spanish (M7c-T4b). Only when SHOTS_DIR is set.
const dir = process.env.SHOTS_DIR;
test.skip(!dir, "set SHOTS_DIR to take the screenshots");

const IPHONE = { width: 390, height: 844 };
const IPAD = { width: 820, height: 1180 };

async function device(browser: Browser, viewport: { width: number; height: number }) {
  const context = await browser.newContext({ viewport, locale: "es-ES", deviceScaleFactor: 2 });
  return context.newPage();
}

async function open(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Ajustes" }).click();
  await page.getByRole("button", { name: /^Dispositivos vinculados/ }).click();
}

const shot = async (page: Page, name: string) => {
  mkdirSync(dir ?? ".", { recursive: true });
  await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true });
};

async function codeOnBoth(shower: Page, enterer: Page, name: string) {
  await shower.getByRole("button", { name: "Mostrar un código" }).click();
  await expect(shower.locator(".code-big")).toHaveText(/^\d{3} \d{3} \d{4}$/);
  const shown = (await shower.locator(".code-big").innerText()).trim();
  await enterer.getByRole("button", { name: "Escribir un código" }).click();
  await enterer.getByLabel("Código (10 cifras)").fill(shown);
  await shot(shower, `1-${name}-muestra-codigo`);
  await shot(enterer, `2-${name}-escribe-codigo`);
  await enterer.getByRole("button", { name: "Continuar" }).click();
  for (const page of [shower, enterer]) {
    await expect(page.locator(".code-digits")).toBeVisible({ timeout: 20_000 });
  }
}

test("short code, iPhone shows and iPad types", async ({ browser }) => {
  const iphone = await device(browser, IPHONE);
  const ipad = await device(browser, IPAD);
  await open(iphone);
  await open(ipad);
  await codeOnBoth(iphone, ipad, "iphone-ipad");
  await shot(iphone, "3-iphone-compara");
  await shot(ipad, "3-ipad-compara");
  await iphone.getByRole("button", { name: "Sí, es el mismo" }).click();
  await expect(ipad.getByText("El otro dispositivo ha dicho que sí.")).toBeVisible();
  await shot(iphone, "4-iphone-esperando-al-otro");
  await ipad.getByRole("button", { name: "Sí, es el mismo" }).click();
  for (const page of [iphone, ipad]) {
    await expect(page.getByText("Vinculado y funcionando.")).toBeVisible({ timeout: 20_000 });
  }
  await shot(iphone, "5-iphone-vinculado");
  await shot(ipad, "5-ipad-vinculado");
});

test("short code, numbers differ", async ({ browser }) => {
  const iphone = await device(browser, IPHONE);
  const ipad = await device(browser, IPAD);
  await open(iphone);
  await open(ipad);
  await codeOnBoth(ipad, iphone, "ipad-iphone");
  await iphone.getByRole("button", { name: "No, es distinto" }).click();
  await expect(ipad.getByRole("alert")).toBeVisible();
  await shot(iphone, "6-iphone-distinto");
  await shot(ipad, "6-ipad-distinto-en-el-otro");
});

test("short code expired, wrong code, not supported", async ({ browser }) => {
  const iphone = await device(browser, IPHONE);
  await iphone.clock.install();
  await open(iphone);
  await iphone.getByRole("button", { name: "Mostrar un código" }).click();
  await expect(iphone.getByText("Esperando al otro dispositivo…")).toBeVisible();
  await iphone.clock.runFor(125_000);
  await expect(iphone.getByRole("alert")).toBeVisible();
  await shot(iphone, "7-iphone-caducado");

  const ipad = await device(browser, IPAD);
  await open(ipad);
  await ipad.getByRole("button", { name: "Escribir un código" }).click();
  await ipad.getByLabel("Código (10 cifras)").fill("123 456 7890");
  await ipad.getByRole("button", { name: "Continuar" }).click();
  await expect(ipad.getByRole("alert")).toBeVisible();
  await shot(ipad, "8-ipad-errata");

  const old = await device(browser, IPHONE);
  await old.addInitScript(() => {
    const original = crypto.subtle.generateKey.bind(crypto.subtle);
    crypto.subtle.generateKey = ((algorithm: AlgorithmIdentifier, ...rest: unknown[]) => {
      const name = typeof algorithm === "string" ? algorithm : algorithm.name;
      if (name === "X25519") return Promise.reject(new DOMException("no", "NotSupportedError"));
      return (original as (...args: unknown[]) => Promise<unknown>)(algorithm, ...rest);
    }) as typeof crypto.subtle.generateKey;
  });
  await open(old);
  await expect(old.locator(".code-unsupported")).toBeVisible();
  await shot(old, "9-iphone-no-compatible");
});
