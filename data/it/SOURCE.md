# data/it — Italian words

- `frequency-25k.txt`: the 25,000 most frequent Italian words in film and TV subtitles, one per line, most frequent first (line number = rank).
- `lemmas.txt`: 90,000 forms and their dictionary form; each line is a lemma and its forms ("andare andai andiamo andò …"). A line that starts with `+` gives the second usual reading of a form ("la porta", "mi porta"); the one with `=` lists the lemmas that read the same in Spanish; those with `*`, the expressions of each level, from `data/it-es/expressions.txt` (our own work).

## Sources and licences

- **Word order:** [hermitdave/FrequencyWords](https://github.com/hermitdave/FrequencyWords), `content/2018/it/it_50k.txt`, by Hermit Dave, **CC BY-SA 4.0**; word counts from the [OpenSubtitles 2018 corpus](https://opus.nlpl.eu/OpenSubtitles2018.php) (OPUS, P. Lison and J. Tiedemann, 2016). No subtitle text.
- **Forms:** [Morph-it! 0.4.8](https://docs.sslmit.unibo.it/doku.php?id=resources:morph-it) by Marco Baroni and Eros Zanchetta, offered under **CC BY-SA 2.0** or the LGPL; we take the first, whose section 4(b) lets an adaptation be shared under a later version. To cite: Zanchetta, E., Baroni, M. (2005). *Morph-it! A free corpus-based morphological resource for the Italian language*. Corpus Linguistics 2005. The table is taken from the copies inside the npm packages [morph-it-helper 5.4.0](https://www.npmjs.com/package/morph-it-helper) (nouns and adjectives) and [italian-verbs-dict 3.4.0](https://www.npmjs.com/package/italian-verbs-dict) (verbs), by Ludan Stoecklé, which can be pinned.
- **Pinned by** the SHA-256 of each download, in `scripts/build-it-data.mjs`.

## Changes made by Lumiglot

- Word list: lowercased, one spelling per word ("perche'" → "perché"), only what our tokenizer reads as one word, no names or foreign words (only what Morph-it! or the Italian dictionary knows), top 25,000, counts dropped.
- Forms: the reading most heard in films first, worked out from the counts of all the forms of each lemma; function words, missing forms and some others set by hand (`scripts/lib/italian-fixed.mjs`); verbs with their pronouns ("dimmelo") and diminutives added by rule; forms with no listed word and no meaning in the dictionary left out.
- Words that read the same in Spanish: worked out by spelling rules from `data/it-es` (`scripts/lib/cognates.mjs`); false friends are never in that list.

Rebuild with `node scripts/build-it-data.mjs`.

**Licence of this directory:** [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) (see `LICENSE`). The rest of Lumiglot stays MIT; this data is aggregated, not relicensed.

The level cut-offs (`CEFR_RANK_CUTOFF`) are the English ones: a heuristic, as there.
