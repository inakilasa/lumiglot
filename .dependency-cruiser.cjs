// Architecture rules from docs/ARCHITECTURE.md, enforced by `pnpm deps` (part of `pnpm verify`).
/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "core-imports-nothing-internal",
      comment: "packages/core is pure domain logic: it must not import other packages or apps.",
      severity: "error",
      from: { path: "^packages/core/" },
      to: { path: "^(packages|apps)/", pathNot: "^packages/core/" },
    },
    {
      name: "packages-not-to-apps",
      comment: "Packages never import apps (dependency direction is apps -> packages).",
      severity: "error",
      from: { path: "^packages/" },
      to: { path: "^apps/" },
    },
    {
      name: "apps-not-to-other-apps",
      comment: "Apps share code through packages, never by importing each other.",
      severity: "error",
      from: { path: "^apps/([^/]+)/" },
      to: { path: "^apps/", pathNot: "^apps/$1/" },
    },
    {
      name: "provider-plugins-isolated",
      comment: "Each provider plugin folder is self-contained: share code through @lumiglot/core.",
      severity: "error",
      from: { path: "^packages/providers/src/([^/]+)/" },
      to: { path: "^packages/providers/src/", pathNot: "^packages/providers/src/$1/" },
    },
    {
      name: "sync-testing-only-in-tests",
      comment:
        "@lumiglot/sync/testing (synthetic clips, benchmark) is for tests: keep it out of app bundles.",
      severity: "error",
      from: { path: "^apps/" },
      to: { path: "^packages/sync/src/testing/" },
    },
    {
      name: "link-imports-nothing-internal",
      comment:
        "packages/link (ADR-0009) is a pure protocol: no other package, no app. Transports are injected through its port.",
      severity: "error",
      from: { path: "^packages/link/" },
      to: { path: "^(packages|apps)/", pathNot: "^packages/link/" },
    },
    {
      name: "link-testing-only-in-tests",
      comment:
        "@lumiglot/link/testing (simulated network) and the apps' *-test-kit.ts are for tests: keep them out of app bundles.",
      severity: "error",
      from: { path: "^apps/", pathNot: "(\\.test|-test-kit)\\.ts$" },
      to: { path: "^packages/link/src/testing/|^apps/.*-test-kit\\.ts$" },
    },
    {
      name: "link-relay-imports-only-link",
      comment:
        "packages/link-relay is the relay-room adapter for @lumiglot/link: it may use link and the relay URL from providers, nothing else internal, never an app.",
      severity: "error",
      from: { path: "^packages/link-relay/" },
      to: {
        path: "^(packages|apps)/",
        pathNot: "^packages/(link-relay|link|providers)/",
      },
    },
    {
      name: "no-circular",
      comment: "Circular dependencies make modules impossible to reason about in isolation.",
      severity: "error",
      from: {},
      to: { circular: true },
    },
    {
      name: "not-to-unresolvable",
      comment:
        "Every import must resolve (missing workspace dependency or typo). Vite virtual modules and Workers runtime modules (cloudflare:workers) are exempt.",
      severity: "error",
      from: {},
      to: { couldNotResolve: true, pathNot: "^(virtual|cloudflare):" },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    exclude: { path: "(^|/)(node_modules|dist|\\.output|\\.wxt|\\.cloudflare)/" },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "require", "node", "default", "types"],
      extensions: [".ts", ".tsx", ".js", ".mjs", ".cjs", ".d.ts"],
    },
  },
};
