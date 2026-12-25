// M8-T2c + M8-T4: listening hears the whole tab, so every frame counts (docs/adr/0014). Our own pages
// only: a frame of a site with no permission (other.test, mapped to 127.0.0.1) cannot be looked at,
// a frame with Clear Key media keys stands for a protected player, and the fake microphone of the
// e2e build stands for the tab's sound (a test cannot press the toolbar button tab capture needs).
import { resolve } from "node:path";
import type { BrowserContext, Page, Worker } from "@playwright/test";
import { expect, test, turnOn } from "./fixture";
import { OWN_DIR } from "./own-audio";

const BASE = "http://127.0.0.1:4180";
const PLAYER = "http://localhost:4180";
test.use({
  extraArgs: [
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
    `--use-file-for-fake-audio-capture=${resolve(OWN_DIR, "speech.wav")}`,
    "--host-resolver-rules=MAP other.test 127.0.0.1",
  ],
});

const host = (query: string) => `${BASE}/host.html?${query}`;
const src = (url: string) => `src=${encodeURIComponent(url)}`;
const offscreenCount = (worker: Worker) =>
  worker.evaluate(
    async () =>
      (
        await chrome.runtime.getContexts({
          contextTypes: ["OFFSCREEN_DOCUMENT" as chrome.runtime.ContextType],
        })
      ).length,
  );
const tabOf = (popup: Page) => Number(new URL(popup.url()).searchParams.get("tabId"));
const startDirectly = (popup: Page) =>
  popup.evaluate(
    (tabId) => chrome.runtime.sendMessage({ type: "listen-start", tabId }),
    tabOf(popup),
  );

async function loadFile(context: BrowserContext, popup: Page, file: string) {
  const [picker] = await Promise.all([
    context.waitForEvent("page"),
    popup.locator("#own-choose").click(),
  ]);
  await picker.locator("#pick").setInputFiles(resolve(OWN_DIR, file));
  await expect(picker.locator("#result")).toContainText(/Cargado|Loaded/);
  await picker.close();
}

test("a frame it cannot look at, or a protected player in a frame: no listening, and why", async ({
  context,
  worker,
  extensionId,
}) => {
  const page = await context.newPage();
  await page.goto(host(`own&${src("http://other.test:4180/generic.html")}`));
  await expect(page.frameLocator("iframe").locator("video")).toBeVisible();
  const popup = await turnOn(context, worker, extensionId, page);
  await loadFile(context, popup, "early.srt");
  await expect(popup.locator("#own-audio-absent")).toContainText(
    "parte de la página viene de otra web",
  );
  await expect(popup.locator("#own-listen")).toBeHidden();
  expect(await startDirectly(popup)).toEqual({ ok: false, problem: "frames" });

  // The same frame inside a closed shadow root: still found, still refused.
  const hidden = await context.newPage();
  await hidden.goto(
    host(`own&shadow=${encodeURIComponent("http://other.test:4180/generic.html")}`),
  );
  const third = await turnOn(context, worker, extensionId, hidden);
  await loadFile(context, third, "early.srt");
  expect(await startDirectly(third)).toEqual({ ok: false, problem: "frames" });

  const guarded = await context.newPage();
  await guarded.goto(host(`own&${src(`${PLAYER}/own.html?protected`)}`));
  await expect(guarded.frameLocator("iframe").locator("body")).toHaveAttribute("data-keys", "set");
  const second = await turnOn(context, worker, extensionId, guarded);
  await loadFile(context, second, "early.srt");
  await expect(second.locator("#own-audio-absent")).toContainText("protegido (DRM)");
  expect(await startDirectly(second)).toEqual({ ok: false, problem: "protected" });
  expect(await offscreenCount(worker)).toBe(0);
});

test("own file and listening for a video in a frame; the frame removed while listening closes everything", async ({
  context,
  worker,
  extensionId,
}) => {
  const page = await context.newPage();
  await page.goto(host(src(`${PLAYER}/own.html`)));
  const popup = await turnOn(context, worker, extensionId, page);
  await popup.getByRole("button", { name: "Permitir localhost:4180 en esta página" }).click();
  const frame = page.frameLocator("iframe");
  await expect(frame.locator("lumiglot-overlay .box")).toBeVisible();
  await loadFile(context, popup, "early.srt");
  await expect(popup.locator("#own-offset")).toHaveText("Desfase: 0,0 s");
  await popup.locator("#own-later").click();
  await expect(popup.locator("#own-offset")).toHaveText("Desfase: +0,5 s");
  await frame.locator("video").evaluate((v) => void (v as HTMLVideoElement).play());
  await popup.locator("#own-listen").click();
  await expect(frame.locator("lumiglot-overlay .banner")).toContainText("Escuchando");
  expect(await offscreenCount(worker)).toBe(1);
  await page.evaluate(() => document.querySelector("iframe")?.remove());
  await expect.poll(() => offscreenCount(worker)).toBe(0);
  await expect(popup.locator("#own-listen")).toBeHidden(); // the page has no video any more
  await expect(page.locator("lumiglot-overlay .banner")).toBeHidden(); // no stray listening line
});
