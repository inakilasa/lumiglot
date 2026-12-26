import { expect, test } from "./fixtures";

test.describe("PWA shell", () => {
  test("is installable (Chrome installability check, same source as Lighthouse)", async ({
    page,
  }) => {
    await page.goto("/");
    await page.evaluate(() => navigator.serviceWorker.ready);
    const cdp = await page.context().newCDPSession(page);
    const { installabilityErrors } = await cdp.send("Page.getInstallabilityErrors");
    expect(installabilityErrors).toEqual([]);
  });

  test("loads offline after the first visit", async ({ page, context }) => {
    await page.goto("/");
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload(); // first navigation controlled by the service worker
    await expect
      .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
      .toBe(true);

    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole("heading", { name: "Lumiglot" })).toBeVisible();
  });

  test("ships a strict Content-Security-Policy", async ({ page }) => {
    await page.goto("/");
    const csp = await page
      .locator('meta[http-equiv="Content-Security-Policy"]')
      .getAttribute("content");
    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toContain("unsafe-inline");
    expect(csp).not.toContain("'unsafe-eval'"); // WebAssembly compile only: 'wasm-unsafe-eval'
  });

  test("switches the interface language", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Settings" }).click();
    await page.getByRole("button", { name: "Español" }).click();
    await expect(page.getByText("Idioma de la interfaz")).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "es");
  });

  test("stores a key locally and never shows it back", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Settings" }).click();
    const field = page.getByLabel("TMDB API read access token");
    await field.fill("e2e-token-123");
    await page.getByRole("button", { name: "Save", exact: true }).first().click();
    await expect(page.getByText("Saved on this device.").first()).toBeVisible();
    await expect(field).toHaveValue("");

    await page.reload();
    await page.getByRole("button", { name: "Settings" }).click();
    await expect(page.getByText("Saved on this device.").first()).toBeVisible();
    await expect(page.locator("body")).not.toContainText("e2e-token-123");

    await page.getByRole("button", { name: "Remove" }).first().click();
    await expect(page.getByText("Not set.")).toHaveCount(2);
  });
});
