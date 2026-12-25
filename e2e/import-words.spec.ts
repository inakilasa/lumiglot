import { expect, test } from "@playwright/test";
import { mockApis } from "./helpers";

test.use({ viewport: { width: 320, height: 640 } });

const word = (text: string) => ({
  id: `en:${text}`,
  lang: "en",
  kind: "word",
  text,
  sentence: `Say ${text}.`,
  createdAt: text === "alpha" ? 5 : 6,
});
const wordsFile = (...texts: string[]) => ({
  name: "words.json",
  mimeType: "application/json",
  buffer: Buffer.from(
    JSON.stringify({
      format: "lumiglot-backup",
      version: 1,
      exportedAt: 1,
      tables: { saved: [...texts.map(word), { id: "broken" }] },
    }),
  ),
});

test("add words from a file: summary, confirm, then the same file changes nothing", async ({
  page,
}) => {
  await mockApis(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Saved", exact: true }).click();
  const file = page.getByLabel("Choose a words file");
  // Collapsed at first, so the saved words come first on a phone; the browser's own control is not drawn.
  await expect(page.locator(".file-button")).toBeHidden();
  await expect(page.locator(".import-words")).not.toHaveAttribute("open", "");
  await page.getByText("Add words from a file").click();
  await expect(page.locator(".file-button")).toBeVisible();
  await expect(file).toBeEnabled();

  await file.setInputFiles(wordsFile("alpha", "beta"));
  await expect(page.getByText("New words to add: 2")).toBeVisible();
  await expect(page.getByText("Not readable, left out: 1")).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText("alpha")).toHaveCount(0);

  await file.setInputFiles(wordsFile("alpha", "beta"));
  await page.getByRole("button", { name: "Add these words" }).click();
  await expect(page.getByText("Done. Added 2 new words.")).toBeVisible();
  await expect(page.locator(".saved-text")).toHaveText(["beta", "alpha"]);
  const scroll = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(scroll).toBeLessThanOrEqual(0);

  await file.setInputFiles(wordsFile("alpha", "beta"));
  await expect(page.getByText("There is nothing new to add.")).toBeVisible();
  await expect(page.getByText("Already saved, left as they are: 2")).toBeVisible();
});
