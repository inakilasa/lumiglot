// Draws the extension's toolbar/store icons from the project's own mark (apps/pwa/public/favicon.svg).
// Usage: node scripts/make-extension-icons.mjs   (needs Playwright's Chromium; no other dependency)
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const svg = readFileSync("apps/pwa/public/favicon.svg", "utf8");
const out = "apps/extension/public/icons";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
for (const size of [16, 32, 48, 128]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(
    `<body style="margin:0;background:transparent"><img width="${size}" height="${size}" src="data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}">`,
  );
  await page.screenshot({ path: `${out}/${size}.png`, omitBackground: true });
  await page.close();
}
await browser.close();
