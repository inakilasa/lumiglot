import type { Page } from "@playwright/test";

// Where the pre-redesign destinations live now (docs/rediseno/inventario.md):
// Home → Watch; Player → the open film; Saved and Review → My words;
// Level test → Settings → Languages and level.

export type Destination = "Watch" | "My words" | "Settings";

/** One of the three destinations. The film fills the screen, so it is left first, as a person would. */
export async function go(page: Page, to: Destination) {
  await closeSheet(page);
  const back = page.getByRole("button", { name: "Back to Watch", exact: true });
  const tab = page.getByRole("button", { name: to, exact: true });
  await back.or(tab).first().waitFor(); // the player's code may still be loading
  if (await back.isVisible()) await back.click();
  await tab.click();
}

/** Back to the open film from any destination: its bar, or its cover on Watch. */
export async function toFilm(page: Page) {
  await page.getByRole("button", { name: /^Back to the film/ }).click();
}

/** My words → one of its parts ("Saved", "Review", "Progress"). */
export async function toWords(page: Page, part: "Saved" | "Review" | "Progress" = "Saved") {
  await go(page, "My words");
  await page.getByRole("button", { name: part, exact: true }).click();
}

/** Settings → "Take the level test". */
export async function toLevelTest(page: Page) {
  await go(page, "Settings");
  await page.getByRole("button", { name: "Take the level test" }).click();
}

export type SheetLabel = "Sync" | "Subtitles" | "More" | "Link a device";

/**
 * Opens one of the player's three panels: «Sync» (listening, by hand, timing), «Subtitles» (mode,
 * size, black view, level, display) and «More» (source, last lines, TV file). Does nothing if it
 * is open; closes another open panel first, as a person would.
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

/** Enters the black view, from the «Subtitles» panel. */
export async function enterBlack(page: Page) {
  await openSheet(page, "Subtitles");
  await page.getByRole("button", { name: "Black view", exact: true }).click();
}

/** Panels and the page's colour have stopped moving (what never ends, such as the dot, is left out). */
export async function settled(page: Page) {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().endTime !== Number.POSITIVE_INFINITY)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
}
