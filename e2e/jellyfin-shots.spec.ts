import { mkdirSync } from "node:fs";
import type { Page } from "@playwright/test";
import es from "../apps/pwa/src/i18n/es.json" with { type: "json" };
import { newSteer, toWatch } from "./auto-subtitles";
import { expect, test } from "./fixtures";
import { type MockJellyfin, startMockJellyfin } from "./jellyfin-mock";

// Spanish screenshots of the Jellyfin screens (M8b-T2), only when SHOTS_DIR is set.
const dir = process.env.SHOTS_DIR;
test.skip(!dir, "set SHOTS_DIR to take the screenshots");

let mock: MockJellyfin;
test.beforeEach(async () => {
  mock = await startMockJellyfin();
});
test.afterEach(async () => {
  await mock.close();
});

const shot = (page: Page, name: string) =>
  page.screenshot({ path: `${dir}/${name}.png`, fullPage: true });

for (const size of [
  { name: "movil", width: 390, height: 844 },
  { name: "320", width: 320, height: 640 },
]) {
  test(`jellyfin spanish shots ${size.name}`, async ({ page }) => {
    test.setTimeout(60_000);
    mkdirSync(dir ?? ".", { recursive: true });
    await page.setViewportSize({ width: size.width, height: size.height });
    await toWatch(page, newSteer(), { es: true });
    await page.getByRole("button", { name: es["nav.settings"] }).click();
    await page.getByLabel(es["jellyfin.address"]).fill("http://192.168.1.20:8096");
    await page.getByRole("button", { name: es["jellyfin.check"], exact: true }).click();
    await expect(page.getByRole("alert")).toBeVisible();
    await shot(page, `${size.name}-1-ajustes-http`);
    await page.getByLabel(es["jellyfin.address"]).fill(mock.url);
    await page.getByRole("button", { name: es["jellyfin.check"], exact: true }).click();
    await expect(page.getByText(es["jellyfin.confirm"])).toBeVisible();
    await shot(page, `${size.name}-2-confirmar`);
    await page.getByRole("button", { name: es["jellyfin.connect"] }).click();
    await expect(page.getByText("123456")).toBeVisible();
    await shot(page, `${size.name}-3-codigo`);
    mock.state.approved = true;
    await expect(page.getByText(es["jellyfin.connectedTo"])).toBeVisible({ timeout: 10_000 });
    await shot(page, `${size.name}-4-conectado`);

    await page.getByRole("button", { name: es["nav.watch"], exact: true }).click();
    await page.getByRole("button", { name: es["jellyfin.look"] }).click();
    await expect(page.getByRole("button", { name: /Seguir: The Matrix/ })).toBeVisible();
    await shot(page, `${size.name}-5-ver-sesiones`);
    await page.getByRole("button", { name: /Seguir: The Matrix/ }).click();
    await expect(page.getByText(new RegExp(es["watch.ready"]))).toBeVisible();
    await page.getByRole("button", { name: "Empezar a ver" }).click();
    await expect(page.getByText(es["jellyfin.status.following"], { exact: false })).toBeVisible();
    await shot(page, `${size.name}-6-reproductor`);
    mock.state.obeys = false;
    await page.getByRole("button", { name: es["player.pause"], exact: true }).click();
    await expect(page.getByText(es["jellyfin.command.unconfirmed"])).toBeVisible({ timeout: 8000 });
    await page.getByRole("button", { name: es["player.pause"], exact: true }).click();
    await expect(page.getByText(es["jellyfin.command.refused"])).toBeVisible({ timeout: 8000 });
    await shot(page, `${size.name}-7-orden-rechazada`);
  });
}
