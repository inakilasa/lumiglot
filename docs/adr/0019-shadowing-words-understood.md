# ADR-0019: Shadowing compares words understood, records PCM in memory, speaks only with local voices
- Status: accepted (device run pending: `docs/prueba-m9-t1-repetir.md`)
- Date: 2026-12-25

## Context
M9-T1 adds shadowing: the learner repeats a saved film line aloud and sees how close they got,
on an iPhone 13 while watching on a TV. We have no film audio (we never download streams or record
the TV), the only speech model on the device is the one used for sync (Whisper tiny / Moonshine
tiny, ADR-0004/0007/0008), and iOS kills pages that use too much memory (ADR-0004 iPhone hotfix).

## Decision
1. **What is compared: words, not pronunciation.** The app's own speech model (same worker, same
   per-device model choice, `useAsrModel`) transcribes the take; `compareSpokenLine`
   (`packages/nlp/src/shadow`) aligns the transcript with the line (LCS in order; case, accents,
   punctuation, apostrophe shapes, English contractions and numbers 0–10 do not count; one typo
   forgiven in words of 5+ letters; a missed word with a digit is "unchecked", not missed). The
   UI says "Words understood: n of m" and that the model makes mistakes. No percentage, no accent
   or pronunciation score: tiny ASR models cannot support that claim.
2. **How the take is recorded: raw PCM, not `MediaRecorder`.** The existing microphone source
   (`createBrowserAudioSource`: AudioWorklet, resampled to 16 kHz) feeds a buffer capped at 15 s
   (~1 MB). The model gets it as is; playback upsamples it to the output context's rate in a new
   `AudioContext` created by the tap, after the microphone was released (iOS plays at normal
   volume on the speaker then). This avoids `MediaRecorder` container differences (Safari writes
   MP4/AAC, Chromium WebM/Opus) and a decode step, and there is no file to leak.
3. **Model voice: only a local system voice.** `speechSynthesis` may read the line, labelled as a
   synthetic voice, and only with a voice whose `localService` is true. If only remote voices
   speak the language, the app says so and does not use them (the text would leave the device).
   No voice: practice works without a model.
4. **Memory rules.** One transcription at a time (a new one waits for the previous model call
   even after an abort); the transcriber is disposed after each take, so the runtime frees the
   model by its usual idle rule; WebGPU rules unchanged (never on iOS). Practice lives on its own
   screen, so it never runs together with film listening. The microphone is released on stop, at
   15 s, when the page hides (the take is dropped) and when the line or screen changes.

## Consequences (good / bad)
- Honest feedback that works for every language the model covers, offline, with no new
  dependency and no new storage. Audio never leaves memory.
- It rewards being understood, not native-like sound; a word the model mishears counts as missed
  even if it was said well (the UI says so). Unknown number words beyond 10 are not judged.
- 16 kHz playback sounds a little dull; acceptable for hearing oneself.

## Alternatives considered
- Pronunciation scoring (phoneme models, GOP): no MIT/Apache model small enough for the iPhone
  budget, and a score would overclaim. Rejected.
- `MediaRecorder` + `decodeAudioData`: two formats to support, a decode copy in memory. Rejected.
- Remote voices with a warning: the line's text would be sent to a vendor; refused instead.
