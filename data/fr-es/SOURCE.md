# data/fr-es — French → Spanish dictionary

- `dictionary.json`: meanings for the lemmas of `data/fr` and for the expressions of `packages/nlp/src/fr/mwe-list.ts` (same format as `data/en-es`).
- `expressions.txt`, `words.txt`: written by hand for Lumiglot and merged into it. `words.txt` adds common words the source lacks and corrects first meanings that mislead ("embrasser" → besar).

## Source and licence

- **Derived from** [FreeDict](https://freedict.org/) fra-spa, edition **2024.10.10**, built from [Wiktionary](https://www.wiktionary.org/) via [WikDict](https://www.wikdict.com/) (Karl Bartel) and DBnary.
- **Taken from** the Ubuntu package [`dict-freedict-fra-spa` 2024.11.01-2build1](http://archive.ubuntu.com/ubuntu/pool/universe/f/freedict-wikdict/), SHA-256 `a54c9a699e5bdf254768ade981a18fdf6e53eb7834a223d235dd1f02f9e09fe5`.
- **Licence of the source:** [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/), stated in the dictionary itself and in the package's copyright file. Its section 4(b) lets an adaptation be shared under a later version, so the result here is **CC BY-SA 4.0** (see `LICENSE`).
- **Changes:** only the headwords we need; no names, prefixes or pronunciations; at most 4 parts of speech per word, 4 meanings and one French definition (cut at 120 characters) each; meanings of numbered senses interleaved; hand-written entries added or put first.
- **Script:** `node scripts/build-fr-data.mjs`.

The rest of Lumiglot stays MIT; this data is aggregated, not relicensed.

## Coverage (2027-01-01)

Lemmas with a meaning: top 5k 83 %, top 10k 74 %, top 25k 55 %; the misses are mostly names and English words. Every expression has one (a test checks it).
