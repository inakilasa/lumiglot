import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const dir = join(import.meta.dirname, "..", ".github", "workflows");
const workflows = readdirSync(dir)
  .filter((name) => /\.ya?ml$/.test(name))
  .map((name) => [name, readFileSync(join(dir, name), "utf8")] as const);

/** Top-level `permissions:` value: inline (`{}`, `read-all`) or the indented block below it. */
function topLevelPermissions(text: string): string | undefined {
  const match = /^permissions:(.*)\n((?:[ \t]+.*\n)*)/m.exec(text);
  return match ? `${match[1]}\n${match[2]}`.trim() : undefined;
}

const usesLines = (text: string) =>
  text.split("\n").filter((line) => /^\s*(-\s+)?uses:/.test(line));

describe("GitHub workflows (supply-chain hardening)", () => {
  // Local actions (`uses: ./...`) would need an exception here; none exist yet.
  it.each(workflows)("%s pins every action to a full commit SHA", (_name, text) => {
    for (const line of usesLines(text)) {
      expect(line).toMatch(/uses:\s+[\w.-]+\/[\w./-]+@[0-9a-f]{40}(\s|$)/);
    }
  });

  it.each(workflows)("%s defaults to read-only top-level permissions", (_name, text) => {
    const permissions = topLevelPermissions(text);
    expect(permissions).toBeDefined();
    expect(permissions).not.toMatch(/write/);
  });

  it.each(workflows)("%s never uses pull_request_target", (_name, text) => {
    expect(text).not.toContain("pull_request_target");
  });
});
