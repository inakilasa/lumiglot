# @lumiglot/sync

Audio to subtitle offset: VAD envelope alignment plus ASR verification.

Status: envelope part from the M5-T1 spike (see [ADR-0003](../../docs/adr/0003-vad-envelope-alignment.md)),
transcript matching from the M5-T2 spike (ADR-0004);
lock policy from M5-T3a; `SyncEngine.locate` comes in M5-T3b. Pure TypeScript, no DOM, no network: audio stays on the device.

- `SpeechDetector` / `detectSpeech`: streaming energy VAD (band-pass, adaptive noise floor), speech probability per 20 ms frame.
- `smoothActivity`: bridges pauses between syllables so speech looks like subtitle cues.
- `cueActivity`: the speech envelope expected from subtitle cues.
- `alignEnvelope`: where a recording sits in the subtitle track (coarse-to-fine Pearson correlation), with `score` and `margin` (confidence).
- `envelopeCandidates`: the best few distinct envelope peaks (local maxima more than `distanceMs` apart on the coarse pass, then refined), for ASR to choose between.
- `decideLock` / `nextCheckpointMs` / `alignWindowMs`: pure lock policy (ADR-0003 rule 4): listen 30 → 45 s, then a sliding 45 s window; lock on `margin ≥ 0.05`, else ask ASR.
- `matchTranscript`: which candidate position explains what on-device ASR heard (folded words, length-weighted in-order match); abstains when unsure ([ADR-0004](../../docs/adr/0004-whisper-on-device.md)). Helpers `transcriptWords`, `wordOverlap`.
- `@lumiglot/sync/testing`: deterministic synthetic film/clip generator the spike benchmark and the lock-policy benchmark (tests only).
