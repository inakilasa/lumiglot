import { mkdirSync } from "node:fs";
import type { Browser } from "@playwright/test";
import { newSteer, pickMatrix, srt, toWatch } from "./auto-subtitles";
import { test } from "./fixtures";

// Screenshots for a human look, in Spanish (M7d-T2). Only when SHOTS_DIR is set.
const dir = process.env.SHOTS_DIR;
test.skip(!dir, "set SHOTS_DIR to take the screenshots");

const SIZES = { movil: { width: 390, height: 844 }, escritorio: { width: 1280, height: 800 } };

async function newPage(browser: Browser, size: { width: number; height: number }) {
  const context = await browser.newContext({ viewport: size, deviceScaleFactor: 2 });
  return context.newPage();
}

for (const [name, size] of Object.entries(SIZES)) {
  test(`shots ${name}`, async ({ browser }) => {
    mkdirSync(dir ?? ".", { recursive: true });
    const p = await newPage(browser, size);
    const shot = (n: string) => p.screenshot({ path: `${dir}/${name}-${n}.png`, fullPage: true });
    const steer = newSteer({ files: [srt(125, "Wake up"), srt(58, "Pilot line", 3)] });
    await toWatch(p, steer, { es: true });
    await pickMatrix(p, true);
    await p.getByRole("button", { name: "Empezar a ver" }).click();
    steer.results.en = [{ id: 2, release: "Breaking.Bad.S01E01.1080p.BluRay" }];
    await p.getByRole("button", { name: "Ver", exact: true }).click();
    await p.getByLabel("Título de la película o serie").fill("breaking bad");
    await p.getByRole("button", { name: "Buscar", exact: true }).click();
    await p
      .getByRole("main")
      .getByRole("button", { name: /Breaking Bad \(2008\)/ })
      .click();
    await p.getByRole("button", { name: "1. Pilot" }).click();
    await p.getByRole("button", { name: "Empezar a ver" }).click();
    // A film position, an old date and a very long title, written straight in the table for the picture.
    await p.evaluate(
      () =>
        new Promise<void>((resolve) => {
          const open = indexedDB.open("lumiglot");
          open.onsuccess = () => {
            const store = open.result.transaction("history", "readwrite").objectStore("history");
            const all = store.getAll();
            all.onsuccess = () => {
              const movie = all.result.find((r: { kind: string }) => r.kind === "movie");
              store.put({ ...movie, positionMs: 3_723_000 });
              store.put({
                ...movie,
                id: "tmdb:movie:2",
                title:
                  "Una película con un título larguísimo que debe partirse en varias líneas sin desbordar",
                year: 2011,
                lastOpenedAt: Date.now() - 20 * 86_400_000,
                positionMs: undefined,
              });
              resolve();
            };
          };
        }),
    );
    await p.reload();
    await p.getByRole("button", { name: "Español" }).click();
    await p.getByRole("button", { name: "Ver", exact: true }).click();
    await p.getByRole("heading", { name: "Vistas hace poco" }).waitFor();
    await shot("1-lista");
    await p.getByRole("button", { name: "Inicio" }).click();
    await shot("1b-inicio");
    await p.getByRole("button", { name: "Ver", exact: true }).click();
    await p.getByRole("button", { name: /^The Matrix/ }).click();
    await shot("2-elegir-posicion");
    await p.getByRole("button", { name: /^Quitar Una película/ }).click();
    await shot("3-quitada-deshacer");
    await p.getByRole("button", { name: "Vaciar la lista" }).click();
    await shot("4-confirmar-vaciar");
    await p.getByRole("button", { name: "Sí, vaciar" }).click();
    await p.getByText(/Aún no hay nada/).waitFor();
    await shot("5-vacia");
    await p.getByRole("button", { name: "Inicio" }).click();
    await shot("6-inicio-vacio");
    await p.close();
  });
}
