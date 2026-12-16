# @lumiglot/sync

Audio to subtitle offset: VAD envelope alignment plus ASR verification.

Status: envelope part from the M5-T1 spike (see [ADR-0003](../../docs/adr/0003-vad-envelope-alignment.md)),
transcript matching from the M5-T2 spike (ADR-0004);
`SyncEngine.locate` comes in M5-T3. Pure TypeScript, no DOM, no network: audio stays on the device.

- `SpeechDetector` / `detectSpeech`: streaming energy VAD (band-pass, adaptive noise floor), speech probability per 20 ms frame.
- `smoothActivity`: bridges pauses between syllables so speech looks like subtitle cues.
- `cueActivity`: the speech envelope expected from subtitle cues.
- `alignEnvelope`: where a recording sits in the subtitle track (coarse-to-fine Pearson correlation), with `score` and `margin` (confidence).
- `matchTranscript`: which candidate position explains what on-device ASR heard (folded words, length-weighted in-order match); abstains when unsure ([ADR-0004](../../docs/adr/0004-whisper-on-device.md)). Helpers `transcriptWords`, `wordOverlap`.
- `@lumiglot/sync/testing`: deterministic synthetic film/clip generator and the spike benchmark (tests only).
