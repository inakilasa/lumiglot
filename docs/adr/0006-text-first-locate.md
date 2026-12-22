# ADR-0006: Text-first locate (search the words heard in the whole subtitle track)
- Status: accepted (bench on read speech; the phone run of ADR-0004 still applies)
- Date: 2026-12-22

## Context
M7b-T6. The maintainer asked for recognition that is "100 times faster" and saw a lock at a
wrong point. Until now (ADR-0003, ADR-0004) the envelope proposed positions after 30–45 s and
Whisper only **confirmed** one of 2–5 candidates. On read speech the envelope is often wrong or
undecided (tables below), and ASR never got the chance to find the film position itself.

100× is not possible: a lock needs words, and the first words exist only after a few seconds of
speech plus one transcription. The goal was the lowest time the evidence allows, **without
buying wrong locks with speed**.

**Bench.** Built from public-domain and CC material only, downloaded at run time, never
committed:
- Audio: the 10-minute LibriSpeech dummy "film" of ADR-0004 (clean / noisy / music), with
  **real Whisper tiny output** (fp32 encoder, q8 decoder, transformers.js, headless Chromium,
  4 threads) for every window the engine asked for. Time per window here: 1.1–1.3 s.
- Subtitles: a 2 h script. The LibriSpeech cues sit at 50 min. The rest is lines of a
  Gutenberg play (Wilde), with a chorus line repeated 12 times, a 4-line flashback that copies
  real lines, 8 % generic lines ("what do you mean", "I don't know") and optional paraphrase and
  SDH tags (`[door slams]`, speaker names).
- Transcription delay modelled per window: 1.3 s (desktop), 2.4 s, 5 s, 8 s (slow phone).
  "No model" = envelope only.
- 16 positions per row, 60 s of audio each. "Wrong scene" = more than 5 s off; "> 0.5 s" is the
  project's `WRONG_LOCK_MS` (it also counts imprecise locks of the right scene). Undecided
  trials count as "never" in the median/p90 of audio heard until the lock.
- Tuned on **tune** (first half of the audio, *The Importance of Being Earnest*, seed 61).
  Reported on **holdout** (second half, *An Ideal Husband*, seed 62). This first hold-out found
  2 wrong locks (evidence of the truth split over two nearby offsets, so a chorus copy led). The
  merge rule was fixed after that, so the hold-out was no longer clean. A **fresh** hold-out
  (second half, shifted positions, *Lady Windermere's Fan*, seed 63) was run **once**, after
  the last change.

## Decision
1. **Index the whole track once per locate** (`text-index.ts`). Words are folded like
   `transcriptWords` and placed in time by character position inside their cue. Each word is
   worth −log2 of the chance that a random 32-word window holds it (capped at 8 bits). Words of
   5+ letters also match one typo away (deletion variants, at most 8 matches). Cost on a 2 h
   track: 27 ms, ~10 MB.
2. **Search every position** (`text-search.ts`). Each heard word votes for the film times where
   it was said (250 ms bins, tolerance 1.5 s + 25 % of the window; words under 0.5 bits or
   with more than 4,000 occurrences do not vote). The 16 best peaks (≥ 3 s apart) are rescored
   by a bits-weighted longest common subsequence: order counts, each different word counts
   once, and missing or extra words cost nothing. Search time: ~2 ms per window.
3. **Windows cut by the VAD** (`text-windows.ts`): transcribe after 3 s of audio holding
   ≥ 1.5 s of speech, cut in the middle of the newest pause (≤ 10 s). As soon as one
   transcription ends, the next one takes only fresh audio. One at a time, so a slow phone
   simply gets fewer, longer windows.
4. **Accumulate evidence** (`text-evidence.ts`). Candidates become places by offset
   (film − heard). Windows whose offsets agree within 2.5 s add up (the film kept playing). A
   lock needs **≥ 2 windows, ≥ 12 bits, ≥ 4 distinct words and a lead of ≥ 10 bits** over any
   place more than 5 s away. On tune, the strongest wrong-scene leader led by 4.7 bits. Within
   2 s of a rejected lock (M7b-T5) it needs **3 windows**. A single strong window was tried:
   barely faster, and imprecise on music (−3.5 s), so it was dropped. A repeated chorus, a
   flashback or a generic line ties two places, and a tie never locks.
5. **Envelope refines, and still decides without a model**. At a text lock the envelope looks
   within ±1 s and moves the lock if its local peak scores ≥ 0.3. On this bench it changed
   little (median error 0.2–0.4 s either way). On the synthetic films it took errors to
   ≤ 170 ms. A 2.5 s radius produced 2 s wrong refinements, so 1 s was kept. After the lock,
   the follow loop corrects 0.25–1.5 s offsets (`deadBandMs`, `maxDriftMs`).
6. **Envelope gate.** With a working model, an envelope-only lock needs margin ≥ 0.2
   (`modelMinMargin`): the text path is faster and safer, so the envelope only takes clear
   cases. After 3 transcriber errors in a row the model is dropped (`asr-skipped "failing"`)
   and the blind gate applies again. **Blind gate:** still from 30 s, but a best peak with
   margin < 0.2 must have been the best at the previous checkpoint too (25 s, ±1 s). The known
   wrong lock (music bed at 1:06:26, margin 0.069, 25 min off, `it.fails` in
   `sync-engine-reject.test.ts`) did not persist; it is now a normal test that passes with no
   model and with a silent one. Locking from 20 s with the same rule was 5 s faster on the
   synthetic grid, but **not safer on read speech** (tune + first hold-out, 96 blind trials: 25
   wrong scenes against 23 for the old rule, 13 for the rule chosen), so it was rejected.
7. **Probe** (`ProbeAsr`, bounded). After every window the probe reports the words heard
   (≤ 24 words, each ≤ 24 characters), the ranked places (≤ 5: film position, bits, windows,
   words, ≤ 6 matched words with cue index) and the decision. The diagnostics report shows the
   short form:
   `@12s win 4s chosen (locked) 23.5 bits, lead 12.1, words 5 "…"` then
   `places: 50:04 23.5b×2 [quilter#3 apostle#3], 10:00 5.0b×1`.

The old confirm path (`answerAsr`, decoys, corroboration) stays for the follow loop's relocator
only.

### Measured: fresh hold-out (run once after the last change), 16 positions per row

| subs | audio | model delay | before: median / p90 s | before: wrong scene / >0.5 s | before: undecided | after: median / p90 s | after: wrong scene / >0.5 s | after: undecided |
|---|---|---|---|---|---|---|---|---|
| verb | clean | no model | 45 / 45 | 1 / 1 | 0 | 45 / 45 | 1 / 1 | 0 |
| verb | clean | 1.3 s | 45 / 45 | 1 / 1 | 0 | 8.3 / 12 | 0 / 1 | 0 |
| verb | clean | 2.4 s | 45 / 45 | 1 / 1 | 0 | 9.4 / 13.4 | 0 / 2 | 0 |
| verb | clean | 5 s | 45 / 45 | 1 / 1 | 0 | 13.3 / 18.6 | 0 / 1 | 0 |
| verb | clean | 8 s | 45 / 45 | 1 / 1 | 0 | 19.3 / 21 | 0 / 3 | 0 |
| verb | noisy | no model | never / never | 2 / 2 | 8 | never / never | 1 / 1 | 11 |
| verb | noisy | 1.3 s | 56.4 / never | 2 / 2 | 6 | 16.5 / 31.4 | 0 / 6 | 0 |
| verb | noisy | 2.4 s | 57.5 / never | 2 / 2 | 6 | 17.6 / 28.5 | 0 / 5 | 0 |
| verb | noisy | 5 s | 60 / never | 2 / 2 | 6 | 20.2 / 29.8 | 0 / 4 | 0 |
| verb | noisy | 8 s | 60 / never | 2 / 2 | 6 | 26.1 / 34.6 | 0 / 2 | 0 |
| verb | music | no model | never / never | 7 / 7 | 8 | never / never | 2 / 2 | 14 |
| verb | music | 1.3 s | never / never | 7 / 7 | 8 | 29.8 / never | 0 / 5 | 2 |
| verb | music | 2.4 s | never / never | 7 / 7 | 8 | 30.9 / 60 | 0 / 4 | 1 |
| verb | music | 5 s | never / never | 7 / 7 | 8 | 35.2 / never | 0 / 4 | 2 |
| verb | music | 8 s | never / never | 7 / 7 | 8 | 48.1 / never | 0 / 3 | 2 |
| para | clean | 1.3 s | 45 / 45 | 1 / 1 | 0 | 8.3 / 14.2 | 0 / 2 | 0 |
| para | clean | 2.4 s | 45 / 45 | 1 / 1 | 0 | 9.6 / 15.3 | 0 / 1 | 0 |
| para | clean | 5 s | 45 / 45 | 1 / 1 | 0 | 13.3 / 20.2 | 0 / 1 | 0 |
| para | clean | 8 s | 45 / 45 | 1 / 1 | 0 | 19.3 / 29.2 | 0 / 3 | 0 |
| para | noisy | 1.3 s | 56.4 / never | 2 / 2 | 6 | 16.5 / 34 | 0 / 5 | 0 |
| para | noisy | 2.4 s | 57.5 / never | 2 / 2 | 6 | 17.6 / 28.5 | 0 / 4 | 0 |
| para | noisy | 5 s | 60 / never | 2 / 2 | 6 | 20.2 / 30.8 | 0 / 3 | 0 |
| para | noisy | 8 s | 60 / never | 2 / 2 | 6 | 27.5 / 34.6 | 0 / 3 | 0 |
| para | music | 1.3 s | never / never | 7 / 7 | 8 | 29.8 / never | 0 / 5 | 2 |
| para | music | 2.4 s | never / never | 7 / 7 | 8 | 30.9 / 60 | 0 / 4 | 1 |
| para | music | 5 s | never / never | 7 / 7 | 8 | 33.5 / never | 0 / 5 | 2 |
| para | music | 8 s | never / never | 7 / 7 | 8 | 48.1 / never | 0 / 3 | 2 |

"Before" is `main` at d8e944d on the same audio, scripts and transcripts. For it, the model
delay only shifts when the confirmation arrives. Its wrong scenes are envelope locks it never
questioned. "never" = not locked within the 60 s clip.

### Measured: tune and first hold-out (verbatim subtitles)

| part | audio | model delay | before: median / p90 s | before: wrong scene / >0.5 s | before: undecided | after: median / p90 s | after: wrong scene / >0.5 s | after: undecided |
|---|---|---|---|---|---|---|---|---|
| tune | clean | no model | 45 / 45 | 2 / 2 | 0 | 45 / 55 | 2 / 2 | 0 |
| tune | clean | 1.3 s | 45 / 45 | 2 / 2 | 0 | 7.8 / 10.4 | 0 / 3 | 0 |
| tune | clean | 8 s | 45 / 45 | 2 / 2 | 0 | 19.3 / 19.3 | 0 / 3 | 0 |
| tune | noisy | no model | never / never | 2 / 2 | 11 | never / never | 1 / 1 | 12 |
| tune | noisy | 1.3 s | never / never | 2 / 2 | 11 | 14.1 / 24.9 | 0 / 5 | 0 |
| tune | noisy | 8 s | never / never | 2 / 2 | 11 | 23.8 / 32.1 | 0 / 5 | 0 |
| tune | music | no model | 55 / never | 7 / 7 | 6 | never / never | 5 / 5 | 9 |
| tune | music | 1.3 s | 46.4 / never | 7 / 7 | 6 | 11.3 / 39.8 | 0 / 3 | 0 |
| tune | music | 8 s | 53.1 / never | 7 / 7 | 6 | 21.8 / 51.9 | 0 / 1 | 0 |
| holdout | clean | no model | 30 / 45 | 3 / 3 | 0 | 30 / 55 | 2 / 2 | 0 |
| holdout | clean | 1.3 s | 30 / 45 | 3 / 3 | 0 | 8.1 / 11.5 | 0 / 4 | 0 |
| holdout | clean | 8 s | 30 / 45 | 3 / 3 | 0 | 19.3 / 27.5 | 0 / 4 | 0 |
| holdout | noisy | no model | never / never | 4 / 5 | 9 | never / never | 1 / 2 | 14 |
| holdout | noisy | 1.3 s | never / never | 4 / 5 | 8 | 15.3 / 25.3 | 0 / 2 | 0 |
| holdout | noisy | 8 s | never / never | 4 / 5 | 8 | 27.5 / 35 | 0 / 7 | 0 |
| holdout | music | no model | never / never | 5 / 5 | 10 | never / never | 2 / 2 | 13 |
| holdout | music | 1.3 s | never / never | 5 / 5 | 9 | 23.3 / 54 | 0 / 5 | 1 |
| holdout | music | 8 s | never / never | 5 / 5 | 9 | 39.5 / 60 | 0 / 4 | 1 |

All three parts together (with model: 1,152 trials; blind: 144):

| | wrong scene with model | undecided with model | wrong scene blind | undecided blind |
|---|---|---|---|---|
| before | 264 | 384 | 33 | 52 |
| after | **0** | 22 | 17 | 73 |

Precision of text locks: median error 0.2–0.4 s, p90 0.5–0.85 s, worst 2.3 s (one hold-out
music position). About one lock in five is more than 0.5 s off, though always in the right scene.
The envelope locks of the old engine were tighter (median ~0.2 s) when they were right.

Blind gate variants (tune + first hold-out, 96 trials, wrong scene / undecided): old rule (30 s,
0.05) 23 / 36; persistence from 20 s 25 / 39; **persistence from 30 s 13 / 48 (chosen)**;
persistence from 30 s with 0.07 10 / 53; minimum 0.1 7 / 58; minimum 0.2 0 / 89.

Synthetic film (ADR-0003): `LUMIGLOT_BENCH=1` lock bench and rejection grid pass with the new
gate (0 wrong locks; envelope median error < 250 ms). Engine tests with fake transcribers on a
wordy synthetic film: perfect and degraded words lock within 30 s; another scene's words, random
film words, silence, loops and failing transcribers never lock.

### Hostile input (subtitles and ASR text are untrusted)
Worst cases measured in Node after the caps below (build once per locate, search per window;
heap retained by the index, after GC):

| input (within the parser limits: 2 M chars, 10k cues) | index build | heap | search |
|---|---|---|---|
| real-like 2 h track, 1,500 cues | 27 ms | ~5–10 MB | 2–3 ms |
| 2 MB of distinct 33–40-letter words | 0.08 s | ~13 MB | 0.5 ms |
| 2 MB of distinct 19-letter words (fuzzy budget) | 0.26 s | ~30 MB | 10 ms |
| 10k cues × 160 words, all at one instant | 0.1 s | ≤ 30 MB | 8 ms |
| 187k tokens of near-twin 6-letter words, 64 heard typos | 0.07 s | small | 15 ms |
| one cue at 100 h | 0 ms | – | 0.1 ms |

The caps were added after measuring (code review and security audit of this task):
- At most 200,000 track words are indexed (`MAX_TRACK_TOKENS`), and at most 2,000 characters
  are read per cue before tokenizing (`MAX_CUE_CHARS`), so even cues that did not come
  through the parser cannot allocate past the budget. Before: 170–270 MB for a crammed track.
- Fuzzy variants exist only for words of 5–20 letters, and at most 300,000 keys
  (`MAX_VARIANT_KEYS`); words past the budget match exactly only. Before: ~360 MB and 3.3 s
  for 2 MB of distinct 40-letter words.
- At most 64,000 votes (occurrence × heard word) per window, rarest words first (`maxVotes`).
  Before: 412 ms per window for a near-twin flood.
- At most 600 track words are rescored around a peak (`maxSpanTokens`). Before: 678 ms and a
  ~100 MB table per window.
- Heard words: at most 64 per window. Words: at most 40 characters. Film time: at most 6 h of
  bins. Places: at most 64. Probe size: capped.

## Consequences (good / bad)
- Good: with a model, 0 wrong-scene locks in 1,152 trials on real Whisper tiny output (old:
  264). Clean speech locks in ~8 s instead of 30–45 s at desktop speed, ~19 s at 8 s per window.
  Noisy and music rooms now lock at all (median 15–48 s); the old engine mostly did not within
  60 s. Repeated lines, flashbacks, generic lines, paraphrase and SDH tags did not cause a wrong
  lock.
- Good: the blind path is safer (wrong scenes 33 → 17 of 144) and the known `it.fails` case is
  fixed.
- Bad: blind locks are still often wrong on this read-speech bench (17 of 144), and the stricter
  blind gate leaves more trials undecided (52 → 73). Without the model, a lock on noisy or
  music audio stays unreliable. The UI should keep telling the user that the speech model
  improves sync.
- Bad: text locks are less precise than good envelope locks (about 1 in 5 is 0.5–2.3 s off).
  The follow loop corrects that within its first re-checks. Not yet measured end to end with
  the follow loop running.
- Bad: the bench is read audiobook speech with a synthetic 2 h script around it. Film dialogue
  (overlaps, effects, accents) and Whisper on a phone remain the T7 diagnostics' job: the probe
  now shows which words and places led to each decision.
- Speed: the floor is two windows of ~3 s of speech plus one transcription, so ~7–8 s at
  desktop speed; "100×" is not reachable.

## Alternatives considered
- **One strong window locks** (a higher bits threshold): barely faster. On music it locked 3.5 s
  early on mis-timed words. Dropped.
- **Spreading heard words by speech rate** instead of VAD frames: worse end estimates on tune
  (median 0.23 s with VAD frames). Dropped.
- **Wider envelope refine** (±2 s, or score ≥ 0.15): no gain on this bench, and wrong 2 s
  refinements on synthetic noise.
- **Blind locks from 20 s**: see Decision 6.
- **Keep ASR as confirmation only** (ADR-0004 rules): it cannot find a position the envelope
  never proposed, which is what happened in most wrong locks above.

## How to reproduce
1. Audio: `scripts/asr-spike/make-testdata.py` (LibriSpeech dummy set, ADR-0004) into a data
   directory as `film-{clean,noisy,music}.wav` + `film.srt`.
2. Plays (public domain, Project Gutenberg, plain text): `pg844` → `tune.txt`, `pg885` →
   `holdout.txt`, `pg790` → `fresh.txt` in the same directory.
3. `LUMIGLOT_TEXT_BENCH=<dir> LUMIGLOT_TEXT_PART=tune pnpm test -- packages/sync/src/testing/text-bench`
   writes `rows-tune.json` and `needed.json` (windows still without a transcript; the run
   fails while any are missing).
4. Transcribe them with real Whisper tiny: build the spike (`scripts/asr-spike/README.md`), serve
   it, then `node scripts/asr-spike/bench-windows.mjs <url> <dir>/needed.json <dir>/transcripts-N.json`
   in the Playwright image. Repeat 3–4 until nothing is missing.
5. Options: `LUMIGLOT_TEXT_POSITIONS` (16), `LUMIGLOT_TEXT_TRACE=1` (every window's ranked
   places, never locking), `LUMIGLOT_TEXT_NO_MODEL=1` and `LUMIGLOT_TEXT_POLICY='{"policy":{…}}'`
   (blind gate variants).
