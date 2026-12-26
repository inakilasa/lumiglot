import { describe, expect, it } from "vitest";
import { htmlScripts, initialChunks, measure, staticImports } from "./bundle-budget.ts";

const HTML = `<script type="module" crossorigin src="/assets/index-A.js"></script>
<link rel="modulepreload" href="/assets/vendor-B.js"><link rel="stylesheet" href="/assets/x.css">`;

const chunks: Record<string, string> = {
  "assets/index-A.js": `import{a}from"./shared-C.js";import"./side-D.js";const l=()=>import("./Lazy-E.js");export{a};`,
  "assets/vendor-B.js": "export const v=1;",
  "assets/shared-C.js": `export{z}from"./deep-F.js";`,
  "assets/side-D.js": "console.log(1);",
  "assets/deep-F.js": "export const z=2;",
  "assets/Lazy-E.js": "export default 1;",
  "assets/workbox-window.prod.es5-G.js": "export const w=3;",
};
const read = (path: string) => chunks[path];
const all = Object.keys(chunks);

describe("bundle budget", () => {
  it("reads scripts and module preloads from the page, not stylesheets", () => {
    expect(htmlScripts(HTML)).toEqual(["assets/index-A.js", "assets/vendor-B.js"]);
    expect(htmlScripts(`<script type="module" src="/app/assets/i.js">`, "/app/")).toEqual([
      "assets/i.js",
    ]);
  });

  it("finds static imports and re-exports, not dynamic import()", () => {
    expect(staticImports(chunks["assets/index-A.js"] ?? "", "assets/index-A.js")).toEqual([
      "assets/shared-C.js",
      "assets/side-D.js",
    ]);
  });

  it("follows static imports all the way down and skips lazy chunks", () => {
    expect(initialChunks(HTML, read, all)).toEqual([
      "assets/deep-F.js",
      "assets/index-A.js",
      "assets/shared-C.js",
      "assets/side-D.js",
      "assets/vendor-B.js",
      "assets/workbox-window.prod.es5-G.js",
    ]);
  });

  it("fails loudly when a chunk the page needs is missing", () => {
    expect(() => initialChunks(HTML, () => undefined, all)).toThrow(/not in the build/);
  });

  it("is over budget only above the limit", () => {
    expect(measure(HTML, read, all, { budget: 10_000 }).ok).toBe(true);
    const report = measure(HTML, read, all, { budget: 10 });
    expect(report.ok).toBe(false);
    expect(report.totalGzip).toBeGreaterThan(10);
  });
});
