import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { openPlayer } from "./helpers";
import { openSheet } from "./nav";

// M7b-T10: the app estimates what fits and picks the speech model (fake model, real chooser,
// real device history and crash guard).
test.use({
  permissions: ["microphone"],
  launchOptions: {
    args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
  },
});

const MOONSHINE = "moonshine-tiny-fp32enc-q8dec";
const IPHONE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";

/** Seeds this device once (a reload keeps what the app wrote since). */
async function seed(page: Page, values: Record<string, string>) {
  await page.addInitScript((seeded) => {
    localStorage.setItem("lumiglot.mic", '{"noticeAccepted":true,"batterySaver":false}');
    if (sessionStorage.getItem("seeded")) return;
    for (const [key, value] of Object.entries(seeded)) localStorage.setItem(key, value);
    sessionStorage.setItem("seeded", "1");
  }, values);
}

const crashMark = (model: string, stage: string) => JSON.stringify({ m: model, s: stage });

test("Moonshine killed the page: the installed Whisper is used instead, and says why", async ({
  page,
}) => {
  await seed(page, {
    "lumiglot.fake-asr": "1",
    "lumiglot.fake-asr-moonshine": "1",
    "lumiglot.asr-active": crashMark(MOONSHINE, "first-window"),
  });
  await openPlayer(page);
  await openSheet(page, "Sync"); // the listening tools live in «Sync»
  const note = page.getByRole("alert").filter({ hasText: "no longer picks it by itself" });
  await expect(note).toContainText("Moonshine tiny");
  await expect(page.locator(".asr-model")).toContainText("In use: Whisper tiny");
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "Let the phone listen" }).click();
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem("fake-asr-model")))
    .toBe("whisper-tiny-fp32enc-q8dec");
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "Stop listening" }).click();

  // Choosing the crashed model by hand warns first, then it is "try again" (its crash forgotten).
  const panel = page.locator(".asr-model");
  await panel.getByText("Choose another model").click();
  await panel.getByRole("button", { name: /Use Moonshine tiny/ }).click();
  await expect(panel).toContainText("Warning: the page seems to have closed with it last time.");
  await panel.getByRole("button", { name: "Choose it anyway" }).click();
  await expect(panel).toContainText("In use: Moonshine tiny");
  await expect(note).toHaveCount(0);
});

test("desktop: choose another model by hand, or none, then let the app choose again", async ({
  page,
}) => {
  await seed(page, {});
  await openPlayer(page);
  await openSheet(page, "Sync"); // the listening tools live in «Sync»
  const panel = page.locator(".asr-model");
  await panel.getByText("Choose another model").click();
  await panel.getByRole("button", { name: /Use Whisper tiny \(80 MB\)/ }).click();
  const offer = page.locator(".asr-offer");
  await expect(offer).toContainText("Your choice for films in this language:");
  await expect(offer).toContainText("Whisper tiny");

  await panel.getByText("Choose another model").click();
  await panel.getByRole("button", { name: "Use no speech model (sound pattern only)" }).click();
  await expect(panel).toContainText("You chose the sound pattern only.");
  await expect(offer).toHaveCount(0);

  await panel.getByText("Choose another model").click();
  await panel.getByRole("button", { name: "Let the app choose again" }).click();
  await expect(offer).toContainText("Recommended for this film on this device:");
  await expect(offer).toContainText("Moonshine tiny");
});

test.describe("on an iPhone", () => {
  test.use({ userAgent: IPHONE_UA });

  test("English film: Moonshine offered with an honest estimate, Whisper not chosen", async ({
    page,
  }) => {
    await seed(page, {});
    await openPlayer(page);
    await openSheet(page, "Sync"); // the listening tools live in «Sync»
    const offer = page.locator(".asr-offer");
    await expect(offer).toContainText("Moonshine tiny");
    await expect(offer).toContainText("Memory: may be tight.");
    await expect(offer).toContainText("does not say how much memory a page may use");
    await expect(offer).not.toContainText("Whisper");
    // Still choosable by hand, with what the estimate says about it.
    const manual = page.locator(".asr-manual");
    await manual.getByText("Choose another model").click();
    await expect(manual).toContainText("Memory: probably too much for this device.");
  });

  for (const [lang, name, size] of [
    ["fr", "French Citrinet", "57 MB"],
    ["it", "Italian Citrinet", "56 MB"],
    ["es", "Spanish Citrinet", "56 MB"],
  ] as const) {
    test(`${lang} film: its own light model offered, downloaded and used`, async ({ page }) => {
      await seed(page, {});
      await openPlayer(page, { lang });
      await openSheet(page, "Sync");
      const offer = page.locator(".asr-offer");
      await expect(offer).toContainText(name);
      await expect(offer).toContainText("Memory: should fit.");
      await expect(offer).toContainText("the lightest and most accurate model for films in this");
      await page.getByRole("button", { name: `Download speech model (${size})` }).click();
      await expect(page.locator(".asr-model")).toContainText(`In use: ${name}`);
      await page.getByRole("button", { name: "Let the phone listen" }).click();
      await expect
        .poll(() => page.evaluate(() => sessionStorage.getItem("fake-asr-model")))
        .toBe(`citrinet-${lang}-int8w`);
    });
  }

  test("Portuguese film: no model, said plainly; choosing Whisper by hand warns first", async ({
    page,
  }) => {
    await seed(page, {});
    await openPlayer(page, { lang: "pt" });
    await openSheet(page, "Sync"); // the listening tools live in «Sync»
    const panel = page.locator(".asr-model");
    await expect(panel).toContainText(
      "None of the models for this language runs safely on this device yet.",
    );
    await expect(panel).toContainText("on iPhone and iPad it closed the page before.");
    await expect(page.getByRole("button", { name: /Download speech model/ })).toHaveCount(0);

    await panel.getByText("Choose another model").click();
    await panel.getByRole("button", { name: /Use Whisper tiny/ }).click();
    await expect(panel).toContainText("Warning: on iPhone and iPad it closed the page before.");
    await panel.getByRole("button", { name: "Cancel" }).click();
    await expect(page.locator(".asr-offer")).toHaveCount(0);
    await panel.getByText("Choose another model").click();
    await panel.getByRole("button", { name: /Use Whisper tiny/ }).click();
    await panel.getByRole("button", { name: "Choose it anyway" }).click();
    await expect(page.locator(".asr-offer")).toContainText(
      "Your choice for films in this language:",
    );
  });

  test("Moonshine killed the page and Whisper is not safe here: sound pattern only", async ({
    page,
  }) => {
    await seed(page, {
      "lumiglot.fake-asr-moonshine": "1",
      "lumiglot.asr-active": crashMark(MOONSHINE, "session"),
    });
    await openPlayer(page);
    await openSheet(page, "Sync"); // the listening tools live in «Sync»
    await expect(page.getByRole("alert").filter({ hasText: "no longer picks it" })).toBeVisible();
    await expect(page.locator(".asr-model")).toContainText("No speech model for now.");
    await openSheet(page, "Sync");
    await page.getByRole("button", { name: "Let the phone listen" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Listening" })).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem("fake-asr-created"))).toBeNull();
  });
});
