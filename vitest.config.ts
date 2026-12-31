import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "packages/*/src/**/*.test.ts",
      "apps/*/src/**/*.test.ts",
      "apps/*/*.test.ts",
      "tests/**/*.test.ts",
    ],
    // Stylesheets used as text (apps/extension/src/overlay/look.ts): Vitest empties them otherwise.
    css: { include: [/packages\/ui\/styles\//] },
    passWithNoTests: true,
  },
});
