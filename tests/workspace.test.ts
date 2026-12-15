import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "..");
const workspaceDirs = ["packages", "apps"].flatMap((group) =>
  readdirSync(join(root, group), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => join(group, entry.name)),
);

const expectedDirs = [
  "apps/extension",
  "apps/pwa",
  ...["core", "llm", "nlp", "providers", "srs", "subtitles", "sync", "ui"].map(
    (p) => `packages/${p}`,
  ),
];

describe("workspace layout", () => {
  it("matches the packages listed in docs/ARCHITECTURE.md", () => {
    expect([...workspaceDirs].sort()).toEqual([...expectedDirs].sort());
  });

  it.each(workspaceDirs)("%s has package.json, README and src/index.ts", (dir) => {
    for (const file of ["package.json", "README.md", "src/index.ts"]) {
      expect(existsSync(join(root, dir, file)), `${dir}/${file}`).toBe(true);
    }
  });

  it.each(workspaceDirs)("%s is a private @lumiglot package", (dir) => {
    const pkg: unknown = JSON.parse(readFileSync(join(root, dir, "package.json"), "utf8"));
    expect(pkg).toMatchObject({ name: expect.stringMatching(/^@lumiglot\//), private: true });
  });
});
