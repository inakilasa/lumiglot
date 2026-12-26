// Every relative link in the Markdown docs must point at a file or folder that exists.
// No dependencies, no network; plain string scanning (no regex on the text, so nothing backtracks).
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "..");
const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "test-results"]);

function markdownFiles(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name) || entry.name.startsWith(".output")) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...markdownFiles(path));
    else if (entry.name.endsWith(".md")) found.push(path);
  }
  return found;
}

/** Link targets in `[text](target)`, outside fenced code blocks. */
function linkTargets(markdown: string): string[] {
  const targets: string[] = [];
  let fenced = false;
  for (const line of markdown.split("\n")) {
    if (line.trimStart().startsWith("```")) fenced = !fenced;
    if (fenced) continue;
    let from = 0;
    for (;;) {
      const open = line.indexOf("](", from);
      if (open === -1) break;
      const close = line.indexOf(")", open + 2);
      if (close === -1) break;
      targets.push(
        line
          .slice(open + 2, close)
          .trim()
          .split(" ")[0] ?? "",
      );
      from = close + 1;
    }
  }
  return targets;
}

const isLocal = (target: string) =>
  target !== "" &&
  !target.startsWith("#") &&
  !target.includes("://") &&
  !target.startsWith("mailto:");

describe("Markdown links", () => {
  it("finds targets and skips code blocks", () => {
    const text = "See [a](docs/A.md) and [b](https://x.org).\n```\n[c](nope.md)\n```\n";
    expect(linkTargets(text)).toEqual(["docs/A.md", "https://x.org"]);
  });

  it("all relative links resolve", () => {
    const broken: string[] = [];
    for (const file of markdownFiles(ROOT)) {
      for (const target of linkTargets(readFileSync(file, "utf8")).filter(isLocal)) {
        const path = target.split("#")[0] ?? "";
        if (path !== "" && !existsSync(resolve(dirname(file), path))) {
          broken.push(`${relative(ROOT, file)} → ${target}`);
        }
      }
    }
    expect(broken).toEqual([]);
  });
});
