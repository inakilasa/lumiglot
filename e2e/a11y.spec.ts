import { auditScreen, keyboardProblems, lowContrast, unnamedControls } from "./a11y-checks";
import { giveKey, mockCatalog } from "./catalog";
import { expect, test } from "./fixtures";
import { openPlayer } from "./helpers";
import { closeSheet, enterBlack, go, openSheet, toLevelTest, toWords } from "./nav";
import { seedSavedLines } from "./shadow-helpers";

// M9-T4: one walk over the main screens at 320 px (the narrowest width WCAG 1.4.10 asks for).
// No axe (MPL-2.0): names come from Playwright's ARIA snapshot, the rest from small DOM checks.
test.use({ viewport: { width: 320, height: 700 } });

test("screens without a film: names, headings, contrast, targets, keyboard, reflow", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await auditScreen(page, "watch");
  await page.getByRole("button", { name: /^I have a subtitle file/ }).click();
  await auditScreen(page, "own subtitle file");
  await page.getByRole("button", { name: "Other ways to choose a film" }).click();
  await page.getByRole("button", { name: /^Explore films and series/ }).click();
  await auditScreen(page, "search by title (key steps)");
  await toWords(page, "Saved");
  await seedSavedLines(page, "Add words from a file", "Choose a words file");
  await page.getByRole("button", { name: "Add these words" }).click();
  await auditScreen(page, "saved");
  await page.getByRole("button", { name: "Practise aloud: harbour" }).click();
  await auditScreen(page, "practise aloud");
  await toWords(page, "Review");
  await auditScreen(page, "review");
  await toWords(page, "Progress");
  await auditScreen(page, "progress");
  await toLevelTest(page);
  await auditScreen(page, "placement");
  await page.getByRole("button", { name: "Start" }).click();
  await auditScreen(page, "placement question");
  await go(page, "Settings");
  await auditScreen(page, "settings");
  await page
    .getByRole("button", { name: /Linked devices|Connect|Manage/ })
    .first()
    .click();
  await auditScreen(page, "linked devices");
});

test.describe("a newcomer", () => {
  test.use({ uiStart: "new" });

  test("first use and the simple mode pass the same checks", async ({ page }) => {
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: "Which language are you learning?" }),
    ).toBeFocused();
    await auditScreen(page, "first use: language");
    await page.getByRole("button", { name: "Next" }).click();
    await auditScreen(page, "first use: my language");
    await page.getByRole("button", { name: "Next" }).click();
    await auditScreen(page, "first use: level");
    await page.getByRole("button", { name: /^B1/ }).click();
    await auditScreen(page, "watch (simple)");
    await page.getByRole("button", { name: /^Try an example/ }).click();
    await expect(page.getByRole("button", { name: "Sync", exact: true })).toBeVisible();
    await auditScreen(page, "player (simple)");
    for (const sheet of ["Sync", "Subtitles", "More", "Link a device"] as const) {
      await openSheet(page, sheet);
      await auditScreen(page, `player sheet: ${sheet}`);
    }
    await go(page, "Settings");
    await auditScreen(page, "settings (simple)");
  });
});

test("player: normal view, word panel and black view", async ({ page }) => {
  await openPlayer(page);
  await auditScreen(page, "player");
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "I hear this line now" }).click();
  await page.getByRole("button", { name: "Neo", exact: true }).click();
  await auditScreen(page, "word panel");
  await page.getByRole("button", { name: "Back to live subtitles" }).click();
  await enterBlack(page);
  await page.locator(".player").click({ position: { x: 2, y: 2 } });
  await auditScreen(page, "black view (controls shown)");
});

test("the checks themselves catch what they claim to", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    // Built with the DOM: the app's CSP forbids inline style attributes.
    const add = (tag: string, text: string, css: Partial<CSSStyleDeclaration> = {}) => {
      const el = document.body.appendChild(document.createElement(tag));
      el.textContent = text;
      Object.assign(el.style, css);
    };
    add("button", "");
    add("p", "faint text", { color: "#555" });
    add("button", "no ring", { outline: "none" });
  });
  expect(await unnamedControls(page)).toHaveLength(1);
  expect((await lowContrast(page)).join()).toContain("faint text");
  expect((await keyboardProblems(page)).join()).toContain("no visible focus");
});

test("blind listening in the black view: the dots are named, ringed on focus and have a twin in the controls", async ({
  page,
}) => {
  await openPlayer(page);
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "I hear this line now" }).click();
  await openSheet(page, "More");
  await page.getByRole("checkbox", { name: "Listen without subtitles" }).check();
  await expect(page.getByRole("button", { name: "Show the line", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Show the line now/ })).toBeVisible();
  await auditScreen(page, "blind listening");
  await closeSheet(page);
  await enterBlack(page);
  const dots = page.getByRole("button", { name: "Show the line", exact: true });
  for (let i = 0; i < 40 && !(await dots.evaluate((el) => el === document.activeElement)); i++)
    await page.keyboard.press("Tab");
  await expect(dots).toBeFocused();
  await expect(dots).toHaveCSS("outline-style", "solid");
  await expect(page.locator(":root")).toHaveCSS("background-color", "rgb(0, 0, 0)");
});

test("200% text and reduced motion: no sideways scroll", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
    // Very wide letters: a machine with a wider font must not overflow either.
    document.body.style.letterSpacing = "0.3em";
  });
  const screens: [string, () => Promise<void>][] = [
    ["Watch", () => go(page, "Watch")],
    ["Own file", () => page.getByRole("button", { name: /^I have a subtitle file/ }).click()],
    ["Settings", () => go(page, "Settings")],
    ["Saved", () => toWords(page, "Saved")],
    ["Review", () => toWords(page, "Review")],
    ["Progress", () => toWords(page, "Progress")],
    [
      "Player",
      async () => {
        await go(page, "Watch");
        await page.getByRole("button", { name: /^Try an example/ }).click();
      },
    ],
    ["Sync", () => openSheet(page, "Sync")],
    ["Subtitles", () => openSheet(page, "Subtitles")],
    ["More", () => openSheet(page, "More")],
  ];
  for (const [name, open] of screens) {
    await open();
    const wide = await page.evaluate(() =>
      [...document.querySelectorAll("body *")]
        .filter((el) => el.getBoundingClientRect().right > innerWidth + 1)
        .map((el) => `${el.tagName}.${el.className}`),
    );
    expect(wide, `${name} at 200% text`).toEqual([]);
    const sideways = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(sideways, `${name} at 200% text: scroll width`).toBeLessThanOrEqual(0);
  }
});

test("document language and title follow the interface language", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await go(page, "Settings");
  await page.getByRole("button", { name: "Español" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(page.getByRole("button", { name: "Español" })).toHaveAttribute("lang", "es");
  await auditScreen(page, "settings (Spanish)");
});

test("catalog: rows, a search and a title's page", async ({ page }) => {
  await mockCatalog(page);
  await giveKey(page);
  await page.getByRole("button", { name: /^Explore films and series/ }).click();
  await expect(page.getByRole("region", { name: "Best rated series" })).toBeVisible();
  await auditScreen(page, "catalog");
  await page.getByRole("searchbox").fill("glass");
  const found = page.getByRole("button", { name: /^The Glass Garden/ });
  await expect(found).toHaveCount(1);
  await auditScreen(page, "catalog search");
  await found.click();
  await expect(page.getByRole("button", { name: "Find subtitles", exact: true })).toBeVisible();
  await auditScreen(page, "title page");
});
