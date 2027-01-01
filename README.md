# Lumiglot 🎬📱

**Learn a language with any film or series, on any screen.**
Put your phone next to the TV and follow the film's subtitles at your level. You can sync with one tap, or let the app listen to the film and find the offset for you.

> 🚧 Early development, no release yet. **Live demo (PWA shell):** https://inakilasa.github.io/lumiglot/ — demo GIF arrives with the v0.1 release.

<!-- M3-T8 (human): replace with docs/screenshots/demo.gif, recorded with the phone next to the TV. -->
![Lumiglot on a phone next to the TV (demo GIF coming with v0.1)](docs/screenshots/demo-placeholder.svg)

## Try it (v0.1 preview)
1. Open the [demo](https://inakilasa.github.io/lumiglot/) on your phone and add it to the home screen.
2. In **Settings**, paste your own free [TMDB](https://www.themoviedb.org/settings/api) key (to find titles) and, to search subtitles online, an [OpenSubtitles](https://www.opensubtitles.com/consumers) key. Keys stay on your device.
3. **Watch**: search the film or episode, pick the subtitles (or upload your own .srt / .vtt).
4. Start the film on the TV and tap **I hear this line now** when the first line is spoken.
5. Tap a word to freeze the line, then **Save word** (tap a second word first to save a phrase). Saved words are listed in **Saved**. Words above your level (English, French, Italian and Spanish) are highlighted.

## What it does today
Everything below is built and covered by automated tests. **Honest caveat:** several parts have not yet been tried on real devices: blind listening and practising aloud on an iPhone, linked devices with an iPad next to a TV, Jellyfin, and the extension on real sites. Sync by listening and the on-device speech models depend on your phone, your room and the film. Treat all of it as a preview. The pending real-device checks are the HUMAN tasks in [docs/ROADMAP.md](docs/ROADMAP.md).

- **Subtitles at your level:** search a title, pick subtitles online or upload your own `.srt` / `.vtt`. Words above your level (English, French, Italian and Spanish) are highlighted; tap a word to freeze the line and save a word or a phrase. Offline English→Spanish, French→Spanish, Italian→Spanish and Spanish→English dictionaries, no key needed.
- **Sync:** one tap on "I hear this line now", or listening through the microphone. Speech models (Moonshine tiny for English, Citrinet for French, Italian and Spanish, Whisper tiny for the rest) run on your device; audio never leaves it.
- **Your words:** Saved words, spaced review (FSRS), Anki export, a level placement test, and a Progress view (practice counts and streaks, stored only on your device).
- **Blind listening (beta):** hide the subtitles, listen, then check yourself.
- **Practise aloud (beta):** repeat a line and see which of its words the speech model heard. Words are compared on your device; nothing is sent or kept.
- **TV subtitles:** save a subtitle file for the TV, with two languages or only the hard words. Only for your own uploaded files for now.
- **Linked devices:** an iPad or laptop as the screen and the phone as the remote, paired by QR or short code without accounts, through a small relay ([ADR-0009](docs/adr/0009-linked-devices-protocol.md)).
- **Jellyfin plugin:** two-language subtitles or hard words explained on your TV, and your phone as the remote, also to choose or find the subtitles, also without https ([how to install it, in Spanish](docs/prueba-complemento-jellyfin.md)).
- **Jellyfin:** follow what a Jellyfin session is playing, and pause or seek it from the phone.
- **Browser extension (beta, Chrome and Firefox):** a movable subtitle box over YouTube and over sites with an ordinary `<video>` you turn on one by one. It is **not on any store yet**: you load it from a build ([apps/extension/README.md](apps/extension/README.md)). It refuses Netflix, Prime Video, Disney+, Max/HBO Max and Filmin on purpose ([rules](docs/contributing/rules.md)).
- **Private by design:** no account, no telemetry. Your API keys stay on your device.

Not built: the AI recap and explain features (planned for a later version, bring-your-own-model), a Kodi add-on (on hold), and any language other than English, French, Italian and Spanish as the language you learn.

## Status
See the [roadmap](docs/ROADMAP.md) and [docs/PRODUCT.md](docs/PRODUCT.md).

| Language (target) | Status |
|---|---|
| English | works (words, lemmas, levels, phrasal verbs, idioms) |
| French | works (words, lemmas, levels, expressions); new, not yet tried by learners |
| Italian | works (words, lemmas, levels, expressions, false friends with Spanish); new, not yet tried by learners |
| Spanish | works, explained in English (words, lemmas, levels, expressions, subjunctive, false friends with English); new, not yet tried by learners |
| Your language? | [add a language pack](docs/contributing/language-pack.md) |

The app itself is in English and Spanish; [translate it](docs/contributing/interface-language.md) into yours.

## Contributing
Small, isolated contributions are the heart of this project: languages, subtitle providers, streaming adapters, translations, test fixtures.
Start with [CONTRIBUTING.md](CONTRIBUTING.md) and issues labelled `good first issue`. One page each, from nothing to a pull request:
- [Translate the app](docs/contributing/interface-language.md)
- [Add a subtitle or catalog provider](docs/contributing/subtitle-provider.md)
- [Add a language to learn](docs/contributing/language-pack.md)
- [Add a site to the extension](docs/contributing/extension-site.md)
- [Rules that get a PR refused](docs/contributing/rules.md)

## Security
Please report vulnerabilities privately — see [SECURITY.md](SECURITY.md).

## License
Code: MIT. Bundled data keeps its own licence: `data/en/` is CC BY-SA 4.0 (derived from FrequencyWords by Hermit Dave, OpenSubtitles 2018), see `data/en/SOURCE.md`.
`data/en-es/` (offline English→Spanish dictionary) is CC BY-SA 4.0 too, derived from FreeDict eng-spa, i.e. Wiktionary contributors and WikDict, see `data/en-es/SOURCE.md`.
`data/fr/` (French words; FrequencyWords and Lexique 3.83 by Boris New and Christophe Pallier) and `data/fr-es/` (French→Spanish dictionary; FreeDict fra-spa, i.e. Wiktionary contributors and WikDict) are CC BY-SA 4.0, see their `SOURCE.md`. `data/it/` (Italian words; FrequencyWords and Morph-it! 0.4.8 by Marco Baroni and Eros Zanchetta) and `data/it-es/` (Italian→Spanish dictionary; FreeDict ita-spa, i.e. Wiktionary contributors and WikDict) are CC BY-SA 4.0, see their `SOURCE.md`. `data/es/` (Spanish words; FrequencyWords and the English Wiktionary) and `data/es-en/` (Spanish→English dictionary; English Wiktionary contributors, by way of kaikki.org and Sean Reed) are CC BY-SA 4.0, see their `SOURCE.md`.
Optional on-device speech models are not in git: the Pages build mirrors pinned, hash-checked files next to the app with their licence texts in `asr/licenses/` (`NOTICE.txt` lists them). Whisper tiny: OpenAI weights MIT, Xenova ONNX conversion Apache-2.0 (ADR-0004). Moonshine tiny (English films): Useful Sensors / Moonshine AI weights MIT, onnx-community ONNX conversion MIT (ADR-0007). Citrinet (French, Italian, Spanish): Neongecko.com BSD-3-Clause, from an NVIDIA checkpoint under CC-BY-4.0 (ADR-0022). Runtime: transformers.js (Apache-2.0), onnxruntime-web (MIT, with its third-party notices).
