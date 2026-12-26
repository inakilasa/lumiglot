import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CLIP_RATE, CLIPS, renderClip, syntheticFilm } from "../packages/sync/src/testing/clips";
import { encodeWav } from "../packages/sync/src/testing/wav";
import { expect, test } from "./fixtures";
import { becomeScreen, phoneAndScreen, sideBySide } from "./link-helpers";
import { openSheet } from "./nav";

// M7b-T5: "Identify again". The fake microphone plays our own synthetic film (no third-party
// audio) whose subtitles are uploaded, so listening really locks before the button is used.
const film = syntheticFilm();
const START_MS = 387_754;
const wavDir = mkdtempSync(join(tmpdir(), "lumiglot-screen-shots-"));
const wavPath = join(wavDir, "film.wav");
const clip = {
  ...(CLIPS[0] as (typeof CLIPS)[number]),
  mediaStartMs: START_MS,
  durationMs: 180_000,
};
writeFileSync(wavPath, encodeWav(renderClip(film, clip), CLIP_RATE));

const srtTime = (ms: number) => {
  const pad = (n: number, w = 2) => String(n).padStart(w, "0");
  const s = Math.floor(ms / 1000);
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)},${pad(ms % 1000, 3)}`;
};
const srt = film.cues
  .map((c, i) => `${i + 1}\n${srtTime(c.startMs)} --> ${srtTime(c.endMs)}\n${c.text}\n`)
  .join("\n");

test.afterAll(() => rmSync(wavDir, { recursive: true, force: true }));

test.use({
  launchOptions: {
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      `--use-file-for-fake-audio-capture=${wavPath}`,
    ],
  },
});

// Screenshots for a human look, in Spanish, both devices side by side. Only when SHOTS_DIR is set.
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

for (const layout of LAYOUTS) {
  test(`states side by side, ${layout.name}`, async ({ browser }) => {
    test.setTimeout(120_000);
    let cut = false;
    const sockets: Array<{ close(): void }> = [];
    const { phone, tablet } = await phoneAndScreen(browser, layout, {
      tabletLocale: "es-ES",
      sync: false,
      prepareTablet: (page) =>
        page.routeWebSocket(/\/link\/v1\/rooms\//, (ws) => {
          if (cut) return ws.close();
          ws.connectToServer();
          sockets.push(ws);
        }),
    });
    await becomeScreen(tablet, false);
    await expect(
      tablet.getByRole("status").filter({ hasText: "Esperando a un dispositivo" }),
    ).toBeVisible();
    await phone.getByRole("button", { name: "Español" }).click();
    await sideBySide(browser, dir, phone, tablet, `${layout.name}-1-esperando`);

    await phone.getByRole("button", { name: /Oigo esta frase ahora/ }).click();
    await expect(tablet.locator(".current-line")).toContainText("Il faut", { timeout: 20_000 });
    await tablet.getByRole("radio", { name: /^Original/ }).click();
    await sideBySide(browser, dir, phone, tablet, `${layout.name}-2-solo-original`);

    await tablet.getByRole("radio", { name: /^\+ Mi idioma/ }).click();
    await expect(tablet.locator(".native-line")).toContainText("You must wake up");
    await sideBySide(browser, dir, phone, tablet, `${layout.name}-3-dos-idiomas`);

    await phone.locator(".current-line").getByRole("button", { name: "Neo", exact: true }).click();
    await expect(phone.getByRole("region", { name: "Palabra seleccionada" })).toBeVisible();
    await sideBySide(browser, dir, phone, tablet, `${layout.name}-4-mando-palabra`);
    await phone.getByRole("button", { name: /Volver a los subtítulos en directo/ }).click();

    await tablet.getByRole("button", { name: /^Vista negra/ }).click();
    await tablet.waitForTimeout(500);
    await sideBySide(browser, dir, phone, tablet, `${layout.name}-5-vista-negra`);
    await tablet.locator(".player").click({ position: { x: 2, y: 2 } });
    await tablet.getByRole("button", { name: /Salir de la vista negra/ }).click();

    cut = true;
    for (const ws of sockets.splice(0)) ws.close();
    await expect(tablet.getByRole("status").filter({ hasText: "Sin conexión" })).toBeVisible({
      timeout: 20_000,
    });
    await sideBySide(browser, dir, phone, tablet, `${layout.name}-6-sin-conexion`);
  });
}

test("hard words on the screen (English film)", async ({ browser }) => {
  test.setTimeout(120_000);
  const { phone, tablet } = await phoneAndScreen(
    browser,
    LAYOUTS[0] ?? {
      name: "",
      phone: { width: 390, height: 844 },
      tablet: { width: 820, height: 1180 },
    },
    {
      tabletLocale: "es-ES",
      lang: "en",
      srt: "1\n00:00:10,000 --> 00:10:00,000\nThe meticulous Neo will vanquish them.",
    },
  );
  await becomeScreen(tablet, false);
  await tablet.getByRole("radio", { name: /^\+ Palabras difíciles/ }).click();
  await expect(tablet.locator(".current-line")).toContainText("meticulous", { timeout: 20_000 });
  await tablet.waitForTimeout(2_000);
  await phone.getByRole("button", { name: "Español" }).click();
  await sideBySide(browser, dir, phone, tablet, "iphone13-ipad-vertical-7-palabras-dificiles");
});

test("held while the phone identifies again", async ({ browser }) => {
  test.setTimeout(240_000);
  const layout = LAYOUTS[0] as (typeof LAYOUTS)[number];
  const { phone, tablet } = await phoneAndScreen(browser, layout, {
    tabletLocale: "es-ES",
    srt,
    lang: "en",
    sync: false,
    microphone: true,
  });
  await becomeScreen(tablet, false);
  await openSheet(phone, "Sync");
  await phone.getByRole("button", { name: "Let the phone listen" }).click();
  await openSheet(phone, "Sync");
  await phone.getByRole("button", { name: "Understood, start" }).click();
  await expect(
    phone.getByRole("status").filter({ hasText: "subtitles follow the film" }),
  ).toBeVisible({
    timeout: 75_000,
  });
  await expect(tablet.locator(".current-line")).not.toBeEmpty({ timeout: 20_000 });
  await openSheet(phone, "Sync");
  await phone.getByRole("button", { name: "Identify again" }).click();
  await expect(tablet.getByRole("status").filter({ hasText: "buscando otra vez" })).toBeVisible({
    timeout: 15_000,
  });
  await phone.getByRole("button", { name: "Español" }).click();
  await phone.locator(".link-remote").first().scrollIntoViewIfNeeded();
  await sideBySide(browser, dir, phone, tablet, "iphone13-ipad-vertical-8-retenido");
});
