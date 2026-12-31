import { mkdirSync, writeFileSync } from "node:fs";
import es from "../apps/pwa/src/i18n/es.json" with { type: "json" };
import { expect, test } from "./fixtures";
import { mockApis } from "./helpers";

// Spanish screenshots and one example file of each kind, only when SHOTS_DIR is set (M8b-T1).
const dir = process.env.SHOTS_DIR;
test.skip(!dir, "set SHOTS_DIR to take the screenshots");
test.use({ locale: "es-ES" });

// Invented subtitles, no real film text.
const EN = [
  "1\n00:00:01,000 --> 00:00:04,000\nThe meticulous lighthouse keeper will vanquish them.",
  "2\n00:00:05,000 --> 00:00:07,000\n♪ La la la ♪",
  "3\n00:00:08,000 --> 00:00:10,000\n- (door slams)\n- JOHN: We should leave now.",
  "4\n00:00:10,500 --> 00:00:14,000\nHe was reluctant to abandon the ancient, crumbling harbour before the storm arrived.",
].join("\n\n");
const ES = [
  "1\n00:00:01,000 --> 00:00:04,000\nEl meticuloso farero los vencerá.",
  "3\n00:00:08,000 --> 00:00:10,000\nDeberíamos irnos ya.",
  "4\n00:00:10,500 --> 00:00:14,000\nSe resistía a abandonar el viejo puerto en ruinas antes de que llegara la tormenta.",
].join("\n\n");

const KINDS = ["dual", "originalPlusWords", "wordsOnly"] as const;

for (const size of [
  { name: "movil", width: 390, height: 844 },
  { name: "320", width: 320, height: 640 },
]) {
  test(`spanish shots ${size.name}`, async ({ page }) => {
    mkdirSync(dir ?? ".", { recursive: true });
    await page.setViewportSize({ width: size.width, height: size.height });
    await mockApis(page);
    await page.goto("/");
    await page.getByRole("button", { name: es["nav.settings"] }).click();
    await page.getByLabel(es["settings.tmdb.label"]).fill("tmdb-e2e");
    await page.getByRole("button", { name: "Guardar", exact: true }).first().click();
    await page.getByRole("button", { name: es["nav.watch"], exact: true }).click();
    await page.getByLabel(es["watch.search.label"]).fill("matrix");
    await page.getByRole("button", { name: es["watch.search.submit"] }).click();
    await page
      .getByRole("main")
      .getByRole("button", { name: /The Matrix \(1999\)/ })
      .click();
    await page.getByRole("button", { name: es["title.choose"] }).click();
    await page.getByLabel(es["watch.track.upload"]).setInputFiles({
      name: "faro.en.srt",
      mimeType: "text/plain",
      buffer: Buffer.from(EN),
    });
    await page.getByLabel(es["watch.native.upload"]).setInputFiles({
      name: "faro.es.srt",
      mimeType: "text/plain",
      buffer: Buffer.from(ES),
    });
    await expect(page.getByText(es["watch.native.ready"])).toBeVisible();
    await page.getByText(es["tv.title"]).click();
    await page.screenshot({ path: `${dir}/${size.name}-1-panel.png`, fullPage: true });
    for (const [index, kind] of KINDS.entries()) {
      await page.getByRole("radio", { name: es[`tv.kind.${kind}`] }).check();
      await page.getByRole("button", { name: es["tv.prepare"] }).click();
      const preview = page.getByRole("region", { name: es["tv.preview"] });
      await expect(preview).toBeVisible();
      await page.screenshot({
        path: `${dir}/${size.name}-${index + 2}-${kind}.png`,
        fullPage: true,
      });
      if (size.name === "movil") {
        const download = page.waitForEvent("download");
        await page.getByRole("button", { name: es["tv.save"] }).click();
        const saved = await download;
        const path = `${dir}/ejemplo-${kind}.en.srt`;
        await saved.saveAs(path);
        writeFileSync(`${dir}/ejemplo-${kind}.nombre.txt`, saved.suggestedFilename());
      }
    }
  });
}
