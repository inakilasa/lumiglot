import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { becomeScreen, phoneAndScreen } from "./link-helpers";
import { openSheet, toWords } from "./nav";

// M7c-T5b: the phone as a remote (last lines), a big subtitle screen, no false alarms, two tabs.
// Two browser contexts through the relay Worker on local workerd; never the production relay.

const PHONE = { width: 390, height: 844 };
const IPAD = { width: 820, height: 1180 };
const WORDS = ["alpha", "bravo", "charlie", "delta", "echo", "foxtrot", "golf", "hotel", "india"];
const time = (s: number) =>
  `00:${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")},000`;
// A line every 3 seconds from 0:10; each has its own word so the right context is checkable.
const SRT = WORDS.concat(["juliet", "kilo", "lima"])
  .map((w, i) => `${i + 1}\n${time(10 + 3 * i)} --> ${time(12 + 3 * i)}\nLe ${w} dort ici.`)
  .join("\n\n");
const line = (page: Page) => page.locator(".current-line");

async function jumpTo(phone: Page, seconds: number) {
  await openSheet(phone, "Sync");
  await phone.getByLabel("min", { exact: true }).fill(String(Math.floor(seconds / 60)));
  await openSheet(phone, "Sync");
  await phone.getByLabel("s", { exact: true }).fill(String(seconds % 60));
  await openSheet(phone, "Sync");
  await phone.getByRole("button", { name: "Go" }).click();
}

test("a word from an older line is saved with its own line while the screen goes on", async ({
  browser,
}) => {
  const { phone, tablet } = await phoneAndScreen(
    browser,
    { phone: PHONE, tablet: IPAD },
    { srt: SRT },
  );
  await becomeScreen(tablet);
  await jumpTo(phone, 37); // lines "alpha"…"juliet" so far: the last five are foxtrot…juliet? see below
  await expect(line(phone)).toContainText("juliet", { timeout: 10_000 });
  await expect(line(tablet)).toContainText("juliet", { timeout: 15_000 });

  // The list is open by default on a linked phone: five lines, newest at the bottom.
  const recent = phone.locator(".recent-lines");
  await expect(recent.locator("li")).toHaveCount(5);
  await expect(recent.locator("li").last()).toContainText("juliet");
  // Tap a word of an older line: its own panel, saved with ITS cue.
  await recent.getByRole("button", { name: "foxtrot", exact: true }).click();
  await recent.getByRole("button", { name: "Save word" }).click();
  await expect(recent.getByRole("button", { name: "Saved ✓" })).toBeVisible();
  // The screen is not touched and goes on with the film.
  await expect(tablet.getByRole("region", { name: "Selected word" })).toHaveCount(0);
  await expect(line(tablet)).toContainText(/kilo|lima/, { timeout: 15_000 });
  await toWords(phone, "Saved");
  const item = phone.getByRole("listitem").filter({ hasText: "foxtrot" });
  await expect(item).toContainText("Le foxtrot dort ici.");
  await expect(item).not.toContainText("juliet");
});

test("the list holds still while a finger is on it, and is not in the black view", async ({
  browser,
}) => {
  const { phone } = await phoneAndScreen(browser, { phone: PHONE, tablet: IPAD }, { srt: SRT });
  await jumpTo(phone, 37);
  const recent = phone.locator(".recent-lines");
  await expect(recent.locator("li").last()).toContainText("juliet", { timeout: 10_000 });
  await recent.getByRole("button", { name: "hotel", exact: true }).click();
  const before = await recent.locator("li").allTextContents();
  await phone.waitForTimeout(4_500); // a new line starts meanwhile (kilo at 0:40)
  expect(await recent.locator("li").allTextContents()).toEqual(before);
  await recent.getByRole("button", { name: "Back to live" }).click();
  await phone.getByRole("button", { name: /^Black view/ }).click();
  await expect(phone.locator(".recent-lines")).toHaveCount(0);
});

test("the screen never says the phone left between the sync and the first line", async ({
  browser,
}) => {
  const { tablet } = await phoneAndScreen(
    browser,
    { phone: PHONE, tablet: IPAD },
    {
      srt: SRT,
      prepareTablet: (page) =>
        page.addInitScript(() => {
          const w = window as unknown as { __wrong: string[] };
          w.__wrong = [];
          new MutationObserver(() => {
            const text = document.body?.innerText ?? "";
            if (/has left|se ha ido/.test(text)) w.__wrong.push(text.slice(0, 80));
          }).observe(document, { subtree: true, childList: true, characterData: true });
        }),
    },
  );
  await becomeScreen(tablet);
  await expect(line(tablet)).not.toBeEmpty({ timeout: 25_000 });
  await tablet.waitForTimeout(1_500);
  expect(await tablet.evaluate(() => (window as unknown as { __wrong: string[] }).__wrong)).toEqual(
    [],
  );
});

const LONG =
  "Il faut vraiment se réveiller maintenant, Neo, parce que le lapin blanc nous attend déjà au bout du long couloir sombre.\nEt n'oublie surtout pas de prendre la pilule rouge avant minuit, sinon tout recommence encore une fois.";
const LONG_NATIVE =
  "You really have to wake up now, Neo, because the white rabbit is already waiting for us at the end of the long dark corridor.\nAnd above all do not forget to take the red pill before midnight, or everything starts over once more.";
const cue = (text: string) => `1\n00:00:10,000 --> 00:30:00,000\n${text}`;

async function expectFits(page: Page) {
  const view = page.viewportSize();
  if (!view) throw new Error("no viewport");
  for (const selector of [".current-line", ".native-line", ".previous-line"]) {
    for (const element of await page.locator(`.screen-mode ${selector}`).all()) {
      const box = await element.boundingBox();
      if (!box) continue;
      expect(box.x, selector).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, selector).toBeLessThanOrEqual(view.width);
      expect(box.y, selector).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height, selector).toBeLessThanOrEqual(view.height);
    }
  }
  const sizes = await page.locator(".fit-box").evaluate((box) => ({
    inner: (box.firstElementChild as HTMLElement).offsetHeight,
    box: box.clientHeight,
  }));
  expect(sizes.inner).toBeLessThanOrEqual(sizes.box);
}

test("the big text fits any window, with long lines in both languages", async ({ browser }) => {
  const { phone, tablet } = await phoneAndScreen(
    browser,
    { phone: PHONE, tablet: IPAD },
    { srt: cue(LONG), nativeSrt: cue(LONG_NATIVE) },
  );
  await becomeScreen(tablet);
  await tablet.getByRole("radio", { name: /^\+ My language/ }).click();
  await expect(tablet.locator(".native-line")).toContainText("long dark corridor", {
    timeout: 20_000,
  });
  const phoneSize = await line(phone).evaluate((el) => getComputedStyle(el).fontSize);
  for (const size of [
    IPAD,
    { width: 1180, height: 820 },
    { width: 360, height: 640 },
    { width: 1366, height: 700 },
  ]) {
    await tablet.setViewportSize(size);
    await tablet.waitForTimeout(300);
    await expectFits(tablet);
    // The first thing under the nav is the film, not the title or the hints.
    const top = await line(tablet).boundingBox();
    expect(top?.y ?? 9_999).toBeLessThan(size.height * 0.6);
  }
  // Large by default: much bigger than the phone's player.
  await tablet.setViewportSize(IPAD);
  await tablet.waitForTimeout(300);
  const size = await line(tablet).evaluate((el) =>
    Number.parseFloat(getComputedStyle(el).fontSize),
  );
  expect(size).toBeGreaterThan(36);
  // The learner's size is the screen's own: the phone's player does not change.
  await openSheet(tablet, "More");
  await tablet.getByText("Display").first().click();
  await tablet.getByLabel("Subtitle size").fill("0.75");
  await tablet.waitForTimeout(300);
  expect(
    await line(tablet).evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize)),
  ).toBeLessThan(size);
  expect(await line(phone).evaluate((el) => getComputedStyle(el).fontSize)).toBe(phoneSize);
  await expectFits(tablet);
});

test("a film too large to send is said on the phone and on the screen", async ({ browser }) => {
  test.setTimeout(240_000);
  // Quotes weigh 1 byte in the file and 2 in the wire form, and the native twin doubles it:
  // each file is under its 2 MiB cap, together they are over what can be sent to a screen.
  const text = '"'.repeat(165);
  const at = (i: number, ms: string) =>
    `${String(Math.floor(i / 3600)).padStart(2, "0")}:${String(Math.floor(i / 60) % 60).padStart(2, "0")}:${String(i % 60).padStart(2, "0")},${ms}`;
  const huge = Array.from(
    { length: 10_000 },
    (_, i) => `${i + 1}\n${at(i, "000")} --> ${at(i, "900")}\n${text}`,
  ).join("\n\n");
  const { phone, tablet } = await phoneAndScreen(
    browser,
    { phone: PHONE, tablet: IPAD },
    { srt: huge, nativeSrt: huge },
  );
  await becomeScreen(tablet);
  await expect(phone.getByText(/too large to send to the screen/)).toBeVisible({ timeout: 30_000 });
  await expect(tablet.getByText(/could not send the subtitles of this film/)).toBeVisible({
    timeout: 40_000,
  });
});

test("two tabs of one device: use it here, and nothing ping-pongs", async ({ browser }) => {
  const { tablet } = await phoneAndScreen(browser, { phone: PHONE, tablet: IPAD }, { srt: SRT });
  const first = tablet;
  const second = await tablet.context().newPage();
  await second.goto("/");
  await second.getByRole("button", { name: "Settings" }).click();
  await second.getByRole("button", { name: /^Linked devices/ }).click();
  await expect(second.getByText(/Another tab of Lumiglot/)).toBeVisible({ timeout: 15_000 });
  await second.getByRole("button", { name: "Use it here" }).click();
  await expect(second.getByText("Linked and working.")).toBeVisible({ timeout: 20_000 });
  // The first tab now waits and offers the same; it does not take the link back by itself.
  // (the first tab is still on its linked-devices screen from the pairing)
  await expect(first.getByRole("button", { name: "Use it here" })).toBeVisible({ timeout: 15_000 });
  await first.waitForTimeout(4_000);
  await expect(first.getByRole("button", { name: "Use it here" })).toBeVisible();
  await expect(second.getByText("Linked and working.")).toBeVisible();
});
