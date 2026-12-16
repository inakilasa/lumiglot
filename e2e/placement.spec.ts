import { expect, test } from "@playwright/test";

test("level test: answer every word, get a level, apply it", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Level test" }).click();
  await page.getByRole("button", { name: "Start" }).click();
  const know = page.getByRole("button", { name: "I know it" });
  await expect(know).toBeVisible();
  for (let guard = 0; guard < 60 && (await know.isVisible()); guard++) await know.click();
  // Saying yes to everything includes the made-up words, so the level drops to the minimum.
  await expect(page.getByRole("status")).toContainText("Estimated level: A1");
  await page.getByRole("button", { name: "Use level A1" }).click();
  await expect(page.getByText("Your current level: A1")).toBeVisible();
});
