# Security model

## Assets
User vocabulary & history (personal), user API keys, microphone audio, the user's browser session on streaming sites (extension), the repo/CI supply chain.

## Threats → controls
| Threat | Control | Where enforced |
|---|---|---|
| XSS via subtitle/provider/LLM text | Render as text only; strict CSP (no inline script, no eval); lint rule bans innerHTML/dangerouslySetInnerHTML | Biome rule, code-reviewer, security-auditor |
| Prompt injection inside subtitles | Data in delimited blocks, fixed system prompt, schema-only JSON output (zod), LLM has no tools, output only displayed | packages/llm + red-team fixtures (M7-T2) |
| API key leak | Keys only in local storage, never in URLs/logs/errors, each key sent only to its own host, "clear keys" button | ProviderCtx.getSecret, tests |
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
