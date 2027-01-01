# ADR-0022: Citrinet, a light speech model for French and one for Italian
- Status: accepted (real read speech on a computer; the iPhone run decides, see Limits)
- Date: 2027-01-01

## Context
The maintainer wants to download, on the iPhone, a model that understands French and one that understands
Italian, as English already has (ADR-0007). Whisper tiny understands both but closed the page on the
iPhone 13 (ADR-0004), so a French or Italian film had only the sound pattern there. Same constraints as
before: audio never leaves the device, permissive licence, nothing downloaded without a tap, no weights in git.

## What was looked at (2027-01-01)
| model | languages | download | licence | result |
|---|---|---|---|---|
| **Citrinet 512** (`neongeckocom/stt_{fr,it}_citrinet_512_gamma_0_25`) | fr, it | 143–145 MB as published, **42–43 MB** here | BSD-3-Clause, fine-tuned from an NVIDIA checkpoint under CC-BY-4.0 | chosen |
| TinyASR (Telegram) and its ONNX conversions | both | 64 MB in ONNX | GPL v3 (a conversion is tagged Apache, its LICENSE file is the GPL) | licence not allowed |
| Moonshine tiny French (community) | fr only | 55 MB | MIT | no Italian; its author calls it a proof of concept |
| Moonshine streaming small Italian (community) | it only | 138 MB | Apache-2.0 | three times the size, another runtime |
| QuartzNet 15x5 | both | 19 MB at 8 bits | CC-BY-4.0 | more errors: 21.6 / 14.5 % clean, 67.7 / 49.8 % noisy (fr / it) |
| FastConformer large | both | 174 MB | CC-BY-4.0 | four times the size |
| Vosk small | both | 41 / 48 MB | Apache-2.0 | another engine (Kaldi) to ship and to trust |

## Decision
1. **One model per language**, family `citrinet`, ids `citrinet-fr-int8w` and `citrinet-it-int8w`. Only
   the film's language is offered. `chooseAsrModel` prefers them to Whisper on every device; an
   installed Whisper keeps working meanwhile. Other languages keep Whisper.
2. **Made smaller when the site is built.** `scripts/lib/shrink-onnx.ts` stores the convolution weights as
   8-bit integers, one scale per channel, and a standard `DequantizeLinear` node turns them into floats
   when the model loads. Plain arithmetic, no dependency. The manifest pins the SHA-256 of the
   original **and** of the result; a mismatch stops the build. Fully quantised arithmetic (`ConvInteger`)
   was 6 to 9 times slower in the browser and used the same memory.
3. **onnxruntime-web directly** (`citrinet.ts`), at the exact version transformers.js already brings: no new
   code downloaded, 71 KB instead of transformers.js' 581 KB. Same worker, same verified files, same
   one-thread settings. The package is now a direct dependency (MIT) because pnpm hides indirect ones. A test keeps
   its version equal to the mirrored WASM's. It also ran on the WebGPU-capable (`asyncify`) build, by hand.
4. **Our own input and output**: `log-mel.ts` (the features NeMo computes, checked against a numpy
   reference) and `ctc-text.ts` (best piece per step). The network cannot write more than the audio
   holds, so Moonshine's guards against loops are not needed. Under 1 s, or for another language, it abstains.
5. **Moonshine's windows** (2 s to 6 s): here too the cost follows the audio.
6. The warm-up clip is English; a one-language model is asked for its own language so that it does run.

## Measured
**Words wrong** (40 sentences per language, Google FLEURS dev, CC BY 4.0; "noisy": other voices and rumble 12 dB below,
with echo). The smaller file loses nothing:

| | as published | made smaller |
|---|---|---|
| French, clean / noisy | 16.5 / 53.2 % | 16.0 / 52.6 % |
| Italian, clean / noisy | 12.8 / 42.1 % | 12.6 / 42.1 % |

**Finding the film** (ADR-0006 bench, 16 places per row, up to 60 s heard; a 10-minute FLEURS "film" inside a
2-hour track made of novels, Helsinki-NLP/opus_books; verbatim subtitles, desktop class; nothing was tuned on this data):

| language | audio | with the model: found | seconds heard, median / p90 | wrong scene | sound pattern only: right / wrong scene |
|---|---|---|---|---|---|
| fr (tune) | clean | 16 | 6.4 / 12.1 | 0 | 0 / 4 |
| fr (tune) | noisy | 16 | 14.1 / 31.8 | 0 | 0 / 2 |
| fr (tune) | music | 14 | 27.2 / never | 0 | 0 / 3 |
| fr (hold-out) | clean | 16 | 5.2 / 8.2 | 0 | 0 / 4 |
| fr (hold-out) | noisy | 16 | 7.7 / 19.4 | 0 | 0 / 4 |
| fr (hold-out) | music | 15 | 17.4 / 44.1 | 0 | 0 / 3 |
| it (tune) | clean | 16 | 6.4 / 12.8 | 0 | 0 / 2 |
| it (tune) | noisy | 16 | 8.5 / 21.8 | 0 | 0 / 0 |
| it (tune) | music | 16 | 7.4 / 32.8 | 0 | 0 / 0 |
| it (hold-out) | clean | 16 | 8.7 / 16.3 | 0 | 0 / 4 |
| it (hold-out) | noisy | 16 | 12.2 / 19.3 | 0 | 0 / 2 |
| it (hold-out) | music | 16 | 11.7 / 26.7 | 0 | 0 / 0 |

Over every row (also slower devices and paraphrased subtitles) a wrong scene came up on the tune part only, in 5 of 96
rows with the model, one trial in each. About half of the locks are more than 0.5 s off (median 0.4–1.2 s), more than in English:
the sentences are long and their subtitles are timed by letters. The follow loop corrects it (ADR-0006).

**In the app** (`e2e-asr/languages.spec.ts`, production build, Chromium with an iPhone's user agent, clean speech): Italian found after
6 s, French after 9 s.

**Cost** (one thread, Chromium, cloud machine): 300 ms per 3 s window, 430 ms per 6 s. Peak memory above a blank page 304 MB for
the model alone (809 MB peak with the published weights, 390 with these). Same whole test, download included: 681 MB with Citrinet, 739 MB
with Moonshine.

## Limits
- **Not tried on an iPhone.** Chromium's numbers compare models; they are not Safari's budget. The crash guard
  and the speed check (ADR-0008) apply to these models too.
- Read speech, not film dialogue: expect more errors with actors, accents and effects.
- FLEURS was not the training set (Common Voice 12), but both are read sentences.
- The Citrinet repositories have no licence file, only the model card's `bsd-3-clause`; the text mirrored is the
  one in the authors' code repository. NVIDIA is credited in `NOTICE.txt`, with what was changed.

## How to reproduce
Model files: `node scripts/fetch-asr-model.mjs <dir>`. The app run: `e2e-asr/README.md`. Bench: ADR-0006 steps, with the
FLEURS recordings in place of LibriSpeech and `LUMIGLOT_TEXT_COST='{"baseMs":130,"perSecondMs":55}'`.

## Addendum: Spanish (2027-01-01)
Spanish can be studied now, so it gets its own model, by the same decision and the same build: `citrinet-es-int8w`, from
`neongeckocom/stt_es_citrinet_512_gamma_0_25` (BSD-3-Clause by its model card, from the same NVIDIA checkpoint), 143 MB as published, 42 MB here.
Measured with FLEURS `es_419` dev (Latin American speakers): 11.9 % of words wrong in 40 clean sentences, as made smaller. In the app (same
test as above, nine minutes of sentences as the film): found after 4 s. Not repeated for Spanish: noise, music, the
2-hour bench and the memory run (same network and size). Not tried with speakers from Spain, a film or an iPhone.
