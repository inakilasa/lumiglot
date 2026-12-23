# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M8 in progress. M8-T1a merged. M8-T1b (modes, word panel, saving, options, permission-prompt fix) PR open on m8/t1b-modes-word-panel.
- Next task: M8-T2 (YouTube adapter). Pending HUMAN: M3-T8, M5-T7, M7c-T6; optional M7c-T4b.
- Branch: m8/t1b-modes-word-panel

## Last session (max 5 bullets)
- Extension: modes via packages/nlp, word panel + saving, options page, background owns dictionary/frequency data (copied by wxt hook, not web-accessible) and answers the content script by message; closed shadow root in real builds.
- `lookupSelection` moved from apps/pwa to packages/nlp (clean move). PWA e2e green (1 flaky, screen-mode black view, passed on retry).
- turnOn: popup writes `pending:<origin>` before asking; background finishes on permissions.onAdded, undoes on onRemoved/startup (tested with fakes; a real prompt was not tested).
- Reviews done (code + security); fixes applied.
- Dependabot minimatch/glob: only via vite-plugin-pwa -> workbox-build (PWA build-time devDependency; not in PWA or extension bundles). Candidate for a separate lockfile/override PR; not done here.

## Blockers (needs human)

## Notes for next session (max 5 bullets)
- Not run in Firefox (build + web-ext lint only; only the known zod DANGEROUS_EVAL warnings). Firefox: permissions.request is now called in the click's own turn.
- PWA cannot import the exported file by itself (importBackup replaces everything; no merge/import screen). M8-T5 needs a merge import.
- Known: some functions exceed 50 lines (createController, createPanel, start in overlay.ts); a page capture-phase listener can still see that keys/clicks happened in the box (not their content).
- Docker e2e runs leave node_modules linked to /work: run `pnpm install --frozen-lockfile` afterwards.
