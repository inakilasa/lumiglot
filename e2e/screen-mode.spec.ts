import { auditScreen } from "./a11y-checks";
import { expect, test } from "./fixtures";
import { becomeScreen, expectNoOverlap, expectReadable, phoneAndScreen } from "./link-helpers";
import { openSheet, toWords } from "./nav";

const PHONE = { width: 390, height: 844 };
const IPAD = { width: 820, height: 1180 };
const line = (page: import("@playwright/test").Page) => page.locator(".current-line");

test("the tablet shows the phone's line in both languages, follows pause and jumps", async ({
  browser,
}) => {
  const { phone, tablet } = await phoneAndScreen(browser, { phone: PHONE, tablet: IPAD });
  await tablet.getByRole("button", { name: "Watch", exact: true }).click();
  // Offered while a linked device shows a film; no need to dig in Settings.
  await expect(tablet.locator(".film-banner")).toContainText("is open on another of your devices");
  await tablet.locator(".film-banner").getByRole("button").click();
  await expect(tablet.getByRole("heading", { level: 2 })).toBeVisible();

  await expect(line(tablet)).toContainText("Il faut se réveiller", { timeout: 20_000 });
  await expect(line(phone)).toContainText("Il faut se réveiller");
  await expectReadable(tablet, ".current-line");

  // Second language on the screen, chosen on the screen (its own dictionary and level live there).
  await tablet.getByRole("radio", { name: /^\+ My language/ }).click();
  await expect(tablet.locator(".native-line")).toContainText("You must wake up, Neo.");
  await expectReadable(tablet, ".native-line");
  await expectNoOverlap(tablet, ".current-line", ".native-line");

  // The phone jumps: the screen follows without a back-and-forth.
  await openSheet(phone, "Sync");
  await phone.getByLabel("min", { exact: true }).fill("15");
  await openSheet(phone, "Sync");
  await phone.getByRole("button", { name: "Go" }).click();
  await expect(line(phone)).toContainText("Suivez le lapin blanc");
  await expect(line(tablet)).toContainText("Suivez le lapin blanc", { timeout: 10_000 });
  await expect(tablet.locator(".native-line")).toContainText("Follow the white rabbit");

  // Pause on the phone: the screen stops too (its film time stops).
  await phone.getByRole("button", { name: "Pause", exact: true }).click();
  const frozen = await tablet.locator(".screen-clock time").textContent();
  await tablet.waitForTimeout(2_500);
  await expect(tablet.locator(".screen-clock time")).toHaveText(frozen ?? "");
  await phone.getByRole("button", { name: "Start", exact: true }).click();
  await expect(tablet.locator(".screen-clock time")).not.toHaveText(frozen ?? "", {
    timeout: 8_000,
  });
});

test("a tap on a word saves it on the phone and does not move the screen", async ({ browser }) => {
  const { phone, tablet } = await phoneAndScreen(browser, { phone: PHONE, tablet: IPAD });
  await becomeScreen(tablet);
  await expect(line(tablet)).toContainText("Il faut se réveiller", { timeout: 20_000 });
  await phone.locator(".current-line").getByRole("button", { name: "Neo", exact: true }).click();
  await phone.getByRole("button", { name: "Save word" }).click();
  await expect(phone.getByRole("button", { name: "Saved ✓" })).toBeVisible();
  // The phone's lines are frozen for the lookup, the screen is not touched.
  await expect(tablet.locator(".subtitles")).not.toHaveClass(/frozen/);
  await expect(tablet.getByRole("region", { name: "Selected word" })).toHaveCount(0);
  await toWords(phone, "Saved");
  await expect(phone.getByRole("listitem")).toContainText("Neo");
  // The screen never saves: look-up only, and nothing of the film in its storage.
  await tablet.getByRole("button", { name: "Neo", exact: true }).click();
  await expect(tablet.getByRole("region", { name: "Selected word" })).toBeVisible();
  await expect(tablet.getByRole("button", { name: "Save word" })).toHaveCount(0);
  const stored = await tablet.evaluate(async () => {
    const dbs = await indexedDB.databases();
    return JSON.stringify([dbs.map((d) => d.name), localStorage.length]);
  });
  expect(stored).not.toContain("réveiller");
});

test("the link is cut: the phone keeps working, the screen goes on and rejoins", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const { phone, tablet } = await phoneAndScreen(browser, { phone: PHONE, tablet: IPAD });
  let cut = false;
  const open: Array<{ close(): void }> = [];
  await tablet.routeWebSocket(/\/link\/v1\/rooms\//, (ws) => {
    if (cut) return ws.close();
    ws.connectToServer();
    open.push(ws);
  });
  // Reconnect through the new route: the current socket was opened before it existed.
  await tablet.reload();
  await tablet.locator(".film-banner").getByRole("button").click({ timeout: 25_000 });
  await expect(line(tablet)).toContainText("Il faut se réveiller", { timeout: 25_000 });

  cut = true;
  for (const ws of open.splice(0)) ws.close();
  await expect(tablet.getByRole("status").filter({ hasText: "No connection" })).toBeVisible({
    timeout: 20_000,
  });
  // On its own clock the line is still there and time still runs.
  const before = await tablet.locator(".screen-clock time").textContent();
  await tablet.waitForTimeout(2_500);
  await expect(tablet.locator(".screen-clock time")).not.toHaveText(before ?? "");
  await expect(line(tablet)).toContainText("Il faut se réveiller");

  // The phone, meanwhile, is not stopped by the screen's loss: it still pauses and nudges.
  await phone.getByRole("button", { name: "Pause", exact: true }).click();
  await phone.getByRole("button", { name: "Start", exact: true }).click();

  cut = false;
  await expect(tablet.getByRole("status").filter({ hasText: "No connection" })).toBeHidden({
    timeout: 60_000,
  });
  await expect(line(tablet)).toContainText("Il faut se réveiller");
});

test("black view stays manual and shows only subtitles", async ({ browser }) => {
  const { tablet } = await phoneAndScreen(browser, { phone: PHONE, tablet: IPAD });
  await becomeScreen(tablet);
  await expect(line(tablet)).toContainText("Il faut se réveiller", { timeout: 20_000 });
  await auditScreen(tablet, "screen mode"); // M9-T4
  await tablet.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await expect(tablet.locator("html")).not.toHaveAttribute("data-focus", /.*/);
  await tablet.waitForTimeout(3_000);
  await expect(tablet.locator("html")).not.toHaveAttribute("data-focus", /.*/);
  await tablet.getByRole("button", { name: /^Black view/ }).click();
  await expect(tablet.locator("html")).toHaveAttribute("data-focus", "hidden");
  await expectReadable(tablet, ".current-line");
  await expect(tablet.locator(".player.screen-mode .controls").first()).toHaveClass(
    /controls-hidden/,
  );
  await tablet.getByRole("button", { name: "Neo", exact: true }).click();
  await expect(tablet.getByRole("region", { name: "Selected word" })).toBeVisible();
});

test("someone who never linked sees none of this", async ({ page }) => {
  const sockets: string[] = [];
  page.on("websocket", (ws) => sockets.push(ws.url()));
  await page.goto("/");
  await page.waitForTimeout(1_500);
  await expect(page.locator(".film-banner")).toHaveCount(0);
  expect(sockets).toEqual([]);
  expect(await page.evaluate(() => localStorage.getItem("lumiglot.link"))).toBeNull();
});
