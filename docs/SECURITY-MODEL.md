# Security model

## Assets
User vocabulary & history (personal), user API keys, microphone audio, the user's browser session on streaming sites (extension), the repo/CI supply chain.

## Threats → controls
| Threat | Control | Where enforced |
|---|---|---|
| XSS via subtitle/provider/LLM text | Render as text only; strict CSP (no inline script, no eval); lint rule bans innerHTML/dangerouslySetInnerHTML | Biome rule, code-reviewer, security-auditor |
| Prompt injection inside subtitles | Data in delimited blocks, fixed system prompt, schema-only JSON output (zod), LLM has no tools, output only displayed | packages/llm + red-team fixtures (LLM-T2, deferred) |
| API key leak | Keys in a separate IndexedDB (`lumiglot-keys`), never in backups/URLs/logs/errors, masked inputs never echo stored values, each key sent only to its own host, "delete all keys" button; OpenSubtitles password used once for a token, never stored | core `openKeyStore`, ProviderCtx.getSecret, tests + e2e |
| Relay abuse / key exposure (ADR-0002) | Relay holds no keys; user credentials forwarded only to the API host; allowlisted routes with zod-validated bodies; download hosts re-checked on each redirect (max 2); `no-store` subrequests; CORS origin allowlist (not auth: abuse bounded by free-plan quota); no cookies, size caps, timeout; Workers logs/traces/logpush off | apps/relay tests + security-auditor |
| Malicious subtitle file (DoS) | Size and cue limits, linear-time parsing, fuzz/property tests | packages/subtitles |
| Audio privacy | ASR on device; no network calls from sync package (dep rule); visible mic indicator; auto-stop | dependency-cruiser + UI |
| Over-privileged extension | Minimal permissions, optional host permissions, tabCapture only on user gesture, sender checks on messages | ADR + security-auditor |
| DRM / ToS breach | Never read streams; only visible captions or tab audio | apps/extension/CLAUDE.md |
| Tampered model files | Pinned hashes for downloaded ASR models | packages/sync |
| Supply chain | Lockfile, Dependabot, pinned action SHAs, CodeQL, OpenSSF Scorecard, npm provenance, minimal deps | .github/ |
| Malicious PR / workflow abuse | No `pull_request_target` with PR checkout; least-privilege `permissions`; AI workflows only for trusted authors; approval for first-time contributors | .github/workflows |
| Agent mistakes | Claude Code deny rules (secrets, force push, curl, publish), Stop hook (verify), reviewer subagents, human gate per milestone | .claude/ |

## Reporting
See SECURITY.md (GitHub private vulnerability reporting).

## PWA Content-Security-Policy (M0-T5)
- Defined in `apps/pwa/csp.ts`, injected as a `<meta>` tag in production builds only (Vite dev needs inline code).
- Meta CSP cannot set `frame-ancestors` or other header-only directives; static hosting (GitHub Pages) cannot add headers. Add them as HTTP headers if the app moves to a host that allows it.
- `style-src 'self'`: no inline `style=` attributes or injected `<style>`; use CSS classes. Never add `unsafe-inline`/`unsafe-eval`.
- `connect-src 'self'`: each external provider/LLM host is added explicitly, with an ADR.

## Microphone (M5-T5)
- The mic is requested only after a tap on "Start listening" and, the first time, after the on-device privacy notice ("processed on this phone, never sent anywhere"). Consent is kept in `localStorage` (`lumiglot.mic`, validated on read; anything unexpected = not consented).
- A visible "Listening" indicator and a Stop button show while the mic is open. All tracks are stopped and the AudioContext closed on stop, unmount, `visibilitychange` to hidden (screen lock, tab switch), when the audio track ends, when locating gives up (3 min) and after 10 min of film pause.
- On-device ASR (M5-T6b) adds only `'wasm-unsafe-eval'` to `script-src` (WebAssembly compile; no eval, no `blob:`). The onnxruntime factory `.mjs` is loaded by URL from our origin without a hash check (same trust as app JS); model files and the WASM binary are SHA-256 verified on every read. Transcription runs on the main thread, so Stop can lag a few seconds while a window is being transcribed.
- Capture runs in an AudioWorklet loaded from the same-origin file `mic-worklet.js` (public/): the strict CSP is unchanged (`script-src 'self'`; no `blob:`, no `unsafe-*`). getUserMedia needs no CSP directive.
- Permissions-Policy: a `<meta>` cannot set it and GitHub Pages sends no such header, so the default policy applies (microphone allowed for the top-level page, denied to cross-origin iframes). If the app moves to a host that allows headers, send `Permissions-Policy: microphone=(self)`.
- The audio never leaves the page: no network in `@lumiglot/sync` (lint + dependency rule) and the worklet only posts to its own page.

## Backups (M1-T4)
- Backup files are untrusted: apps refuse files over `MAX_BACKUP_BYTES` (50 MB) before `JSON.parse`; `importBackup` validates with zod (row caps, total cue budget, unique ids, references, bounded JSON without `__proto__`/`constructor`/`prototype` keys) and writes in one transaction.
- `BackupError` carries paths and messages only, never the invalid values.
