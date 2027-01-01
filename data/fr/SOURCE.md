# data/fr — French words

- `frequency-25k.txt`: the 25,000 most frequent French words in film and TV subtitles, one per line, most frequent first (line number = rank).
- `lemmas.txt`: 56,000 forms and their dictionary form; each line is a lemma and its forms ("aller allais allait …").

## Sources and licences

- **Word order:** [hermitdave/FrequencyWords](https://github.com/hermitdave/FrequencyWords), `content/2018/fr/fr_50k.txt`, by Hermit Dave, **CC BY-SA 4.0**; word counts from the [OpenSubtitles 2018 corpus](https://opus.nlpl.eu/OpenSubtitles2018.php) (OPUS, P. Lison and J. Tiedemann, 2016). No subtitle text.
- **Forms:** [Lexique 3.83](http://www.lexique.org/) by Boris New, Christophe Pallier and others, **CC BY-SA 4.0** ([licence statement](https://github.com/chrplr/openlexicon/blob/master/datasets-info/Lexique383/README-Lexique.md)). To cite: New, B., Pallier, C., Brysbaert, M., Ferrand, L. (2004). *Lexique 2: A New French Lexical Database*. Behavior Research Methods, Instruments, & Computers, 36 (3), 516–524. The table is taken from the copy inside the PyPI package [pylexique 1.5.1](https://pypi.org/project/pylexique/), which can be pinned.
- **Pinned by** the SHA-256 of each download, in `scripts/build-fr-data.mjs`.

## Changes made by Lumiglot

- Word list: lowercased, one spelling per word ("coeur" → "cœur"), only what our tokenizer reads as one word, no fragments ("aujourd"), no names or foreign words (only what Lexique or the French dictionary knows), top 25,000, counts dropped.
- Forms: one lemma per form, the reading most heard in films; function words and some adjectives set by hand (`FIXED` in `scripts/lib/lexique.mjs`); forms with no listed word and no meaning in the dictionary left out; everything else in Lexique (sounds, syllables, counts) left out.

Rebuild with `node scripts/build-fr-data.mjs`.

**Licence of this directory:** [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) (see `LICENSE`). The rest of Lumiglot stays MIT; this data is aggregated, not relicensed.

The level cut-offs (`CEFR_RANK_CUTOFF`) are the English ones: a heuristic, as there.
