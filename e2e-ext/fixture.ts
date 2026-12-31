import { resolve } from "node:path";
import {
  type BrowserContext,
  test as base,
  chromium,
  expect,
  type Page,
  type Worker,
} from "@playwright/test";

const EXTENSIONS = {
  open: resolve("apps/extension/.output-e2e/chrome-mv3"),
  closed: resolve("apps/extension/.output-e2e-closed/chrome-mv3"),
};
export const PAGE = "http://127.0.0.1:4180/index.html";

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Fixtures {
  /** Which test build to load: the one with an open shadow root (default) or the real, closed one. */
  root: "open" | "closed";
  /** More browser switches (the fake microphone of the listening tests). */
  extraArgs: string[];
  /** The browser's UI language: the extension picks its texts from it. */
  locale: string;
  context: BrowserContext;
  worker: Worker;
  extensionId: string;
}

export const test = base.extend<Fixtures>({
  // biome-ignore lint/correctness/noEmptyPattern: Playwright fixture signature
  root: ["open", { option: true }],
  extraArgs: [[], { option: true }],
  locale: ["es-ES", { option: true }],
  context: async ({ root, extraArgs, locale }, use) => {
    const EXTENSION = EXTENSIONS[root];
    const context = await chromium.launchPersistentContext("", {
      channel: "chromium",
      viewport: { width: 1280, height: 720 },
      locale,
      args: [
        `--disable-extensions-except=${EXTENSION}`,
        `--load-extension=${EXTENSION}`,
        ...extraArgs,
      ],
    });
    await use(context);
    await context.close();
  },
  worker: async ({ context }, use) => {
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
    await use(worker);
  },
  extensionId: async ({ worker }, use) => {
    await use(new URL(worker.url()).host);
  },
});

export { expect };

/** Open the test page paused at `seconds`, with the film clock where the first cue is on screen. */
export async function openFilm(context: BrowserContext, query = "", seconds = 1): Promise<Page> {
  const page = await context.newPage();
  await page.goto(`${PAGE}${query}`);
  await page.evaluate(async (at) => {
    const video = document.querySelector("video") as HTMLVideoElement;
    video.pause();
    video.currentTime = at;
  }, seconds);
  return page;
}

async function tabIdOf(worker: Worker, page: Page): Promise<number> {
  const url = page.url();
  return worker.evaluate(async (wanted) => {
    const tabs = await chrome.tabs.query({});
    return tabs.find((tab) => tab.url === wanted)?.id ?? -1;
  }, url);
}

/** Turn the extension on for the page's site the way a user does: popup, switch. */
export async function turnOn(
  context: BrowserContext,
  worker: Worker,
  extensionId: string,
  page: Page,
): Promise<Page> {
  const popup = await context.newPage();
  await popup.goto(
    `chrome-extension://${extensionId}/popup.html?tabId=${await tabIdOf(worker, page)}`,
  );
  await popup.locator("#toggle").check();
  await expect(popup.locator("#status")).toHaveText(/Listo|Ready/);
  return popup;
}

/** Choose a subtitle mode in the popup or the options page. */
export const pickMode = (page: Page, mode: "original" | "native" | "hardWords") =>
  page.locator(`#mode input[value="${mode}"]`).check();

export const overlayBox = (page: Page) => page.locator("lumiglot-overlay .box");

export async function box(page: Page): Promise<Box> {
  const found = await overlayBox(page).boundingBox();
  if (!found) throw new Error("the subtitle box has no geometry");
  return found;
}

export async function videoBox(page: Page): Promise<Box> {
  const found = await page.locator("video").boundingBox();
  if (!found) throw new Error("no video");
  return found;
}
