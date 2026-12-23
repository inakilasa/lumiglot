# ADR-0007: Moonshine tiny as a second speech model, for English films
- Status: accepted (bench on read speech, desktop Chromium; the iPhone run decides, see Limits)
- Date: 2026-12-23

## Context
M7b-T9. On the maintainer's iPhone 13, Safari killed the page while Whisper tiny was in use
(ADR-0004, iPhone hotfix). Its peak comes from encoding a fixed 30 s input whatever the window
length: +1.2–1.45 GB of renderer memory in headless Chromium. The options table of ADR-0004 named
Moonshine tiny (Useful Sensors / Moonshine AI): its encoder reads only the audio it gets, so the
peak was about half, windows ~4× faster, and the WER lower on our bench. It is **English only**.

Constraints as before: audio never leaves the device, MIT/Apache/BSD/ISC only, no weights in git,
no runtime network beyond our origin, CSP unchanged, nothing downloaded without a tap.

## Licence evidence (checked 2026-12-22, primary sources)
| what | where | licence |
|---|---|---|
| Moonshine code and models | `github.com/moonshine-ai/moonshine` `LICENSE` at `d8d8fa29d05ca67441a7719e70099f9f48917a93` (mirrored as `asr/licenses/moonshine-LICENSE.txt`) | MIT, SECTION 1: "Moonshine models are released under the MIT License by default … This includes … all English-language models." SECTION 2 (Moonshine Community License, non-commercial) covers only an exhaustive list of legacy non-English models (Arabic, Japanese, Korean, Mandarin, Spanish Base, Ukrainian, Vietnamese); English Tiny is named as MIT. |
| original weights | Hugging Face `moonshine-ai/moonshine-tiny` (was `UsefulSensors/moonshine-tiny`, redirects) at `390624ed33d594443aa4aa221f5b9f283b545b5a`, model card (mirrored as `moonshine-tiny-README.md`) | `license: mit`, `language: en` |
| shipped ONNX conversion | Hugging Face `onnx-community/moonshine-tiny-ONNX` at `a6da1241cd305dcd64eab1edbd615f2bb9aabb95`, model card (mirrored as `moonshine-tiny-ONNX-README.md`) | `license: mit`, `base_model: UsefulSensors/moonshine-tiny` |

The conversion repo has no LICENSE file (card metadata only), like the Xenova Whisper conversion
accepted in ADR-0004. Here the declared licence is the same as the weights' (MIT), and the MIT
text with the copyright line is mirrored next to the files. Moonshine's per-language models are
**not** used: several are under the non-commercial Community License.

## Decision
1. **Model:** `onnx-community/moonshine-tiny-ONNX`, encoder fp32 + decoder q8 (`decoder_model_merged_quantized`),
   revision pinned. 7 files, **55.2 MB** (Whisper: 66.4 MB), same onnxruntime-web WASM (14.3 MB, shared).
   transformers.js 4.3.2 already supports it: no new dependency.
2. **Several models in one manifest** (`asr-manifest.json` v2: `models[]` with id, family,
   languages, folder, repo, revision, files). Whisper keeps the folder `asr/model/`, so a Whisper
   downloaded before this change stays ready with no new download; Moonshine lives in
   `asr/models/moonshine-tiny/`. The onnxruntime binary is shared. The Pages build mirrors every
   model and checks every hash (and that each file URL is pinned to its repo and revision).
   `AsrBundle` has one verifying `ModelStore` per model; deleting a model removes all its files,
   together with any interrupted download of another model, and the shared runtime and the code
   cache go with the last complete model (no orphan files). Every read still re-hashes; the runtime still may not fetch.
3. **Same worker, same port.** The worker's `load` names the model (zod enum of the manifest ids).
   `createMoonshineTranscriber` uses the same verified-bytes wiring as Whisper (`runtime-config.ts`)
   on WASM only: no WebGPU runtime check, no probe (`wasm-only-model` in the report). One model in
   memory at a time: a session on another model frees the loaded one first. Crash-guard stages,
   release on idle and the diagnostics (`asr.speechModel`, `asr.backend`, `asr.loadMs`,
   `asr.windowMs`) are the same for both.
4. **Guards for Moonshine's weaknesses** (`asr-guards.ts`, unit-tested): no transcription under
   1 s of audio; generation capped at 6 tokens per second of audio (the paper's heuristic; floor 6,
   ceiling 96); a run of 1–6 words repeated ≥ 3 times is kept once; text with more words than the
   audio can hold (5 words/s + 2) abstains. On the bench the guards changed 21 of 1,380 windows
   (loops like "a little bit of a little bit of …"); the text-first evidence counts each different
   word once anyway (ADR-0006).
5. **Shorter text windows for Moonshine** (`MOONSHINE_TEXT_WINDOWS`, carried by the transcriber,
   `Transcriber.windows`; `LocateOptions.textWindows` still overrides): a window after 2 s of audio
   holding 1 s of speech, at most 6 s (Whisper keeps 3 s / 1.5 s / 10 s). Its cost follows the
   window's length (desktop, 4 threads: **34 ms + 45 ms per second of audio**, fitted on 1,380
   windows; Whisper ~1.3 s per window whatever its length), so short windows now pay off.
   Chosen on the tune part (table below).
6. **Selection, simple and explicit** (superseded by ADR-0008, M7b-T10: the app now estimates what fits):
   English film → Moonshine offered; any other language → Whisper offered. An installed model that
   transcribes the film's language is used (Moonshine first for English), so an installed Whisper
   keeps working on English films and Moonshine is offered beside it. Nothing is downloaded
   without a tap; the panel names the model and its size.

## Bench (ADR-0006 text bench, real Moonshine output)
Same audio, subtitles, positions and scripts as ADR-0006 (16 positions per row, 60 s each).
The blind rows reproduce ADR-0006 exactly (e.g. tune clean 45 / 55 s, 2 wrong scenes), so the data
is the same and ADR-0006's Whisper rows are the baseline (no change to the engine since). Moonshine
transcripts: `moonshine-tiny-wasm` in `scripts/asr-spike` (same pinned files, same guards as the
app), headless Chromium, 4 threads.

Two ways to model the transcription delay:
- **same delay** as Whisper's rows (1.3 / 2.4 / 5 / 8 s per window): only the words differ;
- **cost** (what a device of that class would do with Moonshine): the row's delay is the device
  class (1.3 s = desktop … 8 s = slow phone, for Whisper), and Moonshine on it takes
  `(delay / 1.3 s) × (34 ms + 45 ms × window seconds)`.

### Fresh hold-out (run once, final configuration), 16 positions per row

| subs | audio | class | Whisper: median / p90 s | wrong scene / >0.5 s | undecided | Moonshine, same delay: median / p90 | wrong scene / >0.5 s | undecided | Moonshine, cost: median / p90 | wrong scene / >0.5 s | undecided |
|---|---|---|---|---|---|---|---|---|---|---|---|
| verb | clean | 1.3 s | 8.3 / 12 | 0 / 1 | 0 | 9.1 / 12.3 | 0 / 2 | 0 | 8 / 11.1 | 0 / 3 | 0 |
| verb | clean | 2.4 s | 9.4 / 13.4 | 0 / 2 | 0 | 10.8 / 13.4 | 0 / 3 | 0 | 8.1 / 11.2 | 0 / 3 | 0 |
| verb | clean | 5 s | 13.3 / 18.6 | 0 / 1 | 0 | 17.5 / 22.7 | 0 / 2 | 0 | 8.4 / 11.4 | 0 / 2 | 0 |
| verb | clean | 8 s | 19.3 / 21 | 0 / 3 | 0 | 18.6 / 34.8 | 0 / 3 | 0 | 8.7 / 11.7 | 0 / 2 | 0 |
| verb | noisy | 1.3 s | 16.5 / 31.4 | 0 / 6 | 0 | 12.4 / 24.8 | 0 / 3 | 0 | 11.1 / 23.7 | 0 / 3 | 0 |
| verb | noisy | 2.4 s | 17.6 / 28.5 | 0 / 5 | 0 | 14.2 / 28.6 | 0 / 5 | 0 | 11.2 / 23.9 | 0 / 3 | 0 |
| verb | noisy | 5 s | 20.2 / 29.8 | 0 / 4 | 0 | 19.2 / 31.2 | 0 / 1 | 0 | 11.4 / 24.2 | 0 / 3 | 0 |
| verb | noisy | 8 s | 26.1 / 34.6 | 0 / 2 | 0 | 26.5 / 50.5 | 0 / 4 | 1 | 11.7 / 37.3 | 0 / 2 | 0 |
| verb | music | 1.3 s | 29.8 / never | 0 / 5 | 2 | 15.3 / 35.1 | 0 / 3 | 0 | 14.2 / 33.9 | 0 / 1 | 0 |
| verb | music | 2.4 s | 30.9 / 60 | 0 / 4 | 1 | 17 / 34.7 | 0 / 3 | 0 | 14.3 / 34 | 0 / 2 | 0 |
| verb | music | 5 s | 35.2 / never | 0 / 4 | 2 | 23.4 / 45.9 | 0 / 4 | 0 | 14.5 / 34.2 | 0 / 2 | 0 |
| verb | music | 8 s | 48.1 / never | 0 / 3 | 2 | 34.9 / 47.2 | 0 / 4 | 0 | 16.1 / 34.8 | 0 / 3 | 0 |
| para | clean | 1.3 s | 8.3 / 14.2 | 0 / 2 | 0 | 9.1 / 12.3 | 0 / 2 | 0 | 8.8 / 11.1 | 0 / 3 | 0 |
| para | clean | 2.4 s | 9.6 / 15.3 | 0 / 1 | 0 | 10.8 / 13.4 | 0 / 3 | 0 | 8.9 / 11.2 | 0 / 2 | 0 |
| para | clean | 5 s | 13.3 / 20.2 | 0 / 1 | 0 | 17.5 / 22.7 | 0 / 0 | 0 | 9.2 / 11.4 | 0 / 2 | 0 |
| para | clean | 8 s | 19.3 / 29.2 | 0 / 3 | 0 | 26.5 / 34.8 | 0 / 3 | 0 | 8.7 / 11.7 | 0 / 2 | 0 |
| para | noisy | 1.3 s | 16.5 / 34 | 0 / 5 | 0 | 12.4 / 26.7 | 0 / 4 | 0 | 11.1 / 25.6 | 0 / 1 | 0 |
| para | noisy | 2.4 s | 17.6 / 28.5 | 0 / 4 | 0 | 14.8 / 29.6 | 0 / 4 | 0 | 11.2 / 25.7 | 0 / 1 | 0 |
| para | noisy | 5 s | 20.2 / 30.8 | 0 / 3 | 0 | 19.2 / 31.2 | 0 / 1 | 0 | 11.4 / 25.9 | 0 / 2 | 0 |
| para | noisy | 8 s | 27.5 / 34.6 | 0 / 3 | 0 | 26.7 / 50.5 | 0 / 4 | 1 | 11.7 / 37.3 | 0 / 2 | 0 |
| para | music | 1.3 s | 29.8 / never | 0 / 5 | 2 | 13.2 / 27.5 | 0 / 5 | 0 | 12.1 / 26.4 | 0 / 3 | 0 |
| para | music | 2.4 s | 30.9 / 60 | 0 / 4 | 1 | 17 / 34.7 | 0 / 4 | 0 | 12.2 / 26.5 | 0 / 4 | 0 |
| para | music | 5 s | 33.5 / never | 0 / 5 | 2 | 23.4 / 49.4 | 0 / 5 | 0 | 12.4 / 26.8 | 0 / 3 | 0 |
| para | music | 8 s | 48.1 / never | 0 / 3 | 2 | 34.9 / 52.5 | 0 / 2 | 0 | 14.9 / 34.8 | 0 / 4 | 0 |

### Tune part (final configuration, verbatim subtitles; Whisper from ADR-0006, only 1.3 s and 8 s published)

| subs | audio | class | Whisper: median / p90 s | wrong scene / >0.5 s | undecided | Moonshine, same delay: median / p90 | wrong scene / >0.5 s | undecided | Moonshine, cost: median / p90 | wrong scene / >0.5 s | undecided |
|---|---|---|---|---|---|---|---|---|---|---|---|
| verb | clean | 1.3 s | 7.8 / 10.4 | 0 / 3 | 0 | 7.4 / 10.3 | 0 / 4 | 0 | 6.3 / 9.2 | 0 / 2 | 0 |
| verb | clean | 2.4 s | – | – | – | 9.9 / 12.6 | 0 / 2 | 0 | 6.4 / 9.3 | 0 / 2 | 0 |
| verb | clean | 5 s | – | – | – | 12.3 / 17.5 | 0 / 2 | 0 | 6.6 / 9.5 | 0 / 2 | 0 |
| verb | clean | 8 s | 19.3 / 19.3 | 0 / 3 | 0 | 18.3 / 26.5 | 0 / 1 | 0 | 6.9 / 9.8 | 0 / 2 | 0 |
| verb | noisy | 1.3 s | 14.1 / 24.9 | 0 / 5 | 0 | 11.1 / 17.3 | 0 / 3 | 0 | 10 / 16.2 | 0 / 2 | 0 |
| verb | noisy | 2.4 s | – | – | – | 11.9 / 20 | 0 / 3 | 0 | 10.1 / 16.3 | 0 / 3 | 0 |
| verb | noisy | 5 s | – | – | – | 17.5 / 25 | 0 / 4 | 0 | 10.5 / 16.5 | 0 / 2 | 0 |
| verb | noisy | 8 s | 23.8 / 32.1 | 0 / 5 | 0 | 26.5 / 34 | 0 / 2 | 0 | 11.2 / 17.5 | 0 / 3 | 0 |
| verb | music | 1.3 s | 11.3 / 39.8 | 0 / 3 | 0 | 10.8 / 17.3 | 0 / 6 | 0 | 9.8 / 16.1 | 0 / 4 | 0 |
| verb | music | 2.4 s | – | – | – | 12.5 / 22.1 | 0 / 4 | 0 | 10 / 16.2 | 0 / 5 | 0 |
| verb | music | 5 s | – | – | – | 15.7 / 26.7 | 0 / 3 | 0 | 10.5 / 16.4 | 0 / 5 | 0 |
| verb | music | 8 s | 21.8 / 51.9 | 0 / 1 | 0 | 21.7 / 40.3 | 0 / 1 | 0 | 11.1 / 16.7 | 0 / 6 | 0 |

### First hold-out (final configuration, verbatim subtitles; Whisper from ADR-0006, only 1.3 s and 8 s published)

| subs | audio | class | Whisper: median / p90 s | wrong scene / >0.5 s | undecided | Moonshine, same delay: median / p90 | wrong scene / >0.5 s | undecided | Moonshine, cost: median / p90 | wrong scene / >0.5 s | undecided |
|---|---|---|---|---|---|---|---|---|---|---|---|
| verb | clean | 1.3 s | 8.1 / 11.5 | 0 / 4 | 0 | 7.9 / 11.3 | 0 / 6 | 0 | 6.7 / 10.1 | 0 / 5 | 0 |
| verb | clean | 2.4 s | – | – | – | 9.9 / 14.5 | 0 / 4 | 0 | 6.8 / 10.2 | 0 / 5 | 0 |
| verb | clean | 5 s | – | – | – | 12.3 / 18.5 | 0 / 5 | 0 | 7 / 10.4 | 0 / 5 | 0 |
| verb | clean | 8 s | 19.3 / 27.5 | 0 / 4 | 0 | 18.3 / 27.5 | 0 / 3 | 0 | 7.3 / 10.7 | 0 / 5 | 0 |
| verb | noisy | 1.3 s | 15.3 / 25.3 | 0 / 2 | 0 | 10.7 / 19 | 0 / 5 | 0 | 9.9 / 20.4 | 0 / 4 | 0 |
| verb | noisy | 2.4 s | – | – | – | 14.1 / 23.3 | 0 / 5 | 0 | 10.1 / 20.6 | 0 / 4 | 0 |
| verb | noisy | 5 s | – | – | – | 19.4 / 29.8 | 0 / 6 | 0 | 10.5 / 20.9 | 0 / 4 | 0 |
| verb | noisy | 8 s | 27.5 / 35 | 0 / 7 | 0 | 26.5 / 37.1 | 0 / 5 | 0 | 11 / 21.2 | 0 / 4 | 0 |
| verb | music | 1.3 s | 23.3 / 54 | 0 / 5 | 1 | 18 / 31.9 | 0 / 3 | 0 | 16.9 / 31 | 0 / 3 | 0 |
| verb | music | 2.4 s | – | – | – | 19.8 / 33.6 | 0 / 5 | 0 | 17 / 31.2 | 0 / 4 | 0 |
| verb | music | 5 s | – | – | – | 25 / 31.7 | 0 / 5 | 0 | 17.2 / 31.8 | 0 / 4 | 0 |
| verb | music | 8 s | 39.5 / 60 | 0 / 4 | 1 | 31 / 48.9 | 0 / 2 | 0 | 19.4 / 32.5 | 0 / 2 | 0 |

Columns per model: median / p90 seconds heard until the lock, wrong-scene locks / locks more than
0.5 s off, undecided (no lock within 60 s). "class" is Whisper's delay per window on that device.
Summary: **no wrong scene in any Moonshine row** (tune, first hold-out and fresh hold-out, both delay
models), against Whisper's 0. Undecided: Moonshine 0 with the cost model and 1 with the same delay
(fresh, noisy, 8 s); Whisper 14 on the fresh hold-out, all with music. With the cost model, i.e. what
a device of each class would really do, Moonshine locks sooner in every fresh row, most of all on
slow devices (clean 8 s class: 8.7 s against 19.3 s; music: 14–16 s against 30–48 s).

### Tune part: window variants (Moonshine, cost model, verbatim subtitles)
| windows (first / speech / max) | clean: median / p90 s | noisy | music | wrong scene | locks >0.5 s | undecided |
|---|---|---|---|---|---|---|
| 3 s / 1.5 s / 10 s (Whisper's) | 6.3 / 10.2 | 11.5 / 15.8 | 10.7 / 29.2 | 0 | 22 | 4 |
| 2 s / 1 s / 10 s | 6.3 / 9.2 | 10.9 / 16 | 9.8 / 20.8 | 0 | 31 | 0 |
| **2 s / 1 s / 6 s (chosen)** | 6.3 / 9.2 | 10 / 16.2 | 9.8 / 16.1 | 0 | 38 | 0 |
| 1.5 s / 1 s / 10 s | 4.9 / 8.6 | 10.6 / 16 | 10.2 / 25 | 0 | 56 | 0 |

All tune rows at verbatim subtitles, 1.3 s class for the medians; the last three columns add up the
four delay classes (64 trials). Shorter windows lock sooner and never wrong-scene, but more locks are
0.5–2.2 s off (from 22 to 38 of 64; the follow loop corrects them, ADR-0006). 1.5 s windows gained
1.4 s on clean speech and lost on music with 56 imprecise locks, so 2 s / 1 s / 6 s was kept.

### The wrong scene found on the first hold-out (before the shorter windows)
With Whisper's windows (3 s / 10 s), the first hold-out had **1 wrong-scene lock** (paraphrased
subtitles, noisy room, the same position in every delay row): in the noisy room Moonshine wrote
fluent invented English ("For Jesus, he did an endistered rest.", "Therefore, nights in the dark
rise will as cry the sky."), three windows stacked 37 bits 28 min away with an 11-bit lead (the
rule needs 10). Whisper writes few or no words on that audio. On the tune part no wrong-scene
leader got above **2.4 bits** of lead (Whisper: 4.7), so tune data gave no reason to raise the
lead; the shorter windows, already better on tune, were adopted for speed and the fresh hold-out
was run once afterwards. The hold-out with the shorter windows had no wrong scene. **This is a
known risk, not a solved one**: a long noisy stretch can still make Moonshine invent words, and
two or three such windows could line up by chance. Diagnostics show the words and places of every
window (ADR-0006 probe), so a report from a real room would show it.

## Memory (renderer RSS, headless Chromium, desktop; **not iOS Safari**)
Same machine, same production build, same English film (clean read speech), `e2e-asr/memory.spec.ts`
in the Playwright Docker image, one run each, 5-min session, WASM, 2026-12-23. Renderer RSS (MB):

| step | Moonshine tiny: peak / end | Whisper tiny: peak / end |
|---|---|---|
| blank page | 231 / 228 | 302 / 299 |
| open player (idle, no model loaded) | 263 / 169 | 308 / 169 |
| first load + first window | **599** / 514 | **987** / 973 |
| session (5 min) | **535** / 213 | **1,182** / 194 |
| stop + 15 s | 214 / 213 | 196 / 194 |
| worker array buffers at load / in session | 97 / 89 | 278 / 251 |
| load (`asr.loadMs`) | 2,142 ms | 4,068 ms |
| window (`asr.windowMs`, median) | 192 ms | 2,163 ms |
| first lock | via ASR after 7 s | via ASR after 9 s |

Above the blank page, Moonshine adds about +370 MB at its peak against +880 MB for Whisper (the
earlier ADR-0004 runs saw +1.2 to 1.45 GB for Whisper); both go back to the idle level after stop
(the model is freed). **This is Chromium on a desktop, not Safari on an iPhone.** Safari's limit
and accounting differ: compare the two models with these numbers, not against a phone budget.

## Consequences (good / bad)
- Good: about half the memory peak of Whisper and windows several times faster, on a smaller
  download (55 MB + 14 MB runtime). On the bench Moonshine locks English sooner, especially on slow
  devices, because each window costs what it lasts.
- Good: no new dependency, no new host, CSP unchanged; Whisper installs keep working.
- Bad: English only. Other languages keep Whisper and its peak.
- Bad: Moonshine invents fluent words on noise more readily than Whisper (see above); the lock rule
  held on tune and on the fresh hold-out, not on the first hold-out with long windows.
- Bad: shorter windows give slightly more locks that are 0.5–2.2 s off (the follow loop corrects
  them; ADR-0006).
- Bad (fixed by ADR-0008: crash marks per model): the crash mark is one for both models. If Moonshine makes the page die, Whisper is held
  back too until the user taps retry, and retry tries Moonshine again. Crash memory per model
  (fall back to an installed Whisper) belongs to M7b-T10's estimate of what fits.
- A session on another model ends the sessions still running on the loaded one (they are told the
  model is unavailable), so two models are never in memory; in practice one player runs at a time.
- Limits: read audiobook speech in simulated rooms, desktop CPU, Chromium. No iPhone number:
  whether Safari on a 4 GB iPhone 13 keeps the page alive with Moonshine is for the maintainer's
  run (and M7b-T10's estimate).

## Alternatives considered
- **Moonshine for every language** (per-language models): several are non-commercial
  (Community License). Rejected.
- **Raise the lead for Moonshine** to exclude the hold-out case: not supported by the tune part
  (largest wrong lead 2.4 bits) and it would be tuning on the hold-out. Not done.
- **Token log-probability filter** (`return_dict_in_generate` + `output_scores` exist in
  transformers.js): the principled answer to invented text, but it means calling `generate`
  outside the pipeline and calibrating on data that shows the problem. Follow-up if real rooms
  show it.
- **WebGPU for Moonshine**: not measured; WASM is already fast on it and the probe machinery is
  Whisper's.

## How to reproduce
ADR-0006 steps 1–4 with the Moonshine config: transcribe with
`node scripts/asr-spike/bench-windows.mjs <url> <dir>/needed.json <dir>/moonshine-N.json moonshine-tiny-wasm`,
then `LUMIGLOT_TEXT_TRANSCRIPTS=moonshine` (Moonshine's windows are applied by default) and
`LUMIGLOT_TEXT_COST='{"baseMs":34,"perSecondMs":45}'` for the cost rows. Memory:
`e2e-asr/memory.spec.ts` with `ASR_MODEL=moonshine|whisper` (e2e-asr/README.md).
