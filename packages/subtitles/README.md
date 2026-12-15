# @lumiglot/subtitles

SRT/VTT parse and serialize, cue math, bilingual alignment. Pure TypeScript, no DOM, no network.

```ts
import { parseSubtitles, serializeSrt, serializeVtt } from "@lumiglot/subtitles";

const { format, cues } = parseSubtitles(fileText); // "srt" | "vtt", Cue[] sorted by start
```

- **Tolerant**: BOM, CRLF/CR, bad or missing numbering, missing/extra blank lines, `<i>`/`<font>`/`<v>`/`<c>`/karaoke tags, `{\an8}`, entities, `,`/`.` fractions, `MM:SS.mmm`.
- **Untrusted input**: ≤ 2 MB text, ≤ 10 000 cues, ≤ 1 000 chars per cue; linear-time regexes. Errors are `SubtitleParseError` with `code` `too-large` | `too-many-cues` | `no-cues`. Output text is plain text: render it as text, never as HTML.
- Invalid cues (end before start, impossible times, empty text) are dropped; ids are renumbered `1..n`.

Tests: real-world malformed fixtures in `fixtures/malformed/` and fast-check round-trip properties.
