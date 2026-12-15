// Stop hook: Claude cannot finish while verify:fast is red. Output capped to save tokens.
import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const input = JSON.parse(readFileSync(0, "utf8") || "{}");
if (input.stop_hook_active) process.exit(0); // avoid infinite loops
if (!existsSync("package.json")) process.exit(0); // before M0 scaffold

const changed = spawnSync("git", ["status", "--porcelain"], { encoding: "utf8" }).stdout.trim();
if (!changed) process.exit(0); // nothing changed, nothing to verify

const r = spawnSync("pnpm", ["-s", "verify:fast"], { encoding: "utf8", env: { ...process.env, CI: "1" } });
if (r.status === 0) process.exit(0);

const out = `${r.stdout}\n${r.stderr}`.trim().split("\n").slice(-60).join("\n");
process.stderr.write(`verify:fast failed. Fix before finishing:\n${out}\n`);
process.exit(2);
