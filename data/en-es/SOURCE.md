# data/en-es — English → Spanish dictionary

`dictionary.json`: glosses for the English lemmas of `data/en/frequency-25k.txt` and for the expressions Lumiglot detects (phrasal verbs, idioms, collocations), as one JSON file loaded at runtime (never compiled into JavaScript).

## Source and licence

- **Derived from** [FreeDict](https://freedict.org/) eng-spa, release **2026.12.07** (`https://download.freedict.org/dictionaries/eng-spa/2026.12.07/freedict-eng-spa-2026.12.07.src.tar.xz`). FreeDict builds it from [Wiktionary](https://en.wiktionary.org/) via [WikDict](https://www.wikdict.com/) (Karl Bartel) and DBnary.
- **Licence of the source:** [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/legalcode), stated in the `<availability>` element of the TEI header: "Copyright (C) 2002-2026 Wiktionary contributors; Copyright (C) 2014-2026 Karl Bartel (WikDict)".
- **Pinned by:**
  - SHA-512 of the `.src.tar.xz`: `f8667d03b6d2ab414dbd2e31927c3c99d44972b2183859eb8b469c5004c5122ae238263b475718f11baa614359182d3419e3067c5823a99093f1f0208a7e3897`
  - SHA-256 of the extracted `eng-spa/eng-spa.tei`: `1623c7285b00b3deb96c8154808558ba57b5f9203fed7058a6efb2153e73c580`
- **Changes made by Lumiglot** (an adaptation, so the result stays CC BY-SA 4.0):
  - Kept only headwords that are lemmas of our frequency list (`lemmatizeEn`) or expressions of `packages/nlp/src/en/mwe-list.ts`, matched in lowercase; a capitalised headword is used only when no lowercase one exists.
  - Dropped proper names (`pn`), prefixes, suffixes, symbols and pronunciations.
  - Per part of speech: at most 4 Spanish glosses (duplicates removed, source order) and at most 1 English definition (the first, cut at 120 characters); at most 4 parts of speech per headword.
  - Reformatted as JSON: `{ "format": 1, "entries": { lemma: [[pos, [glosses], [definition]]] } }`.
  - Replaced the entry of every expression with a meaning written by hand for Lumiglot (`expressions.txt`, general knowledge, not copied from any list).
- **Script:** `scripts/build-en-es-dictionary.mjs` (downloads, verifies the hashes, filters, deletes the download). Run `node scripts/build-en-es-dictionary.mjs` to reproduce the file byte for byte, or with `--expressions` to put only a changed `expressions.txt` into it, without the download.
- **Licence of this directory:** CC BY-SA 4.0 (see `LICENSE`). The rest of Lumiglot stays MIT; this data is aggregated, not relicensed.

## Attribution text (shown wherever an entry is displayed, see ADR-0005)

> Dictionary: FreeDict English–Spanish, from Wiktionary via WikDict/DBnary, CC BY-SA 4.0 (changes: filtered, reformatted, expressions added)

Links: https://creativecommons.org/licenses/by-sa/4.0/ · https://freedict.org/ · https://en.wiktionary.org/

## Coverage (2027-01-01)

12,903 headwords, among them the 1,403 expressions, all with a meaning. Lemmas with a Spanish gloss: top 5k 85 %, top 10k 77 %, top 25k 63 %. Lower than the ADR-0005 estimate because names (`pn`) are dropped here.
