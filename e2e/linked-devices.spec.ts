import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Browser, chromium, type Page } from "@playwright/test";
import { expect, prepare, test } from "./fixtures";

// Two (or three) browser contexts pair through a real room: the relay Worker runs on local
// workerd (see playwright.config.ts), never the production relay.

async function openLinkedDevices(page: Page) {
  await prepare(page);
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: /^Linked devices/ }).click();
  await expect(page.getByRole("heading", { name: "Linked devices", level: 2 })).toBeFocused();
}

/** Shows the QR on `page` and returns the link it encodes (via the text alternative). */
async function showQr(page: Page): Promise<string> {
  await page.getByRole("button", { name: "Show QR" }).click();
  await expect(page.getByRole("img", { name: /QR code to link/ })).toBeVisible();
  await page.getByText("Show the link as text").click();
  const field = page.getByLabel("Link for your other device");
  await expect(field).toHaveValue(/#link=1&k=/);
  return field.inputValue();
}

const linked = (page: Page) =>
  expect(page.getByText("Linked and working.")).toBeVisible({ timeout: 20_000 });

test("nothing connects and no link code loads for someone who never linked", async ({ page }) => {
  const sockets: string[] = [];
  const scripts: string[] = [];
  page.on("websocket", (ws) => sockets.push(ws.url()));
  page.on("request", (r) => r.resourceType() === "script" && scripts.push(r.url()));
  await page.goto("/");
  await page.getByRole("button", { name: "Settings" }).click();
  await page.waitForTimeout(1_500);
  expect(scripts.some((url) => /link-boot|jsQR|LinkedDevices/.test(url))).toBe(false);
  await page.getByRole("button", { name: /^Linked devices/ }).click();
  await expect(page.getByRole("button", { name: "Show QR" })).toBeVisible();
  await page.waitForTimeout(1_500);
  expect(sockets).toEqual([]);
  expect(scripts.some((url) => /jsQR/.test(url))).toBe(false);
});

test("pairs with the QR's link, shows both devices, unlinks", async ({ browser }) => {
  const pc = await (await browser.newContext()).newPage();
  const tablet = await (await browser.newContext()).newPage();
  await openLinkedDevices(pc);
  const link = await showQr(pc);

  await tablet.goto(link);
  // The secret leaves the address bar and the history entry at once.
  expect(await tablet.evaluate(() => location.hash)).toBe("");
  expect(tablet.url()).not.toContain("#");
  await expect(tablet.getByRole("heading", { name: "Link this device?" })).toBeFocused();
  await tablet.getByRole("button", { name: "Link", exact: true }).click();
  await linked(tablet);
  await pc.getByRole("button", { name: "Done" }).click();
  await linked(pc);
  await expect(pc.locator(".link-devices li")).toHaveCount(1);
  await expect(pc.locator(".link-devices li")).toContainText("Connected");

  // Renaming: the other device learns the new name.
  await tablet.getByLabel("Name of this device").fill("Salón tablet");
  await tablet.getByRole("button", { name: "Save name" }).click();
  await expect(pc.locator(".link-devices li")).toContainText("Salón tablet", { timeout: 20_000 });

  // After a reload the pairing is still there and reconnects by itself. The tablet only ever
  // opened the link: on reload it meets its first use, skipped here (simple mode).
  await prepare(tablet, "simple");
  await tablet.getByRole("button", { name: "Settings" }).click();
  await tablet.getByRole("button", { name: /^Linked devices/ }).click();
  await linked(tablet);

  tablet.once("dialog", (d) => void d.accept());
  await tablet.getByRole("button", { name: "Unlink this device" }).click();
  await expect(tablet.getByText("This device is no longer linked.")).toBeVisible();
  expect(await tablet.evaluate(() => localStorage.getItem("lumiglot.link"))).toBeNull();
  await expect(pc.getByText(/^Waiting for your other devices/)).toBeVisible({ timeout: 20_000 });
  await expect(pc.locator(".link-devices li")).toContainText("Not connected");
});

test("paste: refuses an altered link, links with the right one, asks before replacing", async ({
  browser,
}) => {
  const a = await (await browser.newContext()).newPage();
  const b = await (await browser.newContext()).newPage();
  await openLinkedDevices(a);
  const link = await showQr(a);
  await openLinkedDevices(b);
  await b.getByRole("button", { name: "Paste a link" }).click();
  const box = b.getByLabel("Link from your other device");
  await box.fill(link.replace(/&k=(.)/, (_m, c: string) => `&k=${c === "A" ? "B" : "A"}`));
  await b.getByRole("button", { name: "Link", exact: true }).click();
  await expect(b.getByRole("alert")).toHaveText(/changed or cut/);
  await box.fill(link);
  await b.getByRole("button", { name: "Link", exact: true }).click();
  await b.getByRole("button", { name: "Link", exact: true }).click();
  await linked(b);

  // The same link again: already linked. A different group: asks first.
  await b.getByRole("button", { name: "Paste a link" }).click();
  await b.getByLabel("Link from your other device").fill(link);
  await b.getByRole("button", { name: "Link", exact: true }).click();
  await expect(b.getByText("already linked with that one")).toBeVisible();
  const c = await (await browser.newContext()).newPage();
  await openLinkedDevices(c);
  const other = await showQr(c);
  await b.getByRole("button", { name: "Paste a link" }).click();
  await b.getByLabel("Link from your other device").fill(other);
  await b.getByRole("button", { name: "Link", exact: true }).click();
  await expect(b.getByText(/already linked to other devices/)).toBeVisible();
  await b.getByRole("button", { name: "Cancel" }).click();
  await linked(b);

  // Opening another group's link on a linked device while the app is open: the fragment is
  // taken from the address bar, it warns, and Cancel keeps the old link. After a fresh load it
  // waits for its own link to load first, so it warns too.
  await b.goto(other); // same page, only the fragment changes: no reload
  await expect(b.getByText(/already linked to other devices/)).toBeVisible();
  expect(await b.evaluate(() => location.hash)).toBe("");
  await b.getByRole("button", { name: "Cancel" }).click();
  await expect(b.getByRole("heading", { name: "Link a device" })).toBeFocused();
  await linked(b);
  const fresh = await b.context().newPage();
  await fresh.goto(other);
  await expect(fresh.getByText(/already linked to other devices/)).toBeVisible();
  await fresh.close();
});

test("camera denied: says what to do, paste still works", async ({ baseURL }) => {
  const denying = await chromium.launch({
    channel: "chromium",
    args: ["--use-fake-device-for-media-stream"],
  });
  try {
    const page = await (await denying.newContext({ baseURL })).newPage(); // camera not granted
    await openLinkedDevices(page);
    await page.getByRole("button", { name: "Scan a QR" }).click();
    await expect(page.getByRole("alert")).toHaveText(/camera is blocked/, { timeout: 10_000 });
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
    await page.getByRole("button", { name: "Paste a link" }).click();
    await expect(page.getByLabel("Link from your other device")).toBeFocused();
  } finally {
    await denying.close();
  }
});

/** The QR as the scanner would see it: rasterised in the page, written as a Y4M video. */
async function qrVideo(page: Page): Promise<string> {
  const luma = await page.evaluate(async () => {
    const svg = document.querySelector("svg.qr-code");
    if (!svg) throw new Error("no QR");
    const image = new Image();
    image.src = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
    await image.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: 640, height: 480 });
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, 640, 480);
    ctx.drawImage(image, 140, 60, 360, 360);
    const { data } = ctx.getImageData(0, 0, 640, 480);
    return Array.from({ length: 640 * 480 }, (_, i) => data[i * 4] ?? 255);
  });
  const frame = Buffer.concat([
    Buffer.from("FRAME\n"),
    Buffer.from(luma),
    Buffer.alloc((640 * 480) / 2, 128),
  ]);
  const file = join(tmpdir(), `lumiglot-qr-${Date.now()}.y4m`);
  const header = Buffer.from("YUV4MPEG2 W640 H480 F10:1 Ip A1:1 C420jpeg\n");
  writeFileSync(file, Buffer.concat([header, frame, frame, frame]));
  return file;
}

test("scans the QR with the camera inside the app", async ({ browser, baseURL }) => {
  const pc = await (await browser.newContext()).newPage();
  await openLinkedDevices(pc);
  await showQr(pc);
  const video = await qrVideo(pc);
  let phoneBrowser: Browser | null = null;
  try {
    phoneBrowser = await chromium.launch({
      channel: "chromium", // the headless shell has no fake camera
      args: ["--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${video}`],
    });
    const context = await phoneBrowser.newContext({ baseURL, permissions: ["camera"] });
    const phone = await context.newPage();
    await openLinkedDevices(phone);
    await phone.getByRole("button", { name: "Scan a QR" }).click();
    await expect(phone.getByRole("heading", { name: "Link this device?" })).toBeVisible({
      timeout: 20_000,
    });
    await phone.getByRole("button", { name: "Link", exact: true }).click();
    await linked(phone);
  } finally {
    await phoneBrowser?.close();
  }
});
