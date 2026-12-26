import type { Page } from "@playwright/test";

// Where the pre-redesign destinations live now (docs/rediseno/inventario.md):
// Home → Watch; Player → the bar of the open film; Saved and Review → My words;
// Level test → Settings → Languages and level.

/** Back to the open film from any destination, through the film bar. */
export async function toFilm(page: Page) {
  await page.getByRole("button", { name: /^Back to the film/ }).click();
}

/** My words → one of its parts ("Saved", "Review", "Progress"). */
export async function toWords(page: Page, part: "Saved" | "Review" | "Progress" = "Saved") {
  await page.getByRole("button", { name: "My words", exact: true }).click();
  await page.getByRole("button", { name: part, exact: true }).click();
}

/** Settings → "Take the level test". */
export async function toLevelTest(page: Page) {
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Take the level test" }).click();
}

export type SheetLabel = "Sync" | "Timing" | "Text size" | "More";

/**
 * Opens one of the player's panels (redesign: the sync tools, fine timing, text size and the
 * secondary options live in panels under «Sync» and the quick row). Does nothing if it is open;
 * closes another open panel first, as a person would.
 */
export async function openSheet(page: Page, label: SheetLabel) {
  const opener = page.getByRole("button", { name: label, exact: true });
  if ((await opener.getAttribute("aria-expanded")) === "true") return;
  // Another panel may cover the controls (it rises over them on a tall screen): close it first.
  await closeSheet(page);
  await opener.click();
}

/** Closes the open panel, if any (it may cover the controls under it). */
export async function closeSheet(page: Page) {
  const open = page.locator(".sheet:not([hidden]) .sheet-close");
  if ((await open.count()) > 0) await open.first().click();
}
