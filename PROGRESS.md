# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- M9-T1 (shadowing) done on branch `m9/t1-shadowing`, PR open. Next: M9-T1b (shadowing from the player's recent lines) or M9-T2.
- M8b-T4a/b/c ON HOLD: they wait for the maintainer (Kodi add-on licence, see Blockers, and a check on a real Kodi). Marked in ROADMAP.
- Pending HUMAN: M3-T8, M5-T7, M7c-T6, M8-T7, M8b-T5, real YouTube/Jellyfin tries (`docs/prueba-m8b-t2-jellyfin.md`), M8-T4 real tab capture, M8-T2c frames, M8-T5a, M8-T5b, and now `docs/prueba-m9-t1-repetir.md` on the iPhone 13.

## Last session (max 5 bullets)
- ADR-0019: shadowing compares "words understood" (text), never a pronunciation score; `compareSpokenLine` in `@lumiglot/nlp` (LCS; case/accents/punctuation/apostrophes/English contractions/numbers 0–10 folded; numbers it cannot judge are "unchecked").
- PWA `apps/pwa/src/shadow`: "Practise aloud" on each saved word → line, optional local `speechSynthesis` voice (remote-only voices refused), record ≤ 15 s of 16 kHz PCM in memory (shared mic source, no MediaRecorder), listen in a fresh AudioContext, auto-compare with the app's model (one call at a time, disposed after).
- No model: record/listen only; download offered in a collapsed note, never automatic. Mic released on stop/limit/page hidden/unmount; take dropped on line/screen change.
- Reviews applied (code + security PASS): takes dropped on unmount, voice silenced before recording and on line change, a new transcription waits for the previous model call, one record/stop button keeps focus, permanent live region.
- e2e: `e2e/shadowing.spec.ts` (fake mic + fake model + stubbed voices); shots `e2e/shadowing-shots.spec.ts` with SHOTS_DIR.

## Blockers (needs human)
- Kodi add-on licence (ADR-0018): is a Python Kodi add-on forced to GPL? Official Kodi repo, or only a zip / own repo? Until decided, T4 stays on hold (MIT like the repo). Also: allow the relay origin `kodi-addon://service.lumiglot` and deploy it at T4b.
- OpenSubtitles terms (API + site) could not be read by automated tools. Until a person reads them, saving a TV subtitle file is offered ONLY for the user's own uploads (ADR-0016; `EXPORT_ALLOWED_PROVIDERS` in `apps/pwa/src/export/policy.ts`).
- Terms of Prime Video, Disney+, Max/HBO Max and Filmin must be read by a person in a browser; until then all four are refused (ADR-0015).

## Notes for next session (max 5 bullets)
- Shadowing is not tried on a real iPhone: memory with Moonshine on short takes, playback volume after the mic, Safari's voices (`localService`) are unknown until `docs/prueba-m9-t1-repetir.md`.
- No React test renderer in the repo: the shadowing hooks are covered by e2e only (recorder, voices, PCM and comparison have unit tests).
- At M8-T7: replace `EXTENSION_PUBLIC_KEY`/`EXTENSION_ID`, add the store origin to the relay and deploy it, change the gecko id from `.invalid` (see PUBLICAR.md).
- Kodi T4a: check first that `websocket-client` (Apache-2.0) still supports Python 3.8; HKDF via pycryptodome as `crypto.ts`.
- Docker e2e runs leave node_modules linked to /work: run `pnpm install --frozen-lockfile` afterwards.
