# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M8 in progress (M8-T1a, T1b, T2, T2b, T2c, T4, T5a merged; T3 dropped, ADR-0012).
- M8-T5b (add the extension's saved words to the PWA, merging) done on branch `m8/t5b-merge-import`, PR open.
  Next: M8-T4b (popup polish), M8-T6 (permissions review), M7c-T7.
- Pending HUMAN: M3-T8, M5-T7, M7c-T6, real YouTube/Jellyfin tries, M8-T4 real tab capture, M8-T2c
  frames, M8-T5a with the real phone, M8-T5b (`docs/prueba-m8-t5b-importar.md`).

## Last session (max 5 bullets)
- Core `storage/merge-saved.ts`: `parseWordsFile` (zod envelope, rows validated one by one, unreadable counted, other backup tables ignored), pure `planMerge`/`completeSaved`, `previewMerge`, `mergeSaved` (one Dexie transaction, cap 50 000).
- Key = saved-item id (`lang:sha256(fingerprint)`, same in extension and PWA). Existing word keeps text, line, date and card; only a missing note/title/time is filled.
- PWA `saved/ImportWords.tsx` on the Saved screen: pick file → summary (new / already saved / not readable) → confirm or cancel → result. Size checked before reading (50 MB), text only.
- The PWA has NO "restore backup" screen (only core `importBackup`), so there is nothing to confuse; a full backup picked here adds only its words and says so.
- Extension options hint now says how to take the words to the phone. Checks: pnpm verify green; Docker e2e (PWA) green.

## Blockers (needs human)
- None.

## Notes for next session (max 5 bullets)
- A real service-worker stop is untested: Playwright could not stop the extension's worker
  (`stopAllWorkers`, `Target.closeTarget`, serviceworker-internals). Restore path: `storage.session` + `onOwnerChange`.
- The ext e2e config now also builds the PWA and starts the relay (+~1 min); a split into two CI jobs is proposed in the PR.
- At M8-T7 (store): replace `EXTENSION_PUBLIC_KEY`/`EXTENSION_ID` with the dashboard's and add that origin to the relay.
- Generic adapter: a video whose metadata loads after the box is built may report no time (seen in e2e; tests wait for readyState).
- Docker e2e runs leave node_modules linked to /work: run `pnpm install --frozen-lockfile` afterwards.
