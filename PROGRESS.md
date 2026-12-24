# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M8 in progress (M8-T1a, T1b, T2 merged). M7c-T4b (short-code pairing) PR open on m7c/t4b-short-code.
- Next task: M8-T2b (generic HTML5 video adapter). Pending HUMAN: M3-T8, M5-T7, M7c-T6 (now also try the short code, steps in docs/prueba-t6-pantalla-y-mando.md).
- Branch: m7c/t4b-short-code

## Last session (max 5 bullets)
- Short code: `packages/link/src/pairing/` (code, zod messages, X25519 commit-then-reveal, HKDF digits/MAC/box, shower/enterer sessions); ADR-0009 addendum says why the HKDF output seals the existing room secret instead of being it (a linked shower keeps its room).
- Relay unchanged: rendezvous room id = HKDF(code), same rooms and limits. No deploy needed for this task.
- UI: Ajustes → Dispositivos vinculados → «Mostrar un código» / «Escribir un código», six digits to compare, countdown, clear failure messages, hidden where X25519 fails.
- Tests: attack unit tests (relay in the middle, third device, changed/replayed/reflected frames, zero keys, reuse, two pairings, expiry per phase, dispose races) + known-answer test against node:crypto; e2e `code-pairing.spec.ts`; Spanish shots spec `code-pairing-shots.spec.ts` (SHOTS_DIR).
- Reviews (security PASS, code review) done, fixes applied.

## Blockers (needs human)

## Notes for next session (max 5 bullets)
- Not tried on a real iPhone/iPad: X25519 support on the maintainer's iOS version is unknown (the app says so and keeps QR if missing).
- Full e2e: 2 flaky QR-pairing setups ("Cannot reach the link server", passed on retry); likely the local relay's per-client connection limit, since every test shares one address. If it grows, give the e2e relay a higher limit.
- Docker e2e runs leave node_modules linked to /work: run `pnpm install --frozen-lockfile` afterwards.
