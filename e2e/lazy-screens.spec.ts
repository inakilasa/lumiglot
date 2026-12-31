import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { openPlayer } from "./helpers";
import { toLevelTest, toWords } from "./nav";

const nav = (page: Page, name: string) =>
  page.getByRole("navigation").getByRole("button", { name, exact: true });

test("every screen that loads on demand opens offline after the first visit", async ({
  page,
  context,
}) => {
  await openPlayer(page); // online: a film is opened and kept in the history
  await expect(page.getByRole("heading", { name: /^The Matrix/ })).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // the first page the service worker controls
  // The history row is written a moment after the player opens (retried until it shows).
  await expect(async () => {
    await page.reload();
    await expect(page.getByRole("button", { name: /^The Matrix/ })).toBeVisible({ timeout: 1500 });
  }).toPass();
  await expect
    .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
    .toBe(true);

  await context.setOffline(true);
  await page.reload();
  const alerts = page.getByRole("alert").filter({ hasText: /could not load/ });
  const steps: [string, () => Promise<unknown>, import("@playwright/test").Locator][] = [
    [
      "Watch → Search by title",
      async () => {
        await nav(page, "Watch").click();
        await page.getByRole("button", { name: /^Explore films and series/ }).click();
      },
      page.getByLabel("Film or series title"),
    ],
    ["Saved", () => toWords(page, "Saved"), page.getByRole("heading", { name: "Saved words" })],
    ["Review", () => toWords(page, "Review"), page.getByRole("heading", { name: "Review" })],
    ["Level test", () => toLevelTest(page), page.getByRole("button", { name: "Start" })],
    [
      "Settings",
      () => nav(page, "Settings").click(),
      page.getByLabel("TMDB API read access token"),
    ],
  ];
  for (const [name, open, mark] of steps) {
    await open();
    await expect(mark, name).toBeVisible();
    await expect(alerts).toHaveCount(0);
  }
  await page
    .getByRole("button", { name: /Linked devices|Connect|Manage/ })
    .first()
    .click();
  await expect(page.getByRole("heading", { name: "Linked devices" })).toBeVisible();

  await nav(page, "Watch").click();
  await page.getByRole("button", { name: /^The Matrix/ }).click();
  await expect(page.getByRole("heading", { name: /^The Matrix/ })).toBeVisible(); // the player
  await expect(alerts).toHaveCount(0);
});

test.describe("a page left open on an older version", () => {
  // No service worker: this is the plain network, where an old file is simply gone (404).
  test.use({ serviceWorkers: "block" });

  test("says so, offers a reload, never reloads by itself and keeps the rest working", async ({
    page,
  }) => {
    await page.goto("/");
    await page.evaluate(() => {
      (window as unknown as { openedAt: number }).openedAt = 1; // gone after any reload
    });
    let gone = true;
    await page.route(/\/assets\/SavedScreen-[^/]+\.js$/, (route) =>
      gone ? route.fulfill({ status: 404, body: "gone" }) : route.continue(),
    );

    await nav(page, "My words").click();
    const alert = page
      .getByRole("alert")
      .filter({ hasText: /new version may have been published/ });
    await expect(alert).toBeVisible();
    // Focus stays where the person was; nothing was reloaded behind their back.
    await expect(nav(page, "My words")).toBeFocused();
    expect(await page.evaluate(() => "openedAt" in window)).toBe(true);

    await nav(page, "Settings").click(); // another screen still opens
    await expect(page.getByLabel("TMDB API read access token")).toBeVisible();
    await expect(alert).toHaveCount(0);

    await nav(page, "My words").click();
    await expect(alert).toBeVisible();
    gone = false; // the new version is in place
    await page.getByRole("button", { name: "Reload the app" }).click();
    await expect.poll(() => page.evaluate(() => "openedAt" in window)).toBe(false);
    await nav(page, "My words").click();
    await expect(page.getByRole("heading", { name: "Saved words" })).toBeVisible();
  });
});
