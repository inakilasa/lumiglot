import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "..");
const depcruise = join(root, "node_modules", ".bin", "depcruise");
const config = join(root, ".dependency-cruiser.cjs");

function cruise(cwd: string) {
  const result = spawnSync(
    depcruise,
    ["--config", config, "--output-type", "err", "packages", "apps"],
    {
      cwd,
      encoding: "utf8",
    },
  );
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

describe("architecture rules (dependency-cruiser)", () => {
  it("fail on a fixture with forbidden imports", () => {
    const { status, output } = cruise(join(import.meta.dirname, "fixtures", "forbidden-imports"));
    expect(status).not.toBe(0);
    for (const rule of [
      "core-imports-nothing-internal",
      "packages-not-to-apps",
      "apps-not-to-other-apps",
      "no-circular",
    ]) {
      expect(output).toContain(rule);
    }
  });

  it("pass on the real workspace", () => {
    expect(cruise(root).status).toBe(0);
  });
});
