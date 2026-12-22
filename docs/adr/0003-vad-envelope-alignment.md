# ADR-0003: Locate the film position from speech/silence timing (VAD + envelope alignment)
- Status: accepted (spike; numbers on synthetic clips, real-clip check pending)
- Date: 2026-12-16

## Context
M5-T1 spike for step 1–2 of the sync design (docs/ARCHITECTURE.md "Sync design (M5)"): can the
phone find *where in the film* the TV is, using only the mic's speech/silence pattern and the
subtitle cue timing, cheaply enough to run in a browser on a phone? ASR confirmation (M5-T2) is
out of scope here; this ADR says when it is needed.

Constraints: audio never leaves the device; no new dependencies unless needed; must work with
room noise, TV volume changes and music under dialogue.

**Test material.** No real recordings could be made in the agent environment, and film audio
cannot be downloaded (copyright). So the 3 committed clips are *synthetic and deterministic*
(`packages/sync/fixtures/spike`, see its `SOURCE.md`): a 2-hour subtitle track with 1215 cues
whose edges are off the voice like real subtitles (-150…+250 ms start, -100…+500 ms end), and a
speech-like signal (formant-filtered pulse trains, 4–6 syllables/s) rendered under three
conditions:

| Clip | Conditions |
|---|---|
| 01-quiet-room (30 s) | quiet room, speech ~30 dB above room noise, steady volume |
| 02-noisy-room (45 s) | fan noise (SNR ~8 dB), sound effects, TV volume steps ±8 dB every 5–10 s |
| 03-music-bed (60 s) | chord soundtrack ~5 dB under speech, noise (SNR ~10 dB), effects, volume steps ±6 dB |

All three add a short room reverb. The committed clips are Opus 24 kbit/s mono 16 kHz
(~380 KB total), so the browser run goes through real `decodeAudioData` + resampling.

## Decision
Pipeline in `@lumiglot/sync` (pure TypeScript, no DOM, no dependency):
1. **VAD** (`SpeechDetector`, streaming): 250–3500 Hz band-pass (2 biquads) → 20 ms frame
   energy in dB → distance to the minimum of the last 1.5 s ("minimum statistics" noise floor,
   which follows volume changes) → probability ramp 4…12 dB above the floor. Digital-silence
   frames (muted mic, codec DTX) are kept out of the floor. Like any minimum-statistics VAD it
   needs a pause within 1.5 s to see speech, so the first frames of a stream read as silence.
2. **Smoothing** (`smoothActivity`, `DEFAULT_SMOOTH_RADIUS`): symmetric max + mean filter (±100 ms) so pauses between
   syllables look like one cue. Non-causal, fine because we align buffered windows.
3. **Alignment** (`alignEnvelope`): Pearson correlation of the speech activity with the cue
   envelope (`cueActivity`) at every candidate offset; coarse pass at 100 ms over the whole
   search range, refine at 20 ms around the best peak. Returns `score` and `margin`
   (best minus the best rival ≥ 2 s away, both from the 100 ms coarse pass: the thresholds
   below are calibrated on that). Refuses windows with < 10 % speech (silent scenes) and inputs
   outside `ALIGN_LIMITS` (search range ≤ 6 h, recording ≤ 120 s, frame ≥ 5 ms).
4. **Acceptance rule for M5-T3** (revised in M5-T3a, see "Lock policy" below): listen
   **30 s**, accept the lock if `margin ≥ 0.05`; otherwise listen 45 s and retry, then slide a
   45 s window every 10 s; while still ambiguous, ask ASR (M5-T2) to choose between the top
   peaks (`envelopeCandidates`, more than ~15 s apart on the coarse pass). The first spike
   rule locked from 20 s. Periodic re-checks (M5-T4) must not trust a
   10 s envelope alone: require consistency with the current lock (small drift) or ASR.

### Measured accuracy (20 film positions per condition, whole 2 h track searched)
Error = estimated − true start. "Wrong" = off by > 500 ms. "Gate" = wrong locks a
`margin ≥ 0.05` rule would still accept / correct locks it would reject.

| Clip profile | Window | Abstained | Wrong | Median \|err\| | p90 \|err\| | Gate: wrong accepted / correct rejected |
|---|---|---|---|---|---|---|
| quiet | 10 s | 4 | 9 | 93 ms | 234 ms | 0 / 6 |
| quiet | 20 s | 3 | 2 | 93 ms | 146 ms | 0 / 5 |
| quiet | 30 s | 1 | 0 | 67 ms | 155 ms | 0 / 3 |
| noisy | 10 s | 3 | 14 | 40 ms | 191 ms | 0 / 2 |
| noisy | 20 s | 3 | 2 | 83 ms | 188 ms | 0 / 5 |
| noisy | 30 s | 0 | 0 | 86 ms | 168 ms | 0 / 4 |
| music | 10 s | 2 | 16 | 231 ms | 231 ms | 0 / 1 |
| music | 20 s | 2 | 5 | 106 ms | 191 ms | 0 / 7 |
| music | 30 s | 0 | 0 | 107 ms | 175 ms | 0 / 4 |

Local re-check (±30 s around the known position): 10 s windows still give 2–4 wrong locks per
20 and 1–2 of them pass the gate, 5 s windows are unusable. Hence rule 4.

The 3 committed Opus clips decoded in Chromium (first N seconds, whole film searched):
quiet 20 s +120 ms, 30 s +160 ms · noisy 20 s +200 ms, 30 s +20 ms, 45 s +20 ms ·
music 20 s +90 ms, 30 s −30 ms, 60 s +130 ms. At 10 s: two wrong locks (margin 0.01, so the
gate rejects them) and one abstention (the noisy clip opens on a silent stretch).

Estimates are late by ~+90 ms on average because subtitles stay on screen after the voice;
this is a calibration constant to measure on real recordings, not a code bug.

### Lock policy (M5-T3a, `decideLock`)
Checking the 0.05 gate at several checkpoints in a row is multiple testing: on a denser grid
(40 positions × 3 profiles, `45 000 + k × 171 377` ms, 65 s recordings) two **wrong 20 s
locks passed the gate** (music profile, margins 0.07 and 0.108; at 20 s 28 of 114 windows were
wrong). At 30 s: 4 wrong of 120, all with margin < 0.044; at 45 s and on sliding 45 s windows:
0 wrong. Hence no lock before 30 s. Policy benchmark (`runLockBench`, whole 2 h film searched,
run with `LUMIGLOT_BENCH=1`; the default `pnpm test` only runs 6 + 4 positions per profile):

| Grid | Envelope locks | Wrong | Median lock at | Median \|err\| | Sent to ASR (truth among candidates / first) | Undecided |
|---|---|---|---|---|---|---|
| spike 20 × 3 profiles | 60 / 60 | 0 | 30 s | 87–107 ms | 0 | 0 |
| dense 40 × 3 profiles | 119 / 120 | 0 | 30 s | 68–84 ms | 1 (1 / 1) | 0 |
| forced ASR (gate off), 40 × 3 at 45 s | – | – | – | – | 120 (120 / 120) | 0 |

Where the 30 s window was ambiguous (19 of 120), the true start was always the first or
second of the candidates (> 15 s apart). Candidates are local maxima of the coarse correlation
(a shoulder of the best peak is never a "rival"), refined like the best one.

### Measured cost (latency)
Same numbers in Node 26 and headless Chromium 160 (desktop x86-64, single thread):
- Streaming VAD in 128-sample chunks (AudioWorklet quantum): **0.025 % of one core** in real time.
- One-shot alignment of a 30 s window against the whole 2 h track: **~37–42 ms**
  (10 s: ~14 ms, 20 s: ~25 ms, 60 s: ~62 ms); ±30 s local re-check: ~2.5 ms.
- Opus decode of a 30–60 s clip: 45–145 ms (only relevant for the benchmark, the app gets PCM).
- So time-to-lock is dominated by **how much audio we need (20–30 s)**, not by compute. A
  mid-range phone is maybe 3–5× slower: still < 0.25 s per attempt. No FFT/Worker needed yet.

### Battery
**Not measured** (no phone in the agent environment). Compute is negligible (above); the real
cost will be keeping the mic and an `AudioContext` alive with the screen on. Human check below.

### Periodic verify and pause evidence (M5-T4a, `verifyLock`, `pauseEvidence`)
Once locked, a re-check aligns the last window of heard activity only within ±30 s of where
the lock says the film is (`contextMs`). The lock is the prior; the window alone is not trusted:
- `confirmed` + `offsetMs`: best local peak within **±1.5 s** (`maxDriftMs`) of the expected
  position **and** local margin ≥ **0.2** (`confirmMargin`).
- `mismatch`: best local peak farther away with margin ≥ 0.05. A hint only (seek, wrong lock):
  the follow loop (M5-T4b) must confirm it with ASR or `locate` before moving the lock.
- `unsure` (short / silent / ambiguous): keep the lock as it is.

The context is slid, not clipped, to stay inside the film (near its start or end a clipped
range loses the rivals on one side and inflates the margin). Windows shorter than
`minWindowMs` (30 s) are `unsure: short`.

Why 0.2 and not the 0.05 lock gate: with a wrong lock (90 s–10 min off), a chance local peak
fell within ±1.5 s of it in **24 of 960** checks at margin 0.05 with 20–30 s windows (the grid
below, `runVerifyBench(film, 40, { confirmMargin: 0.05 })`), all with
margin < 0.19 (10 s windows: 13 of 480, margins up to 0.44). Right locks at 30 s have median
margin 0.43 (p5 0.27).

Benchmark (`runVerifyBench`, `confirmMargin` 0.2, `minWindowMs` 0 to measure every length;
40 positions `45 000 + k × 171 377` ms × 3 noise profiles per lock error, whole grid with
`LUMIGLOT_BENCH=1 pnpm test -- packages/sync/src/testing/verify-bench.test.ts`). Lock errors:
drift = 0, +0.4 s, −1.2 s; near = +2.5 s, +5 s, −20 s; far = ±90 s, ±3 min, +10 min.

| Window | Lock error | Checks | Confirmed | Mismatch (at truth) | Unsure | Wrong confirms | Worse after correction¹ |
|---|---|---|---|---|---|---|---|
| 30 s | drift | 360 | 345 | 0 | 15 | 0 | 0 |
| 30 s | near | 360 | 0 | 360 (360) | 0 | 0 | – |
| 30 s | far | 480 | 0 | 267 (3²) | 213 | 0 | – |
| 20 s | drift | 360 | 285 | 3 (2) | 72 | 0 | 2 |
| 20 s | near | 360 | 0 | 338 (336) | 22 | 0 | – |
| 20 s | far | 480 | 0 | 285 (3²) | 195 | 0 | – |
| 10 s | drift | 360 | 146 | 13 (2) | 201 | 0 | 0 |
| 10 s | near | 360 | 0 | 254 (247) | 106 | 0 | – |
| 10 s | far | 480 | **5** | 247 (1) | 228 | **5** | – |

¹ error after > |lock error| + 250 ms (the envelope's own p90 precision). ² the slid context
near the film start happened to contain the truth.
Median |error| after a correction: 60–100 ms (30 s). Hence the 30 s minimum (the VAD frame
buffer keeps 45 s), and the follow loop still needs a dead-band (~250 ms) before applying an
offset. A wrong lock is never "confirmed" at 20–30 s; it shows up as mismatches or unsure.

**Pause** (`pauseEvidence`): no speech run ≥ 300 ms heard since `silentSinceMs`, while the cues
(at the lock, skipping 1.5 s of tolerance) expected ≥ 4 s of speech since then → `paused`;
freeze the clock at `silentSinceMs` (the earliest point consistent with what was heard;
`null` when the whole window is silent: the pause began earlier, keep the earlier freeze). A
silent scene has no cues, so it is never a pause; a muted TV looks like one (cannot tell apart).
`runPauseBench`, 20 s windows, 40 positions × 3 profiles:

| TV paused at | Detected | Freeze later than the pause (+300 ms) | Median freeze before the pause |
|---|---|---|---|
| never (playing) | 0 of 120 (and 0 of 600 in the 200-position run) | – | – |
| 5 s | 85 of 120 | 0 | 260–400 ms |
| 10 s | 67 of 120 | 0 | 140–280 ms |
| 15 s | 0 of 120 (too little dialogue missed yet) | – | – |

Detection needs ~4 s of missed dialogue, so it lags the pause by 5–15 s depending on the
scene; the freeze is retroactive, so the subtitles only show a little ahead meanwhile. Not
modelled: people talking in the room during a pause (would delay detection, not fake it).

### Follow loop (M5-T4b, `SyncEngine.follow`)
After a lock, `follow` keeps a media clock on the heard-audio timeline (rate 1, extrapolated
between chunks with the injected wall clock) and acts on the pure checks above:
- **Re-check** every `checkEveryMs` (30 s, ≥ the window so two checks share no audio) on the
  last 30 s. An offset moves the clock only if it is past the **250 ms dead-band** and the
  previous confirmed check agreed within **400 ms** (the mean is applied). `unsure` keeps a
  pending offset; a `mismatch` drops it and is only reported (M5-T4c confirms it with ASR or a
  local `locate`).
- **Pause**: `pauseEvidence` on the last 20 s every 5 s (checks never sparser than their window, so the last speech heard is always tracked), **only while the lock is trusted**
  (a re-check confirmed within ±1.5 s, or a correction applied; a wide confirm does not count). Freeze at the end of the last speech heard (tracked across the
  overlapping windows, so a fully silent window no longer freezes late).
- **Resume** on ≥ 500 ms of speech (longer than the pause run: effects are short). Guess: if the
  freeze point is inside a line with > 1.5 s left, the pause cut it → resume there; otherwise
  the next line's start (≤ 30 s away). The next re-checks are *wide* (±10 s, context ±40 s) but
  still need two agreeing: one wide check confirmed a wrong position in ~5 % of far-off locks
  (2–4 of 40 per profile at 60 s / 3 min off), never two in a row at the same place.

Why trust gates the pause check: with a wrong lock the cues expect speech at the wrong
moments, `pauseEvidence` fires and the freeze moves the clock farther off. Without the gate, a
lock 20 s off ended worse than no follow loop in 23 of 30 runs; gated, 0. Cost: a pause in
the first ~35 s after a lock or a resume is not detected by the envelope (the clock runs on,
as it would with no follow loop; the next re-check reports a mismatch).

Benchmark (`runFollowBench`, 10 positions × 3 profiles; 130 s playing for lock errors; 50 s +
30 s pause + 80 s for pauses; `LUMIGLOT_BENCH=1 pnpm test -- packages/sync/src/sync-engine-follow.test.ts`):

| Scenario | Runs | Corrections | Worse corrections¹ | Pauses detected | Median / p90 end error | Worse than no loop² |
|---|---|---|---|---|---|---|
| lock right (0) | 30 | 0 | 0 | 0 | 0 / 0 ms | 0 |
| in the dead-band (+150 ms) | 30 | 0 | 0 | 0 | 150 / 150 ms | 0 |
| drift +400, −800, +1200 ms | 90 | 90 | 0 | 0 | 50–70 / 90–150 ms | 0 |
| seek +5 s, −20 s; wrong lock +3 min | 90 | 0 | 0 | 0 | unchanged | 0 |
| pause mid-line | 30 | 7 | 0 | 29 | 125–200 ms / 220 ms–30 s³ | 0 |
| pause between lines | 30 | 7 | 0 | 30 | 102–153 / 257–353 ms | 0 |

¹ clock farther from the truth after the correction (by > 250 ms). ² end error > the lock
error (+ a pause's 30 s) + 250 ms. ³ the pause came before the first confirmed re-check, so
it was not detected (gate above): the clock ran on, as without the loop.
A seek during the pause (tests): +4 to +9 s is corrected by the two wide re-checks (end error
~100–150 ms); beyond ±10 s only mismatches remain (−17 s left vs −39 s without the loop).
Rate drift (25 vs 23.976 fps moves ~1.3 s per 30 s and leaves the ±1.5 s band within a minute)
is handled in "Rate drift (M5-T4d)" below.

### Acting on mismatches (M5-T4c)
A mismatch only names a **suspect** (film time at the window end). The next re-check (no shared
audio) jumps the clock there only if, on that window, (a) the check around the lock is itself a
mismatch at the suspect (±1.5 s) with the **full confirm margin (0.2)** and (b) a narrow
`verifyLock` centred on the suspect confirms (offset ≤ 1.5 s, margin ≥ 0.2). An unsure check
keeps the suspect once, a confirm clears it. After a jump, trust (pause checks) waits for the
next confirmed re-check. **Three mismatches without a confirm** raise `lost` once: the clock
runs on unchanged and the app should re-run `locate` (ASR in M5-T4e). An **ambiguous** re-check
now also withdraws trust: after an undetected seek the cues expect speech at the wrong moments
and pause checks froze the clock farther off (seek +120 s: 11 of 30 runs worse than no loop
before, 2 after).
First rule tried (suspect confirmed, lock not confirmed): 1 wrong jump in 30 far seeks (two
weak mismatches, margins 0.09 and 0.17, agreed on a chance peak 22 s off while the truth was
2 min away); requiring (a) removed it.

Benchmark (`runFollowBench` with seek rows: 70 s playing, a seek, 100 s playing; 3 profiles ×
10 positions; same command as above):

| Scenario | Runs | Jumps | Worse jumps/corrections¹ | Median / p90 end error | Worse than no loop² |
|---|---|---|---|---|---|
| lock right, dead-band, drift (as above) | 150 | 0 | 0 | unchanged | 0 |
| lock +5 s, −20 s | 60 | 60 | 0 | 60–80 / 140–160 ms | 0 |
| lock +3 min (beyond the ±30 s context) | 30 | 0 | 0 | unchanged (`lost` in most longer runs) | 0 |
| seek +15 s while following | 30 | 30 | 0 | 80–130 / 180–260 ms | 0 |
| seek −25 s while following | 30 | 27 | 0 | 100–130 ms / 3.9 s³ | 0 |
| seek +2 min while following | 30 | 0 | 0 | 120 / 134 s | 2⁴ |
| pauses (as above) | 60 | 1 | 0 | unchanged | 0 |

³ the same position in two profiles: a false pause right after the seek (trust still on) froze
the clock, the resume guess landed 3.9 s off, and one wide re-check confirmed it; the run ended
before the second agreeing one (25 s off → 3.9 s, still better than no loop). ⁴ the
same false pause, on a seek no local check can see (2 min): +13 s on a clock already 2 min
off. Known gap, accepted for T4c and handed to M5-T4e: only ASR or a new `locate` (on `lost`)
can fix those. Closed in M5-T4e when a transcriber hears words ("ASR in the follow loop"
below): such a false pause is undone.

### Rate drift (M5-T4d, `fitRate`, `stretchActivity`)
Subtitles timed for 23.976 fps on a 25 fps copy (PAL speed-up) run 4.3 % fast; the reverse
4.1 % slow. Before T4d the loop did a sawtooth: the offset passed ±1.5 s by the second re-check
(mismatch), the next one relocated, and so on (190 s runs, 18 runs: end error 0.9–3.1 s, `lost`
in 3). Now:
- Every re-check with local margin ≥ 0.1 (confirmed **or mismatch**: a drifting clock leaves
  the narrow band within a minute) is an **observation**: the film position at the middle of
  its window, in absolute heard/film time (independent of the clock's later shifts). The last 4
  are kept; a freeze (pause) clears them.
- `fitRate`: least squares on the last 4 (else the last 3) observations; it is a rate only if
  they span ≥ 50 s, every residual is ≤ 400 ms (a rigid 30 s window on a stretched film is off
  by up to ±0.6 s), the slope is within 5 % of 1 and ≥ 1 % off the clock's rate (a 3-point fit
  on a steady film wanders ~0.2 %; 23.976 vs 24 fps, 0.1 %, stays with the dead-band
  corrections), and **every step** between two observations drifts the same way by at least
  half the fitted change. The last rule is the guard against seeks: a seek is one step between
  flat stretches, so it never reads as a slope even when its residuals are small.
- On a fit the clock jumps onto the fitted line and runs at its rate (`rate` event), which
  drops the suspect and pending offset; trust (pause checks) comes on only if a confirmed
  re-check is among the fitted observations (mismatches alone could be chance peaks). Later
  re-checks and pause checks resample the heard activity onto the film's timeline (`stretchActivity`) so the
  cues line up frame for frame; later fits refine the rate when it is still ≥ 1 % off.
  The rate survives pauses and resumes.

Benchmark (`runFollowBench` rate rows: 250 s from a right lock; with a 30 s pause after 100 s;
3 profiles × 10 positions; same command as above). No follow loop: 10.5 s off (+ 30 s with
the pause).

| Scenario | Runs | Rate changes | Worse corrections¹ | Median / p90 end error | Worse than no loop² |
|---|---|---|---|---|---|
| film +4.3 % | 30 | 39 | 0 | 230–320 / 410–750 ms | 0 |
| film −4.1 % | 30 | 39 | 0 | 240–430 ms / 0.76–1.24 s | 0 |
| film +4.3 %, paused 30 s | 30 | 30 | 0 | 220–380 / 640–730 ms | 0 |
| film −4.1 %, paused 30 s | 30 | 14 | 0 | 0.75–37 s / 40 s⁵ | 0 |
| every rate-1 row above (lock errors, seeks, pauses) | 390 | **0** | 0 | unchanged | 2 (T4c gap) |

¹ including the `rate` jumps (judged at the jump; a wrong rate would show in the end error). ⁵ the pause came before the rate was found (first fit after 95–185 s
of audio): trust was still off, so the pause was missed (as with no loop) and the clock ran on
beyond the local context (`lost`). Known limit: a pause in the first ~2 min of a drifting film.
Also seen: a few runs never line up 3 observations (rigid alignment noise) and keep the
pre-T4d sawtooth, ending ~2 s off (still far better than 10 s).

### ASR in the follow loop (M5-T4e, `AsrFollower`, `judgeHypotheses`)
With a `Transcriber` port and `FollowOptions.language`, the follow loop asks ASR (8 s windows,
one transcription at a time, aborted on stop; abandoned and aborted if still running after 20 s
of audio when the next question comes; not called again after 3 errors or abandonments in a row). It never asks "where is the film?", only
which of **two positions the loop already names** the words belong to, scored together with 24
decoys spread over the film (ADR-0004 "Engine safeguards"): a pick needs ≥ 3 different words,
score ≥ 0.5 and 0.2 ahead of the other position and every decoy; **refuted** = ≥ 3 different
words and neither position reaches 0.5; anything else abstains. Positions closer than the
window + 4 s share cue words and are not asked (the envelope resolves those).
- **Suspects**: on a mismatch, lock vs suspect on the last 8 s. Suspect with score ≥ 0.8 →
  relocate at once (`relocated`, `via: "asr"`); a weaker suspect pick asks the disjoint 8 s
  before it, and relocates only if that one picks the suspect too. Lock with score ≥ 0.8 → the
  mismatch was a chance peak: counts as a confirm (suspect dropped, mismatch count reset). The envelope rules of
  T4c still run alongside.
- **Resumes**: once 8 s of speech after a resume are heard, the resume guess vs "the film never
  paused" (the clock before the freeze, run on). "Never paused" → `unpaused`: the clock goes
  back to exactly what it would show without the pause (so never worse than no follow loop).
  **Refuted** (neither fits) → the pause is undone only if the next re-check does not confirm
  the clock either (mismatch or ambiguous; up to 2 silent or short re-checks wait, a freeze or
  jump ends the doubt), then `lost`: an "other scene" transcriber (words not
  in the subtitles, like people talking in the room) refuted 49 of 60 real pauses before this
  rule and undid them; with it, 0.

Why the T4c gap is a resume question, not a pause question: after an undetected far seek the
new position opens with silence where the lock expected speech; the last speech heard is from
*before* the seek, so it matches the lock and ASR on it proves nothing. The words heard after
the resume do not fit the resume guess.

Benchmark (`runFollowBench(10, words)`, all rows of the tables above, 510 runs per transcriber;
fake transcribers `FOLLOW_TRANSCRIBERS`: perfect, degraded = every 3rd word wrong and every 5th
dropped, other scene = the words 10 min later, looping = "you you you you";
`LUMIGLOT_BENCH=1 pnpm test -- packages/sync/src/sync-engine-follow-asr.test.ts`):

| Transcriber | ASR calls | Relocations via ASR | Worse corrections¹ | Unpauses (farther than the guess⁶) | Real pauses undone | Worse than no loop² |
|---|---|---|---|---|---|---|
| none (T4d) | 0 | – | 0 | – | – | 2 (seek +2 min) |
| perfect | 287 | 82 | 0 | 11 (1) | 0 of 120 | **0** |
| degraded | 309 | 75 | 0 | 11 (1) | 0 of 120 | **0** |
| other scene | 297 | 0 | 0 | 11 (1) | 0 of 120 | **0** |
| looping | 296 | 0 | 0 | 0 | 0 of 120 | 2 (abstains: as without ASR) |

Rows that change (median end error; the others are as in the tables above):
- lock −20 s: relocated by ASR at the first mismatch in 25 of 30 runs (perfect, degraded), one
  re-check (30 s) earlier than the envelope; end error 20–100 ms (60–80 without ASR).
- seek +15 s: 8 false pauses right after the seek undone, relocated by ASR in 27–29 of 30;
  seek −25 s: 1 undone, 17–20 relocated by ASR; end errors unchanged or slightly better.
- seek +2 min: the 2 false pauses (T4c footnote 4) undone, end error back to the no-loop 120 s
  (the clock cannot see a seek that far: `lost`, M5-T4f re-locates).
- rate rows with a pause: 6–8 relocations via ASR (perfect, degraded), 0 worse.

⁶ once, at seek −25 s, the resume guess was 12 s off and "never paused" 25 s off: the unpause
was farther than the guess (not than no loop), and the mismatch named in the same re-check
relocated the clock 0.3 s later. `lost` now starts a search (M5-T4f, below). Real Whisper output (device run, ADR-0004) will abstain more often than these fakes.

### Search on lost (M5-T4f, `LocatingFollower`, `Relocator`)
On `lost` (three mismatches, or a refuted resume undone), `follow` starts a **search** (unless
one is already running): the
`Listener` of `locate` (same lock policy: 30 s, margin ≥ 0.05, then 45 s and sliding windows;
ambiguous peaks go to ASR as in `locate`, through the follow loop's single transcription slot)
fed with the audio heard from then on, while the clock runs on (`searching`). A lock counts only
within **±5 min** of the clock (`relocateRangeMs`) and moves the clock only if it is more than
the narrow re-check band (1.5 s) away: `relocated`, `via: "locate"`. Nothing within **2 min of
audio** (`relocateBudgetMs`) → the clock is kept (`searched: budget`), and a later run of
mismatches may raise `lost` and search again. A narrow confirm, a correction or a pause cancels
the search (the clock was right, or the film stopped inside the search's window); jumps and rate
changes do not.
- **Aligned against the whole film, accepted in the range.** First version: the `Listener`'s
  search range itself narrowed to clock ± 5 min. When the film was *outside* that range (lock
  +8 min), chance peaks passed the 0.05 gate in most runs and the clock jumped to wrong places, up
  to 4.6 min farther from the truth (e.g. 480 s → 757 s off): the gate is calibrated on the best rival of the whole film,
  and a few minutes hold only weak rivals. Now: 0 of 90.
- **Small locks are left to the re-checks.** The search aligns at rate 1: on a 4.3 % drifting
  film it locked ~0.8 s off right after a rate fit had put the clock within 0.2 s (2 worse jumps
  in 60 rate runs). Re-checks handle anything within ±1.5 s (dead-band, two agreeing).
- **Jumps do not cancel it.** On these longer runs a T4c envelope jump sometimes lands on a
  chance peak (+17 s, −23 s; the same with the search off); the search's lock then fixes it.

Benchmark (`runFollowBench` "search" rows, 3 profiles × 10 positions, 5 min into the grid:
300 s playing from a lock 3 or 4 min early/late, or 8 min late (outside the range); 70 s, a seek
of +2 min, 250 s; same command as above, all 630 runs per transcriber):

| Scenario | Runs | Searches | Relocated by the search | Worse search jumps¹ | Median end error | Worse than no loop² |
|---|---|---|---|---|---|---|
| lock +3 min | 30 | 30 | 29 | 0 | 83–115 ms | 0 |
| lock −4 min | 30 | 28 | 26 | 0 | 101–143 ms | 0 |
| lock +8 min (out of range) | 30 | 28 | **0** | 0 | 480 s (kept) | 0 |
| seek +2 min, no ASR | 30 | 21 | 19 | 0 | 140 ms / 120 s⁷ / 158 ms | 5³ |
| seek +2 min, perfect / degraded words | 30 | 24 | 23 | 0 | 96 ms / 105 s⁷ / 158 ms | 1³ |
| seek +2 min, other-scene words | 30 | 22 | 21 | 0 | 109 ms / 120 s⁷ / 158 ms | 3³ |
| all other rows (tables above) | 510 | 23–34 | 10–12 | 0 | unchanged or better | as before |

Runs not relocated never reached `lost` (it needs three mismatches without a confirm: 95–300 s
after the seek or lock). ³ the T4c false pause right after a far seek (footnote 4) that the
words do not undo (no ASR, or words of another scene): 5 / 3 runs, 7 / 5 with the search off.
⁷ the noisy profile: half its runs reached `lost` too late for a search within the run.
In every row and with every transcriber, 0 search jumps left the clock farther from the truth.
Known limits: `lost` comes late (ASR `refuted` on suspect questions, frequent on far-off locks,
could raise it sooner); the search aligns at rate 1 (on a drifting film its lock is only used
when the clock is > 1.5 s off; the re-checks refine it); a film more than 5 min from the clock
is not found by the search (`searched: budget`): the app may run a full `locate`.

## Consequences (good / bad)
- Good: tiny (≈ 300 lines of logic), no dependency, no model download, works offline and
  in a Worker/AudioWorklet; precise enough (median ~0.1 s) for subtitles once locked.
- Good: `margin` is a usable confidence: no wrong lock passed the gate in 180 whole-film trials.
- Bad: needs 20–30 s of dialogue before a confident blind lock; silent or music-only scenes give
  nothing (it abstains). Dense dialogue with only short gaps is ambiguous (seen at 10 s windows).
- Bad: synthetic speech is kinder than reality. Expected trouble on real films: unsubtitled
  speech (crowds, background TV), songs with lyrics, phone noise suppression / AGC.
  Envelope alone cannot fix those; ASR confirmation (M5-T2/T3) is still required.
- `packages/sync/src` may not use `fetch`/`WebSocket`/`navigator` etc. (Biome rule), and apps
  may not import `@lumiglot/sync/testing` (dependency-cruiser rule).
- Human checks (PROGRESS.md): record 3 real clips (phone next to a TV: quiet room, noisy room,
  music scene) with their film + subtitle file, rerun the benchmark on them, calibrate the bias,
  and measure battery drain over 30 min of listening on a mid-range Android and an iPhone.

## Addendum M7b-T5 (2026-12-22): "Identify again"
The learner can reject the current lock. The clock holds, a fresh locate (new audio only)
searches the whole film, and near the rejected position (projected forward: the film kept
playing) a lock needs stronger evidence (`packages/sync/src/rejection.ts`):
- "near" = within **2 s**: covers lock imprecision (`WRONG_LOCK_MS` 500 ms) and mic start-up
  latency, but a truth 3–5 s away is judged by the normal rules (tested).
- envelope margin **≥ 0.2** instead of 0.05 (worst wrong locks seen: 0.07, 0.108, 0.069), else
  the peak counts as ambiguous (listen, then ASR); an ASR pick there needs **two agreeing
  windows** even when strong. Never excluded: if the rejected lock was right, it comes back.
- Bench (`LUMIGLOT_BENCH=1`, `sync-engine-reject.test.ts`, 3 profiles × 40 positions × 120 s,
  envelope only / perfect ASR): rejection 5 s or 20 min from the truth changes nothing (same
  locks, same median 30 s); rejection *at* the truth still relocks it, median 45 s (max 75–115 s
  envelope only, 65–85 s with ASR), 2/40 music-bed runs undecided within 120 s without ASR. No
  new wrong locks.
- The same bench found a pre-existing wrong lock with no rejection: music bed at 1:06:26, one
  30 s window, a scene 25 min earlier wins by margin 0.069 (truth runner-up). Kept as an
  `it.fails` case; a candidate cause of the real-world wrong lock, not fixed until the
  maintainer's report says which failure it was.
- Tapped while the film seemed paused: when it resumed is unknown, so the guarded range runs
  from the paused position to the full projection. The UI keeps the tap in wall time (a locked
  phone can stop `performance.now()`), converted to the engine clock at each (re)try.
- Known limits: the projection starts when the locate starts, not at the first mic sample
  (start-up latency eats part of the 2 s); after the new lock, the follow loop's relocations do
  not know the rejection; a manual sync wins over a search, not over the very first locate.

## Addendum M7b-T6 (2026-12-22): text first, persistent blind locks
Locate now finds the film by the words heard (ADR-0006); the envelope refines a text lock
within ±1 s and is the fallback without a speech model. Rule 4 changed: from 30 s a best peak
locks on margin ≥ 0.2, or on ≥ 0.05 only if it was already the best peak at the previous
checkpoint (25 s, ±1 s); windows 25 → 30 → 45 s, then slide. While a model works, envelope-only
locks need 0.2. The music-bed wrong lock above (margin 0.069) did not persist: the `it.fails`
case is now a passing test. Measured on read speech in ADR-0006 (blind wrong scenes 23 → 13 of
96 on tune + first hold-out, undecided 36 → 48).

## Alternatives considered
- **WebRTC VAD (GMM, BSD)**: would need a WASM build; energy + adaptive floor is enough for an
  envelope (we need timing, not per-frame truth). Revisit if real clips show many false speech
  frames from music/effects.
- **Silero VAD (MIT, ONNX ~2 MB + onnxruntime-web)**: much better on music/noise, but a model
  download and a large runtime; consider only if ASR (M5-T2) is not used for confirmation.
- **FFT cross-correlation**: O(n log n), unnecessary at ~40 ms for 2 h; keep in mind for
  longer windows or slow phones.
- **alass-style split alignment** (piecewise offsets): needed later for fps/cut differences
  (M5-T4 drift), not for the first lock.

## How to reproduce
- Node (part of `pnpm test`): `packages/sync/src/testing/spike.test.ts`; full grid with
  `LUMIGLOT_BENCH=1 pnpm test -- packages/sync/src/testing/spike.test.ts`. Lock policy:
  `packages/sync/src/testing/lock-bench.test.ts` (same `LUMIGLOT_BENCH=1` switch).
- Chromium: inside `mcr.microsoft.com/playwright:v1.66.0-noble`,
  `pnpm --filter @lumiglot/pwa exec vite build --config ../../scripts/sync-spike/vite.bench.config.mjs`
  then `node scripts/sync-spike/bench-browser.mjs` (JSON on stdout).
- Clips: `scripts/sync-spike/make-clips.sh` (needs ffmpeg with libopus).
