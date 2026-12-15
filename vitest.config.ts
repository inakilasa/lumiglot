import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "packages/*/src/**/*.test.ts",
      "apps/*/src/**/*.test.ts",
      "apps/*/*.test.ts",
      "tests/**/*.test.ts",
    ],
    passWithNoTests: true,
  },
});
