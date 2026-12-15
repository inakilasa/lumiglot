# ADR-0001: Initial stack
- Status: accepted
- Date: 2026-12

## Decision
| Area | Choice | Why |
|---|---|---|
| Language | TypeScript strict | One language for PWA, extension and libs; largest contributor pool |
| Package manager | pnpm workspaces | Fast, strict, good monorepo support |
| Lint/format | Biome | One fast tool, little config, short output (cheap for agents) |
| Tests | Vitest + fast-check + Playwright | Native TS, property tests for parsers, real browser e2e |
| PWA | React + Vite + vite-plugin-pwa | Most contributors know React |
| State | Zustand | Tiny, readable |
| Storage | Dexie (IndexedDB) | Simple API, offline |
| Validation | zod | Runtime safety at boundaries, also for LLM output |
| Extension | WXT | MV3, cross-browser, Vite-based |
| ASR | transformers.js (Whisper) | On-device, WebGPU/WASM |
| SRS | ts-fsrs | Open FSRS implementation |
| Dep rules | dependency-cruiser | Enforce architecture in CI |
| Releases | release-please + conventional commits | Changelog for free |
| License | MIT | Maximum adoption |

Versions are pinned by the lockfile; verify current APIs with Context7 before using.

## Alternatives
Svelte (smaller, but fewer contributors), ESLint+Prettier (more config, noisier output), Plasmo (less active than WXT at time of decision — re-check).
