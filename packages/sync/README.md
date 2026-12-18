# @lumiglot/sync

Audio to subtitle offset: VAD envelope alignment plus ASR verification.

Status: envelope part from the M5-T1 spike (see [ADR-0003](../../docs/adr/0003-vad-envelope-alignment.md)),
transcript matching from the M5-T2 spike (ADR-0004);
lock policy from M5-T3a, `SyncEngine.locate` from M5-T3b, re-check/pause checks from M5-T4a, `SyncEngine.follow` from M5-T4b, acting on mismatches from M5-T4c, rate drift from M5-T4d. Pure TypeScript, no DOM, no network: audio stays on the device.

- `SpeechDetector` / `detectSpeech`: streaming energy VAD (band-pass, adaptive noise floor), speech probability per 20 ms frame.
- `smoothActivity`: bridges pauses between syllables so speech looks like subtitle cues.
- `cueActivity`: the speech envelope expected from subtitle cues.
- `alignEnvelope`: where a recording sits in the subtitle track (coarse-to-fine Pearson correlation), with `score` and `margin` (confidence).
- `envelopeCandidates`: the best few distinct envelope peaks (local maxima more than `distanceMs` apart on the coarse pass, then refined), for ASR to choose between.
- `decideLock` / `nextCheckpointMs` / `alignWindowMs`: pure lock policy (ADR-0003 rule 4): listen 30 → 45 s, then a sliding 45 s window; lock on `margin ≥ 0.05`, else ask ASR.
- `matchTranscript`: which candidate position explains what on-device ASR heard (folded words, length-weighted in-order match); abstains when unsure ([ADR-0004](../../docs/adr/0004-whisper-on-device.md)). Helpers `transcriptWords`, `wordOverlap`.
- `SyncEngine.locate(cues, { language, budgetMs, signal })`: listens through an injected `AudioSource` (16 kHz mono chunks), runs the VAD and lock policy, asks an injected `Transcriber` to choose between ambiguous peaks (8 s, then 12 s windows; the transcript must beat the candidates *and* 24 far-away decoy positions). Returns the film time now, `via: "envelope" | "asr"` and a confidence; abstentions keep it listening; `signal` aborts (mic released), `budgetMs` gives up.
- `verifyLock` / `pauseEvidence`: pure re-check of a lock (confirm a small offset, mismatch hint, unsure) and pause evidence (expected dialogue not heard).
- `SyncEngine.follow(cues, { lock: { mediaTimeMs, atMs }, signal, onEvent })` → `FollowSession` (`mediaTimeMs()`, `paused`, `done`): keeps the film time after a lock on a `MediaClock`; re-checks every 30 s and applies an offset only past a 250 ms dead-band when two checks agree (`agreeOffset`); freezes on a pause (only while the lock is confirmed) and resumes on speech (`speechOnset`, `resumeMediaMs`) with wide re-checks. A mismatch names a suspect; the clock jumps there (`relocated`) only when the next re-check points there too with margin ≥ 0.2 and confirms it narrowly (`relocation`, `nextSuspect`, `Suspect`, `SUSPECT_MAX_AGE`); `LOST_AFTER_MISMATCHES` (3) mismatches without a confirm or jump raise `lost` once (re-run `locate`). Rate drift (fps mismatch, e.g. 23.976 vs 25): once 3+ re-checks line up on a slope 1–5 % off the clock's rate, the clock takes it (`rate` event; `MediaClock.rate` / `setRate`). `FollowEvent`s: `checked`, `corrected`, `mismatch`, `relocated`, `lost`, `rate`, `paused`, `resumed`; `FollowEnd` counts `corrections`, `relocations`, `pauses`, `rateChanges` and gives the final `rate`. ADR-0003 "Follow loop", "Acting on mismatches", "Rate drift".
- `fitRate` / `RateTracker` / `stretchActivity` (`DEFAULT_RATE_OPTIONS`, `RATE_MIN_MARGIN`): pure rate fit from re-check observations (every step must drift the same way, so a seek is never a rate) and the activity resampled onto the film's timeline.
- `@lumiglot/sync/testing`: deterministic synthetic film/clip generator the spike benchmark and the lock-policy benchmark, plus fake mic/transcriber/clock for engine tests (tests only).
