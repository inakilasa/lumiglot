import { expect, test } from "./fixtures";
import { openPlayer } from "./helpers";
import { toWords } from "./nav";
import { seedStats } from "./progress";

test.use({ viewport: { width: 390, height: 844 } });

test("watch time is counted while the clock runs, shown in My words and erasable on its own", async ({
  page,
}) => {
  await page.clock.install();
  await openPlayer(page, { lang: "fr" }); // not the profile's default language
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.clock.runFor(70_000);
  await page.getByRole("button", { name: "Pause", exact: true }).click();

  await toWords(page, "Progress");
  const section = page.getByRole("region", { name: "Your progress" });
  await expect(section.getByRole("row", { name: /Time watched 1 min 1 min/ })).toBeVisible();
  await expect(section.getByText("Language: French")).toBeVisible();
  await expect(section.getByText("Days in a row: 0.")).toBeVisible(); // 1 min is not a full day

  await section.getByRole("button", { name: "Erase my statistics" }).click();
  await section.getByRole("button", { name: "Yes, erase them" }).click();
  await expect(section.getByText("Statistics erased.")).toBeVisible();
  await expect(section.getByText(/Nothing here yet/)).toBeVisible();
});

test("two weeks of data: streak, week, total and a text list of the days", async ({ page }) => {
  await page.goto("/");
  await toWords(page, "Progress");
  await expect(page.getByText(/Nothing here yet/).first()).toBeVisible();
  await seedStats(page, 14);
  await toWords(page, "Progress");
  const section = page.getByRole("region", { name: "Your progress" });
  await expect(section.getByText(/Days in a row: \d+\./)).toBeVisible();
  await expect(section.getByRole("columnheader", { name: "Last 7 days" })).toBeVisible();
  await section.getByText("Show the days as a list").click();
  await expect(section.getByRole("listitem")).toHaveCount(14);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  expect(overflow).toBe(false);
});
