import { execFileSync } from "node:child_process";

/** Build the extension for the tests: it grants the local test origin up front (see wxt.config.ts). */
export default function build(): void {
  execFileSync("pnpm", ["--filter", "@lumiglot/extension", "build:e2e"], { stdio: "inherit" });
}
