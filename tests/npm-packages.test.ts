import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import * as subtitlesIndex from "../packages/subtitles/src/index";
import * as subtitlesPublic from "../packages/subtitles/src/public";
import * as syncIndex from "../packages/sync/src/index";
import * as syncPublic from "../packages/sync/src/public";

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");
const json = (path: string) => JSON.parse(read(path)) as Record<string, unknown>;
interface Manifest {
  exports: Record<string, string>;
  publishConfig: { exports: Record<string, { import: string; types: string }> } & Record<
    string,
    unknown
  >;
  [key: string]: unknown;
  repository: { directory: string; url: string };
}
const workflow = read(".github/workflows/publish-npm.yml");
const jobBlock = (name: string) =>
  new RegExp(`^  ${name}:\\n((?:    .*\\n|\\n)*)`, "m").exec(workflow)?.[1] ?? "";

describe.each([
  ["subtitles", subtitlesPublic, subtitlesIndex],
  ["sync", syncPublic, syncIndex],
] as const)("@lumiglot/%s npm package (M10-T3)", (name, publicApi, indexApi) => {
  const manifest = json(`packages/${name}/package.json`) as unknown as Manifest;

  it("exports only names the app API also exports", () => {
    for (const exported of Object.keys(publicApi)) expect(indexApi).toHaveProperty(exported);
  });

  it("keeps the apps on the source and sends strangers to dist", () => {
    expect(manifest.exports["."]).toBe("./src/index.ts");
    expect(manifest.publishConfig.exports["."]?.import).toBe("./dist/public.js");
    expect(manifest.publishConfig.exports["."]?.types).toBe("./dist/public.d.ts");
    expect(Object.keys(manifest.publishConfig.exports)).not.toContain("./testing");
  });

  it("has the metadata npm shows, MIT and provenance", () => {
    expect(manifest.license).toBe("MIT");
    expect(manifest.repository.directory).toBe(`packages/${name}`);
    expect(manifest.repository.url).toBe("git+https://github.com/inakilasa/lumiglot.git");
    expect(manifest.publishConfig).toMatchObject({ access: "public", provenance: true });
    expect(manifest.sideEffects).toBe(false);
    expect(manifest.files).toEqual(["dist", "README.md", "LICENSE"]);
    expect(manifest.dependencies).toBeUndefined(); // core is bundled (types only), see docs
    expect(typeof manifest.private).toBe("boolean");
  });

  it("ships the repository LICENSE", () => {
    expect(read(`packages/${name}/LICENSE`)).toBe(read("LICENSE"));
  });

  it("has a README with one example (run by scripts/check-packages.mjs)", () => {
    const readme = read(`packages/${name}/README.md`);
    expect(readme.match(/```ts\n/g)).toHaveLength(1);
    expect(readme).toContain(`npm install @lumiglot/${name}`);
  });
});

describe("publish-npm.yml guards", () => {
  it("starts only by hand, from main, and is off without NPM_PUBLISH_ENABLED", () => {
    expect(workflow).toMatch(/^on:\n {2}workflow_dispatch:/m);
    expect(workflow).not.toMatch(/^\s+(push|pull_request|schedule|release):/m);
    expect(jobBlock("check")).toContain("vars.NPM_PUBLISH_ENABLED == 'true'");
    expect(jobBlock("check")).toContain("github.ref == 'refs/heads/main'");
  });

  it("defaults to a dry run and publishes only when it is switched off", () => {
    expect(workflow).toMatch(/dry_run:[\s\S]*?default: true/);
    expect(jobBlock("publish")).toContain("inputs.dry_run == false");
    expect(jobBlock("publish")).toMatch(/needs: check/);
  });

  it("gives id-token: write only to the publish job, behind an environment", () => {
    expect(workflow.match(/id-token: write/g)).toHaveLength(1);
    expect(jobBlock("publish")).toContain("id-token: write");
    expect(jobBlock("check")).not.toContain("id-token");
    expect(jobBlock("publish")).toMatch(/environment: npm-publish/);
  });

  it("uses trusted publishing: no token, no secret, publish only with --dry-run in check", () => {
    expect(workflow).not.toMatch(/secrets\.|NPM_TOKEN|NODE_AUTH_TOKEN|_authToken|npm login/i);
    const checkPublish = jobBlock("check")
      .split("\n")
      .filter((line) => /\bpublish\b/.test(line) && !/^\s*#/.test(line));
    expect(checkPublish.length).toBeGreaterThan(0);
    for (const line of checkPublish) expect(line).toContain("--dry-run");
    expect(jobBlock("publish")).toContain("--provenance");
    expect(jobBlock("check")).toContain("check-packages.mjs --publishable");
  });

  it("never runs from a pull request or releases by itself (release.yml stays npm-free)", () => {
    expect(read(".github/workflows/release.yml")).not.toMatch(/publish-npm/);
  });
});
