# Architecture

## Principles
1. **Local-first**: everything runs in the browser. Optional tiny proxy only where an API forbids browser calls (decided per provider, ADR required).
2. **Pure core, thin UI**: domain logic in `packages/*` (no DOM), apps only wire UI and platform APIs.
3. **Plugins at the edges**: providers, languages, LLM backends and streaming adapters are small isolated folders. This is where contributors land.
4. **Untrusted input everywhere**: subtitle files, provider JSON, LLM output, page DOM. Validate with zod, render as text.

## Monorepo
```
apps/
  pwa/          React + Vite + vite-plugin-pwa (mobile-first second screen)
                (src/mic: browser AudioSource via getUserMedia + AudioWorklet, listen panel; envelope-only until M5-T6)
  extension/    WXT (MV3, Chrome + Firefox). Popup, service worker (turns a site on/off), an injected overlay script (shadow DOM box in the top layer) and one adapter per player in src/services (M8-T1a). Videos in another site's frame (ADR-0014): the page script also runs in frames the user allowed inside a page; a background arbiter (`box-ports`/`box-owner`) keeps one box per tab, and a frame census guards listening
  jellyfin/     Jellyfin server plugin (ADR-0021): C# in server/, the word engine it runs, the layer over the
                film in Jellyfin's web client, and the phone page that follows and controls the film
  relay/        Cloudflare Worker: stateless OpenSubtitles relay, no keys/logs (ADR-0002);
                linked-devices rooms (Durable Object `LinkRoom`, WebSocket hibernation, ADR-0009)
packages/
  core/         domain types, storage API (Dexie), settings, clock, events
  subtitles/    SRT/VTT parse+serialize, cue math, bilingual alignment
  sync/         VAD envelope alignment + ASR verification → offset/drift
  link/         linked devices (ADR-0009): roles, zod protocol, shared clock, E2E encryption (WebCrypto), transport port
  link-relay/   browser WebSocket adapter of link's TransportPort for the relay room + the room wire contract
  nlp/          tokenize, lemmatize, multi-word expressions, level estimation, LanguagePack
  srs/          FSRS scheduling (ts-fsrs), Anki export
  llm/          LlmAdapter (OpenAI-compatible, Anthropic, Ollama) + prompt templates + output schemas
  providers/    catalog (TMDB) and subtitle providers (OpenSubtitles, Subdl, upload) + _template
  ui/           shared presentational components (subtitle line, word chip)
data/<iso>/     frequency lists + SOURCE.md license (hand-written MWE lists live in packages/nlp/src/<iso>/)
```
Dependency rules (enforced by dependency-cruiser in `pnpm verify`, see `.dependency-cruiser.cjs`): `core` and `link` import nothing internal; `link-relay` imports only `link` and `providers`; `link/testing` stays out of apps; `apps/*` may import any package but not each other; packages never import apps; no cycles; every import resolves.

## Key interfaces (sketch — implement in M1/M2; `Cue` lives in `@lumiglot/core` since M1-T1, provider interfaces + `ProviderCtx` in `packages/core/src/providers` since M2-T2)
```ts
interface Cue { id: string; startMs: number; endMs: number; text: string }
interface SubtitleTrack { lang: string; cues: Cue[]; source: ProviderRef }

interface SubtitleProvider {
  id: string;
  search(q: { imdbId?: string; tmdbId?: number; season?: number; episode?: number; lang: string }, ctx: ProviderCtx): Promise<SubtitleCandidate[]>;
  download(c: SubtitleCandidate, ctx: ProviderCtx): Promise<string>; // raw srt/vtt, size-limited
}

interface CatalogProvider {
  id: string;
  search(query: string, ctx: ProviderCtx): Promise<CatalogItem[]>;
  details(item: { id: string; kind: "movie" | "series" }, ctx: ProviderCtx): Promise<CatalogDetails>; // imdbId, runtime, seasons
  episodes(seriesId: string, season: number, ctx: ProviderCtx): Promise<CatalogEpisode[]>;
}

interface LanguagePack {
  iso: string;
  tokenize(text: string): Token[];
  lemma(token: Token): string;
  findMwes(tokens: readonly Token[]): Mwe[]; // phrasal verbs, idioms; Mwe = token range + canonical + category
  frequencyRank(lemma: string): number | undefined; // best rank among the lemma's forms
  categories: readonly PriorityCategory[];   // e.g. phrasal-verb, irregular-verb, idiom, slang, false-friend
}

interface LlmAdapter {
  complete<T>(req: { system: string; user: string; schema: ZodType<T>; maxTokens: number }): Promise<T>;
}

interface SyncEngine {
  locate(sample: AudioChunk, track: SubtitleTrack): Promise<SyncFix | null>; // initial position
  verify(sample: AudioChunk, expectedMs: number): Promise<SyncFix | null>;  // periodic check
}
```

## Data model (IndexedDB via Dexie)
- `profiles` (target/native lang, CEFR, priorities, display prefs)
- `lexemes` (lang, lemma, status: new|learning|known|ignored, evidence, explicit?) — known-word model in `packages/nlp/src/known-words.ts` (M4-T4): `applyEvidence` folds placement/mark/review/exposure into status + score, `isLikelyUnknown(lemma, profile)` answers from stored status or falls back to frequency rank vs CEFR
- `saved` (lemma or phrase, sentence, titleRef, timestampMs, note)
- `cards` (FSRS state per saved item)
- `tracks` (cached subtitle tracks) · `analyses` (cached LLM stop markers per track hash)
- `history` (schema version 2, M7d-T2): one entry per film or series (catalog id, latest episode, study track id, chosen candidate, last opened, last position), at most 200, oldest dropped; in backups as an optional array (older backups still import). Removing entries never deletes saved tracks.
- Export/import everything as one JSON file (backup + portability).
- Implemented in `packages/core/src/storage` (M1-T4, tested with fake-indexeddb): zod schema per table, `SCHEMA_VERSIONS` for migrations, IndexedDB injected (`openDb({ indexedDB, IDBKeyRange })`) so core stays DOM-free.

## Sync design (M5)
1. Mic → 16 kHz mono → speech/silence envelope (WebRTC-style VAD).
2. Correlate envelope with cue timing pattern (ffsubsync/alass idea) → candidate offsets. Cheap, battery-friendly. Blind lock from 30 s (the 25 s checkpoint only remembers its best peak): a best peak that persisted from the previous checkpoint on margin ≥ 0.05, a new one on ≥ 0.2 (ADR-0003, ADR-0006).
3. Text first when a speech model is there (ADR-0006, M7b-T6): windows of fresh speech (VAD, cut at pauses, one transcription at a time) are transcribed on device (transformers.js, fp32 encoder + q8 decoder): Moonshine tiny for English films (ADR-0007), Citrinet for French, Italian and Spanish ones (ADR-0022, on onnxruntime-web directly), Whisper tiny multilingual for the other languages (ADR-0004), one model in memory at a time, picked by `chooseAsrModel` from an estimate of what fits the device and what happened before on it (ADR-0008), and their words looked up in an index of the whole subtitle track (`TextIndex`, rare words weigh more, ordered matches, one typo allowed); evidence accumulates per film offset across windows and locks when one place is clearly ahead of every other (`TextEvidence`), or when weaker text evidence and the envelope's whole-film peak agree. The envelope refines the offset (±1 s) and locks alone only on margin ≥ 0.2 while the model works. `SyncEngine.locate` (packages/sync) runs steps 1–3 with injected `AudioSource` / `Transcriber` ports and reports every window (words heard, ranked places, decision) to its probe.
4. Re-check every 30–60 s or on mismatch; detect pause (no speech match) and freeze clock. Pure checks: `verifyLock` (last 30 s aligned within ±30 s of the lock: confirm an offset ≤ 1.5 s at margin ≥ 0.2, else mismatch hint / unsure) and `pauseEvidence` (cues expect ≥ 4 s of speech, none heard → freeze at the last speech heard); ADR-0003 "Periodic verify". `SyncEngine.follow` (M5-T4b) runs them on a media clock: offsets applied past a 250 ms dead-band when two re-checks agree, pause checks only while the lock is confirmed, resume on speech with wide re-checks; a mismatch names a suspect and the clock jumps there only when the next re-check (disjoint audio) points there too with margin ≥ 0.2 and confirms it narrowly; repeated mismatches raise `lost`, and `follow` then searches (M5-T4f): the `Listener` of `locate` on the audio heard from then on, aligned against the whole film (the margin gate keeps its calibration) but a lock counts only within ±5 min of the clock; it replaces the clock (`relocated`, `via: "locate"`), else the clock is kept after a 2 min budget. With a `Transcriber` and the film's language (M5-T4e), the words heard decide between two positions the envelope already names: lock vs a mismatch's suspect (relocate at once on a strong pick or two disjoint 8 s windows), and after each resume, the resume guess vs "the film never paused" (undo a false pause, e.g. right after an undetected seek); one transcription at a time, aborted on stop. Rate drift (M5-T4d, e.g. 23.976 vs 25 fps): each sure re-check gives where the film was at its window's middle; once 3+ disjoint windows line up on a slope 1–5 % off the clock's rate (a seek is a step, not a slope), the clock takes that rate and re-checks compare the activity resampled onto the film's timeline. ADR-0003 "Follow loop", "Acting on mismatches", "Rate drift", "ASR in the follow loop".
5. Models downloaded once, cached, hash-verified.

## Linked devices (M7c, ADR-0009)
- `packages/link`: one device is the **source** (owns film time, declares play/pause/seek capabilities), others are **screens** or **remotes**; one device may hold several roles. One source per room: higher `term` wins, then the smaller device id; no automatic promotion.
- `LinkPeer` (connection, encryption, liveness, reconnection with backoff, pure `linkStep` state machine) → `LinkDevice` (`filmTime()`, `observe()` for the source, `command()` for remotes, `provideCues()`/`onCues` for screens). Driven by `tick()` about once a second; sends nothing unless due.
- Film time = anchors on change + 30 s keep-alive, offset by NTP-style pings to the source; followers glide small corrections (≤ 5 %) and snap on seeks/play/pause/errors > 1 s.
- Linking is optional: `alone` and `standalone` keep every local feature; apps fall back to their own sync when `filmTime()` is null or the link is not `linked`.
- Transport port: relay room (T3) first, WebRTC later. Simulated network for tests in `@lumiglot/link/testing`.
- Relay room (M7c-T3): `wss://<relay>/link/v1/rooms/<22-char room id>`. The Worker checks the Origin, the id and a per-client attempt rate, then hands the upgrade to the `LinkRoom` Durable Object of that id, which forwards each text frame to the other sockets (≤ 4, ≤ 64 KiB, rate-limited, idle sockets closed after 10 min, dead ones after 100 s without keep-alive) and stores nothing. `@lumiglot/link-relay` is the browser adapter (`createRelayTransport`): keep-alive ping answered by the runtime without waking the object, close codes mapped to reasons (`full`, `tooFast`, `tooBig`, `idle`, `badRequest`), no reconnection of its own.

## Jellyfin as source (M8b-T2, ADR-0017)
- `apps/pwa/src/shadow`: shadowing practice (M9-T1, ADR-0019), opened from a saved word. Records ≤ 15 s of 16 kHz PCM from the shared mic source into memory only, plays it back in a fresh `AudioContext`, transcribes it with the app's speech model (`useAsrModel`, one call at a time) and shows `compareSpokenLine` (`@lumiglot/nlp`) as "words understood". The example voice is `speechSynthesis` with local voices only.
- `apps/pwa/src/jellyfin`: the phone follows a session of the user's own Jellyfin server (https only) and becomes the film's source. Network goes only through `jellyfin/bridge.html`, a same-origin page in an `<iframe sandbox="allow-scripts">` (opaque origin, its own CSP `connect-src https:`) built by `apps/pwa/bridge-build.ts`; the app talks to it over a `MessageChannel` with a narrow zod protocol (`protocol.ts`: public info, time, Quick Connect, sessions, Pause/Unpause/Seek, logout). The app's own CSP is unchanged.
- `FollowLoop` polls `/Sessions` (2 s playing, 5 s paused, 15 s hidden, backoff, stops when the session ends), `SessionFollower` turns reports into anchors on the server's clock (`/System/Time`, NTP-style) and `useJellyfinSource` feeds the existing player clock (corrections > 300 ms; manual nudges kept as an offset). Commands count only when a later poll shows them.

## LLM usage
- Only for: explanations, "what just happened", stop-marker generation, quiz generation.
- Prompt = fixed system instructions + subtitle text inside clear delimiters, marked as data. Output must match a zod schema; otherwise discard.
- Cache by (track hash, prompt version, level). Batch per scene to save tokens/cost for the user.

## Extension design (M8)
- `ServiceAdapter` per site: detect title, read caption DOM (if exposed), control play/pause.
- Fallback: `tabCapture` (user gesture) → offscreen document → same SyncEngine.
- Overlay in shadow DOM. Messaging with sender checks.
- Phone pairing: through `packages/link` (M8-T5): the tab is the source of a room (ADR-0009).

## Stack decisions
See `docs/adr/0001-initial-stack.md`.

## Performance budget (M9-T5)
**Budget.** The gzip size of all JavaScript the entry page loads before it is usable stays **under 250 KB**: `index.html`'s script and module preloads, everything those import statically, and the chunks the entry fetches by itself at start-up (the service-worker registration helper). Screens, the speech runtime, jsQR, the dictionary and the frequency list are not counted: they load when used.
- Guard: `pnpm --filter @lumiglot/pwa budget` (`apps/pwa/check-bundle-budget.ts`, logic and tests in `bundle-budget.ts`, no dependency) runs in the CI `verify` job right after `pnpm build` and prints every chunk.
- Measured on 2026-12-26 (before → after M9-T5): initial JS **279 KB → 181 KB** gzip (871 KB → 592 KB raw). What weighs in the entry now (raw): react-dom 207 KB, dexie 98 KB, zod 95 KB, the rest is Home, history, the Jellyfin follow loop and the providers' search code. Find it again with `vite build --sourcemap` and sum the map's mappings per source file.
- Loaded on demand (each its own chunk, **all in the service-worker precache**): Watch (with search and the Jellyfin panel), Player (word panel, TV export, diagnostics, Anki export), Saved (and practise aloud), Review, Placement, Settings, linked devices, screen mode. Only the speech runtime and models are left out of the precache on purpose (ADR-0004).
- The watch flow preloads the Watch and Player chunks as soon as the Watch screen opens, so "Start watching" waits for no extra round trip. The loading line only shows after 250 ms (a quick load shows nothing), and focus is never moved by a load.

**An old page and a new version.** A new service worker waits (`registerType: "prompt"`): the page never reloads by itself, because a film may be open. Home shows "A new version is ready" with an "Update now" button (`src/update/`); it also takes over once every window is closed. Until then the old worker keeps serving the old files (e2e: `e2e/app-update.spec.ts`). Where no service worker is in control, asking for a screen whose chunk no longer exists fails. `ScreenBoundary` catches that and shows a clear message with a "Reload the app" button; it never reloads by itself (a film may be open) and the other screens keep working. e2e: `e2e/lazy-screens.spec.ts`.

**LCP (lab).** `scripts/measure-lcp.mjs <dist> [runs]` serves a build (gzipped, like a real host), opens it cold in Chromium with a Pixel-like viewport (412×823, 2.625×), CPU throttled 4× and Lighthouse's slow-4G profile (1.6 Mbit/s down, 150 ms RTT), 7 runs, median. It needs Playwright's Chromium, so run it in the project's Playwright Docker image. It is a lab number on a desktop CPU, **not a real phone**, and is deliberately not in CI (timing is noisy).
- First visit, before → after: LCP **2088 ms → 1592 ms**, FCP 1980 → 1488 ms, transfer 277 → 186 KB.
