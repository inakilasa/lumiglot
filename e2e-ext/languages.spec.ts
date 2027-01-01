// Films in the other languages Lumiglot explains.
import { expect, openFilm, pickMode, test, turnOn } from "./fixture";

test("a French film: its own level, meanings and expressions", async ({
  context,
  worker,
  extensionId,
}) => {
  await worker.evaluate(() => chrome.storage.local.set({ settings: { level: "C2" } }));
  const page = await openFilm(context, "?lang=fr");
  const popup = await turnOn(context, worker, extensionId, page);
  await pickMode(popup, "hardWords");
  await expect(popup.locator("#level-label")).toHaveText("Mi nivel en las películas en francés");
  await expect(popup.locator("#level")).toHaveValue("A1"); // not the one in English
  await popup.locator("#level").selectOption("B1");
  const gloss = page.locator("lumiglot-overlay .line.gloss");
  await expect(gloss).toContainText("lanterne = ");
  await expect(gloss).toContainText("en ai marre = estar harto");
  const level = await worker.evaluate(
    async () => (await chrome.storage.local.get("settings")).settings,
  );
  expect(level).toMatchObject({ level: "C2", levelFr: "B1" });
});

test("an Italian film: its own level, meanings and expressions", async ({
  context,
  worker,
  extensionId,
}) => {
  await worker.evaluate(() => chrome.storage.local.set({ settings: { level: "C2" } }));
  const page = await openFilm(context, "?lang=it");
  const popup = await turnOn(context, worker, extensionId, page);
  await pickMode(popup, "hardWords");
  await expect(popup.locator("#level-label")).toHaveText("Mi nivel en las películas en italiano");
  await expect(popup.locator("#level")).toHaveValue("A1"); // not the one in English
  const gloss = page.locator("lumiglot-overlay .line.gloss");
  await expect(gloss).toContainText("scimmia = mono");
  await expect(gloss).toContainText("ce la faccio = ");
  await popup.locator("#level").selectOption("B1");
  const level = await worker.evaluate(
    async () => (await chrome.storage.local.get("settings")).settings,
  );
  expect(level).toMatchObject({ level: "C2", levelIt: "B1" });
});

test("a Spanish film, explained in English", async ({ context, worker, extensionId }) => {
  await worker.evaluate(() =>
    chrome.storage.local.set({ settings: { level: "C2", nativeLang: "en" } }),
  );
  const page = await openFilm(context, "?lang=es");
  const popup = await turnOn(context, worker, extensionId, page);
  await pickMode(popup, "hardWords");
  await expect(popup.locator("#level-label")).toHaveText("Mi nivel en las películas en español");
  await expect(popup.locator("#level")).toHaveValue("A1"); // not the one in English
  const gloss = page.locator("lumiglot-overlay .line.gloss");
  await expect(gloss).toContainText("mono = ");
  await expect(gloss).toContainText("aguanto más = ");
  await popup.locator("#level").selectOption("B1");
  const level = await worker.evaluate(
    async () => (await chrome.storage.local.get("settings")).settings,
  );
  expect(level).toMatchObject({ level: "C2", levelEs: "B1" });
});
