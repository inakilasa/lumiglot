# @lumiglot/pwa

Mobile-first second-screen PWA (React + Vite + vite-plugin-pwa). Rules: [CLAUDE.md](CLAUDE.md).

- `pnpm dev:pwa` — dev server on http://localhost:5173 (no CSP in dev: Vite HMR needs inline code).
- `pnpm --filter @lumiglot/pwa build` — production build in `dist/` with service worker, manifest and strict CSP (`csp.ts`).
- `pnpm e2e` — installability, offline and CSP checks in Chromium.
- UI strings: `src/i18n/en.json` + `es.json` (same keys, enforced by types and tests).

<img src="../../docs/screenshots/pwa-360.png" width="240" alt="PWA shell at 360px">
