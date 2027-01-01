# data/it-es — Italian → Spanish dictionary

- `dictionary.json`: meanings for the lemmas of `data/it` and for those of `expressions.txt` (same format as `data/en-es`).
- `expressions.txt` (2,664 expressions), `words.txt` (3,700 meanings): written by hand for Lumiglot and merged into it. `words.txt` adds common words the source lacks and corrects first meanings that mislead ("miglio" → milla, not «mijo»).

## Source and licence

- **Derived from** [FreeDict](https://freedict.org/) ita-spa, edition **2024.10.10**, built from [Wiktionary](https://www.wiktionary.org/) via [WikDict](https://www.wikdict.com/) (Karl Bartel) and DBnary.
- **Taken from** the Ubuntu package [`dict-freedict-ita-spa` 2024.11.01-2build1](http://archive.ubuntu.com/ubuntu/pool/universe/f/freedict-wikdict/), SHA-256 `5482010b6570bfb6232cf2a3c1a55d0b9a2bf1cbfb06b758fcbec516f4c23be6`.
- **Licence of the source:** [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/), stated in the dictionary itself and in the package's copyright file. Its section 4(b) lets an adaptation be shared under a later version, so the result here is **CC BY-SA 4.0** (see `LICENSE`).
- **Changes:** only the headwords we need; no names, prefixes or pronunciations; at most 4 parts of speech per word, 4 meanings and one Italian definition (cut at 120 characters) each; meanings of numbered senses interleaved; hand-written entries added or put first; false friends say what they are not.
- **Script:** `node scripts/build-it-data.mjs`.

The rest of Lumiglot stays MIT; this data is aggregated, not relicensed.

## Coverage (2027-01-01)

Lemmas with a meaning: top 2k 99 %, top 5k 99 %, top 10k 98 %, top 25k 80 %. Every expression has one (a test checks it).
