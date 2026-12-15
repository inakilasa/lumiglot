# Milestone changelog (5 lines per milestone)

## M0 · Foundations — 2026-12-15
- pnpm monorepo (8 packages + PWA/extension), TypeScript 7 strict, Biome 2.6, Vitest 5, Playwright 1.66; `pnpm verify` = typecheck + lint + tests + architecture rules.
- dependency-cruiser enforces ARCHITECTURE.md layering (fixture test proves each rule fires).
- CI hardened: every action pinned to a commit SHA, read-only default permissions, tests guard both; CodeQL, Scorecard, Dependabot.
- Installable offline PWA shell with strict CSP and en/es i18n; e2e checks installability, offline and CSP.
- Demo deployed to GitHub Pages: https://inakilasa.github.io/lumiglot/ · repo settings (protection, secret scanning, PVR) applied via API.
