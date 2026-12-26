import { expect, test } from "./fixtures";
import { mockApis } from "./helpers";
import { openSheet, toWords } from "./nav";
import { FAKE_MIC, liveTracks, prepare, recordFor, seedSavedLines } from "./shadow-helpers";

// M9-T1: repeat a saved line aloud, compare the words the (fake) speech model understood.
test.use({ ...FAKE_MIC, viewport: { width: 320, height: 640 } });

async function openPractice(page: import("@playwright/test").Page) {
  await mockApis(page);
  await page.goto("/");
  await toWords(page, "Saved");
  await seedSavedLines(page, "Add words from a file", "Choose a words file");
  await page.getByRole("button", { name: "Add these words" }).click();
  await page.getByRole("button", { name: "Practise aloud: harbour" }).click();
  await expect(page.getByRole("heading", { name: "Say it aloud" })).toBeFocused();
}

test("record, compare the words understood, listen, next line; mic released", async ({ page }) => {
  await prepare(page, {
    model: true,
    heard: "I never said I would leave",
    voices: [{ lang: "en-GB", local: true }],
  });
  await openPractice(page);
  await expect(page.getByText("I never said I'd leave the harbour.")).toBeVisible();
  await expect(page.getByText("never saved or sent", { exact: false })).toBeVisible();
  expect(await liveTracks(page)).toBe(0); // nothing opens the mic by itself

  await page.getByRole("button", { name: "Listen to a synthetic voice" }).click();
  await expect(page.getByText("A synthetic system voice, not the film's audio.")).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __spoken: string[] }).__spoken)).toEqual(
    ["I never said I'd leave the harbour."],
  );

  await page.getByRole("button", { name: "Record (up to 15 s)" }).click();
  await recordFor(page, /Recording… 1 s/, "Stop recording");
  await expect.poll(() => liveTracks(page)).toBe(0);
  await expect(page.getByText("Words understood: 5 of 7")).toBeVisible();
  await expect(page.locator(".shadow-word.missed")).toHaveText([
    "the (not understood)",
    "harbour (not understood)",
  ]);
  await expect(page.getByText("not a pronunciation score", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Listen to yourself" })).toBeVisible();

  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "Next line" }).click();
  await expect(page.getByText("Wait for the storm.")).toBeVisible();
  await expect(page.getByText("Words understood", { exact: false })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Listen to yourself" })).toHaveCount(0);
  // Leaving mid-recording drops the take and frees the microphone at once.
  await page.getByRole("button", { name: "Record (up to 15 s)" }).click();
  await expect(page.locator(".listening-indicator")).toBeVisible();
  await page.getByRole("button", { name: "Back to saved words" }).click();
  await expect(page.getByRole("heading", { name: "Saved words" })).toBeVisible();
  await expect.poll(() => liveTracks(page)).toBe(0);
  expect(await page.evaluate(() => sessionStorage.getItem("fake-asr-created"))).toBe("1");
});

test("no model and only an online voice: no comparison, no download by itself", async ({
  page,
}) => {
  await prepare(page, { model: false, voices: [{ lang: "en-US", local: false }] });
  await openPractice(page);
  await expect(page.getByText("only has an online voice", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Listen to a synthetic voice" })).toHaveCount(0);
  await page.getByText("To compare what you said, download the speech model.").click();
  await openSheet(page, "Sync");
  await expect(page.getByRole("button", { name: "Download speech model" })).toBeVisible();

  await page.getByRole("button", { name: "Record (up to 15 s)" }).click();
  await recordFor(page, /Recording… 1 s/, "Stop recording");
  await expect(page.getByRole("button", { name: "Listen to yourself" })).toBeVisible();
  await expect(page.getByText("Words understood", { exact: false })).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem("fake-asr-created"))).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem("lumiglot.fake-asr-moonshine"))).toBeNull();
});
