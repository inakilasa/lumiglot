# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M8 in progress. M8-T1a (WXT skeleton, adapter interface, subtitle box, popup) PR open on m8/t1a-wxt-skeleton-overlay. ROADMAP split T1 into T1a (done) and T1b (modes, word panel, saving, options).
- Next task: M8-T1b. M7c-T6 (human test of linked devices) and the iPhone 13 model check are still pending.
- Branch: m8/t1a-wxt-skeleton-overlay

## Last session (max 5 bullets)
- Extension in apps/extension: background (per-site on/off, registerContentScripts + executeScript after the popup got the per-site permission), unlisted overlay script, popup (vanilla TS), adapters in src/services (test-page only, test builds only).
- Overlay: shadow DOM host in the top layer; inside the full-screen element while full screen (Chrome makes the rest inert); placement as fractions of the video; mouse + keyboard move/resize; debounce + pagehide flush for saving.
- Builds: `build` (release, no adapter yet), `build:test` (+ test page, localhost access), `build:e2e` (grants 127.0.0.1 up front). Extension e2e: `playwright.ext.config.ts`, e2e-ext/.
- Reviews done (code + security); fixes applied.

## Blockers (needs human)

## Notes for next session (max 5 bullets)
- Not run in Firefox (build + web-ext lint only). Full screen of a bare <video> cannot show the box (no children). Per-host (not per-port) permission. zod's dead `new Function` code is in the bundles (jitless on), web-ext lints it as DANGEROUS_EVAL.
- Function-length rule: createLayout/createController are near the limit; T1b should not grow them.
