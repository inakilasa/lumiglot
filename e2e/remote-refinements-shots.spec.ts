import { expect, test } from "./fixtures";
import { becomeScreen, phoneAndScreen, sideBySide } from "./link-helpers";
import { openSheet } from "./nav";

// Screenshots for a human look, in Spanish (M7c-T5b). Only when SHOTS_DIR is set.
const dir = process.env.SHOTS_DIR;
test.skip(!dir, "set SHOTS_DIR to take the screenshots");

const LAYOUTS = [
  {
    name: "iphone13-ipad-vertical",
    phone: { width: 390, height: 844 },
    tablet: { width: 820, height: 1180 },
  },
  {
    name: "360px-ipad-horizontal",
    phone: { width: 360, height: 740 },
    tablet: { width: 1180, height: 820 },
  },
];
const time = (s: number) =>
  `00:${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")},000`;
const WORDS = ["alpha", "bravo", "charlie", "delta", "echo", "foxtrot", "golf", "hotel", "india"];
const SHORT = WORDS.map(
  (w, i) => `${i + 1}\n${time(10 + 3 * i)} --> ${time(13 + 3 * i)}\nLe ${w} dort ici.`,
).join("\n\n");
const LONG =
  "Il faut vraiment se réveiller maintenant, Neo, parce que le lapin blanc nous attend déjà au bout du long couloir sombre.\nEt n'oublie surtout pas de prendre la pilule rouge avant minuit, sinon tout recommence encore une fois.";
const LONG_NATIVE =
  "You really have to wake up now, Neo, because the white rabbit is already waiting for us at the end of the long dark corridor.\nAnd above all do not forget to take the red pill before midnight, or everything starts over once more.";
const cue = (text: string) => `1\n00:00:10,000 --> 00:30:00,000\n${text}`;

for (const layout of LAYOUTS) {
  test(`long lines on the screen, ${layout.name}`, async ({ browser }) => {
    test.setTimeout(120_000);
    const { phone, tablet } = await phoneAndScreen(browser, layout, {
      tabletLocale: "es-ES",
      srt: cue(LONG),
      nativeSrt: cue(LONG_NATIVE),
    });
    await becomeScreen(tablet, false);
    await expect(tablet.locator(".current-line")).toContainText("Il faut", { timeout: 20_000 });
    await tablet.getByRole("radio", { name: /^Original/ }).click();
    await phone.getByRole("button", { name: "Español" }).click();
    await sideBySide(browser, dir, phone, tablet, `${layout.name}-10-larga-solo-original`);
    await tablet.getByRole("radio", { name: /^\+ Mi idioma/ }).click();
    await expect(tablet.locator(".native-line")).toContainText("long dark corridor");
    await sideBySide(browser, dir, phone, tablet, `${layout.name}-11-larga-dos-idiomas`);
    await tablet.getByRole("button", { name: /^Vista negra/ }).click();
    await tablet.waitForTimeout(500);
    await phone.getByRole("button", { name: /^Vista negra/ }).click();
    await sideBySide(browser, dir, phone, tablet, `${layout.name}-12-vista-negra-ambos`);
  });

  test(`the phone as remote, ${layout.name}`, async ({ browser }) => {
    test.setTimeout(120_000);
    const { phone, tablet } = await phoneAndScreen(browser, layout, {
      tabletLocale: "es-ES",
      srt: SHORT,
    });
    await becomeScreen(tablet, false);
    await openSheet(phone, "Sync");
    await phone.getByLabel("min", { exact: true }).fill("0");
    await openSheet(phone, "Sync");
    await phone.getByLabel("s", { exact: true }).fill("32");
    await openSheet(phone, "Sync");
    await phone.getByRole("button", { name: "Go" }).click();
    await expect(phone.locator(".recent-lines li")).toHaveCount(5);
    await expect(tablet.locator(".current-line")).toContainText("hotel", { timeout: 25_000 });
    await phone.getByRole("button", { name: "Español" }).click();
    await sideBySide(browser, dir, phone, tablet, `${layout.name}-13-ultimas-lineas`);
    await phone
      .locator(".recent-lines")
      .getByRole("button", { name: "delta", exact: true })
      .click();
    await sideBySide(browser, dir, phone, tablet, `${layout.name}-14-palabra-de-linea-anterior`);
  });
}
