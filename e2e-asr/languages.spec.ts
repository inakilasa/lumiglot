import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { expect, test } from "../e2e/fixtures";
import { openPlayer } from "../e2e/helpers";
import { openSheet } from "../e2e/nav";

// ADR-0022: the French, Italian and Spanish models for real. Production build, real model and runtime, a
// fake microphone playing speech in that language: download it, listen, find the place.
// ASR_LANG=fr|it|es. ASR_LANG_DIR holds `<lang>/film-clean.wav` and `<lang>/film.srt` (e2e-asr/README.md).
const dir = process.env.ASR_LANG_DIR ?? "";
const IPHONE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";

async function report(page: Page): Promise<string> {
  await page.locator(".sync-diagnostics").getByRole("button", { name: "Copy report" }).click();
  return page.evaluate(() => navigator.clipboard.readText());
}

const NAMES = { fr: "French Citrinet", it: "Italian Citrinet", es: "Spanish Citrinet" } as const;
const asked = process.env.ASR_LANG;
const lang = asked === "it" || asked === "es" ? asked : "fr";
const name = NAMES[lang];
const wav = join(dir, lang, "film-clean.wav");
const srt = join(dir, lang, "film.srt");

test.skip(dir === "" || !existsSync(wav), "set ASR_LANG_DIR");
test.use({
  userAgent: IPHONE_UA, // the choice the app makes on an iPhone (the engine is Chromium's)
  permissions: ["microphone", "clipboard-read", "clipboard-write"],
  launchOptions: {
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      `--use-file-for-fake-audio-capture=${wav}`,
    ],
  },
});

test("is offered, downloads, hears the film and finds the place", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("lumiglot.mic", '{"noticeAccepted":true,"batterySaver":false}'),
  );
  await openPlayer(page, { lang, srt: readFileSync(srt, "utf8") });
  await openSheet(page, "Sync");
  await expect(page.locator(".asr-offer")).toContainText(name);
  await page.getByRole("button", { name: /Download speech model/ }).click();
  await expect(page.getByText("Speech model ready on this device")).toBeVisible({
    timeout: 120_000,
  });
  await page.getByRole("button", { name: "Let the phone listen" }).click();
  // Found: the panel closes by itself and the subtitles follow the film.
  await expect(page.getByText("subtitles follow the film").first()).toBeVisible({
    timeout: 60_000,
  });
  await openSheet(page, "Sync");
  await page.getByText("Sync diagnostics").click();
  const text = await report(page);
  expect(text).toMatch(/lock via asr/i);
  const facts = text.split("\n").filter((l) => /asr|lock via|win /.test(l));
  console.log(`${lang}\n${facts.slice(0, 40).join("\n")}`);
});
