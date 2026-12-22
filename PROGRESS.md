# PROGRESS (agent handoff — keep under 40 lines, overwrite, don't append forever)

## Current
- Milestone: M7b (M0–M7 done except human tasks M3-T8, M5-T7)
- Next task: M7b-T7 (speech model off the main thread), then T8 (search animation). Sync report still pending.
- Branch: m7b/t6-text-first-locate

## Last session (max 5 bullets)
- M7b-T6 text-first locate (ADR-0006): whole-track word index, vote + ordered rescoring, VAD-cut windows one at a time, evidence by film offset; lock needs 2 agreeing windows (3 near a rejection), ≥ 12 bits, lead ≥ 10 bits. Envelope refines ±1 s.
- Bench on real Whisper tiny (LibriSpeech film inside a 2 h public-domain script, fresh hold-out run once): with a model 0 wrong scenes in 1,152 trials (old 264); clean median 8 s at 1.3 s/window, 19 s at 8 s/window.
- Envelope gate: 0.2 while the model works; blind = from 30 s, a peak under 0.2 must persist from the 25 s checkpoint. The `it.fails` music case is fixed (normal test now).
- Probe after each window: words heard, ranked places (bits, windows, matched words + cue), decision; diagnostics show a 2-line short form.
- Untrusted-input caps: 200k track words indexed, 600 words rescored per peak (measured worst cases in ADR-0006).

## Blockers (needs human)

## Decisions taken (link ADR)
- ADR-0001 stack
- ADR-0002 subtitle API access: TMDB direct, OpenSubtitles via project relay (Cloudflare Worker, no keys/logs)
- ADR-0003 sync: VAD + envelope alignment; lock rule 30 s + margin ≥ 0.05 (revised M5-T3a), else 45 s / sliding, else ASR; follow loop: dead-band + two agreeing, suspects, `lost`, rate fit (M5-T4d)
- ADR-0004 ASR confirm (provisional until phone run): Whisper tiny multilingual fp32 enc + q8 dec via transformers.js, Xenova weights (Apache-2.0 / MIT)
- ADR-0005 offline dictionary: FreeDict eng-spa (CC BY-SA 4.0), data/en-es/ standalone asset
- ADR-0006 text-first locate (M7b-T6): words find the film; envelope refines and is the blind fallback
- data/en frequency list: FrequencyWords (CC BY-SA 4.0, kept separate from MIT code), approved by maintainer 2026-12-16
- English lemmatizer: own rule-based, no dependency (M4-T1); MWE lists hand-written in code, not in data/ (M4-T2)
- Maintainer 2026-12-18: T4c far-seek false-pause gap (2/30 runs) accepted for now, assigned to M5-T4e (closed by T4e with a transcriber)

## Human to-do (skipped, later tasks continue)
- M7b-T3: start listening next to the TV, open "Sync diagnostics" under Listen, wait ≥ 1 min (or until it gives up), tap Copy report and paste it in an issue/chat. Try once without and once with the speech model downloaded.
- M3-T8 release v0.1: try the demo with a real film (sync drift, highlighting, saving), record the GIF (phone next to TV) as docs/screenshots/demo.gif, then tag v0.1.0.
- Import an exported `.apkg` into real Anki (desktop or AnkiDroid) and report if it fails (M4-T7b, only tested with SQLite/unzip).
- M5-T1: record 3 real clips with a phone next to a TV (quiet room, noisy room, music scene; 30–60 s each, own film copy, NOT committed if copyrighted) + note the true start time and subtitle file; rerun the bench on them, calibrate the ~+90 ms bias; measure battery over 30 min of listening (mid-range Android + iPhone). Include one 25 fps copy with 23.976 fps subtitles (rate drift, M5-T4d).
- M5-T2: run the Whisper benchmark page on a mid-range Android (Chrome, `adb reverse`) and an iPhone (Safari, HTTPS) for `tiny-fp32enc-wasm`, `base-fp32enc-wasm`, `tiny-fp32enc-webgpu`, `tiny-webgpu`, `base-webgpu`; paste the JSON results into ADR-0004 (how: scripts/asr-spike/README.md; what to confirm: ADR-0004 "Device run must confirm").
- Before v1.0: re-read the Wikimedia Terms of Use attribution wording for the dictionary data (ADR-0005).
- At the end of development: rotate the TMDB token and OpenSubtitles API key (pasted in chat).

## Notes for next session (max 5 bullets)
- With the maintainer's report: fix only what it proves, with a bench case. Known limits (ADR-0006): blind locks still wrong ~1 in 8 on read speech; text locks ~1 in 5 are 0.5–2.3 s off until the follow loop corrects them.
- T5 limits (ADR-0003 addendum): projection anchored at locate start, not first mic sample; follow relocations ignore the rejection; manual sync does not stop the very first locate.
- Follow-ups: gloss in Saved list / Anki field; `englishPack` built for any track language; transcription on the main thread (Worker if the phone stutters); lemmatizer "changed" → "chang" (failing test first). Project agents only load when the session starts in the repo.
