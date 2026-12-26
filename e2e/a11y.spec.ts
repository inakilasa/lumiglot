import { expect, test } from "@playwright/test";
import { auditScreen, keyboardProblems, lowContrast, unnamedControls } from "./a11y-checks";
import { openPlayer } from "./helpers";
import { seedSavedLines } from "./shadow-helpers";

// M9-T4: one walk over the main screens at 320 px (the narrowest width WCAG 1.4.10 asks for).
// No axe (MPL-2.0): names come from Playwright's ARIA snapshot, the rest from small DOM checks.
test.use({ viewport: { width: 320, height: 700 } });

const go = (page: import("@playwright/test").Page, name: string) =>
  page.getByRole("button", { name, exact: true }).click();

test("screens without a film: names, headings, contrast, targets, keyboard, reflow", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await auditScreen(page, "home");
  await go(page, "Watch");
  await auditScreen(page, "watch");
  await go(page, "Saved");
  await seedSavedLines(page, "Add words from a file", "Choose a words file");
  await page.getByRole("button", { name: "Add these words" }).click();
  await auditScreen(page, "saved");
  await page.getByRole("button", { name: "Practise aloud: harbour" }).click();
  await auditScreen(page, "practise aloud");
  await go(page, "Review");
  await auditScreen(page, "review");
  await go(page, "Level test");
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

test("player: normal view, word panel and black view", async ({ page }) => {
  await openPlayer(page);
  await auditScreen(page, "player");
  await page.getByRole("button", { name: "I hear this line now" }).click();
  await page.getByRole("button", { name: "Neo", exact: true }).click();
  await auditScreen(page, "word panel");
  await page.getByRole("button", { name: "Black view (hide the controls)" }).click();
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
  await page.getByRole("button", { name: "I hear this line now" }).click();
  await page.getByRole("checkbox", { name: "Listen without subtitles" }).check();
  await expect(page.getByRole("button", { name: "Show the line", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Show the line now/ })).toBeVisible();
  await auditScreen(page, "blind listening");
  await page.getByRole("button", { name: "Black view (hide the controls)" }).click();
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
  for (const name of ["Home", "Watch", "Settings", "Saved", "Review"]) {
    await go(page, name);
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
  await page.getByRole("button", { name: "Español" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(page.getByRole("button", { name: "Español" })).toHaveAttribute("lang", "es");
  await auditScreen(page, "home (Spanish)");
});
