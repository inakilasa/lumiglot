// Needs Node >= 22.18 (runs the TypeScript directly; the repo pins 26 in .nvmrc).
// Fails when the JavaScript the entry page loads is over budget. Usage: node check-bundle-budget.ts [dist]
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { resolveBase } from "./base.ts";
import { INITIAL_JS_BUDGET_BYTES, measure } from "./bundle-budget.ts";

const dist = process.argv[2] ?? join(import.meta.dirname, "dist");
const files = readdirSync(join(dist, "assets"))
  .filter((name) => name.endsWith(".js"))
  .map((name) => `assets/${name}`);
const read = (path: string) => {
  try {
    return readFileSync(join(dist, path), "utf8");
  } catch {
    return undefined;
  }
};
const base = resolveBase(process.env.PWA_BASE);
const html = readFileSync(join(dist, "index.html"), "utf8");
const report = measure(html, read, files, { base });
for (const chunk of report.chunks) console.log(`${String(chunk.gzip).padStart(8)}  ${chunk.path}`);
const kb = (n: number) => `${(n / 1024).toFixed(1)} KB`;
console.log(`Initial JS: ${kb(report.totalGzip)} gzip (budget ${kb(INITIAL_JS_BUDGET_BYTES)})`);
if (!report.ok) {
  console.error(
    "Over budget: load the new code on demand (lazy screens), see docs/ARCHITECTURE.md.",
  );
  process.exit(1);
}
