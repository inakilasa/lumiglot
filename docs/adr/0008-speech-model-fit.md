# ADR-0008: The app estimates what fits and picks the speech model
- Status: accepted (an estimate; the iPhone 13 run and later reports will correct the numbers)
- Date: 2026-12-23

## Context
M7b-T10. Maintainer: "make an estimate before downloading the model, and let the app itself work
out which one to download. Prefer the fastest and most reliable one, as long as it fits and runs
well." On the maintainer's iPhone 13 (4 GB), Safari killed the page with Whisper tiny in use. The
cause was never isolated (the memory peak, or the WebGPU probe of that time), so WebGPU stays off
on iPhone/iPad (iPhone hotfix, ADR-0004). ADR-0007 added Moonshine tiny for English films with a
fixed language rule and **one** crash mark shared by both models.

Browsers say little. Chromium gives `navigator.deviceMemory` (rounded, capped at 8 GB) and
`hardwareConcurrency`; Safari gives no memory hint at all. No browser publishes how much memory a
page may use before it is killed. A memory probe (allocate until it fails) could itself make iOS
close the page, so it is ruled out.

## Decision
1. **One pure chooser** (`apps/pwa/src/asr/model-choice.ts`, `chooseAsrModel(inputs) → choice`)
   replaces ADR-0007's language rule. Inputs: film language, platform class, memory and core
   hints, free storage, a short CPU timing, installed models, download size per model, and this
   device's history per model, plus the user's own choice. Output: the pick (or none), the
   installed model used now, the model offered, a reason code, and every candidate's estimate
   with the reason it was skipped. It is unit-tested as a decision table.
2. **Rule.** Candidates are the models that transcribe the film's language, in preference order
   (Moonshine first for English: faster and more accurate, ADR-0007). A candidate is skipped by
   the app, first reason that applies: the page probably died with it here (`crashed`); it was
   measured too slow here with this speech code (`slow-here`); Whisper on iPhone/iPad
   (`apple-whisper`: the model that killed the page; not offered there by default); estimated
   peak above the memory budget (`too-big`); estimated window time above the audio it covers
   (`too-slow`); not enough free storage for the download (`no-space`). The pick is the first
   candidate not skipped. **No model** ("sound pattern only") is a valid answer and is explained.
   An installed model that is not skipped is used while the pick is not installed yet (for
   example Whisper on a desktop while Moonshine is offered).
3. **Inputs gathered without risk** (`fit/device.ts`): platform class (iPhone, iPad and iPadOS
   reporting itself as a Mac → `apple-mobile`; Android; anything else desktop), `deviceMemory`,
   `hardwareConcurrency`, `navigator.storage.estimate()` (quota − usage). **CPU timing**
   (`fit/cpu-timing.ts`): the same ~2 M float multiply-adds over two 8 kB arrays, called up to 24
   times with a yield between calls (idle callback, or a 0 ms timer on Safari), at most 150 ms
   of work, once per page. Its fastest slice counts (the JIT and interruptions only make slices
   slower). No download, no microphone, no WASM build of its own, no memory probe.
4. **The user sees the choice before any download** (`mic/AsrOffer.tsx`): which model, download
   size, memory and speed in plain words ("should fit" / "may be tight"; "should keep up easily"
   / "should keep up"), why (the best model for the language, or which better model was skipped
   and why), and "This is an estimate, not a guarantee". When the memory hint was not used
   (Safari, iPhone/iPad), it also says that the browser does not tell and that the app assumes
   little. One tap downloads. Nothing downloads by itself.
5. **Manual choice** (`mic/AsrManualChoice.tsx`): any other model that transcribes the language,
   or no model, with its estimate. A model the app would skip asks once more with an honest
   warning. The choice is kept per film language (`manual`) until "Let the app choose again".
   A crash wins over a manual choice: "Try again" clears that model's crash and makes it the
   user's choice.
6. **Device history** (`fit/history.ts`, `localStorage` `lumiglot.asr-history`, zod-validated,
   bounded): per model, `crash` (stage; kept across speech-code versions: a page that died is
   never retried by itself) and `slow` (measured ratio, per `SPEECH_CODE_VERSION`: new speech
   code may be faster). **Crash mark per model**: `lumiglot.asr-active` is now
   `{"m": model, "s": stage}`. At page load the mark goes into the history once, then is removed
   (`fit/settle.ts`). **Migration:** a mark from before this change (stage only) goes to Whisper
   if it is installed (the only model with a known crash on the iPhone), else to the only
   installed model, else it is dropped (nothing installed to protect). If the installed models
   cannot be read, the legacy mark stays for the next page. Each part of the history is parsed on
   its own, so a broken manual choice or slow mark never erases a crash record. Deleting a model keeps its
   crash, so a re-download is not retried by itself.
7. **The estimate is checked afterwards** (`fit/speed-check.ts`, `fit/useSpeedWatch.ts`): every
   real window reports its time and audio length. After at least 8 windows, if the **median** of
   window time ÷ audio is above 1 (more than a second of work per second of audio), the model is
   marked `slow-here`, the user is told the measured number once per page, and the choice is made
   again (the next model, or none). One slow window cannot trigger it. The running session goes
   on. A model the user chose by hand stays in use and the note says so.
8. **A phone that still holds Whisper**: on iPhone/iPad it is not used by itself. Moonshine is
   offered for English films. Once Moonshine is installed it is used, and Whisper appears as
   "Also on this device … Delete it to free space". Nothing is deleted without a tap.
9. **Diagnostics** (`fit/fit-facts.ts`, in the existing report, never sent anywhere): `asr.fit.inputs`
   (platform, memory hint, cores and free storage in wide steps, CPU slowdown in steps of 0.5),
   `asr.fit.choice` (pick, reason, model in use), `asr.fit.estimate` (each candidate: memory,
   speed, expected ratio, skip reason), `asr.fit.measured` (median ratio over N windows against
   the estimate). `asr.previousCrash` now names the model. No new identifier.

## Numbers: measured or assumed
| number | value | kind | source |
|---|---|---|---|
| Moonshine peak above a blank page | 700 MB | MEASURED (worst of two) | ADR-0004 spike page +697 MB; ADR-0007 in-app run +368 MB. Headless Chromium, desktop |
| Whisper peak above a blank page | 1,470 MB | MEASURED (worst) | ADR-0004 spike +1,468 MB; ADR-0007 in-app +880 MB |
| Moonshine window, reference desktop | 192 ms median | MEASURED | ADR-0007 memory run, in the app, 1 WASM thread |
| Whisper window, reference desktop | 2,163 ms median | MEASURED | same run |
| typical audio per window | Moonshine 3 s, Whisper 5 s | ASSUMPTION | within the window rules (2–6 s, 3–10 s) |
| CPU slice, reference desktop | 5.2 ms | MEASURED | headless Chromium (Playwright image), i7-9700F, the app's procedure, 2 runs. Node reached 2.0 ms after its optimising JIT tier; Chromium did not within the budget |
| memory budget, iPhone/iPad | 1,000 MB | ASSUMPTION | below the Whisper class that killed the iPhone 13 page; Safari gives no hint |
| memory budget, Android/desktop with a hint | 35 % of `deviceMemory` | ASSUMPTION | |
| memory budget, no hint | Android 1,000 MB, desktop 2,000 MB | ASSUMPTION | |
| "should fit" / "may be tight" | peak ≤ 60 % / ≤ 100 % of budget | ASSUMPTION | |
| slowdown without a timing | iPhone 1.5, Android 3, desktop 1 | ASSUMPTION | |
| few cores penalty | × 1.5 with ≤ 2 cores | ASSUMPTION | |
| speed words | ratio ≤ 0.35 easily, ≤ 0.8 keeps up, else too slow | ASSUMPTION | |
| storage margin | download × 1.2 + 50 MB | ASSUMPTION | |
| measured "too slow" | median > 1 over ≥ 8 windows | ASSUMPTION | |

What this gives for the cases that matter (unit tests): iPhone 13 + English → Moonshine, memory
"may be tight", speed "should keep up easily"; iPhone + any other language → no model, said
plainly; Android with 2 GB → Moonshine "may be tight", Whisper too big; 1 GB → none; desktop 8 GB →
Moonshine for English, Whisper for other languages.

**Limits, stated plainly.** No number here was measured on an iPhone or an Android phone. The
memory budget of iPhone/iPad is a guess anchored on one crash. The CPU timing is coarse: engines
tier their JIT differently (JavaScriptCore on iOS is not V8), so a device can look up to ~2.6×
faster than it is. That error is optimistic, which is why the real windows are checked
afterwards (point 7). The UI never shows numbers for the estimate, only the words above and
"estimate, not a guarantee". The measured ratio is shown only after real windows.

## Consequences (good / bad)
- Good: the app no longer offers the model that killed the iPhone page, nor any model it expects
  not to fit; crashes and slowness are remembered per model, so one bad model no longer blocks
  the other (ADR-0007's known gap).
- Good: the e2e build uses a fixed CPU timing (`lumiglot.fake-cpu-slice-ms`, default the
  reference), because a busy CI machine otherwise made Whisper "too slow".
- Bad: assumptions decide most cases until real devices report (`asr.fit.*` in the report is
  meant for that). Changing a table value changes choices: the decision table tests show which.
- Bad: on iPhone/iPad, non-English films get no model by default until a lighter multilingual
  model exists or the iPhone run shows Whisper survives.
- Bad: a crash is attributed to the model the page was using; with a legacy mark, to Whisper when
  both are installed (it may have been Moonshine, merged the same day).

## Alternatives considered
- **Allocate memory to probe the limit**: could itself kill the page on iOS. Rejected.
- **Benchmark the real model before download**: needs the download. Rejected (the estimate must
  come first). The real windows check it afterwards instead.
- **A WASM micro-benchmark**: closer to onnxruntime, but a new binary to build, pin and ship for
  a coarse three-step answer; the JS timing plus the after-check is enough for now.
- **Device model tables (user-agent → RAM)**: iPhones do not report their model in the UA, and
  the table would be invented precision.
