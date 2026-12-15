// PostToolUse: format + lint ONLY the edited file. Feeds back max 30 lines (token-cheap).
import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const input = JSON.parse(readFileSync(0, "utf8") || "{}");
const file = input?.tool_input?.file_path;
if (!file || !/\.(ts|tsx|js|mjs|cjs|json|jsonc|css)$/.test(file)) process.exit(0);
if (!existsSync("package.json") || !existsSync("node_modules/.bin/biome")) process.exit(0);

const r = spawnSync("node_modules/.bin/biome", ["check", "--write", "--no-errors-on-unmatched", file], { encoding: "utf8" });
if (r.status === 0) process.exit(0);

const out = `${r.stdout}\n${r.stderr}`.trim().split("\n").slice(-30).join("\n");
process.stderr.write(`Biome found issues in ${file} (fix them):\n${out}\n`);
process.exit(2); // exit 2 = feedback to Claude
