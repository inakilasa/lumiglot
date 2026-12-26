# @lumiglot/sync

Find where a recording sits in a subtitle track. It compares **who is speaking when** in the
audio with **when the subtitles say someone speaks**. Plain TypeScript, no dependencies, no
DOM, no network: audio never needs to leave the device.
Part of [Lumiglot](https://github.com/inakilasa/lumiglot).

```sh
npm install @lumiglot/sync
```

## Example

```ts
import { alignEnvelope, cueActivity } from "@lumiglot/sync";

// Subtitle cues for a film (times in milliseconds).
const cues = Array.from({ length: 60 }, (_, i) => {
  const startMs = i * 3000 + ((i * 7919) % 1100);
  return { id: String(i + 1), startMs, endMs: startMs + 900 + ((i * 37) % 1500), text: "..." };
});

// Pretend our speech detector heard the film from 60 s to 90 s: 1 = speech, 0 = silence.
// With real audio you would get this from SpeechDetector (see below).
const heard = cueActivity(cues, 60_000, 90_000, 20); // one value per 20 ms

const found = alignEnvelope(heard, cues, { frameMs: 20, searchFromMs: 0, searchToMs: 170_000 });
console.log(found?.mediaStartMs); // 60000
```

## What is in it

- `SpeechDetector` / `detectSpeech`: a small speech detector for 16 kHz mono audio. It gives
  a 0 to 1 speech value for each 20 ms. `smoothActivity` joins gaps between words.
- `StreamResampler`: turns audio at any sample rate into 16 kHz, chunk by chunk.
- `cueActivity(cues, fromMs, toMs, frameMs)`: the speech pattern the subtitles describe.
- `alignEnvelope(heard, cues, options)`: where in the film the recording starts, with a `score`
  and a `margin` (how much better the best place is than the next one). A low margin means
  "not sure": do not trust it.
- `envelopeCandidates`: the few best places, when you want to choose between them another way.

## Not included

The live engine of the Lumiglot app (microphone, speech-to-text models, diagnostics) is not part
of this package. It changes often and is tied to the app.

## Licence

MIT. Types are included. Needs Node 20 or newer, or any modern browser (ES2023).
