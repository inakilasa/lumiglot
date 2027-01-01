# data/es-en — Spanish → English dictionary

- `dictionary.json`: meanings for the lemmas of `data/es` and for those of `expressions.txt` (same format as `data/en-es`).
- `expressions.txt` (2,600 expressions), `words.txt` (840 meanings): written by hand for Lumiglot and merged into it. `words.txt` shortens common words whose entry is long and corrects first meanings that mislead.

Meanings are in English, not in Spanish as in the other dictionaries: who learns Spanish does not speak it yet.

## Source and licence

- **Derived from** the English edition of [Wiktionary](https://en.wiktionary.org/), by its contributors, dump of **2026-10-25**, read by [wiktextract](https://github.com/tatuylonen/wiktextract) (Tatu Ylonen: *Wiktextract: Wiktionary as Machine-Readable Structured Data*, LREC 2022; [kaikki.org](https://kaikki.org/)).
- **Taken from** [sean-reed/wiktionary-dictionary](https://huggingface.co/datasets/sean-reed/wiktionary-dictionary), `en/es.db`, revision `499c2ae96ad3bb024cdbb9c68f9634f8dba33458`, by Sean Reed; its SHA-256 is pinned in `scripts/build-es-data.mjs`.
- **Licence of the source and of this directory:** [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) (see `LICENSE`).
- **Changes:** only the headwords we need; no names, prefixes, pronunciations or obsolete senses; definitions cut down to short meanings, at most 4 per part of speech; the region of a meaning kept in brackets; hand-written entries added or put in place of the original; false friends say what they are not.
- **Script:** `node scripts/build-es-data.mjs`.

The rest of Lumiglot stays MIT; this data is aggregated, not relicensed.

## Coverage (2027-01-01)

Lemmas with a meaning: nearly all of the 25,000 words. Every expression has one (a test checks it).
