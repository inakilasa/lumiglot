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
  "apps/jellyfin",
  "apps/relay",
  "apps/pwa",
  ...[
    "core",
    "link",
    "link-relay",
    "llm",
    "nlp",
    "providers",
    "srs",
    "subtitles",
    "sync",
    "ui",
  ].map((p) => `packages/${p}`),
];

describe("workspace layout", () => {
  it("matches the packages listed in docs/ARCHITECTURE.md", () => {
    expect([...workspaceDirs].sort()).toEqual([...expectedDirs].sort());
  });

  it.each(workspaceDirs)("%s has package.json, README and an entry point", (dir) => {
    for (const file of ["package.json", "README.md"]) {
      expect(existsSync(join(root, dir, file)), `${dir}/${file}`).toBe(true);
    }
    const entries = dir.startsWith("apps")
      ? ["src/index.ts", "src/main.tsx", "src/entrypoints/background.ts", "src/remote/main.tsx"]
      : ["src/index.ts"];
    expect(entries.some((entry) => existsSync(join(root, dir, entry)))).toBe(true);
  });

  it.each(workspaceDirs)("%s is a private @lumiglot package", (dir) => {
    const pkg: unknown = JSON.parse(readFileSync(join(root, dir, "package.json"), "utf8"));
    expect(pkg).toMatchObject({ name: expect.stringMatching(/^@lumiglot\//), private: true });
  });
});
