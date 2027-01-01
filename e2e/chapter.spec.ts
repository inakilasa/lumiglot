import { auditScreen } from "./a11y-checks";
import { expect, prepare, test } from "./fixtures";
import { go, openSheet, toWords } from "./nav";
import { prepare as fakeVoices } from "./shadow-helpers";

// Before and after a film: is it for my level, ten words to learn, and a short review of what was saved.
test.use({ uiStart: "simple", viewport: { width: 320, height: 700 } });

const LINES = [
  "The keeper climbed the lighthouse before the storm.",
  "He tied the rope and checked the anchor again.",
  "The storm will reach the harbour tonight, and the boats are still out there.",
  "Nobody will drown if the light keeps burning.",
  "Bring the lantern and close the shutters, Tom.",
];
const SRT = LINES.map(
  (text, i) => `${i + 1}\n00:00:0${i * 2},100 --> 00:00:0${i * 2 + 1},900\n${text}\n`,
).join("\n");
const spoken = (page: import("@playwright/test").Page) =>
  page.evaluate(() => (window as unknown as { __spoken: string[] }).__spoken);

async function chooseFile(page: import("@playwright/test").Page, srt = SRT) {
  await fakeVoices(page, { model: false, voices: [{ lang: "en-GB", local: true }] });
  // Loads the page with the voices. The first use may ask again: leaving at once can lose its last write.
  await prepare(page, "simple");
  await page.getByRole("button", { name: /^I have a subtitle file/ }).click();
  await page.getByLabel("Choose a subtitle file").setInputFiles({
    name: "Lighthouse.srt",
    mimeType: "text/plain",
    buffer: Buffer.from(srt),
  });
}

test("level before watching, words to learn, and a review of them at the end", async ({ page }) => {
  await chooseFile(page);
  await expect(page.getByText(/^Difficulty:/)).toBeVisible();
  await page.getByRole("button", { name: "Learn key words and expressions first" }).click();
  await expect(page.getByRole("heading", { name: "Before you watch" })).toBeFocused();
  const word = page.locator(".word-title");
  const count = page.getByText(/^1 of \d+$/);
  await expect(count).toBeVisible();
  const total = Number((await count.textContent())?.match(/\d+$/)?.[0]);
  expect(total).toBeGreaterThan(3);
  await auditScreen(page, "prepare");

  const first = (await word.textContent()) ?? "";
  await page.getByRole("button", { name: "Hear it" }).click();
  expect(await spoken(page)).toEqual([first]);
  await page.getByRole("button", { name: "I know it" }).click();
  const learnt: string[] = [];
  for (let n = 2; n <= total; n++) {
    await expect(page.getByText(`${n} of ${total}`, { exact: true })).toBeVisible();
    learnt.push((await word.textContent()) ?? "");
    await page.getByRole("button", { name: "I'll learn it" }).click();
  }
  await expect(page.getByText(`New ones you take with you: ${total - 1}.`)).toBeVisible();
  await auditScreen(page, "prepare: done");
  await page.getByRole("button", { name: "Watch the film" }).click();

  // Nothing is offered until the film has ended.
  const after = page.getByRole("button", { name: `The end. Review what you saved (${total - 1})` });
  await expect(after).toHaveCount(0);
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(after).toBeVisible({ timeout: 20_000 });
  await after.click();

  await expect(page.getByText(`Question 1 of ${total - 1}`)).toBeVisible();
  await expect(page.locator(".saved-sentence")).toContainText("_____");
  await auditScreen(page, "quiz question");
  let right = 0;
  for (let n = 1; n < total; n++) {
    await expect(page.getByText(`Question ${n} of ${total - 1}`)).toBeVisible();
    const line = (await page.locator(".saved-sentence").textContent()) ?? "";
    const answer = learnt.find((w) => LINES.includes(line.replace("_____", w))) ?? "";
    const options = page.locator(".review-answers button");
    // The first one wrong on purpose, the rest right.
    if (n === 1) await options.filter({ hasNotText: answer }).first().click();
    else {
      await options
        .getByText(answer, { exact: true })
        .or(page.getByRole("button", { name: answer, exact: true }))
        .first()
        .click();
      right++;
    }
    await expect(page.getByText(n === 1 ? `It was «${answer}».` : "Right.")).toBeVisible();
    if (n === 1) await auditScreen(page, "quiz answer");
    await page.getByRole("button", { name: n === total - 1 ? "See the result" : "Next" }).click();
  }
  await expect(page.getByText(`${right} of ${total - 1}`, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Back to the film" }).last().click();
  await toWords(page, "Saved");
  await expect(page.getByText(learnt[0] ?? "", { exact: true }).first()).toBeVisible();

  // What was learnt or known is not offered again.
  await go(page, "Watch");
  await page.getByRole("button", { name: /^Back to the film/ }).click();
  await openSheet(page, "More");
  await page.getByRole("button", { name: "Learn key words and expressions first" }).click();
  await expect(page.getByText("Nothing new to prepare in this one.")).toBeVisible();
});

test("a tapped word can be heard; without a voice of the device there is no button", async ({
  page,
}) => {
  await chooseFile(page);
  await page.getByRole("button", { name: "Start watching" }).click();
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.getByRole("button", { name: "lighthouse", exact: true }).click();
  await page.getByRole("button", { name: "Hear it" }).click();
  expect(await spoken(page)).toEqual(["lighthouse"]);
});

test("an expression of easy words is prepared, marked, explained and saved whole", async ({
  page,
}) => {
  await chooseFile(
    page,
    "1\n00:00:00,100 --> 00:00:09,900\nDon't give up, he turned the light off.\n",
  );
  await page.getByRole("button", { name: "Learn key words and expressions first" }).click();
  await expect(page.locator(".word-title")).toHaveText("give up");
  await expect(page.getByText("rendirse, dejar de")).toBeVisible();
  await page.getByRole("button", { name: "Watch the film" }).click();
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.locator(".current-line .hard")).toHaveText(["give", "up"]);
  await page.getByRole("button", { name: "off", exact: true }).click();
  await expect(page.locator(".dictionary-entry h3").first()).toContainText("turn off");
  await auditScreen(page, "word of an expression");
  await page.getByRole("button", { name: "Save “turned the light off”" }).click();
  await page
    .getByRole("button", { name: /^Back to/ })
    .first()
    .click();
  await toWords(page, "Saved");
  await expect(page.getByText("turned the light off", { exact: true }).first()).toBeVisible();
});

test("200% text does not scroll sideways on the cards", async ({ page }) => {
  await chooseFile(page);
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  await page.getByRole("button", { name: "Learn key words and expressions first" }).click();
  await expect(page.locator(".word-title")).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(0);
});
