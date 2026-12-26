import { mkdirSync } from "node:fs";
import type { Browser } from "@playwright/test";
import { newSteer, pickMatrix, srt, toWatch } from "./auto-subtitles";
import { test } from "./fixtures";

// Screenshots for a human look, in Spanish (M7d-T1). Only when SHOTS_DIR is set.
const dir = process.env.SHOTS_DIR;
test.skip(!dir, "set SHOTS_DIR to take the screenshots");

const SIZES = { movil: { width: 390, height: 844 }, escritorio: { width: 1280, height: 800 } };

async function page(browser: Browser, size: { width: number; height: number }) {
  const context = await browser.newContext({ viewport: size, deviceScaleFactor: 2 });
  return context.newPage();
}

for (const [name, size] of Object.entries(SIZES)) {
  test(`shots ${name}`, async ({ browser }) => {
    mkdirSync(dir ?? ".", { recursive: true });
    const p = await page(browser, size);
    const shot = (n: string) => p.screenshot({ path: `${dir}/${name}-${n}.png`, fullPage: true });
    const steer = newSteer({
      results: {
        en: [
          { id: 1, release: "The.Matrix.1999.1080p.BluRay.x264-SPARKS" },
          { id: 2, release: "The.Matrix.1999.WEB-DL.AAC", downloads: 4000 },
        ],
        es: [{ id: 3, release: "Matrix.ES", lang: "es" }],
      },
      files: [srt(125, "Wake up"), srt(125, "Despierta"), srt(124, "Other", 3)],
      searchDelayMs: { en: 1200 },
    });
    await toWatch(p, steer, { es: true });
    await pickMatrix(p, true);
    await p.getByRole("button", { name: "Cancelar" }).waitFor();
    await shot("1-buscando");
    await p.getByText(/Subtítulos listos/).waitFor();
    await p.getByText(/Subtítulos en tu idioma añadidos/).waitFor();
    await shot("2-listo");
    await p.getByRole("button", { name: "Cambiar subtítulos" }).click();
    await p.getByRole("button", { name: /En uso:/ }).waitFor();
    await shot("3-cambiar");
    await p.getByRole("button", { name: "Mantener los actuales" }).click();
    await p.getByRole("button", { name: "Empezar a ver" }).click();
    await p.getByRole("button", { name: "Cambiar subtítulos" }).waitFor();
    await shot("4-reproductor");
    await p.close();
  });
}
