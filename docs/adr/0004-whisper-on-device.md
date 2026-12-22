# ADR-0004: Confirm sync locks with Whisper on device (transformers.js)
- Status: proposed (provisional model + backend; phone run pending, see "Device run must confirm")
- Date: 2026-12-16

## Context
M5-T2 spike for step 3 of the sync design (docs/ARCHITECTURE.md "Sync design (M5)").
ADR-0003 showed the VAD envelope finds the film position but short windows sometimes lock on a
wrong peak, so ASR must **confirm** locks. The ASR question is therefore narrow: *given a few
seconds of audio and the 2–5 candidate positions the envelope proposes, which one (if any) do
these words belong to?* It is not full transcription. Constraints: audio never leaves the device,
MIT/Apache/BSD/ISC only, no weights in git, must run in a phone browser (Android Chrome, iPhone
Safari), CSP stays strict.

**Test material.** No TTS or phone here, film audio cannot be downloaded. So the benchmark builds a
10-minute "film" from real read speech: the 73 utterances of the LibriSpeech dummy set
(CC BY 4.0, Panayotov et al. 2015; downloaded at run time, **not committed**), with gaps of
0.6–2.5 s, an SRT of 130 cues (≤ 12 words, edges jittered like real subtitles) and three room
conditions with reverb: **clean** (speech-to-noise ~29 dB), **noisy** (fan noise + TV volume
steps ±8 dB, ~8.5 dB) and **music** (chord bed + noise + volume steps, ~4.8 dB).
`scripts/asr-spike/make-testdata.py` is deterministic.

**What is measured** (`scripts/asr-spike`, headless Chromium 160 in the Playwright image, desktop
x86-64, 4 cores, cross-origin isolated): model download size, cold load (download + compile) and
warm load (from Cache Storage), WER on 12 whole utterances per condition, and the M5-T3 use case:
10 windows × 3 conditions per window length (5, 8, 12 s) at seeded positions; each window is
transcribed and `matchTranscript` (new in `@lumiglot/sync`) chooses between the true start and
4 wrong starts > 30 s away. **Only rivals > 30 s away were tested.** Starts a few seconds apart
share the same cues, so text cannot separate them: the matcher abstains on such ties
(`minMargin`, unit-tested) and the envelope, which resolves them to ~0.1 s, decides.

## Decision
1. **Runtime: transformers.js** (`@huggingface/transformers` 4.3.2, Apache-2.0) on
   onnxruntime-web (MIT), browser build only: `onnxruntime-node` and `sharp` (whose libvips
   binary is LGPL-3.0) are removed with pnpm `overrides: { onnxruntime-node: "-", sharp: "-" }`,
   as in the spike's `pnpm-workspace.yaml`. All 30 remaining packages are MIT/Apache-2.0/BSD-3/ISC.
2. **Model (provisional): `Xenova/whisper-tiny` (multilingual), encoder fp32 + decoder q8**,
   66 MB, revision pinned (`5332fcc35e32a33b86612b9a57a89be7906102b1` checked 2026-12-16; the
   spike passes these `revision`s, see `REVISIONS` in `scripts/asr-spike/src/engine.ts`).
   Weights: OpenAI Whisper, MIT ("Whisper's code and model weights are released under the MIT
   License"); the Xenova ONNX conversions declare Apache-2.0. Use `Xenova/*`, not
   `onnx-community/whisper-tiny` (no licence declared). Multilingual because films are in the
   language being learned; `tiny.en` is only slightly better on English. `whisper-base`
   (fp32 enc + q8 dec, 139 MB) is the candidate upgrade if phones run it fast enough (below).
   **Never quantise the encoder**: q8 encoder doubles WER on clean speech and breaks in noise.
3. **Backend:** WebGPU when `navigator.gpu.requestAdapter()` returns an adapter, else WASM.
   Same files for both if the device run allows (decoder q4, as transformers.js examples use on
   WebGPU, makes the download 122 MB instead of 66 MB; see WebGPU below). Single-threaded WASM
   unless the page is cross-origin isolated (see CSP below).
4. **Use (input to M5-T3/T4):** transcribe **8 s** windows (12 s when the envelope is still
   ambiguous after 30 s; 5 s saves little, see cost), generation capped at `max_new_tokens: 96`,
   `language` = the film's language, `task: "transcribe"`. Feed the envelope's top peaks to
   `matchTranscript(transcript, cues, candidates, { windowMs })`: words are accent/case folded,
   compared in order (LCS), weighted by length (function words count less), one typo allowed in
   words ≥ 5 letters. **Accept** when it returns a position: ≥ 3 *different* words heard, best
   score ≥ 0.5 and ≥ 0.2 ahead of the next candidate (`minWords`, `minScore`, `minMargin`).
   Otherwise keep listening; never treat an abstention as a mismatch. Noise, music and silence
   abstain because Whisper then outputs 1–2 words ("you", "the") or loops ("you you you" is one
   word); both cases are unit-tested.
5. **Model files and WASM are served from our own origin** (M5-T6): pinned files mirrored next to
   the PWA, cached in Cache Storage. transformers.js does not verify hashes, so M5-T6 adds a
   verifying fetch/cache that checks each file's SHA-256 against a manifest in `packages/sync`
   (docs/SECURITY-MODEL.md "Tampered model files") before handing it to the runtime. Lazy: the
   transformers.js chunk is loaded with a dynamic `import()` only when listening is turned on.

**M5-T6a (2026-12-19) hosting.** Hashes are pinned in `packages/sync/src/asr-manifest.json`:
7 model files (66.4 MB incl. tokenizer/config; no weights in git) and onnxruntime-web
`1.31.0-dev.20260914-8d85527a0` WASM taken from the npm tarball (tarball hash pinned; both the
asyncify and the plain `ort-wasm-simd-threaded` builds, 14 + 27 MB, so T6b/the phone run can pick).
`scripts/fetch-asr-model.mjs` runs in the Pages build (after `vite build`, so never precached) and
aborts on any mismatch. Licences re-verified: Xenova conversion Apache-2.0 (card metadata only, no
LICENSE file), OpenAI Whisper MIT, transformers.js Apache-2.0, onnxruntime-web MIT (the npm package
ships no LICENSE/ThirdPartyNotices, so the build mirrors them from the matching commit into
`asr/licenses/`). The app's `ModelStore` re-hashes on every `read` (T6b must make `read` the only source of model bytes: never hand the runtime a bare URL). The manifest is a build-time JSON in git, checked by hand in `asr-manifest.ts` (no zod: not a runtime boundary). Threading decision stays
1 thread (GitHub Pages cannot send COOP/COEP; a service-worker shim is not "small and clearly safe").

**M5-T6b (2026-12-19) runtime in the PWA.** `@huggingface/transformers` 4.3.2 (Apache-2.0; ~580 kB / 165 kB gzip chunk, loaded by dynamic `import()` only when a downloaded model is used; kept out of the Workbox precache, cached at first use by a CacheFirst runtime route so offline listening works; the 27 MB `.wasm` Vite would copy into `assets/` is dropped). pnpm `overrides` remove `onnxruntime-node` and `sharp` (as in the spike). Wiring (`apps/pwa/src/asr/whisper.ts`): `allowRemoteModels = false`, `env.fetch` rejects, a custom cache whose `match` returns bytes from `ModelStore.read` (re-hashed every time; a failed file reads as missing, so the loader fails instead of fetching), `useWasmCache = false` (no `blob:` script), WASM binary passed as verified bytes (`wasmBinary`), factory script `ort-wasm-simd-threaded.mjs` loaded by URL from our origin (same trust as app code), 1 thread, no proxy worker. The plain (non-asyncify) CPU build is used: 14 MB instead of 27 MB; total download 80.7 MB (model 66.4 + WASM 14.3). CSP: `script-src 'self' 'wasm-unsafe-eval'` only (no `blob:`, no new connect-src host). Checked by hand in headless Chromium under the production meta CSP: download, hash check, load and Whisper tiny on a LibriSpeech clip gave the right sentence (~4.7 s incl. load, 1 thread), no CSP violation, only our origin requested. Transcription ran on the main thread (moved to a worker in M7b-T7, below).

**M7b-T7 (2026-12-22) worker, warm-up, WebGPU when it helps.**
- *Worker.* Whisper runs in a same-origin module worker (`apps/pwa/src/asr/whisper-worker.ts`, bundled by Vite as `assets/whisper-worker-*.js`, ~106 kB, precached; transformers.js stays a lazy chunk the worker imports, never precached, cached at first use). The worker builds its own read-only `ModelStore` over Cache Storage (re-hash on every read, fetch port rejects), so the bytes the runtime sees are verified exactly as before. Messages are zod-validated both ways (`worker-protocol.ts`: known types, ≤ 60 s of PCM, bounded text, error codes only); PCM is copied and its buffer transferred. A worker loaded from a URL is not covered by the page's `<meta>` CSP (GitHub Pages sends no CSP header), so the worker locks itself down in code before anything else (`worker-lockdown.ts`: no fetch/XHR/WebSocket/EventSource, no nested workers, no `URL.createObjectURL`); the page's CSP is unchanged (`worker-src 'self'` was already there). Crash (`error`/`messageerror`), an unreadable reply, a 90 s time-out and out-of-memory end the worker; WASM failing makes the session fall back to the envelope and say so (`listen.note.asr-failed`), WebGPU failing switches to WASM (below). Stop no longer waits for a window: the worker is simply left or terminated.
- *Warm-up and memory (superseded 2026-12-22 by the iPhone hotfix below: no warm-up, model freed 30 s after a session's last window and 30 s after the last session).* When the listening panel is on screen with a downloaded model (never opening the mic) the worker loads the model and transcribes one dummy window (the probe clip below, or 1 s of silence), so the first real window pays neither load nor shader compilation. The model is freed 2 min after the last session ended (or after an unused warm-up), at once when the page is hidden, when the panel closes and when the model is deleted; it is warmed again when the page comes back with the panel open.
- *WebGPU (since the iPhone hotfix below: only after the user asked for it, never on iPhone/iPad, plain build downloaded by default).* WebGPU needs onnxruntime's asyncify build (27 MB; the plain CPU build is 14 MB and has no WebGPU). Devices whose browser reports a WebGPU adapter download the asyncify build **instead of** the plain one (it runs both backends): 93.3 MB instead of 80.7 MB on those devices only (accepted by the maintainer 2026-12-22), same 66 MB model files (encoder fp32 + decoder q8, no q4 decoder). A device with an adapter that already holds the plain build is **offered** the asyncify binary in the model panel ("Try graphics acceleration", 27 MB, never automatic); it replaces the plain one only after its SHA-256 verified, and a failed download leaves the plain one working. **A session never waits for the measurement**: with WebGPU untested (`webgpu-untested`) the model starts on WASM at once, and the warm-up times one extra WASM window of a 5.9 s LibriSpeech clip (`public/asr/probe-en.pcm`, CC BY 4.0, 187 kB, SHA-256 pinned). After 20 s warm and idle (no session) the runtime frees the WASM model (never two models in memory), loads WebGPU with a 20 s cap on load + warm-up window, then times one window and cuts it as soon as it can no longer win (`wasmMs / 1.25`). WebGPU is kept only if its text matches the clip (≥ 80 % of the words in order) and it is ≥ 1.25× faster; then its worker stays loaded (no third load). Otherwise WASM is loaded again in that idle moment: keeping the WASM worker during the WebGPU measurement would hold two models. A loss by time (cap or cut) is remembered as `webgpu-slower`, an error as `webgpu-failed`, wrong text as `webgpu-wrong`; a session or a release that interrupts the probe stops it at once (its worker is terminated) and nothing is remembered. The choice and times are kept in `localStorage` (`lumiglot.asr-backend`, keyed by the user-agent string, never reported). Any later WebGPU failure (load, warm-up, window, crash) is remembered as `webgpu-failed` and the session continues on WASM. The diagnostics report adds `asr.backend` (backend, reason, probe times), `asr.loadMs` (load + warm-up) and `asr.windowMs` (last, median, count of the last 20).
- *iPhone hotfix (2026-12-22, containment; supersedes the warm-up and automatic WebGPU above).* The maintainer's iPhone 13 hung and reloaded a few seconds after opening the player, only with the model downloaded (iOS kills pages that use too much memory; no crash log, so the cause is very likely, not proven). Now: nothing loads the model until the user taps Start listening / Identify again (no warm-up on opening the player or on returning to the page); WASM is the default and the plain build is the one downloaded; WebGPU (and any saved WebGPU choice) is used only after the user tapped "Try graphics acceleration" (`lumiglot.asr-webgpu`), and never on iPhone/iPad (including iPadOS reporting itself as a Mac), where it is not offered. A crash guard writes `lumiglot.asr-active` (stage only: `load`, `session`, `probe`) synchronously before a worker starts and removes it once no model is in memory any more (the idle release up to 2 min after Stop, release, page hidden, pagehide, a handled failure), so a page killed during a load that Stop did not cancel still counts; a mark found at page load means the previous page probably died with the model in memory: listening uses the sound pattern only and says so, offering "Try the speech model again" and "Delete speech model". `ModelStore.status()` no longer reads file bodies (entry presence only; entries are stored only after verification and `read()` still re-hashes), and `read()` reads each file once. The peak memory itself is measured and lowered in the follow-up.
- *iPhone hotfix, PR 2 (2026-12-22): memory measured.* `e2e-asr/memory.spec.ts` sums the RSS of Chromium's renderer process (page and speech worker share it) every 50 ms on the real model, fake mic playing the LibriSpeech test film; CDP gives the worker's JS heap and ArrayBuffer/WASM backing stores. Headless Chromium in the Playwright image, desktop CPU: **not iOS Safari**, so these numbers compare versions, they are not an iPhone budget (we know no published per-page limit for Safari on a 4 GB iPhone 13; only the device can tell). WebKitGTK from the same image never reached the player's model panel, so there are no WebKit numbers.

  | renderer RSS (MB) | before (#89) | after (#92 + PR 2) |
  |---|---|---|
  | blank page | 274 / 275 / 309 | 257 / 257 / 256 |
  | open the player, 30 s idle | **1,047 / 1,047 / 985** | **294 / 295 / 291** |
  | peak of first load + windows (5 min, 1 min, 1 min runs) | 1,178 / 1,177 / 1,127 | 1,450 / 1,204 / 1,163 |
  | end of a 5 min session | 728 | **210** (freed 30 s after the last window) |
  | stop + 15 s | 729 / 716 / 682 | **212 / 205 / 204** |

  Where the peak comes from (stage marks in a debugging build): reading the files 330 → 524 MB, ONNX sessions built ~690–730 MB, **the first window +400–450 MB**, the second up to ~1.25–1.3 GB. The worker's JS heap stays ≤ 34 MB; its ArrayBuffer/WASM stores were polled at 250–720 MB; feature extraction is negligible; disabling WASM tier-up changed nothing; `max_new_tokens: 1` (encoder only) gave the same spike. So the peak is the **encoder pass over its fixed 30 s input** (1,500 positions: 6 heads × 1500² fp32 ≈ 54 MB per attention matrix per step), not file copies. Adopted anyway because they are free: model files reach the runtime as a one-chunk stream (no `Response` copy per file), `wasmBinary` is dropped after the sessions are built, no CPU memory arena or memory pattern kept across windows (1,295 → 1,222 MB in one A/B, within run-to-run noise), and the model is freed 30 s after a session's last window and after the last session (was 2 min): after the lock the follow loop asked for **no** window in 5 min, and its questions keep 20 s of audio, so a reload (~4 s here) still answers them. The crash mark now records `read-files`, `create-session`, `first-window`, `session`, `probe`; the report shows `asr.previousCrash`.

  **Options for the peak** (spike page, same harness, 1 WASM thread, main thread, so only the differences between rows count; WER on the M5-T2 bench, 8 s windows right/wrong/abstain on 3 clean positions):

  | model | download | peak over blank | WER clean / noisy | 8 s window | licence |
  |---|---|---|---|---|---|
  | Whisper tiny fp32 enc + q8 dec (current) | 66.4 MB | +1,468 MB | 0.121 / 0.395 | 2.4 s, 3/0/0 | MIT weights, Apache-2.0 conversion |
  | Whisper tiny q8 enc | 43.6 MB | +1,488 MB | 0.232 / 1.358 | 1.8 s, 2/0/1 | same |
  | Whisper tiny fp16 enc | 50 MB | +1,577 MB | 0.121 / 0.405 | 2.5 s, 3/0/0 | same |
  | Moonshine tiny (fp32 enc + q8 dec, `onnx-community/moonshine-tiny-ONNX`) | 55 MB | **+697 MB** | **0.053 / 0.289** | **0.6 s**, 3/0/0 | MIT (model card tag) |

  Quantising Whisper's weights does not lower the peak (the activations of the 30 s pass dominate). A shorter Whisper encoder context needs a re-exported model (attention memory falls with the square of the context) and loses accuracy without fine-tuning (see "Cheaper windows"); not measured. Moonshine encodes only the audio it is given, so the peak halves and windows are ~4× faster, but **Moonshine tiny is English only**; other languages would still need Whisper (or Moonshine's per-language models, whose licences must be checked). **Recommendation, not done here:** let the maintainer's iPhone decide first (crash guard and stage in place). If it still dies at `first-window`, make iOS sound-only by default (no download, blind locks stay ~1 in 8 wrong on read speech, ADR-0006) as the immediate step, and evaluate Moonshine tiny for English films as a new ADR (download, bench on the text-first locate, device run).
- *Cheaper windows: not possible with these files.* The encoder's input axis is declared dynamic, but the graph adds the full 1500×384 positional table without slicing: 3000 mel frames run (1.75 s for the encoder alone, one desktop thread, Node + onnxruntime-web), 1000 frames fail with a broadcast error. A shorter encoder input needs a re-exported model (a new download) and, per the whisper.cpp `audio_ctx` experience, loses accuracy without fine-tuning. Not adopted; the encoder is ~80 % of a window's time, so WebGPU is the lever.
- *Measured here (headless Chromium in the Playwright image, desktop CPU, no GPU; real model and runtime, fake mic playing the LibriSpeech test film, `e2e-asr/`):* longest gap between animation frames while listening and transcribing: **2,250 ms before** (main thread; 638 frames in 16.1 s) vs **17 ms after** (worker; 913 frames in 15.2 s). WASM in the worker: load + warm-up 3.9 s, 2.2 s per window (median of 2). With SwiftShader's CPU-emulated WebGPU adapter (`ASR_WEBGPU=1`), first version (probe before the session): WebGPU's text matched the clip but took 68.6 s vs 2.6 s on WASM, `wasm (webgpu-slower)`. Bounded version (two runs): the WebGPU load + warm-up hit the 20 s cap, the worker was terminated and `webgpu-slower` remembered (wasm 2.4–2.5 s); listening then ran at 2.2 s per window, longest frame gap 17 ms. The WASM reload right after the cut took 26–29 s instead of ~4 s: terminating the worker does not stop GPU work already queued, and SwiftShader runs it on the same CPU. On a real GPU that queue is short; it is why the probe only runs when idle. WASM runs of the frame-gap test: 17 ms in 3 of 4; one run on a busy host (model load 14 s instead of 3.9 s) showed a 2.95 s gap, not reproduced in two re-runs. **Not measured:** any real GPU and any phone; WebGPU speed and the probe's outcome on real devices are the open question, now answered by each device itself and visible in its report.

### Measured: size and speed (WASM, 4 threads unless noted)
| Model (encoder / decoder) | Download | Cold load | Warm load | 5 s window | 8 s window | 12 s window |
|---|---|---|---|---|---|---|
| tiny q8 / q8 | 43.6 MB | 4.9 s | 0.63 s | 1.0 s | 1.1 s | 1.4 s |
| **tiny fp32 / q8** | **66.4 MB** | 8.4 s | **0.72 s** | 1.1 s | **1.3 s** | 1.5 s |
| tiny.en q8 / q8 | 43.0 MB | 5.5 s | 0.59 s | 1.0 s | 1.2 s | 1.4 s |
| tiny.en fp32 / q8 | 65.8 MB | 8.1 s | 0.77 s | 1.1 s | 1.2 s | 1.5 s |
| base q8 / q8 | 79.7 MB | 8.8 s | 0.71 s | 1.9 s | 1.9 s | 2.3 s |
| base fp32 / q8 | 139 MB | 15.0 s | 0.82 s | 2.0 s | 2.2 s | 2.5 s |
| tiny fp32 / q8, **1 thread** | 66.4 MB | 8.1 s | 0.74 s | 2.2 s | 2.4 s | 2.7 s |
| base q8 / q8, **1 thread** | 79.7 MB | 8.2 s | 0.72 s | 3.5 s | 3.7 s | 4.3 s |
| base fp32 / q8, **1 thread** | 139 MB | 16.1 s | 0.87 s | 4.6 s | 4.8 s | 5.3 s |

Rows from three runs on a shared host; the final run (final matcher, pinned revisions,
`useWasmCache = false`) repeated the fp32-encoder rows within ±5 % on window times (cold loads
~1 s slower, one warm load 2.1 s under host load) and added the base fp32 1-thread row. Window times are medians on the clean condition (noisy/music within ±10 %; p90 up to 3 s when
Whisper loops, which the token cap bounds). Whisper always encodes a 30 s frame, so a 5 s window
costs ~75 % of a 12 s one. Plus the WASM runtime: 26.9 MB (6.7 MB gzip) once, cached.

### Measured: accuracy
| Model (encoder / decoder) | WER clean | WER noisy | WER music |
|---|---|---|---|
| tiny q8 / q8 | 0.23 | 1.36 | 0.88 |
| **tiny fp32 / q8** | **0.12** | **0.40** | **0.30** |
| tiny.en q8 / q8 | 0.07 | 0.42 | 0.21 |
| tiny.en fp32 / q8 | 0.06 | 0.38 | 0.24 |
| base q8 / q8 | 0.11 | 0.32 | 0.18 |
| base fp32 / q8 | 0.10 | 0.27 | 0.13 |

Candidate choice (30 windows per length over the 3 conditions; "right / wrong / abstain"):

"Judged" windows are those where Whisper heard ≥ 3 different words (below that the matcher
abstains whatever the candidates).

| Model | 5 s | 8 s | 12 s | True start scores ≥ 0.5 (judged windows) |
|---|---|---|---|---|
| tiny fp32 / q8 | 20 / 0 / 10 | 21 / 0 / 9 | 21 / 0 / 9 | 69 % / 70 % / 73 % |
| tiny.en fp32 / q8 | 18 / 0 / 12 | 18 / 0 / 12 | 24 / 0 / 6 | 75 % / 67 % / 89 % |
| base fp32 / q8 | 21 / 0 / 9 | 26 / 0 / 4 | 24 / 0 / 6 | 78 % / 90 % / 92 % |

**No wrong candidate (> 30 s away) reached 0.5 in any judged window** (315 windows × 4 wrong
candidates: the three fp32-encoder configs above plus their 1-thread runs, final matcher; 0 wrong
picks). An earlier matcher that forgave typos in 4-letter words
picked one wrong start ("work" ≈ "word"); hence the ≥ 5-letter rule. Most abstentions are noisy or
music windows where Whisper heard < 3 words or hallucinated; clean speech almost never abstains
at 8–12 s. So ASR is a **safe** confirmer (no false confirmations seen) whose **availability**
drops with noise: in a loud room the app needs 2–3 windows to confirm.

### Engine safeguards (M5-T3b, `SyncEngine.locate`)
> M7b-T6: `locate` no longer confirms envelope peaks with these rules; it searches the words in
> the whole track (ADR-0006). The rules below still guard the follow loop's relocator.

The matcher's thresholds above hold on real read speech (LibriSpeech). The engine was also
tested with fake transcribers on the synthetic 2 h film of ADR-0003, whose dialogue is random
lines over a ~45-word vocabulary: much easier to match by chance than real language. There,
`matchTranscript` alone confirmed **wrong** peaks: a transcriber returning the words of another
scene (30 min later) gave 3–4 wrong locks per 40 positions, from short generic transcripts
("The should look." scored 0.69). So the engine adds three rules on top of rule 4 above:
1. **Decoys**: the transcript is also scored at 24 film positions spread over the search
   range (≥ 30 s from every candidate); the margin is taken over candidates and decoys, and a
   decoy winning is an abstention. Words that fit random scenes prove nothing. (8 decoys still
   let 1 wrong lock per 40 through.)
2. **Persistence**: ASR may only confirm a peak that was already an envelope candidate at the
   previous checkpoint (moved forward by the audio heard, ±1 s). The truth persists across
   checkpoints (ADR-0003: rank 1 or 2); a chance peak of one window rarely does. This caught a
   case where the wrong-scene words came from exactly where a fresh rank-4 peak sat.
3. **Corroboration**: a pick scoring ≥ 0.8 locks at once; a weaker one (0.5–0.8) locks only
   if the next ASR window picks the same film position (±1 s). "At maybe maybe bring she
   said." matched a persistent wrong peak at 0.67 by chance, once in 120 trials.

Other engine behaviour: 8 s window first, 12 s after that; ASR runs concurrently with listening
(the result is moved forward by the audio heard meanwhile); one transcription at a time; an
envelope lock during a transcription aborts it; abstentions and transcriber errors keep it
listening (after 3 errors in a row ASR is no longer called); transcripts are capped at 2000
characters before matching.

Forced ASR (envelope gate off: every lock must come from ASR), 40 positions × 3 noise profiles,
80 s of audio, whole film searched (`LUMIGLOT_BENCH=1 pnpm test -- packages/sync/src/sync-engine.test.ts`):

| Fake transcriber | ASR locks (of 120) | Wrong | Median \|err\| | Locked after | ASR calls (median) |
|---|---|---|---|---|---|
| perfect (words spoken in the window) | 120 | 0 | 56–92 ms | 45 s | 1 |
| degraded (every 3rd word wrong, every 5th dropped) | 117 | 0 | 63–87 ms | 55 s | 2 |
| another scene: +30 min, +10 min, −45 min | 0 | 0 | – | – | – |
| another scene, hold-out after tuning: +5 min, +75 min | 0 | 0 | – | – | – |

Unit tests (default `pnpm test`) also cover silent, looping ("you you you"), wrong-language and
throwing transcribers (no lock, keeps listening to the end), no transcriber, cancel during a
transcription (rejects with `AbortError`, aborts the transcriber, releases the mic), an abort
landing together with a lock (still rejects), and the wall-clock budget (a timer, so a stalled
mic or a hung transcriber cannot keep it listening). Real Whisper output will be noisier than these fakes; the device run
(below) should also log how often rules 1–3 reject a pick that was right.

Follow loop (M5-T4e): the same decoys and thresholds decide between two positions the loop
already names (lock vs suspect, resume guess vs "never paused"); ADR-0003 "ASR in the follow loop".

### WebGPU
No GPU in the agent environment. Headless Chromium with SwiftShader (CPU-emulated WebGPU) gets an
adapter and runs the WebGPU path end to end: `tiny-webgpu` (encoder fp32 + decoder q4) loads
(cold 12.4 s, warm 1.1 s) and transcribes correctly (one utterance per condition: WER 0.12 /
0.06 / 0.24), at ~11–12 s per audio second, which only reflects CPU emulation. **Speed on real
GPUs is the main open question for the device run.** Note the size: the q4 `decoder_model_merged`
is 86.7 MB (larger than q8's 30.7 MB), so `tiny-webgpu` downloads **122 MB** vs 66 MB. The
device run should also try decoder q8 or fp16 on WebGPU; if speed is similar, use the same
66 MB files for both backends (one download, one cache).

### CSP and hosting (to apply in M5-T6, not changed by this spike)
- `script-src 'self' 'wasm-unsafe-eval'`: needed to compile WebAssembly under CSP.
- transformers.js by default (`env.useWasmCache`) loads onnxruntime's JS factory as a `blob:`
  URL, which would need `script-src blob:` (and `worker-src blob:` for threads). Prefer
  `env.useWasmCache = false` and `wasm.wasmPaths` pointing at our origin (as the spike does,
  without a CSP); M5-T6 must verify under the real meta CSP that no `blob:` script or worker
  is created.
- Model download from huggingface.co would need `connect-src https://huggingface.co
  https://*.hf.co` (files redirect to region CDNs such as `us.aws.cdn.hf.co`), a wildcard we do
  not control, and it tells Hugging Face the user's IP (no audio). **Prefer same-origin hosting**
  of the pinned files (GitHub Pages allows 100 MB per file; the largest file of the chosen tiny config is
  32.9 MB; the q4 decoder is 86.7 MB and base's fp32 encoder 82.5 MB): no `connect-src` change at all. Never let transformers.js pick
  a CDN or fall back to the Hub: set `wasmPaths`, `localModelPath` and
  `env.allowRemoteModels = false` explicitly (fail closed in code, not only by CSP).
- Multi-threaded WASM needs `crossOriginIsolated` (COOP + COEP). GitHub Pages cannot set
  headers; options are a COOP/COEP service-worker shim or another host. Single thread costs ~2×
  (table). Decide in M5-T6 with the phone numbers.
- Workbox: keep the transformers.js chunk, the WASM and the models out of the precache list
  (lazy, cached on first use); the initial JS budget (M9-T5) is unaffected.

### Device run must confirm (human, `scripts/asr-spike/README.md`)
On a mid-range Android (Chrome) and an iPhone (Safari), configs `tiny-fp32enc-wasm`,
`base-fp32enc-wasm`, `tiny-fp32enc-webgpu` (same 66 MB files), `tiny-webgpu`, `base-webgpu`:
1. warm load ≤ 3 s and no tab crash (memory, especially base fp32 on iOS);
2. 8 s window ≤ 5 s on WASM (else confirmations lag the 30–60 s verify cycle) and ≤ 2 s on
   WebGPU; if base on WebGPU is ≤ 2 s, make base the default on WebGPU devices;
3. iPhone: the asyncify WASM build works (else use the plain `ort-wasm-simd-threaded` build,
   which transformers.js picks for Safari < 26 without WebGPU) and whether WebGPU is available;
4. read-aloud WER ≤ 0.2 with raw mic (`echoCancellation/noiseSuppression/autoGainControl: false`);
5. battery: % drop over 10 min of one 8 s window every 30 s (the verify cadence of M5-T4).

## Consequences (good / bad)
- Good: the confirmer never confirmed a wrong position here; it turns ADR-0003's ambiguous locks
  into "confirm or keep listening". Language-agnostic matching, pure and unit-tested.
- Good: tiny is 66 MB once, ~0.7 s warm load, ~1.3 s per 8 s window on a desktop core budget;
  everything stays on the device.
- Bad: a 66 MB download (plus 27 MB WASM) before auto-sync works; must be opt-in, on Wi-Fi
  advice, with progress (M5-T5/T6).
- Bad: in noise and under music Whisper tiny often hears nothing usable (abstains 30–70 % of
  noisy windows). Real films add accents, overlapping voices and songs: expect more abstentions.
- Bad: transformers.js 4.3.2 pins a **dev prerelease** of onnxruntime-web (1.31.0-dev). Pin
  exact versions and re-run this benchmark on upgrades. Its npm package declares
  onnxruntime-node and sharp as hard dependencies: the overrides are required.
- Synthetic limits: LibriSpeech is read audiobook speech, the rooms are simulated, the CPU is a
  desktop. Phone numbers will be slower (estimate 3–5× on WASM).

## Alternatives considered
- **onnxruntime-web directly** with our own log-mel + tokenizer decode: avoids transformers.js
  (~1.2 MB JS) but re-implements Whisper pre/post-processing; not worth it for the spike.
- **whisper.cpp WASM** (MIT): fast, but ships its own model format/hosting and threads need COOP/COEP
  the same way; transformers.js gives WebGPU for free.
- **Web Speech API** (`SpeechRecognition`): sends audio to Google/Apple servers on most
  browsers, violates "audio never leaves the device". Rejected.
- **Quantised encoder (q8/q4)**: smaller (43 MB) but WER 0.23 clean / 1.36 noisy. Rejected.
- **Distant rivals only by text, near ones by envelope** is the split used here; matching text
  against positions 3–10 s apart is ambiguous by design (shared cues) and unnecessary.

## How to reproduce
`scripts/asr-spike/README.md` (test data, build, headless run, summary tables with
`node scripts/asr-spike/summarize.mjs results.json`). Unit tests:
`packages/sync/src/transcript-match.test.ts`.
