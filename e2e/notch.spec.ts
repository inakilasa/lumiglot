// A phone on its side: the notch and the round corners cover the edges (safe areas of an iPhone 13,
// emulated by Chromium). Nothing to read or press may sit there.
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { openPlayer } from "./helpers";
import { closeSheet, enterBlack, go, openSheet, type SheetLabel, settled } from "./nav";

const WIDTH = 844;
const NOTCH = 47;
const SRT =
  "1\n00:00:00,000 --> 00:59:00,000\nThey will vanquish the meticulous neighbours before anybody understands what happened tonight.\n";

const shot = async (page: Page, name: string) => {
  const dir = process.env.SHOTS_DIR;
  if (dir) await page.screenshot({ path: `${dir}/notch-${name}.png` });
};

/** Every visible text or control on screen keeps clear of both covered sides. */
async function expectClear(page: Page) {
  await settled(page);
  const covered = await page.evaluate(
    ([left, right]) =>
      [...document.querySelectorAll("button, input, select, h2, h3, p, li, label, time")]
        .filter((el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
        .filter((el) => !el.closest(".controls-hidden")) // for screen readers alone
        .map((el) => ({ box: el.getBoundingClientRect(), text: el.textContent?.slice(0, 40) }))
        .filter(({ box }) => box.width > 1 && box.height > 1)
        .filter(({ box }) => box.left < left || box.right > right)
        .map(({ box, text }) => `${Math.round(box.left)}–${Math.round(box.right)} ${text}`),
    [NOTCH - 8, WIDTH - NOTCH + 8] as const, // round buttons may show 8 px of empty rim
  );
  expect(covered).toEqual([]);
}

test("on its side, the notch covers no words and no controls", async ({ page }) => {
  await page.setViewportSize({ width: WIDTH, height: 390 });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setSafeAreaInsetsOverride", {
    insets: { top: 0, left: NOTCH, right: NOTCH, bottom: 21 },
  });
  await openPlayer(page, { srt: SRT });
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "I hear this line now" }).click();
  await closeSheet(page);
  await expectClear(page);
  const line = await page.locator(".current-line").boundingBox();
  expect(line?.x).toBeGreaterThanOrEqual(NOTCH);
  expect((line?.x ?? 0) + (line?.width ?? WIDTH)).toBeLessThanOrEqual(WIDTH - NOTCH);
  await shot(page, "1-player");

  for (const name of ["Sync", "Subtitles", "More"] satisfies SheetLabel[]) {
    await openSheet(page, name);
    await expectClear(page);
    await shot(page, `2-${name}`);
  }
  await openSheet(page, "Subtitles");
  await page.getByRole("radio", { name: /^\+ Hard words/ }).click();
  await enterBlack(page);
  await expect(page.locator("html[data-focus=hidden]")).toBeAttached();
  await expect(page.locator(".glossary")).toContainText("meticuloso");
  await expectClear(page);
  await shot(page, "3-black");

  await page.locator(".player").click({ position: { x: 2, y: 2 } });
  await expect(page.locator("html[data-focus=hidden]")).toHaveCount(0);
  await expectClear(page);
  await page.getByRole("button", { name: "Leave black view" }).click();
  await go(page, "Settings"); // the open film's bar and the tabs share one row
  await expectClear(page);
  await shot(page, "4-settings");
});
