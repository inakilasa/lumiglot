import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");
const json = (path: string) => JSON.parse(read(path)) as Record<string, unknown>;

const config = json("release-please-config.json") as {
  "bootstrap-sha": string;
  packages: Record<string, { "release-type": string; "extra-files": { path: string }[] }>;
};
const manifest = json(".release-please-manifest.json");
const workflow = read(".github/workflows/release.yml");

describe("release-please setup (M10-T4)", () => {
  it("has one root package with a full bootstrap sha", () => {
    expect(Object.keys(config.packages)).toEqual(["."]);
    expect(config["bootstrap-sha"]).toMatch(/^[0-9a-f]{40}$/);
    expect(config.packages["."]?.["release-type"]).toBe("node");
  });

  it("keeps the manifest, the root package and the extension on one version", () => {
    const rootVersion = json("package.json").version;
    expect(manifest["."]).toBe(rootVersion);
    expect(json("apps/extension/package.json").version).toBe(rootVersion);
    expect(config.packages["."]?.["extra-files"].map((f) => f.path)).toContain(
      "apps/extension/package.json",
    );
  });

  it("lets the extension manifest take its version from package.json", () => {
    expect(read("apps/extension/wxt.config.ts")).not.toMatch(/^\s*version:/m);
  });

  it("leaves library packages out of release-please (they are versioned by hand, docs/publicar-npm.md)", () => {
    expect(Object.keys(manifest)).toEqual(["."]);
  });

  it("is off unless RELEASE_PLEASE_ENABLED is true", () => {
    expect(workflow).toMatch(/if: vars\.RELEASE_PLEASE_ENABLED == 'true'/);
    expect(workflow).toMatch(/needs\.release-please\.outputs\.release_created == 'true'/);
  });

  it("never publishes to npm or a store, and uses no secret besides GITHUB_TOKEN", () => {
    expect(workflow).not.toMatch(
      /npm publish|pnpm publish|NPM_TOKEN|NODE_AUTH_TOKEN|chrome-webstore|web-ext sign/i,
    );
    const secrets = [...workflow.matchAll(/secrets\.(\w+)/g)].map((m) => m[1]);
    expect(secrets.every((name) => name === "GITHUB_TOKEN")).toBe(true);
  });

  it("passes the tag by env, never inside a run: script", () => {
    const runLines = workflow.split("\n").filter((l) => /^\s+run:/.test(l));
    expect(runLines.join("\n")).not.toContain("${{");
    expect(workflow).toMatch(/TAG: \$\{\{ needs\.release-please\.outputs\.tag_name \}\}/);
    expect(workflow).toContain('gh release upload "$TAG"');
  });
});
