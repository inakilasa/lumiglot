# apps/pwa rules
- React + Vite + vite-plugin-pwa. Components < 150 lines; logic goes to hooks or packages.
- State: Zustand stores in `src/state`. Persistence via `packages/core` storage API (Dexie), never IndexedDB directly.
- Mobile first: test at 360px width. Touch targets ≥ 44px. Works offline after first load.
- Subtitles render as plain text spans. Never HTML from data.
- i18n: every UI string through `t()`; add keys to `src/i18n/en.json` and `es.json`.
- UI checks: use Playwright MCP to screenshot the changed screen at 360px and 1024px before finishing.
