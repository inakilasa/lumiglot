# packages/core rules
- Pure TypeScript. No DOM, no fetch, no Date.now() without injection (pass a clock). Deterministic and fully unit-tested.
- Public API exported only from `src/index.ts`. Changing it = update ARCHITECTURE.md.
- Property-based tests (fast-check) for parsers and time math.
