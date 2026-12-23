import { execFileSync } from "node:child_process";

/** Build the extension for the tests: it grants the local test origin up front (see wxt.config.ts). */
export default function build(): void {
  for (const script of ["build:e2e", "build:e2e:closed"]) {
    execFileSync("pnpm", ["--filter", "@lumiglot/extension", script], { stdio: "inherit" });
  }
}
