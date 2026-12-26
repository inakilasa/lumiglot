// Lab measurement of the first visit: LCP/FCP of a built PWA under CPU 4x and a slow-4G-like network.
// Usage: node scripts/measure-lcp.mjs <dist dir> [runs=7]
// Run it where Playwright's Chromium exists (the project's Docker image). A lab number, not a real phone;
// never part of CI (timing is noisy). It serves the folder itself, gzipped like a real host would.
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { gzipSync } from "node:zlib";
import { chromium } from "@playwright/test";

const dist = process.argv[2];
const runs = Number(process.argv[3] ?? 7);
if (!dist) throw new Error("Usage: node scripts/measure-lcp.mjs <dist dir> [runs]");

// Lighthouse's "slow 4G" mobile profile: 1.6 Mbit/s down, 750 kbit/s up, 150 ms round trip.
const NETWORK = {
  offline: false,
  latency: 150,
  downloadThroughput: (1.6 * 1024 * 1024) / 8,
  uploadThroughput: (750 * 1024) / 8,
};
const TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webmanifest": "application/manifest+json",
};

const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(
    /^(\.\.[/\\])+/,
    "",
  );
  let file = join(dist, path);
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(dist, "index.html");
  const type = TYPES[extname(file)] ?? "application/octet-stream";
  if (/\.(html|js|css|json|svg|webmanifest)$/.test(file)) {
    res.writeHead(200, { "content-type": type, "content-encoding": "gzip" });
    res.end(gzipSync(readFileSync(file)));
  } else {
    res.writeHead(200, { "content-type": type });
    createReadStream(file).pipe(res);
  }
}).listen(0);
const url = `http://localhost:${server.address().port}/`;

const observe = () => {
  window.__lcp = 0;
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) window.__lcp = e.startTime;
  }).observe({ type: "largest-contentful-paint", buffered: true });
};

const browser = await chromium.launch();
const results = [];
for (let i = 0; i < runs; i++) {
  const context = await browser.newContext({
    viewport: { width: 412, height: 823 },
    deviceScaleFactor: 2.625,
    isMobile: true,
    hasTouch: true,
    serviceWorkers: "block",
  });
  const page = await context.newPage();
  await page.addInitScript(observe);
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", NETWORK);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await page.goto(url, { waitUntil: "load" });
  await page.getByRole("heading", { level: 1 }).waitFor();
  await page.waitForTimeout(1500); // let the last candidate for "largest" paint settle
  const [lcp, fcp] = await page.evaluate(() => [
    window.__lcp,
    performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0,
  ]);
  const bytes = await page.evaluate(() =>
    performance.getEntriesByType("resource").reduce((n, e) => n + e.transferSize, 0),
  );
  results.push({ lcp, fcp, bytes });
  await context.close();
}
await browser.close();
server.close();

const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const ms = (n) => `${Math.round(n)} ms`;
console.log(`runs: ${runs}  (CPU 4x, ${NETWORK.latency} ms RTT, 1.6 Mbit/s down, cold cache)`);
console.log(
  `LCP  runs: ${results.map((r) => Math.round(r.lcp)).join(", ")}  median ${ms(median(results.map((r) => r.lcp)))}`,
);
console.log(`FCP  median ${ms(median(results.map((r) => r.fcp)))}`);
console.log(`transfer median ${(median(results.map((r) => r.bytes)) / 1024).toFixed(0)} KB`);
