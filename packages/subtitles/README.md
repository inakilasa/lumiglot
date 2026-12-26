# @lumiglot/subtitles

Read and write SRT and WebVTT subtitles, move their timing, and line up two subtitle tracks
(for example English and Spanish). Plain TypeScript, no dependencies, no DOM, no network.
Part of [Lumiglot](https://github.com/inakilasa/lumiglot).

```sh
npm install @lumiglot/subtitles
```

## Example

```ts
import { offsetTimeMap, applyTimeMap, parseSubtitles, serializeVtt } from "@lumiglot/subtitles";

const srt = `1
00:00:01,000 --> 00:00:03,000
Hello there.

2
00:00:04,500 --> 00:00:06,000
How are you?
`;

const { format, cues } = parseSubtitles(srt); // format: "srt"
const later = applyTimeMap(cues, offsetTimeMap(2000)); // show everything 2 s later
console.log(format, later[0]?.startMs); // srt 3000
console.log(serializeVtt(later)); // the same cues as WebVTT
```

## What is in it

- `parseSubtitles(text)`: SRT or WebVTT in, `{ format, cues }` out (`Cue` = `id`, `startMs`, `endMs`, `text`).
  It copes with messy real-world files (BOM, odd line endings, missing numbers, styling tags).
- `serializeSrt(cues)` / `serializeVtt(cues)`: write them back.
- Timing: `offsetTimeMap`, `fpsTimeMap` (23.976 to 25 fps), `timeMapFromPoints`, `applyTimeMap`,
  and fast look-ups such as `activeCueIndex`.
- `alignTracks(first, second)`: pairs the cues of two tracks that are not timed the same way.
- `buildTvCues` and `serializeTvSrt`: subtitle files for a TV.

## Safe with untrusted files

Subtitle files are untrusted input. Limits: 2 MB of text, 10,000 cues, 1,000 characters per
cue. Breaking a limit throws `SubtitleParseError`. The cue text is plain text: show it as text,
never as HTML.

## Licence

MIT. Types are included. Needs Node 20 or newer, or any modern browser (ES2023).
