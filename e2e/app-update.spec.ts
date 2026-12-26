import { readFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join } from "node:path";
import { expect, test } from "./fixtures";

// A new version is published while the app is open: it must never reload by itself (a film may be
// open). The build is served from here so that only this test sees the "new" service worker.
const DIST = join(import.meta.dirname, "../apps/pwa/dist");
const TYPES: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json",
};

let server: Server;
let version = 1;
test.beforeEach(async () => {
  version = 1;
  server = createServer(async (req, res) => {
    const path = new URL(req.url ?? "/", "http://localhost").pathname;
    const file = path === "/" ? "/index.html" : path;
    const body = await readFile(join(DIST, file)).catch(() => null);
    res.writeHead(body ? 200 : 404, {
      "content-type": TYPES[extname(file)] ?? "application/octet-stream",
      "cache-control": "no-store",
    });
    res.end(body && file === "/sw.js" ? `${body.toString()}\n// version ${version}` : body);
  });
  await new Promise<void>((resolve) => server.listen(0, "localhost", resolve));
});
test.afterEach(() => {
  server.closeAllConnections();
  server.close();
});

// Another origin than the suite's: its own first use, skipped here.
test.use({ uiStart: "new" });

test("a new version waits for the person: no reload by itself, one tap on Watch applies it", async ({
  page,
}) => {
  await page.goto(`http://localhost:${(server.address() as AddressInfo).port}/`);
  await page.getByRole("button", { name: "Skip and choose a film" }).click();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect
    .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
    .toBe(true);
  await page.reload();
  const marked = () => page.evaluate(() => "openedAt" in window);
  await page.evaluate(() => {
    (window as unknown as { openedAt: number }).openedAt = 1; // gone after any reload
  });

  version = 2;
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.update());
  const apply = page.getByRole("button", { name: "Update now" });
  await expect(apply).toBeVisible();
  expect(await marked()).toBe(true);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await expect(apply).toHaveCount(0); // only on Watch

  await page.getByRole("button", { name: "Watch", exact: true }).click();
  if (process.env.SHOTS_DIR) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.getByRole("button", { name: "Español" }).click();
    await page.getByRole("button", { name: "Ver", exact: true }).click();
    await page.screenshot({ path: `${process.env.SHOTS_DIR}/m9-t5-version-nueva.png` });
    await page.getByRole("button", { name: "Ajustes", exact: true }).click();
    await page.getByRole("button", { name: "English" }).click();
    await page.getByRole("button", { name: "Watch", exact: true }).click();
  }
  await Promise.all([page.waitForEvent("load"), apply.click()]);
  expect(await marked()).toBe(false);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(apply).toHaveCount(0);
});
