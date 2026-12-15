import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// The real workspace is checked by `pnpm deps`; this test proves the rules actually bite.
const root = join(import.meta.dirname, "..");
const fixture = join(import.meta.dirname, "fixtures", "forbidden-imports");
const depcruise = join(root, "node_modules", ".bin", "depcruise");
const config = join(root, ".dependency-cruiser.cjs");
const TIMEOUT_MS = 30_000;

function cruiseFixture(): { status: number | null; lines: string[] } {
  const result = spawnSync(depcruise, ["--config", config, "-T", "err", "packages", "apps"], {
    cwd: fixture,
    encoding: "utf8",
    timeout: TIMEOUT_MS,
    shell: process.platform === "win32", // .bin entries are .cmd shims on Windows
  });
  return { status: result.status, lines: `${result.stdout}${result.stderr}`.split("\n") };
}

const expectedViolations: [rule: string, from: string][] = [
  ["core-imports-nothing-internal", "packages/core/src/index.ts → packages/subtitles/src/index.ts"],
  ["packages-not-to-apps", "packages/subtitles/src/index.ts → apps/pwa/src/index.ts"],
  ["apps-not-to-other-apps", "apps/pwa/src/index.ts → apps/extension/src/index.ts"],
  ["no-circular", "packages/subtitles/src/a.ts →"],
  [
    "provider-plugins-isolated",
    "packages/providers/src/a/index.ts → packages/providers/src/b/index.ts",
  ],
];

describe("architecture rules (dependency-cruiser)", () => {
  const { status, lines } = cruiseFixture();

  it("exit non-zero on the forbidden-imports fixture", () => {
    expect(status).not.toBe(0);
  });

  it.each(expectedViolations)("report %s for %s", (rule, edge) => {
    expect(lines.some((line) => line.includes(`error ${rule}: ${edge}`))).toBe(true);
  });
});
