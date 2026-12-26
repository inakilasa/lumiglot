// Proves the npm packages work for a stranger (M10-T3): build, pack, look inside, install the
// tarballs in an empty project, run the README example with plain Node and type-check it with
// strict TypeScript. Never publishes. Usage: node scripts/check-packages.mjs  (about 5 s)
// With --publishable it also fails while a package is still `private: true` (publish workflow).
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const PACKAGES = ["subtitles", "sync"];
const ALLOWED =
  /^package\/(package\.json|README\.md|LICENSE|dist\/([\w-]+\/)*[\w-]+(\.d)?\.ts|dist\/([\w-]+\/)*[\w-]+\.js)$/;
const FORBIDDEN_TEXT = [
  /\/home\//,
  /\/tmp\//,
  /lumiglot-build/,
  /sourceMappingURL/,
  /npm_[A-Za-z0-9]{20,}/,
  /gh[pousr]_[A-Za-z0-9]{20,}/,
  /BEGIN [A-Z ]*PRIVATE KEY/,
];

const run = (cmd, args, cwd, quiet = false) =>
  execFileSync(cmd, args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", quiet ? "pipe" : "inherit"],
  });
const fail = (message) => {
  throw new Error(`check-packages: ${message}`);
};

function packOne(name, packDir) {
  // `pnpm pack` runs the package's prepack script, which builds dist first.
  run("pnpm", ["pack", "--pack-destination", packDir], join(root, "packages", name));
  const tarball = readdirSync(packDir).find((f) => f.startsWith(`lumiglot-${name}-`));
  if (!tarball) fail(`no tarball for ${name}`);
  return join(packDir, tarball);
}

function inspectTarball(tarball) {
  const files = run("tar", ["-tzf", tarball]).split("\n").filter(Boolean);
  const unexpected = files.filter((f) => !ALLOWED.test(f));
  if (unexpected.length > 0) fail(`unexpected files in ${tarball}: ${unexpected.join(", ")}`);
  for (const must of ["package/package.json", "package/README.md", "package/LICENSE"]) {
    if (!files.includes(must)) fail(`${must} missing from ${tarball}`);
  }
  for (const file of files.filter(
    (f) => f.endsWith(".js") || f.endsWith(".ts") || f.endsWith(".json"),
  )) {
    const text = run("tar", ["-xzOf", tarball, file]);
    const hit = FORBIDDEN_TEXT.find((re) => re.test(text));
    if (hit) fail(`${file} matches ${hit}`);
    if (
      file.startsWith("package/dist/") &&
      /(from|import)\s*\(?\s*["'`]@lumiglot\/|workspace:/.test(text)
    ) {
      fail(`${file} still points at another workspace package`); // an import the build did not rewrite
    }
  }
  const manifest = JSON.parse(run("tar", ["-xzOf", tarball, "package/package.json"]));
  if (JSON.stringify(manifest).includes("workspace:"))
    fail(`${manifest.name}: workspace: left in package.json`);
  if (manifest.dependencies && Object.keys(manifest.dependencies).length > 0)
    fail(`${manifest.name}: unexpected dependencies`);
  console.log(`${manifest.name}@${manifest.version}: ${files.length} files, ok`);
}

function readmeExample(name) {
  const readme = readFileSync(join(root, "packages", name, "README.md"), "utf8");
  const match = /\n## Example\n[\s\S]*?```ts\n([\s\S]*?)```/.exec(readme);
  if (!match) fail(`${name}/README.md has no \`\`\`ts example`);
  return match[1];
}

function typeCheck(project, resolution) {
  const tsconfig = {
    compilerOptions: {
      strict: true,
      noUncheckedIndexedAccess: true,
      exactOptionalPropertyTypes: true,
      module: resolution === "nodenext" ? "nodenext" : "esnext",
      moduleResolution: resolution,
      target: "es2023",
      lib: ["ES2023", "DOM"],
      types: [],
      noEmit: true,
      skipLibCheck: false,
      allowImportingTsExtensions: true,
    },
    include: ["*.ts"],
  };
  writeFileSync(join(project, "tsconfig.json"), JSON.stringify(tsconfig));
  run(join(root, "node_modules/.bin/tsc"), ["-p", project], project);
}

function installAndRun(tarballs, project) {
  writeFileSync(
    join(project, "package.json"),
    JSON.stringify({ name: "stranger", private: true, type: "module" }),
  );
  run(
    "npm",
    ["install", "--offline", "--no-audit", "--no-fund", "--ignore-scripts", ...tarballs],
    project,
  );
  for (const name of PACKAGES)
    writeFileSync(join(project, `example-${name}.ts`), readmeExample(name));
  for (const name of PACKAGES) {
    const out = run("node", [`example-${name}.ts`], project);
    console.log(`${name} README example prints: ${out.trim().split("\n")[0]}`);
  }
  typeCheck(project, "nodenext");
  typeCheck(project, "bundler");
  console.log("README examples: run with Node, strict type-check ok (nodenext + bundler)");
  const hidden = `import "@lumiglot/sync/testing";\n`;
  writeFileSync(join(project, "hidden.mjs"), hidden);
  try {
    run("node", ["hidden.mjs"], project, true);
  } catch (error) {
    if (String(error.stderr ?? error.message).includes("ERR_PACKAGE_PATH_NOT_EXPORTED")) return;
    fail(`importing @lumiglot/sync/testing failed for another reason: ${error.message}`);
  }
  fail("@lumiglot/sync/testing must not be importable from the package");
}

function requirePublishable() {
  for (const name of PACKAGES) {
    const manifest = JSON.parse(readFileSync(join(root, "packages", name, "package.json"), "utf8"));
    if (manifest.private === true)
      fail(`${manifest.name} is still "private": true (see docs/publicar-npm.md)`);
  }
}

if (process.argv.includes("--publishable")) requirePublishable();
const work = mkdtempSync(join(tmpdir(), "lumiglot-check-"));
try {
  const packDir = join(work, "packs");
  const project = join(work, "stranger");
  mkdirSync(packDir);
  mkdirSync(project);
  const tarballs = PACKAGES.map((name) => packOne(name, packDir));
  for (const tarball of tarballs) inspectTarball(tarball);
  installAndRun(tarballs, project);
  console.log("check-packages: all good");
} finally {
  rmSync(work, { recursive: true, force: true });
}
