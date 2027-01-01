# Roadmap (agent-executable)

Format: `- [ ] ID · title · size (S ≤1 session, M 1–2, L split first) · model · deps`
`HUMAN` = needs a person (keys, accounts, legal, publishing). Agent writes the request in PROGRESS.md and stops.
Every task is done only when its **Done when** checks pass and `pnpm verify` is green.
Milestone end = human review gate (merge PRs, try the build, adjust roadmap).

---

## M0 · Foundations (repo, quality, security baseline)
- [x] M0-T1 · Scaffold monorepo · M · sonnet · —
  pnpm workspaces, `tsconfig.base.json` (strict), Biome, Vitest, empty packages listed in ARCHITECTURE.md with `src/index.ts` + README stub.
  Done when: scripts `verify`, `verify:fast`, `build`, `test`, `e2e`, `dev:pwa`, `dev:ext` exist; `pnpm verify` green; Node version in `.nvmrc` and `engines`.
- [x] M0-T2 · Architecture rules in CI · S · sonnet · T1
  dependency-cruiser config implementing the rules in ARCHITECTURE.md, wired into `verify`.
  Done when: a deliberate forbidden import in a test fixture fails the check.
- [x] M0-T3 · CI hardening · S · sonnet · T1
  Make `.github/workflows/ci.yml` run green; pin all actions to commit SHA; `permissions: contents: read` by default.
  Done when: CI green on PR; no unpinned `uses:`.
- [x] M0-T4 · HUMAN · GitHub settings
  Enable: branch protection on main (PR + CI required), secret scanning + push protection, Dependabot alerts, private vulnerability reporting, "require approval for first-time contributors" for Actions. Add `ANTHROPIC_API_KEY` secret only if using Claude workflows.
- [x] M0-T5 · PWA shell · S · sonnet · T1
  Vite React app, installable PWA (manifest, icons placeholder, offline shell), strict CSP meta, i18n skeleton (en, es).
  Done when: Lighthouse PWA installable check passes in Playwright e2e; app loads offline after first visit.
- [x] M0-T6 · Demo deploy · S · sonnet · T5
  GitHub Pages workflow for `apps/pwa`. Done when: preview URL documented in README.

## M1 · Subtitles core
- [x] M1-T1 · SRT/VTT parser + serializer · M · sonnet · M0
  Tolerant parsing (BOM, CRLF, bad numbering, styling tags stripped), size limits (≤ 2 MB, ≤ 10k cues).
  Done when: round-trip property tests (fast-check) pass; 10 real-world malformed fixtures parse.
- [x] M1-T2 · Cue time math · S · sonnet · T1
  Offset, linear drift (fps change 23.976↔25), cue lookup by time (binary search).
  Done when: unit + property tests; lookup O(log n).
- [x] M1-T3 · Bilingual alignment · M · opus · T1
  Align two tracks by time overlap; fallback merge/split heuristics; output `AlignedPair[]` with confidence.
  Done when: ≥ 90% correct pairs on 3 fixture pairs (expected files committed).
- [x] M1-T4 · Storage layer · S · sonnet · M0
  Dexie schema from ARCHITECTURE.md, versioned migrations, JSON export/import with zod.
  Done when: export→wipe→import restores identical data (test with fake-indexeddb).

## M2 · Catalog & subtitle providers
- [x] M2-T1 · HUMAN · API keys & terms
  Create TMDB and OpenSubtitles developer keys; confirm terms for open-source client use; note limits in `docs/PROVIDERS.md`.
- [x] M2-T2 · Provider interface + template · S · sonnet · M1
  `SubtitleProvider`, `CatalogProvider`, `ProviderCtx` (secrets, rate limiter, fetch with timeout + size cap), `_template` package.
- [x] M2-T3 · TMDB catalog provider · M · sonnet · T2, T1(HUMAN)
  Search, details, seasons/episodes, external ids (IMDb). Recorded fixtures (hand-written from the OpenAPI spec for now; re-record with a real token later).
- [x] M2-T4 · Spike: browser access to subtitle APIs · S · opus · T2
  For OpenSubtitles/Subdl/Podnapisi: CORS, auth, terms. Output an ADR: direct from browser vs. optional self-hostable proxy (Cloudflare Worker).
- [x] M2-T4b · Lumiglot relay (Cloudflare Worker) · S · sonnet · T4
  Stateless OpenSubtitles relay per ADR-0002: host/path allowlist, CORS allowlist, no keys, no logs, size cap. Deploy = maintainer.
- [x] M2-T5 · OpenSubtitles provider · M · sonnet · T4b
- [x] M2-T6 · Manual upload provider · S · sonnet · T2
- [x] M2-T7 · Best-track picker · S · sonnet · T5
  Score by runtime match, fps, downloads/rating, hearing-impaired flag preference.
- [x] M2-T8 · Settings: user keys · S · sonnet · T2
  Settings screen to paste keys; stored locally; "test key" button; never logged. Show the TMDB attribution notice (docs/PROVIDERS.md).

## M3 · MVP second screen (release v0.1)
- [x] M3-T1 · Search → title → episode → track flow · M · sonnet · M2
- [x] M3-T2 · Player clock + manual sync · M · sonnet · M1
  Start/pause clock, ±0.5 s, "tap when you hear this line", jump to minute. Wake lock while playing.
- [x] M3-T3 · Subtitle view (simultaneous mode) · M · sonnet · T2
  Current + previous lines, large readable type, tap word → freeze + quick dictionary placeholder.
- [x] M3-T4 · Basic highlighting (English, frequency bands) · M · sonnet · M1
  Interim: CEFR level → frequency cutoff; highlight words above it.
- [x] M3-T5 · Save word/phrase with context · S · sonnet · M1-T4
- [x] M3-T6 · Display preferences · S · sonnet · T3
- [x] M3-T7 · e2e happy path + README GIF placeholder · S · sonnet · T1–T6
- [ ] M3-T8 · HUMAN · Release v0.1 (tag, demo URL, record GIF with phone next to TV)

## M4 · Level engine, priorities, review
- M4-T1 · English language pack · L→split · opus · M3 (frequency list in `data/en` done in M3-T4)
  Lemmatizer choice (researcher, 2026-12-16): own rule-based, no dependency. wink-eng-lite-web-model carries WordNet-derived data (licence not on our list) and ~1 MB gz; compromise is ~150 KB gz and needs POS tagging.
  - [x] M4-T1a · Tokenizer + rule-based lemmatizer · M · opus · M3
    `tokenizeEn` (Token: text, normal, index) on top of `segmentLine`; `lemmatizeEn` = clitics + hand-written irregular verbs/plurals + suffix rules checked against a known-word set. Done when: ≥ 95% on a ≥ 150-pair hand-written fixture using `data/en` as dictionary.
  - [x] M4-T1b · LanguagePack interface + English pack · M · opus · T1a
    `LanguagePack` type in nlp (per ARCHITECTURE), `englishPack(list)`: tokenize, lemma, `frequencyRank(lemma)` = best rank among the lemma's forms, `findMwes` stub (→ T2), categories list.
  - [x] M4-T1c · Level hint by lemma in the PWA · S · sonnet · T1b
    Player highlighting uses the pack (lemma rank) instead of the raw word form; lazy-load stays; e2e unchanged.
- [x] M4-T2 · Multi-word expressions · M · opus · T1b
  Phrasal verbs (separable: "turn it off"), idioms, collocations. Done when: ≥ 85% recall on 100-sentence fixture.
- [x] M4-T3 · Priority categories · M · sonnet · T1
  phrasal-verb, irregular-verb, idiom, slang, false-friend (en↔es), tense patterns. User toggles in profile.
- [x] M4-T4 · Known-word model · M · opus · T1
  Status per lemma; evidence from placement test, explicit marks, reviews, exposure. Pure function `isLikelyUnknown(lemma, profile)`.
- [x] M4-T5 · Placement test (3 min) · M · sonnet · T4
- [x] M4-T6 · FSRS review screen · M · sonnet · M3-T5
- [x] M4-T7 · Anki export (CSV; .apkg split to T7b) · M · sonnet · T6
  Card: word, sentence with cloze, translation, title + timestamp. (.apkg via small lib or SQL.js — researcher picks, license check.)
- [x] M4-T7b · Anki .apkg export · M · sonnet · T7
  Needs a SQLite file inside a zip. sql.js needs WASM ('wasm-unsafe-eval' in CSP): prefer a hand-written minimal SQLite writer + store-only zip in packages/srs, or get security-auditor sign-off on the CSP change. Licence check on any lib.
- [x] M4-T8 · Difficulty index per track · S · sonnet · T4
  Unknown-word ratio for your profile, words/min, slang density → label.

## M5 · Auto-sync by listening (release v0.2 — the "wow")
- [x] M5-T1 · Spike: VAD + envelope alignment in browser · M · opus · M1
  Prototype on 3 recorded clips (committed, short, own recordings). Report accuracy/latency/battery. ADR.
- [x] M5-T2 · Spike: Whisper on device · M · opus · M1
  transformers.js tiny vs base, WebGPU vs WASM on mid-range Android + iPhone Safari. ADR with model choice.
  Done as far as possible without phones: ADR-0004 is provisional; the phone run is a Human to-do in PROGRESS.md.
- M5-T3 · SyncEngine.locate · L→split · opus · T1, T2
  Split 2026-12-16. Envelope finds and refines the position (ADR-0003), ASR only chooses between distant peaks (ADR-0004). All logic pure in `packages/sync`; audio and ASR are injected.
  - [x] M5-T3a · Envelope candidates + lock policy · M · opus · T1
    `envelopeCandidates` (top-N refined local peaks ≥ a given distance apart, + margin; `alignEnvelope` unchanged in behaviour) and pure `decideLock` (listen 30 → 45 s, then a sliding 45 s window every 10 s; lock on `margin ≥ 0.05`, never from a 20 s window (bench: a wrong 20 s peak passed the gate); at ≥ 45 s still ambiguous → ask ASR with candidates > 15 s apart on the coarse pass).
    Done when: unit tests for both; synthetic-film benchmark of the policy (3 noise profiles, whole 2 h film) shows 0 wrong envelope locks, and for windows sent to ASR the true start is among the candidates (recall reported in ADR-0003); `alignEnvelope` tests unchanged and green.
  - [x] M5-T3b · SyncEngine.locate (orchestration + ASR confirm) · M · opus · T3a, T2
    `SyncEngine` with injected ports `AudioSource` (16 kHz mono PCM chunks) and `Transcriber` (`transcribe(pcm, language) → text`), streaming VAD, `decideLock`, 8 s (then 12 s) ASR windows matched with `matchTranscript`; result = media time now + confidence + `via: envelope | asr`; `AbortSignal` cancel and an overall time budget; abstain ≠ mismatch (keep listening).
    Done when: tests with fake audio (synthetic clips) and fake transcribers (perfect, silent/looping, wrong text, throwing) show 0 wrong locks, ASR confirms ambiguous starts, cancel stops the mic loop; no model download anywhere in tests.
- M5-T4 · Periodic verify + drift + pause detection · M→split · opus · T3
  Split 2026-12-17. Pure checks first (benchmarked on the synthetic film), then the follow loop that uses them.
  - [x] M5-T4a · Local re-check + pause evidence · M · opus · T3b
    Pure `verifyLock` (window aligned only near the current lock: `confirmed` with a small offset ≤ 1.5 s, `mismatch` = hint only, `unsure` = keep the lock) and `pauseEvidence` (cues expect speech, mic heard none since → `paused` + where to freeze). Done when: unit tests; benchmark shows 0 wrong corrections of a right lock, no confirmation of a far-off lock, 0 false pauses on playing windows (ADR-0003 "Periodic verify").
  - [x] M5-T4b · SyncEngine.follow (media clock, re-check cadence, freeze/resume) · M · opus · T4a
    Media clock from the lock (injected clock); verify every 30–60 s on the last 30 s; apply offsets only past a dead-band and when two checks agree; pause → freeze at the last speech heard, resume on speech with wider local re-checks (still two agreeing). Mismatches are reported only. Split 2026-12-17: mismatch handling and rate drift moved to T4c. Tests with fake audio and fake clocks; bench in ADR-0003 "Follow loop".
  - [x] M5-T4c · Follow: act on mismatches (local confirm near the suspect, lost) · M · opus · T4b
    Split 2026-12-17 (rate drift → T4d, ASR → T4e). A mismatch only names a suspect; the next re-check (disjoint audio) also aligns narrowly around the suspect and the clock jumps there only if that confirms (margin ≥ 0.2) while the lock does not; never a jump from one envelope check. Repeated mismatches without a confirm raise `lost` (undetected seek/pause or a wrong lock beyond the local context: the app re-runs `locate`). Tests with fake audio and fake clocks; bench: 0 jumps or corrections that made the clock worse (ADR-0003 "Acting on mismatches"). Known gap → T4e: a seek far beyond the local context (2 min) can still trigger a false pause before the first re-check that sees it (2 of 30 runs ended worse than no loop, 11 of 30 before T4c).
  - [x] M5-T4d · Follow: rate drift · S · opus · T4c
    Rate drift (fps 23.976↔25, ~4 %) from successive applied offsets: estimate a rate once 3+ offsets line up (MediaClock rate ≠ 1), so checks stay inside the ±1.5 s band. Tests with a time-stretched timeline and fake clocks; bench row; never worse than no correction. Done 2026-12-18: 3+ observations (sure re-checks, mismatches included) on a line with every step drifting the same way → clock rate; bench 0 worse corrections, 0 rates on rate-1 rows (ADR-0003 "Rate drift"). Known limit: a pause before the rate is found (first ~2 min) is missed.
  - [x] M5-T4e · Follow: ASR confirmation of suspects and false pauses · M · opus · T4d
    With a `Transcriber` port: `answerAsr` between the lock and the suspected position (decoys as in locate) instead of waiting for the next envelope re-check. Also close the T4c gap: a false pause right after a far undetected seek (ADR-0003 "Acting on mismatches", footnote 4). Async inside the follow loop (one transcription at a time, abort on stop). Fake transcribers only; bench.
    Split 2026-12-18 (the narrowed `locate` on `lost` → T4f). Done: ASR picks lock vs suspect (strong, or two disjoint 8 s windows) and checks each resume guess against "the film never paused" (undo the pause on "never paused"; on neither, undo it only if the next re-check does not confirm, then `lost`); ADR-0003 "ASR in the follow loop".
  - [x] M5-T4f · Follow: narrowed `locate` on `lost` · M · opus · T4e
    On `lost` (three mismatches, or a refuted resume), `follow` runs a `locate` limited to the clock ± a few minutes (envelope + ASR, `Listener` with a narrowed search range) while the clock runs on; a lock there replaces the clock (`relocated`, via `locate`), the old clock is kept if nothing locks within a budget. Fake audio and transcribers; bench rows: lock +3 min, seek +2 min (end error vs no loop).
- [x] M5-T5 · Mic UX & privacy · S · sonnet · T3
  Clear on-device notice, indicator, auto-stop, battery saver interval.
- M5-T6 · Model download, cache, hash check · S→split · sonnet · T2
  Split 2026-12-19 (hosting + verifying cache is a task of its own; the runtime and UI need the CSP and the listening flow).
  - [x] M5-T6a · Same-origin hosting + verifying cache · S · sonnet · T2
    `asr-manifest.json` (pinned SHA-256 + sizes of the 7 model files, 4 onnxruntime-web files, 4 licence texts), `scripts/fetch-asr-model.mjs` run by the Pages build after `vite build` (aborts on any mismatch; never in the precache), `ModelStore` (pure, injected fetch/cache/sha256: verify before use, re-verify on read, partial/tampered/quota errors). Tests with fakes only.
  - [x] M5-T6b · transformers.js `Transcriber` + download UI · M · sonnet · T6a
    Lazy `import()` of transformers.js (new dep, Apache-2.0), Cache Storage `ModelCachePort` + custom `env.fetch` serving verified bytes, `allowRemoteModels = false`, `localModelPath`/`wasmPaths` on our origin, `useWasmCache = false`, CSP `'wasm-unsafe-eval'` only (verify no `blob:`), 1 thread; UI: size (~66 MB) + Wi-Fi hint + progress + delete + offline reuse; plug into the M5-T5 listening flow (envelope-only fallback). e2e with a fake transcriber.
- [ ] M5-T7 · HUMAN · Real-world test (TV, laptop, noisy room) + release v0.2

## M6 · Dual & progressive subtitles
- [x] M6-T1 · Fetch native-language track + align (uses M1-T3) · S · sonnet · M2, M1
- [x] M6-T2 · Dual view + progressive modes (hide/blur/tap) · M · sonnet · T1
- [x] M6-T3 · Auto-progression rule tied to level · S · sonnet · M4
  Rule (`autoNativeMode`, nlp): A1–A2 always, B1–B2 blur, C1–C2 hidden; one step stricter for a line with no word above the level. `nativeMode: "auto"` is the default; any other choice overrides it and persists.

## M7 · Offline dictionary (no keys, no network)
Replaces the LLM layer for v1 (maintainer decision 2026-12-21): tapping a word shows its meaning from bundled, openly licensed data.
- [x] M7-T1 · Research + ADR: openly licensed dictionary data · S · sonnet · M4
  Candidates: Wiktionary via Kaikki/wiktextract (CC BY-SA), FreeDict, others. Check the licence of the data AND of any extraction, attribution needs, coverage of our top-25k lemmas + MWEs, quality of Spanish glosses (en→es) with English definitions as fallback, size. Legal doubt → Blocker in PROGRESS.md and stop.
- [x] M7-T2 · Dictionary data pipeline · M · sonnet · T1
  Reproducible build script from a pinned source dump (SHA-256), filtered to bundled lemmas + MWEs, compact format in `data/<lang>/` with LICENSE/SOURCE notice, size budget (≈ ≤ 1.5 MB gzip), lazy-loaded chunk, precached for offline. Follow ADR-0005 (FreeDict eng-spa, `data/en-es/`); also update README licence section; record SHA-512 of the archive and SHA-256 of the TEI.
- [x] M7-T3 · Word panel: dictionary lookup · M · sonnet · T2
  Tapped word → lemma → entry (part of speech, short glosses in the native language, English fallback); phrasal verbs/MWEs from M4-T2; attribution visible; offline; replaces "dictionary coming soon". e2e.

## M7b · Watch view from real use (maintainer feedback 2026-12-22)
Before the extension: make the phone view work the way it is actually used next to the TV.
- [x] M7b-T1 · Glossary strip: last two highlighted words, translated · M · sonnet · M7
  Two areas in the player: subtitles, and below them a glossary strip. Every word highlighted as above the learner's level (the underlined ones) gets its dictionary gloss in the strip automatically, no tap needed. The strip keeps the two most recent highlighted words (word + short gloss) and they stay visible after their line has gone, until newer highlighted words replace them (oldest out first). Pure, tested logic (which words enter, order, de-duplication, phrases/MWEs count as one item, words without a gloss skipped) in packages; UI thin. Text only.
- [x] M7b-T2 · Focus view: pure black, nothing but subtitles + glossary · S · sonnet · T1
  Player background #000 (true black for OLED), no chrome: clock, sync buttons, level and display controls are hidden. Tapping a word opens its detail panel (as today); tapping an empty area shows the controls for a few seconds (or until closed), then they hide again. Keep a11y: controls reachable by keyboard/screen reader, visible focus. Remembered per profile.
- [x] M7b-T3 · Auto-sync diagnostics (listening did not lock in real use) · M · opus · M5
  Not critical: manual jump to the exact minute works. Add an on-device diagnostics view (nothing leaves the phone): mic level, VAD speech %, envelope candidates and margins, ASR status/transcript snippets, why it abstained; a "copy report" button (text, no audio) so the maintainer can paste it. Use it to find the real-world failure; fix only what the report proves, with a bench case.
- [x] M7b-T4 · Focus view is manual: off when the player opens, explicit on/off · S · sonnet · T2
  Maintainer: the black view must never turn on by itself. The player always opens in the normal view, whatever was saved before (an old stored `focus: true` must not turn it on). A clearly visible button enters the black view; inside it, tapping an empty area shows the controls with an equally clear exit button. Not remembered between openings.
- [x] M7b-T5 · "Identify again" button: hold the subtitles until a new lock · M · opus · T3, T4
  Real use: listening locked, but at the wrong point. A button, reachable while following (also from the black view), rejects the current position: the subtitle clock stops at once (the film keeps playing on the TV, the phone needs to hear it), a new locate runs over the whole film and the clock resumes only on a new lock. If nothing is found it stays stopped and offers retry or manual sync; a manual sync always wins. The rejected position needs stronger evidence to be chosen again, without shutting out a truth only a few seconds away. The report records each lock (position, via, score, margin) and each rejection, so wrong locks can be diagnosed.
- [x] M7b-T6 · Text-first locate: find the film by its words, over the whole script · L · opus · T5
  Maintainer: recognition must be much faster and more reliable. Today no lock is possible before 30 s and speech recognition only arbitrates between 4 envelope peaks from 45 s on. Turn it round: transcribe from the first seconds of speech, look the words up in an index of the whole subtitle track (rare words and word sequences weigh more), accumulate evidence window after window, and lock as soon as one moment is clearly ahead; the envelope refines the exact offset and stays as the fallback without a model. Target: median lock ≤ 10 s of audio on clear dialogue including transcription time on the bench, no more wrong locks than today (fix the known music case if possible). Emits the words heard and the ranked candidate moments after each step, for T8.
- [x] M7b-T7 · Speech model off the main thread, WebGPU when it helps · M · opus · T6
  Whisper runs on the main thread today (~2.4 s per window on one desktop core, slower on phones), which freezes the screen and any animation. Move it to a same-origin worker without loosening the CSP, warm it up before listening, and use WebGPU where available with a safe fallback to WASM. The report shows backend and time per window.
- [x] M7b-T8 · Search view: words appear and fall into place on the film's timeline · M · sonnet · T6, T7
  While searching: the words heard appear one by one, the film is a timeline, the likeliest moments light up with the subtitle line that matches, matched words fly to them, weaker moments fade as evidence comes in, and the winner stays when it locks. It shows real engine data only, never a fake progress. Respects reduced motion and screen readers; black and normal views. Says clearly when the speech model is missing and offers the download before the first search.
- [x] M7b-T9 · Moonshine tiny as a second speech model, for English films · M · opus · T6, T7
  On an iPhone 13 Whisper tiny made Safari kill the page; its peak comes from encoding a fixed 30 s input (ADR-0004). Moonshine tiny encodes only the audio it gets: half the peak, about 4x faster and more accurate on our bench, English only. Verify its licence, pin and self-host the files like Whisper, support several models in the manifest, store and worker, bench it on the text-first locate, record it in a new ADR.
- [x] M7b-T10 · The app estimates what fits and picks the speech model before downloading · M · opus · T9
  Maintainer: estimate before downloading, let the app decide which model, prefer the fastest and most reliable one that fits and runs well. Pure, tested chooser: film language, platform, memory hints where the browser gives them, a short CPU timing, free storage, and what happened before on this device (a model that killed the page is never picked again by itself). Shows the choice, size and reason before the tap; no model is a valid answer. After the first real windows it checks the estimate and steps down if it runs badly.

## M7c · Linked devices and subtitle modes (maintainer plan 2026-12-22)
One shared piece for every player: a room where one device is the source (it owns the film time), others are screens (they show subtitles) or remotes (tap, look up and save words, pause when the source can). Goes before the extension, which then reuses it.
- [x] M7c-T1 · Subtitle modes shared by every surface · M · sonnet · M6, M7
  Original only; original + native line; original + only the words probably above the learner's level, translated. Pure logic in packages, so the PWA, the extension and exported tracks behave the same. Today's dual view and glossary strip become settings of these modes.
- [x] M7c-T2 · ADR + `packages/link`: roles, messages, shared clock · M · opus · T1
  zod-validated protocol with versions, clock offset between devices, commands (play, pause, seek) with the source's capabilities, reconnection after a phone was locked. Transport behind a port: room on the project relay first, direct WebRTC on the same Wi-Fi as a later option. End-to-end encrypted: the relay sees neither titles, subtitles nor words. Threat model in SECURITY-MODEL. Maintainer requirement (2026-12-22): linking is optional; the phone must work fully on its own, and if the link, the other device or the internet drops it keeps going from its own clock, with words and saving still working, and rejoins later.
- [x] M7c-T3 · Rooms on the relay (Durable Object, WebSocket hibernation) · M · opus · T2 · security-auditor required
  Forwards ciphertext only, stores no content, no logs, short-lived rooms, limits per room and per client, sends changes instead of a tick per second so it stays inside the free plan. Self-hostable like the rest of the relay.
- [x] M7c-T4 · Pairing with QR or code, without accounts · M · opus · T3
  The camera may open the link in Safari instead of the installed app (separate storage): also offer pairing from inside the app. Show linked devices, unlink at any time. Delivered: QR, in-app scanner and paste; the short code was split into T4b.
- [x] M7c-T4b · Pairing with a short code (no camera) · M · opus · T4 · security-auditor required
  As ADR-0009 recommends: the code only names a 2-minute rendezvous room; X25519 commit-then-reveal; both devices show a 6-digit confirmation the user compares; HKDF of the shared secret and transcript gives the room secret. Feature-detect X25519 (Chrome 133, Safari 17, Firefox 130 per MDN), else QR/paste only. In scope by the maintainer's decision (2026-12-23, "Añade lo del código corto"); linking stays optional. Delivered: 10-digit code with a check digit, the existing relay rooms (no relay change), ADR-0009 addendum.
- [x] M7c-T5a · Screen mode, phone as source, loss and return · M · sonnet · T4
  First real case: TV channel or any unlinked player, the iPad shows the subtitles, the iPhone is the remote (sync, tap, save). A paired phone with a film open and a known position claims the source with no controls; the other device shows the subtitles (own mode, both languages, held on "Identify again", calm notices, one tab per device, link report in diagnostics). Test steps: `docs/prueba-t6-pantalla-y-mando.md`.
- [x] M7c-T5b · Remote refinements on the phone · S · sonnet · T5a
  A short list of the last lines on the phone so a word just heard is still reachable, "use it here" for a second tab that holds the link, a bigger default size on a screen, remote side of the held notice.
- [ ] M7c-T6 · HUMAN · Try iPad + iPhone next to the TV
- [x] M7c-T7 · A lost first anchor is re-sent at once, not only at the next keep-alive · S · sonnet · T2
  Found in M8-T4 while making the link simulation deterministic: if the source's first anchor is lost (seeded loss, seed 11 with per-frame draws), a follower has no film time until the 30 s keep-alive (`ANCHOR_KEEPALIVE_MS`) and refuses remote commands as "not-supported" meanwhile. Fix idea: a follower that joins without an anchor asks for one, or the source re-sends after a new member's hello. Test first in `packages/link` (simulated loss of exactly that frame).
  Done: the source sends the claim's first anchor 3 more times (1.5, 3.5, 7 s), ADR-0009 addendum; old followers ignore the copies.
- [x] M7c-T8 · A lost hello must not leave a device "linked" but deaf · S · opus · T2
  Found running the `threeDevices` simulation over seeds 1–60 (seed 47): the iPhone's proof hello to the source and the source's request for it are lost; the iPhone counts the source live (phase "linked"), the source ignores the iPhone's frames and pings, so no clock offset, no film time, every command blocked, and nothing retries for 2 minutes. Seeds 22 and 31 hide the same case for the iPad (no film time for 90 s; the scenario test skips null samples).
  Done: a device whose pings to a peer go unanswered since that peer became live proves itself again (addressed hello, `live: false`) and pings that peer again, with a per-peer backoff 3 s → 60 s and at most 8 tries; that peer's first pong ends it, so no extra frames when all is well. Facts report `unansweredMs`; after 15 s the PWA shows "waiting" instead of "working"; a remote without a clock says "still measuring" instead of "not supported". ADR-0009 addendum. Tests: `one-sided-liveness.test.ts`, `clock-pinger.test.ts`.

## M7d · Less searching (maintainer request 2026-12-24)
- [x] M7d-T1 · Fast subtitle search and automatic pick, with a way to change it · M · sonnet
  The search starts by itself in the remembered study language; a clearly good track (rule in `core/track-picker`) is downloaded, length-checked and saved without a list; the learner's-language track is searched in parallel and never blocks the film; "Change subtitles" in the ready step and in the player; at most one automatic download per title plus one retry plus one native.
- [x] M7d-T2 · History of watched films and series · M · sonnet · T1
  So the learner does not search again every time. Table `history` (Dexie v2), "Vistas hace poco" on Watch and Home, one-tap offline resume, saved position, next episode, remove/undo/clear, in backups. No poster: the CSP allows only own images and no provider image source is in use.

## M8 · Browser extension
- [x] M8-T1a · WXT skeleton, adapter interface, subtitle box in a shadow DOM · M · sonnet · M7c-T1
  Chrome MV3 + Firefox MV3 builds; local test page with its own video and subtitles as the first adapter. Transparent box at the usual place (bottom centre, clear of the controls), move/resize with mouse and keyboard, back to the usual place, position per site relative to the video, full screen, no clicks swallowed, off until the user turns it on for that site (per-site permission). Popup: on/off for this site, text size, background opacity, move/resize. Original line only.
- [x] M8-T1b · Modes, word panel, saving, options in the extension · M · sonnet · T1a
  Three subtitle modes, tap a word to look it up and save it (pause on tap when the adapter can, resume after), saved words in the extension's storage in the PWA export format; popup/options: mode, level, native language. Shared player pieces: extract into a package only if it is a clean move (PWA tests stay green), else a thin view.
- [x] M8-T2 · YouTube adapter (caption track read, title detect, play/pause) · M · sonnet · T1
- [x] M8-T2b · Generic HTML5 video adapter (sites the user enables one by one, incl. Jellyfin web) · M · opus · T1
- [x] M8-T2c · Videos inside cross-origin iframes (allFrames, the frame's own site permission, box placed in the top page) · M · opus · T2b
  Done: frame site allowed inside one page only, box INSIDE the frame (full screen forces it), one box per tab, frame census before listening (ADR-0014). Real permission prompt and real sites not tried yet: `docs/prueba-m8-t2c-marcos.md` (HUMAN).
- [x] M8-T3 · Netflix adapter · DROPPED 2026-12-24 by the maintainer: terms of use (ADR-0012). The extension refuses to run on netflix.com.
- [x] M8-T4 · Tab-audio sync fallback (tabCapture + offscreen) · M · opus · M5, T1
  Done: own .srt/.vtt on the video's clock, ±0.5 s, "this line is being said now", listening in Chrome (ADR-0013). Real tab capture not tried yet: `docs/prueba-m8-t4-escuchar-pestana.md` (HUMAN).
- [x] M8-T4b · Popup polish for the own file · S · sonnet · T4
  The popup says "Ready: waiting for a video" while the own file is shown on a video, and shows no line after "Offset not found" (only the box does). Also: remove the frames' constant 40–100 ms lag (worklet block and detector buffer not subtracted in `offscreen/main.ts`).
  Done: popup status for the own file, listening result line kept after the box, lag = detector's unfinished frame only (the worklet block ends fresh; see PR), popup sections in one style with "Your phone" last, PWA import panel collapsed with the native input hidden but focusable.
- [x] M8-T5a · The browser tab is the source of a linked room · M · opus · T2, M7c
  The tab is the source of a room: exact time, play/pause/seek from the phone, tap and save words on the phone while the film goes on. Pairing on an extension page (QR and short code), one shared tab chosen by the user, link secrets only in the extension's storage, relay origin for the extension.
- [x] M8-T5b · Import the extension's saved words into the PWA, merging, never replacing · S · sonnet · T5a
  Done: Saved words → "Add words from a file" (summary new / already saved / not readable, confirm or cancel, one transaction); key = saved-item id; an existing word only gets missing note/title/time; review state untouched; same file twice = no change. The PWA has no "restore backup" screen yet, so nothing can be confused with it. Try it: `docs/prueba-m8-t5b-importar.md` (HUMAN).
- [x] M8-T6 · Permissions review + store listing texts · S · sonnet · T2–T4 · security-auditor required
  Done: ADR-0015. Permissions reviewed, nothing removed, manifest test added, `icons` added. Prime Video, Disney+, Max, Filmin refused by default (Prime read in part; the other three could not be read): maintainer to decide (PROGRESS Blockers). Store texts ES/EN, privacy policy, pictures and the publish checklist are in `docs/store/`.
- [ ] M8-T7 · HUMAN · Publish to Chrome Web Store / Firefox AMO

## M8b · Jellyfin and Kodi
- [x] M8b-T1 · Subtitle track export for TVs (dual, or hard words only) · M · sonnet · M7c-T1
  Check first that the subtitle provider's terms allow it; own uploads always work.
  Done (PR open): ADR-0016. Terms could not be read, so export is limited to the user's own uploads until the maintainer decides (PROGRESS Blockers).
- [x] M8b-T2 · Jellyfin as source: session time and playback commands from the phone · M · opus · M7c
  Through the user's own server; some clients ignore remote commands, so read the capabilities and say so.
  Done (PR open): ADR-0017. https servers only, sandboxed bridge frame (app CSP unchanged), Quick Connect, polling, commands confirmed by state. Commands were kept in this PR (no T2b). Real TV + iPhone try in M8b-T5 (`docs/prueba-m8b-t2-jellyfin.md`).
  Possible follow-up: subtitle files from Jellyfin (its own tracks) — not done.
- [x] M8b-T3 · Spike: Kodi add-on (time, commands, own subtitle box) · S · opus · M7c
  Done (PR open): ADR-0018. The add-on is one more linked device on the relay (protocol v1 unchanged, Kodi's own pycryptodome; proof: frames from `packages/link` open with pycryptodome 3.12.0 and 3.9.4). Kodi 21 has no X25519 → one-time QR pairing with digits compared on both screens. JSON-RPC from the phone rejected. Licence question in PROGRESS Blockers.
> M8b-T4a/b/c are ON HOLD (2026-12-25): they wait for the maintainer (add-on licence question in PROGRESS Blockers, and a check on a real Kodi). Work continues with M9.
- [ ] M8b-T4a · Kodi add-on core: link protocol in Python + shared test vectors + CI job · M · opus · T3
  `apps/kodi/` (`service.lumiglot`), pure modules without `xbmc*`: frame/AAD, HKDF keys, seal/open under one lock (ADR-0018 §1 GCM rules), replay window, hello/echo liveness + floors, ping/pong, claim/release election, `CommandGate`, anchor policy (change, drift > 200 ms, 30 s keep-alive), strict validators (§5 traps), one display sanitizer. TS tests write `packages/link/test-vectors/*.json` (single frames + stateful scripts); pytest reads them. WebSocket client (vendor pinned `websocket-client` if Apache-2.0 + Python 3.8 hold, else small RFC 6455 on stdlib; never `CERT_NONE`). CI job: Python 3.8/pycryptodome 3.9.4 and 3.11/3.12.0. ARCHITECTURE.md. No Kodi UI yet. security-auditor required.
- [ ] M8b-T4b · Kodi as source + one-time QR pairing + PWA "follow Kodi" mode · M · opus · T4a
  Kodi: service with `xbmc.Player` callbacks, connect only while playing / pairing / 5 min after stop, stop after 403/404; commands through the gate then fixed Player calls (`Player.Paused` first, seek clamped); `film` message from the info tag; "Link a phone" one-time QR (drawn with ControlImage blocks, never on disk) + 6 digits compared on TV and phone (commit-then-reveal, ADR-0018 §3), device list, "Unlink all", "Check" screen; keys in addon_data (O_EXCL 0600 + replace). PWA: `#kodi=` link in the in-app scanner, digits + yes, sends its own room secret if linked (per-direction box keys); follow a Kodi source without claiming, keep own subtitles; `film` starts one search per film change. Relay: `LINK_NATIVE_ORIGINS` = `kodi-addon://service.lumiglot`, **deploy by the maintainer**. Zip build script + `docs/prueba-m8b-t4-kodi.md`. Constant-time compares (`hmac.compare_digest`); a new commitment after the phone's `key` = second device; digits = 64 bits of HKDF mod 10⁶ as M7c-T4b, pinned in the shared vectors. If too big, split PWA part into T4b2. security-auditor required.
- [ ] M8b-T4c · Kodi subtitle box on the TV (role screen, cues from the phone, in memory, sanitized) · S · opus · T4b
  Labels on window 12005, never a WindowDialog; the phone's track ref goes into Kodi's anchors so `cues?` reaches the phone; setting to turn the box off; `setSubtitles` fallback only for exportable sources (ADR-0016). Later, not in T4: highlight spans, short-code pairing (needs pycryptodome ≥ 3.21).
- [ ] M8b-T5 · HUMAN · Try both on the maintainer's devices (Kodi: steps at the end of ADR-0018)

## M9 · Modes & polish
Complete (T1–T5 done). Only the optional leftovers T1b, T3b and T4b remain.
- [x] M9-T1 · Shadowing mode (record, compare, local only) · M · opus
  Done (PR open): ADR-0019. From saved words: line, optional local system voice (synthetic, labelled), record ≤ 15 s in memory, listen, "words understood" by the app's speech model (`compareSpokenLine` in `@lumiglot/nlp`). No model: record/listen only, download offered. Device try: `docs/prueba-m9-t1-repetir.md`.
- [ ] M9-T1b · Shadowing from the player's recent lines + small extras · S · sonnet · T1
  "Practise aloud" on a recent line in the normal player view (never the black view), keeping the player uncluttered; slower example voice option; per-word tap to hear it. Unit tests for the shadowing hooks if a React test renderer is added.
- [x] M9-T2 · Blind listening mode · S · sonnet
  Done (PR open): switch `display.blind` (off by default); placeholder of constant size, tap = the line on now / last spoken; hides 3 s after the next line starts, on seeking back, or by button; nothing else leaks (previous/native/glossary/recent/search/sync covered). Count of lines passed/asked in memory (`player/blind.ts`). Device try: `docs/prueba-m9-t2-sin-subtitulos.md`.
- [x] M9-T3 · Stats & streaks · S · sonnet
  Done (PR open): Dexie v3 table `stats` (one row per local day, study language and device; counters only, no titles, no event log), in the backup (merge by max per same day+language+device, so importing twice never doubles; capped at 20 000 rows) and in `wipe`; "Erase my statistics" clears only it. Honest minutes (`useWatchStats`): wall time while the clock runs with subtitles open and not held, any screen of the app except linked-screen mode, steps capped at 30 s, written ~1/min and when the page hides, one tab counts (Web Lock). Reviews, blind-listening and spoken counts are stored; words saved are derived from `saved.createdAt` (a deleted word leaves the count). Streak: day = 5 min watched or 5 reviews, one grace day, local days. "Your progress" on Home (table + 14-day SVG bars + text list). Maths in `packages/core/src/stats`. Device try: `docs/prueba-m9-t3-progreso.md`.
- [ ] M9-T3b · Stats extras (only if wanted) · S · sonnet · T3
  The screen shows the language studied last; add a per-language switcher; stats in a backup/restore UI once one exists (import count wording); count the linked screen's own viewing; words saved kept after deleting a saved word.
- [x] M9-T4 · Accessibility pass (WCAG AA, screen reader) · M · sonnet
  Done (PR open): audit + fixes for names, headings, targets, 200 % text/320 px reflow, contrast guard (`a11y/contrast.test.ts`), one e2e walker (`e2e/a11y.spec.ts`, `a11y-checks.ts`, no axe), forced colours, nav not by colour alone, blind-dots exception documented, extension popup/options `lang` + colours. See `docs/ACCESSIBILITY.md` (what was and was not checked); device try: `docs/prueba-m9-t4-accesibilidad.md`.
- [ ] M9-T4b · Accessibility: what T4 could not check · S · sonnet · T4
  Real-device findings from the VoiceOver guide; the extension's popup/options/side panel/overlay run through the same walker (needs an extension e2e fixture); real forced-colours check; speech features and Jellyfin with a real server.
- [x] M9-T5 · Performance budget (JS < 250 KB initial, LCP < 2.5 s on mid phone) · S · sonnet
  - Done: initial JS 279 → 181 KB gzip; all screens but Home lazy + precached; stale-chunk message with a manual reload; CI guard `pnpm --filter @lumiglot/pwa budget`; lab LCP 2088 → 1592 ms (method in ARCHITECTURE). Not tried on a real phone.

## M10 · Community & launch
- [x] M10-T1 · CONTRIBUTING walkthroughs: add provider, add language, add streaming adapter · S · sonnet
  Done (PR open): `docs/contributing/` (index, rules, interface language, provider, language pack, extension site), linked from CONTRIBUTING and README; skills now only point to them. Each path walked on a throw-away branch. Old guides were wrong: `packages/nlp/languages/<iso>` does not exist (it is `packages/nlp/src/<iso>/`), data is plain `.txt` not gzipped, the app never reads the provider registry, and the i18n test broke when "fr" was added. Added guards: `tests/doc-links.test.ts` (relative Markdown links), `packages/providers/src/registry.test.ts`, `apps/extension/src/services/registry.test.ts` (no adapter claims a refused domain), `checkPack` (`packages/nlp/src/pack-contract.ts`). README features refreshed. Obstacles left (write as tasks when wanted):
  - M10-T1b · Providers registry in the app: Watch/Settings call OpenSubtitles and TMDB directly (`apps/pwa/src/settings/access.ts`), so `subtitleProviders` and `catalogProviders` are unused; a provider list in Settings (key field from `secrets`, choose source) would let a new plugin show up without UI work. · M
  - M10-T1c · Done (PR open): `packages/nlp/src/languages.ts` and a loader by language in each app. The ASR model choice still treats English apart (Moonshine); French uses Whisper.
  - M10-T1d · Extension interface languages: `apps/extension/src/shared/i18n*.ts` are TypeScript objects with `pickLanguage(): "en" | "es"`; move to one JSON per language, with a "same keys" test like the PWA's. · S
  - M10-T1e · `scripts/new-provider.mjs` that copies `_template` and renames it (today a search for `example` finds the 8 spots). · S
- [x] M10-T2 · Create 25+ `good first issue` items (languages, providers, UI strings, fixtures) · S · sonnet
  Done 2026-12-26: 32 issues created (#136 to #167; 25 `good first issue`, 7 `help wanted`), issue templates, and "How to claim an issue" in `CONTRIBUTING.md`.
- [ ] M10-T3 · Publish `@lumiglot/subtitles` and `@lumiglot/sync` to npm with provenance · S · sonnet · HUMAN publish
  - Prepared, publishing is HUMAN (PR m10/t3-npm-prep): `dist` build (`scripts/build-package.mjs`), `pnpm check:packages`, manual `publish-npm.yml` (off, dry run by default, trusted publishing), guide `docs/publicar-npm.md`. Packages stay `private: true` until the maintainer flips them.
- [x] M10-T4 · release-please automation · S · sonnet
  `release.yml` (off unless variable `RELEASE_PLEASE_ENABLED` is `true`), one root version, extension version from `apps/extension/package.json`, zips + SHA256SUMS attached to the release. Guide: `docs/publicar-version.md`. Release PR checks: maintainer closes and reopens it.
- [ ] M10-T5 · HUMAN · Launch: Show HN, r/languagelearning, r/Anki, r/selfhosted, Product Hunt

## M11 · Before and after the film (maintainer request 2026-12-31)
No LLM: everything comes from the word list and the offline dictionary already in the app.
- [x] M11-T1 · Key words before the film · M · opus · M4, M7
  `keyWords` (nlp): up to ten unknown words with a meaning, most repeated first, shown in film order; known, ignored and saved ones left out. One card at a time: "I'll learn it" saves it with its line, "I know it" marks the lemma as known. The line is not shown (spoilers).
- [x] M11-T2 · Short review after the film · M · opus · T1, M4-T6
  Offered when the last line has been said, and in "More". The film's line with the saved word missing and up to four words. An answer counts as a spaced review only when the card is due.
- [x] M11-T3 · Hear a word · S · opus · M9-T1
  Button on the word card, the key words and the quiz answer. Only a voice of the device; without one there is no button.
- [x] M11-T4 · Level before watching · S · opus · M4-T8
  Shown once the subtitles are chosen, before the player. `TitleLevel` is ready for the poster catalogue (separate task, not wired yet): it shows the level of a title whose subtitles are already on the device and never downloads (few downloads per day).
- [x] M11-T6 · Phrasal verbs, set phrases and structures in the English study · L · opus · T1
  Done (PR open): 1,403 expressions with a level and a Spanish meaning written by hand. Proposed by that level even when every word is easy: up to five in the preparation, on top of the ten words; marked and explained in the player, the extension, the TV file and the Jellyfin plugin. A tapped word shows its expression first and can save it whole.
- [x] M11-T7 · French as a language to learn, with everything English has · L · opus · T6, M10-T1c
  Done (PR open): words, level test, dictionary to Spanish and 675 expressions with level, in the app, the extension and the Jellyfin plugin; each language keeps its own level. Data: FrequencyWords, Lexique 3.83, FreeDict fra-spa and entries written by hand (`data/fr`, `data/fr-es`).
- [ ] M11-T8 · HUMAN · Try French on an iPhone (`docs/prueba-frances.md`)
- [x] M11-T9 · Italian as a language to learn, designed for Spanish speakers, with everything English has · L · opus · T7
  Done (PR open): words, level test, dictionary to Spanish, 2,664 expressions with level, false friends, tenses; in the app, the extension and the Jellyfin plugin. How Italian is studied and what it changed: `docs/contributing/italian.md`. Data: FrequencyWords, Morph-it! 0.4.8, FreeDict ita-spa and entries written by hand (`data/it`, `data/it-es`).
- [ ] M11-T10 · HUMAN · Try Italian on an iPhone (`docs/prueba-italiano.md`)
- [x] M11-T11 · Light speech models for French and Italian, on the iPhone too · M · opus · T7, T9
  Done (PR open): ADR-0022. Tried with real read speech in Chromium; not on an iPhone nor with a film.
- [ ] M11-T12 · HUMAN · Try them on an iPhone (`docs/prueba-voz-frances-italiano.md`)
- [x] M11-T13 · Spanish as a language to learn, explained in English, with everything the others have · L · opus · T9, T11
  Done (PR open): words, level test, dictionary to English, 2,600 expressions with level, subjunctive, false friends, speech model; in the app, the extension and the Jellyfin plugin. How Spanish is studied and what it changed: `docs/contributing/spanish.md`. Data: FrequencyWords, English Wiktionary and entries written by hand (`data/es`, `data/es-en`).
- [ ] M11-T14 · HUMAN · Try Spanish on an iPhone, best with a learner (`docs/prueba-espanol.md`)
- [ ] M11-T5 · HUMAN · Try the four on an iPhone (`docs/prueba-m11-antes-y-despues.md`)

## Later · Stremio — deferred
Maintainer decision 2026-12-22. Its add-ons provide data such as subtitles; no documented way was found to change the player or follow its time. In the browser, M8-T2b could cover Stremio Web.

## M12 · Jellyfin plugin (maintainer request 2026-12-31)
- [x] M12-T1 · Plugin: tracks for any TV, layer over the film, phone page as remote · L · opus
  Done (PR open): ADR-0021, `apps/jellyfin`. Tried in real Jellyfin 10.11.11 and 12.4 with two browsers, not on a TV or an iPhone.
- [x] M12-T4 · Choose, search and time the film's subtitles from the phone; "original" mode · L · opus · T1
  Done (PR open): ADR-0021 points 9 to 11. Tried in Jellyfin 10.11.11 and 12.4 with browsers; OpenSubtitles only against a stand-in server, not with a real key.
- [x] M12-T5 · Hard words in any TV app: capitals and a meaning that stays up to 10 s; colour as an option · M · opus · T4
  Done (PR open): ADR-0021 points 12 to 14. Tried in both servers with a browser without the layer; not on a Fire TV.
- [x] M12-T6 · The TV shows the mode chosen on the phone; in two languages the translation stays longer · M · opus · T5
  Done (PR open): ADR-0021 points 15 and 16. Tried in both servers with a stand-in for the Android TV app; not on a Fire TV.
- [ ] M12-T2 · Try on the maintainer's TV and iPhone (HUMAN): `docs/prueba-complemento-jellyfin.md`
- [ ] M12-T3 · Level and languages per person instead of per server · M · sonnet · T2

## Later · LLM layer (bring your own model) — deferred
Deferred to a future version (maintainer decision 2026-12-21): the core stays local, free and key-less. Task ids renamed `LLM-T*`.
- [ ] LLM-T1 · LlmAdapter: OpenAI-compatible, Anthropic, Ollama · M · sonnet · M0
  zod-validated JSON output, timeouts, token caps, cost estimate shown to user.
- [ ] LLM-T2 · Prompt-injection hardening · S · opus · T1
  Delimited data blocks, schema-only output, no tools, red-team fixtures (subtitles containing instructions). security-auditor required.
- [ ] LLM-T3 · Explain word/phrase in context · M · sonnet · T2
- [ ] LLM-T4 · "What just happened?" · S · sonnet · T2
- [ ] LLM-T5 · Stop markers (plot + language) per track, cached & exportable · M · opus · T2, M4
- [ ] LLM-T6 · Plot recap & language recap modes · M · sonnet · T5
- [ ] LLM-T7 · Pre-watch words & post-watch quiz · M · sonnet · T5
