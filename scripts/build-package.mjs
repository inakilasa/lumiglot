// Builds one library package for npm (M10-T3): ESM JavaScript + .d.ts in <package>/dist.
// Usage: node scripts/build-package.mjs packages/subtitles
// The apps keep using the TypeScript source; dist is only for npm and is git-ignored.
// How: stage the files reachable from src/public.ts in a temp folder, point the type-only
// "@lumiglot/core" import at a copy of its tiny Cue type, add ".js" to relative imports
// (Node ESM needs it; the sources must use double quotes and no ".js" or index imports,
// which biome and the tsconfig already enforce), then compile with the repo's TypeScript. No bundler, no new dependency.
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(import.meta.dirname, "..");
const IMPORT_RE = /(\bfrom\s+|\bimport\s*\(\s*|\bimport\s+)"([^"]+)"/g;

/** Rewrites one source file's imports. Returns the new text and the relative files it needs. */
export function rewriteImports(text, fileRel) {
  const needs = [];
  if (/\b(from|import)\s*\(?\s*'/.test(text)) throw new Error(`${fileRel}: use double quotes`);
  const out = text.replace(IMPORT_RE, (whole, lead, spec) => {
    if (spec === "@lumiglot/core") {
      const rel = relative(dirname(fileRel), "cue");
      return `${lead}"${rel.startsWith(".") ? rel : `./${rel}`}.js"`;
    }
    if (spec.startsWith("@lumiglot/")) throw new Error(`${fileRel} imports ${spec}: not bundled`);
    if (!spec.startsWith(".")) return whole; // a real dependency: stays as is
    if (spec.endsWith(".json")) throw new Error(`${fileRel} imports JSON ${spec}`);
    if (spec.endsWith(".js")) throw new Error(`${fileRel}: import ${spec} without the extension`);
    needs.push(join(dirname(fileRel), spec));
    return `${lead}"${spec}.js"`;
  });
  return { out, needs };
}

function stageSources(pkgDir, stage) {
  const seen = new Set();
  const queue = ["public"];
  while (queue.length > 0) {
    const name = queue.pop();
    if (seen.has(name)) continue;
    seen.add(name);
    const text = readFileSync(join(pkgDir, "src", `${name}.ts`), "utf8");
    const { out, needs } = rewriteImports(text, `${name}.ts`);
    mkdirSync(dirname(join(stage, "src", `${name}.ts`)), { recursive: true });
    writeFileSync(join(stage, "src", `${name}.ts`), out);
    queue.push(...needs);
  }
  cpSync(join(root, "packages/core/src/cue.ts"), join(stage, "src/cue.ts"));
  return [...seen];
}

function compile(stage) {
  const tsconfig = {
    extends: join(root, "tsconfig.base.json"),
    compilerOptions: {
      noEmit: false,
      declaration: true,
      rootDir: "src",
      outDir: "out",
      types: [],
      lib: ["ES2023", "DOM"], // TextEncoder only; no DOM type reaches the public .d.ts
      moduleResolution: "bundler",
    },
    include: ["src/public.ts"],
  };
  writeFileSync(join(stage, "tsconfig.json"), JSON.stringify(tsconfig));
  execFileSync(join(root, "node_modules/.bin/tsc"), ["-p", stage], { stdio: "inherit" });
}

export function build(pkgDirRel) {
  const pkgDir = resolve(root, pkgDirRel);
  const stage = mkdtempSync(join(tmpdir(), "lumiglot-build-"));
  try {
    const files = stageSources(pkgDir, stage);
    compile(stage);
    rmSync(join(pkgDir, "dist"), { recursive: true, force: true });
    cpSync(join(stage, "out"), join(pkgDir, "dist"), { recursive: true });
    console.log(`${pkgDirRel}: ${files.length} modules -> dist/`);
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) build(process.argv[2] ?? "");
