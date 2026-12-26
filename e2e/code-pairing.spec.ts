import type { Browser, Page } from "@playwright/test";
import { expect, prepare, test } from "./fixtures";
import { openPlayer } from "./helpers";
import { becomeScreen, expectReadable, FR, FR_NATIVE } from "./link-helpers";
import { openSheet, toFilm } from "./nav";

// M7c-T4b: linking with a short code, two browser contexts through the relay Worker on local
// workerd (playwright.config.ts), never the production relay.

const PHONE = { width: 390, height: 844 };
const IPAD = { width: 820, height: 1180 };
const NARROW = { width: 320, height: 640 };

async function device(browser: Browser, viewport: { width: number; height: number }) {
  const page = await (await browser.newContext({ viewport })).newPage();
  await prepare(page);
  return page;
}

async function openLinkedDevices(page: Page, fromHome = true) {
  if (fromHome) await page.goto("/");
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: /^Linked devices/ }).click();
}

/** Inside the box, wide enough to read, not cut by the screen's edges. */
async function expectFits(page: Page, selector: string, minHeight: number) {
  const box = await page.locator(selector).boundingBox();
  const view = page.viewportSize();
  expect(box && view).toBeTruthy();
  if (!box || !view) return;
  expect(box.height).toBeGreaterThanOrEqual(minHeight);
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(view.width);
  const scrolls = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  expect(scrolls).toBe(false);
}

/** Shows a code on `shower`, types it (with spaces and a dash) on `enterer`; returns the code. */
async function codeOnBoth(shower: Page, enterer: Page): Promise<string> {
  await shower.getByRole("button", { name: "Show a code" }).click();
  await expect(
    shower.getByRole("heading", { name: "Type this code on your other device" }),
  ).toBeFocused();
  await expect(shower.locator(".code-big")).toHaveText(/^\d{3} \d{3} \d{4}$/);
  const shown = (await shower.locator(".code-big").innerText()).trim();
  expect(shown).toMatch(/^\d{3} \d{3} \d{4}$/);
  await enterer.getByRole("button", { name: "Type a code" }).click();
  const field = enterer.getByLabel("Code (10 digits)");
  await expect(field).toHaveAttribute("inputmode", "numeric");
  await expect(field).toHaveAttribute("autocorrect", "off");
  expect(
    await field.evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize)),
  ).toBeGreaterThanOrEqual(16);
  await field.fill(` ${shown.slice(0, 7)}-${shown.slice(7)} `);
  await enterer.getByRole("button", { name: "Continue" }).click();
  return shown.replace(/ /g, "");
}

const question = "Do you see the same number on the other device?";

test("pair by code: same six digits on both, Enter is not yes, subtitles reach the screen", async ({
  browser,
}) => {
  const phone = await device(browser, PHONE);
  const tablet = await device(browser, IPAD);
  await openPlayer(phone, { lang: "fr", srt: FR, nativeSrt: FR_NATIVE });
  await openSheet(phone, "Sync");
  await phone.getByRole("button", { name: "I hear this line now" }).click();
  await openLinkedDevices(phone, false);
  await openLinkedDevices(tablet);
  await codeOnBoth(phone, tablet);

  for (const page of [phone, tablet]) {
    await expect(page.getByRole("heading", { name: question })).toBeFocused({ timeout: 20_000 });
  }
  const digits = await phone.locator(".code-digits").innerText();
  expect(digits).toMatch(/^\d{3} \d{3}$/);
  await expect(tablet.locator(".code-digits")).toHaveText(digits);
  await expectFits(phone, ".code-digits", 40);
  await expectFits(tablet, ".code-digits", 40);
  await expectReadable(tablet, ".code-digits");

  // Enter on the focused question does not answer it.
  await tablet.keyboard.press("Enter");
  await tablet.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await tablet.keyboard.press("Enter");
  await expect(tablet.getByRole("button", { name: "Yes, it is the same" })).toBeVisible();
  expect(await tablet.evaluate(() => localStorage.getItem("lumiglot.link"))).toBeNull();

  await phone.getByRole("button", { name: "Yes, it is the same" }).click();
  await expect(phone.getByText("Waiting for the other device to answer…")).toBeVisible();
  await expect(tablet.getByText("The other device said yes.")).toBeVisible();
  expect(await tablet.evaluate(() => localStorage.getItem("lumiglot.link"))).toBeNull();
  await tablet.getByRole("button", { name: "Yes, it is the same" }).click();

  for (const page of [phone, tablet]) {
    await expect(page.getByText("Linked. The other device is now in the list.")).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByText("Linked and working.")).toBeVisible({ timeout: 20_000 });
    await expect(page.locator(".link-devices li")).toHaveCount(1);
  }
  // The secret never shows up in the address bar.
  expect(tablet.url()).not.toContain("#");

  await toFilm(phone);
  await becomeScreen(tablet);
  await expect(tablet.locator(".current-line")).toContainText("Il faut se réveiller", {
    timeout: 20_000,
  });
  await expectReadable(tablet, ".current-line");
});

test("a 'no' on one side stops both, at 320 px, and nothing is stored", async ({ browser }) => {
  const a = await device(browser, NARROW);
  const b = await device(browser, PHONE);
  await openLinkedDevices(a);
  await openLinkedDevices(b);
  await codeOnBoth(a, b);
  await expectFits(a, ".code-big", 30);
  await expect(b.getByRole("heading", { name: question })).toBeVisible({ timeout: 20_000 });
  await expectFits(a, ".code-digits", 40);
  await expectFits(a, ".code-answers", 44);
  await b.getByRole("button", { name: "No, it is different" }).click();
  await expect(b.getByRole("alert")).toHaveText(/you said the numbers are different/);
  await expect(a.getByRole("alert")).toHaveText(/The other device said the numbers are different/);
  for (const page of [a, b]) {
    expect(await page.evaluate(() => localStorage.getItem("lumiglot.link"))).toBeNull();
  }
  await a.getByRole("button", { name: "Show a new code" }).click();
  await expect(a.locator(".code-big")).toBeVisible();
});

test("wrong code: a typo is caught at once, a code nobody shows gives up", async ({ browser }) => {
  const page = await device(browser, PHONE);
  await page.clock.install();
  await openLinkedDevices(page);
  await page.getByRole("button", { name: "Type a code" }).click();
  const field = page.getByLabel("Code (10 digits)");
  await field.fill("123 456 7890"); // check digit wrong
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("alert")).toHaveText(/typo/);
  await expect(field).toBeFocused();
  await field.fill("123-456-7897"); // valid, but no device shows it
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Looking for the device that shows this code…")).toBeVisible();
  await page.clock.runFor(21_000);
  await expect(page.getByRole("alert")).toHaveText(/No device is showing this code/);
  await page.getByRole("button", { name: "Type a code again" }).click();
  await expect(page.getByLabel("Code (10 digits)")).toHaveValue("");
});

test("the code expires after two minutes with a countdown", async ({ browser }) => {
  const page = await device(browser, PHONE);
  await page.clock.install();
  await openLinkedDevices(page);
  await page.getByRole("button", { name: "Show a code" }).click();
  // Connected first: otherwise the fast-forward would end in "cannot reach the server".
  await expect(page.getByText("Waiting for the other device…")).toBeVisible();
  await page.clock.runFor(3_000);
  await expect(page.locator(".code-countdown-time")).toHaveText(/^1:5\d$/);
  await page.clock.runFor(120_000);
  await expect(page.getByRole("alert")).toHaveText(/The code expired/);
  await expect(page.getByRole("button", { name: "Show a new code" })).toBeVisible();
});

test("without X25519 the code route is hidden, with QR and paste still there", async ({
  browser,
}) => {
  const page = await device(browser, PHONE);
  await page.addInitScript(() => {
    const original = crypto.subtle.generateKey.bind(crypto.subtle);
    crypto.subtle.generateKey = ((algorithm: AlgorithmIdentifier, ...rest: unknown[]) => {
      const name = typeof algorithm === "string" ? algorithm : algorithm.name;
      if (name === "X25519") return Promise.reject(new DOMException("no", "NotSupportedError"));
      return (original as (...args: unknown[]) => Promise<unknown>)(algorithm, ...rest);
    }) as typeof crypto.subtle.generateKey;
  });
  await openLinkedDevices(page);
  await expect(page.getByText("This browser cannot link with a short code.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Show a code" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Show QR" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Paste a link" })).toBeVisible();
});
