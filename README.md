# Lumiglot 🎬📱

**Learn a language with any film or series, on any screen.**
Put your phone next to the TV and follow the film's subtitles at your level. Today you sync with one tap; automatic listening-based sync and smarter word picks are on the [roadmap](docs/ROADMAP.md).

> 🚧 Early development. **Live demo (PWA shell):** https://inakilasa.github.io/lumiglot/ — demo GIF arrives with the v0.1 release.

<!-- M3-T8 (human): replace with docs/screenshots/demo.gif, recorded with the phone next to the TV. -->
![Lumiglot on a phone next to the TV (demo GIF coming with v0.1)](docs/screenshots/demo-placeholder.svg)

## Try it (v0.1 preview)
1. Open the [demo](https://inakilasa.github.io/lumiglot/) on your phone and add it to the home screen.
2. In **Settings**, paste your own free [TMDB](https://www.themoviedb.org/settings/api) key (to find titles) and, to search subtitles online, an [OpenSubtitles](https://www.opensubtitles.com/consumers) key. Keys stay on your device.
3. **Watch**: search the film or episode, pick the subtitles (or upload your own .srt / .vtt).
4. Start the film on the TV and tap **I hear this line now** when the first line is spoken.
5. Tap a word to freeze the line, then **Save word** (tap a second word first to save a phrase). Saved words are listed in **Saved**. Words above your level (English) are highlighted.

## Why
- **Any screen**: TV, cinema, laptop, tablet. No streaming integration needed.
- **Your level**: highlights what you probably don't know, plus what matters for the plot.
- **Recap modes** *(planned, future version)*: plot and language recaps with your own AI model.
- **Your priorities**: phrasal verbs, irregular verbs, idioms, slang, false friends…
- **Private by design**: no account, no telemetry, audio processed on your device; tap a word for an offline dictionary entry, no keys needed.
- **Keeps what you learn**: spaced repetition (FSRS) and Anki export.

## Status
See [roadmap](docs/ROADMAP.md). Product details in [docs/PRODUCT.md](docs/PRODUCT.md).

| Language (target) | Status |
|---|---|
| English | in progress |
| Your language? | [add a language pack](CONTRIBUTING.md) |

## Contributing
Small, isolated contributions are the heart of this project: languages, subtitle providers, streaming adapters, translations, test fixtures.
Start with [CONTRIBUTING.md](CONTRIBUTING.md) and issues labelled `good first issue`.

## Security
Please report vulnerabilities privately — see [SECURITY.md](SECURITY.md).

## License
Code: MIT. Bundled data keeps its own licence: `data/en/` is CC BY-SA 4.0 (derived from FrequencyWords by Hermit Dave, OpenSubtitles 2018), see `data/en/SOURCE.md`.
`data/en-es/` (offline English→Spanish dictionary) is CC BY-SA 4.0 too, derived from FreeDict eng-spa, i.e. Wiktionary contributors and WikDict, see `data/en-es/SOURCE.md`.
Optional on-device speech models are not in git: the Pages build mirrors pinned, hash-checked files next to the app with their licence texts in `asr/licenses/` (`NOTICE.txt` lists them). Whisper tiny: OpenAI weights MIT, Xenova ONNX conversion Apache-2.0 (ADR-0004). Moonshine tiny (English films): Useful Sensors / Moonshine AI weights MIT, onnx-community ONNX conversion MIT (ADR-0007). Runtime: transformers.js (Apache-2.0), onnxruntime-web (MIT, with its third-party notices).
