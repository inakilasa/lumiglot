import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const dir = join(import.meta.dirname, "..", ".github", "workflows");
const workflows = readdirSync(dir)
  .filter((name) => /\.ya?ml$/.test(name))
  .map((name) => [name, readFileSync(join(dir, name), "utf8")] as const);

const usesLines = (text: string) =>
  text.split("\n").filter((line) => /^\s*(-\s+)?uses:/.test(line));

describe("GitHub workflows (supply-chain hardening)", () => {
  it.each(workflows)("%s pins every action to a full commit SHA", (_name, text) => {
    for (const line of usesLines(text)) {
      expect(line).toMatch(/uses:\s+[\w.-]+\/[\w./-]+@[0-9a-f]{40}(\s|$)/);
    }
  });

  it.each(workflows)("%s declares top-level permissions without write-all", (_name, text) => {
    expect(text).toMatch(/^permissions:/m);
    expect(text).not.toMatch(/^permissions:\s*write-all/m);
  });

  it.each(workflows)("%s never uses pull_request_target", (_name, text) => {
    expect(text).not.toContain("pull_request_target");
  });
});
