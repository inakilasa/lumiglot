# @lumiglot/subtitles

> Developer notes (not published to npm). The npm README is `README.md`.

SRT/VTT parse and serialize, cue math, bilingual alignment. Pure TypeScript, no DOM, no network.

```ts
import { parseSubtitles, serializeSrt, serializeVtt } from "@lumiglot/subtitles";

const { format, cues } = parseSubtitles(fileText); // "srt" | "vtt", Cue[] sorted by start
```

- **Tolerant**: BOM, CRLF/CR, bad or missing numbering, missing/extra blank lines, `<i>`/`<font>`/`<v>`/`<c>`/karaoke tags, `{\an8}`, entities, `,`/`.` fractions, `MM:SS.mmm`.
- **Untrusted input**: ≤ 2 MB text, ≤ 10 000 cues, ≤ 1 000 chars per cue; linear-time regexes. Errors are `SubtitleParseError` with `code` `too-large` | `too-many-cues` | `no-cues`. Output text is plain text: render it as text, never as HTML.
- Invalid cues (end before start, impossible times, empty text) are dropped; ids are renumbered `1..n`.

## Timing
- `TimeMap` = `{ scale, offsetMs }`: `offsetTimeMap(ms)`, `fpsTimeMap(23.976, 25)`, `timeMapFromPoints(a, b)` (offset + drift from two sync points); `applyTimeMap(cues, map)` drops cues ending before 0.
- `lastStartedCueIndex(cues, t)` / `activeCueIndex(cues, t)`: binary search, O(log n). Cues must be sorted by start (as `parseSubtitles` returns them).

## Bilingual alignment
`alignTracks(primary, secondary)` → `{ offsetMs, pairs: AlignedPair[] }` where each pair groups primary and secondary cues shown together, with `confidence` = time IoU (0–1).
1. `estimateOffset`: mode of a smoothed histogram of start-time differences (±30 s), refined by a median.
2. Monotone minimum-cost alignment (Gale–Church style) over a ±10 s band (max 300 states per row): groupings 1-1, 1-2, 2-1, 1-3, 3-1 or unmatched; cost = 1 − IoU (+0.05 per extra cue), unmatched = 0.4. Linear in track length.
Fixtures: `fixtures/bilingual/` (original en/es dialogue: jitter, re-segmentation, offset + extra cues) with `*.expected.json`.

Tests: real-world malformed fixtures in `fixtures/malformed/` and fast-check round-trip properties.

## Subtitle files for a TV (M8b-T1, ADR-0016)
`buildTvCues({ kind, groups, glosses?, timeMap? })` → cues for a player: `kind` is `dual` (original + learner's language), `originalPlusWords` or `wordsOnly` (hard words from the `glosses` callback; this package does not know the dictionary). Text is sanitised (no tags, `-->`, control/bidi/invisible characters, blank lines), lines ≤ 42 characters, ≤ 3 lines per cue (longer text becomes consecutive cues), no overlaps, cues stretched up to ~17 characters/second without reaching the next one. `serializeTvSrt(cues)` writes UTF-8 SRT without BOM and without `&amp;` escapes; `suggestFileName(title, lang)` gives `<title>.<lang>.srt` (sanitised, ≤ 200 bytes of title). Pure and linear: 3,000 cues take milliseconds.
