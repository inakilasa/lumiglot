import { execFileSync } from "node:child_process";
import { writeOwnAudioFixtures } from "./own-audio";

/** Build the extension for the tests: it grants the local test origin up front (see wxt.config.ts). */
export default function build(): void {
  writeOwnAudioFixtures();
  for (const script of ["build:e2e", "build:e2e:closed"]) {
    execFileSync("pnpm", ["--filter", "@lumiglot/extension", script], { stdio: "inherit" });
  }
}
