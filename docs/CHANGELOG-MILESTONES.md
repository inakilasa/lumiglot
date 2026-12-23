# Milestone changelog (5 lines per milestone)

## M0 · Foundations — 2026-12-15
- pnpm monorepo (8 packages + PWA/extension), TypeScript 7 strict, Biome 2.6, Vitest 5, Playwright 1.66; `pnpm verify` = typecheck + lint + tests + architecture rules.
- dependency-cruiser enforces ARCHITECTURE.md layering (fixture test proves each rule fires).
- CI hardened: every action pinned to a commit SHA, read-only default permissions, tests guard both; CodeQL, Scorecard, Dependabot.
- Installable offline PWA shell with strict CSP and en/es i18n; e2e checks installability, offline and CSP.
- Demo deployed to GitHub Pages: https://inakilasa.github.io/lumiglot/ · repo settings (protection, secret scanning, PVR) applied via API.

## M1 · Subtitles core — 2026-12-15
- Tolerant SRT/VTT parser + serializer with hard limits (2 MB, 10k cues), linear-time regexes; 10 malformed fixtures + fast-check round-trips.
- Cue time math: offset, fps drift (23.976↔25), two-point drift fit, O(log n) lookup.
- Bilingual alignment: offset estimation + banded Gale–Church DP (1:1…1:3), 100% on 3 synthetic fixture pairs, bounded on hostile timings.
- Storage: Dexie schema (6 tables) with zod validation, versioned migrations, export/import tested with fake-indexeddb.
- `Cue` and storage types now live in `@lumiglot/core`.

## M2 · Catalog & subtitle providers — 2026-12-16
- ADR-0002 accepted: TMDB called from the browser; OpenSubtitles through a project-run, stateless Cloudflare Worker relay (`apps/relay`, no keys or logs, self-hostable).
- Providers: TMDB catalog (search/details/episodes), OpenSubtitles (search/download/login), manual .srt/.vtt upload with encoding detection.
- Core: `ProviderCtx` secrets/optional secrets, best-track picker (downloads, rating, SDH, fps, runtime fit).
- Settings screen: user keys in a separate local database (never in backups), test/remove, OpenSubtitles login token; CSP limited to TMDB + relay.
- All fixtures hand-written from API specs; real-key checks pending with the maintainer.

## M3 · MVP second screen — 2026-12-16 (release v0.1 pending, M3-T8 human)
- Watch flow: TMDB search → film or episode → ranked OpenSubtitles tracks or own upload; relay verified with real keys.
- Player: phone-side clock with tap-to-sync, ±0.5 s, jump to h/min/s, wake lock; previous + current line, large type.
- Tap a word to freeze the line; tap a second word for a phrase; save with line, title and time; "Saved" screen.
- Level highlighting (English): bundled top-25k film-subtitle frequency list (CC BY-SA 4.0, `data/en`), CEFR → rank cutoff; display preferences (size, highlight, previous line).
- e2e happy path (film → sync → save → review), README "Try it" + demo placeholder.

## M4 · Level engine, priorities, review — 2026-12-16
- English language pack without dependencies: tokenizer, rule-based lemmatizer (239/240 on fixture), `LanguagePack` interface; highlighting by lemma rank.
- Multi-word expressions (phrasal verbs incl. separable, idioms, collocations; 103/104 recall) and priority categories (irregular verbs, slang, false friends en→es, tense patterns), all hand-written lists.
- Known-word model per lemma (placement, marks, reviews, exposure) + 3-minute placement test screen.
- FSRS review screen (ts-fsrs, MIT) and Anki export: import text + `.apkg` built by a small own SQLite/zip writer (no WASM, CSP unchanged).
- Difficulty badge per track (unknown-word ratio, words/min, slang density). Tasks run as separate sessions per roadmap model (Sonnet/Opus).

## M5 · Auto-sync by listening — 2026-12-19 (release v0.2 pending, M5-T7 human)
- Spikes + ADRs: VAD/envelope alignment (ADR-0003, 30 s blind lock, 0 wrong in 180) and on-device Whisper tiny via transformers.js (ADR-0004, provisional until the phone benchmark).
- `SyncEngine.locate`: envelope lock policy + ASR confirmation with decoys/persistence safeguards (0 wrong locks in 840 bench trials).
- `SyncEngine.follow`: media clock, 30 s re-checks with dead-band, freeze/resume on pauses, fps rate drift, ASR on suspects, narrowed relocate on `lost`; benches show no correction worse than none.
- Phone player: mic at 16 kHz with privacy notice, indicator, stop/auto-stop, battery-saver interval; manual sync stays as fallback.
- Model hosted on our origin (fetched + SHA-256 verified at Pages build), verifying cache, opt-in ~81 MB download; CSP adds only `'wasm-unsafe-eval'`. Not yet tested on real phones.

## M6 · Dual & progressive subtitles — 2026-12-20
- Native-language track: fetched (OpenSubtitles via relay or upload) for the profile's native language and aligned to the target track with the M1 bilingual aligner; stored with the track (backward-compatible schema).
- Player dual view: native line under the target line, modes always / blur / tap to reveal / off; hidden text stays out of screen readers until revealed, keyboard-operable.
- Auto-progression (`autoNativeMode`): A1–A2 always, B1–B2 blur, C1–C2 hidden, one step stricter on lines with nothing above your level; "auto" is the default, a manual choice persists.
- Works with word tap/save, highlighting and listening sync; e2e 18/18.

## M7 · Offline dictionary — 2026-12-21
- Maintainer decision: the LLM layer is deferred to a future version (ROADMAP "Later", ids LLM-T*); v1 stays local, free and key-less.
- ADR-0005: FreeDict eng-spa 2026.12.07 (WikDict/Wiktionary, CC BY-SA 4.0), pinned by SHA-512; Kaikki rejected (rolling, unpinnable).
- `data/en-es/dictionary.json` (11,766 headwords, 438 KB gzip) built by a reproducible script; zod-validated loader; covers 85 % of the top-5k lemmas and 65 % of our expressions.
- Word panel shows part of speech + Spanish glosses and known expressions, offline, with visible CC BY-SA attribution (replaces "dictionary coming soon").
- Follow-ups: gloss in Saved list / Anki export; other native languages show a notice for now.

## M7b · Watch view from real use — 2026-12-22
- Maintainer feedback after watching with the phone next to the TV: manual jump to the minute works, listening did not lock.
- Glossary strip under the subtitles: the last two highlighted (above-level) words with their offline gloss, kept after the line goes, oldest out first.
- Focus view: pure black, only subtitles + glossary; tap a word for details, tap empty space to show the controls for a while. Manual on/off, never on by itself (T4).
- On-device sync diagnostics (mic level, speech %, envelope margins, ASR reasons, findings) + plain-text "copy report"; no audio stored or sent.
- "Identify again" (T5): rejects a wrong lock, holds the subtitles until a new lock over the whole film; the rejected position needs stronger evidence; the report keeps every lock and rejection.
- Text-first locate (T6, ADR-0006): words are searched over the whole subtitle track from the first seconds. Bench on real Whisper tiny output: clean speech locks at a median 8 s (was 45 s), 0 wrong scenes in 1,152 trials with the model (was 264). Without the model it is still slow and sometimes wrong.
- Speech model in a worker (T7): longest frame gap 2,250 ms -> 17 ms on a desktop; WebGPU only when measured correct and faster on the device. Search view (T8): words heard, ranked moments on the film's timeline, the winner stays.
- Moonshine tiny for English films (T9, ADR-0007): 55 MB, MIT, about half Whisper's memory peak, windows cost what they last; on the text bench 0 wrong scenes and sooner locks than Whisper. Other languages keep Whisper; an installed Whisper keeps working.
- Model choice (T10, ADR-0008): before any download the app estimates which speech model fits the device and offers it with the reason; "sound pattern only" is a valid answer.
- iPhone hotfixes after the maintainer's report that Safari killed the page on an iPhone 13 with the model in use: #92 contains it (no model loads until Start, no automatic WebGPU, a crash guard stops repeats); #93 measures the model's memory, shortens its time in memory and records the last stage a killed page reached. #93 states it does not lower the peak, and its numbers are headless Chromium, not iOS Safari. The cause was never isolated.
- Closed. Still unmeasured on real devices: a real phone next to a real TV, and the iPhone 13 with the T9/T10 models. The maintainer's report decides what comes next.

## M7c · Subtitle modes and linked devices — 2026-12-23 (real-device test T6 pending)
- Subtitle modes (T1, #98): original; + the line in the learner's language; + only the words probably above the learner's level, translated. Pure logic in `packages/nlp`, shared by every surface; a missing mode keeps the old behaviour exactly.
- Linked devices (T2, #99): ADR-0009 and the pure `packages/link` (roles source / screen / remote, versioned zod protocol, shared film clock, expiring commands, reconnection state machine, end-to-end encryption with WebCrypto only).
- Relay rooms (T3, #100): a hibernating Durable Object room and a browser transport adapter in `packages/link-relay`. The relay change needs a deploy by the maintainer; T4's goodbye forwarding too (PROGRESS.md).
- Pairing (T4, #102): QR, in-app scanner or pasted link, no accounts. The short code is split into T4b (optional, not done).
- Screen mode and phone as source (T5a, #103); last-lines list on the phone, "use it here" for a second tab and a big fitted subtitle screen (T5b, #104).
- Not verified on real devices: iPhone, iPad and TV together (T6, human, `docs/prueba-t6-pantalla-y-mando.md`). Tests so far are unit and Playwright with two browser contexts.
