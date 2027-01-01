# data/es — Spanish words

- `frequency-25k.txt`: the 25,000 most frequent Spanish words in film and TV subtitles, one per line, most frequent first (line number = rank).
- `lemmas.txt`: 95,000 forms and their dictionary form; each line is a lemma and its forms ("ir voy vas va fue …"). A line that starts with `+` gives the second usual reading of a form ("vino" the drink, "vino" from "venir"); the one with `=` lists the lemmas that read the same in English; those with `*`, the expressions of each level, from `data/es-en/expressions.txt` (our own work).

## Sources and licences

- **Word order:** [hermitdave/FrequencyWords](https://github.com/hermitdave/FrequencyWords), `content/2018/es/es_50k.txt`, by Hermit Dave, **CC BY-SA 4.0**; word counts from the [OpenSubtitles 2018 corpus](https://opus.nlpl.eu/OpenSubtitles2018.php) (OPUS, P. Lison and J. Tiedemann, 2016). No subtitle text.
- **Forms:** the English edition of [Wiktionary](https://en.wiktionary.org/), by its contributors, **CC BY-SA 4.0**, read by [wiktextract](https://github.com/tatuylonen/wiktextract) (Tatu Ylonen; [kaikki.org](https://kaikki.org/)) and prepared by Sean Reed as [wiktionary-lemmas](https://huggingface.co/datasets/sean-reed/wiktionary-lemmas) (`es.tsv`, revision `2ea98df97123d6fac842fd0711f9b719625419b6`, CC BY-SA 4.0), which orders the readings with [wordfreq](https://github.com/rspeer/wordfreq) (Robyn Speer, CC BY-SA 4.0 data).
- **Pinned by** the SHA-256 of each download, in `scripts/build-es-data.mjs`.

## Changes made by Lumiglot

- Word list: lowercased, words written without their accent joined to the right one, only what our tokenizer reads as one word, no names or foreign words (only what Wiktionary knows as Spanish), top 25,000, counts dropped.
- Forms: the reading most heard in films first, worked out from the counts of all the forms of each lemma; function words and some others set by hand (`scripts/lib/spanish-fixed.mjs`); verbs with their pronouns ("dímelo") added by rule.
- Words that read the same in English: worked out by spelling rules from `data/es-en` (`scripts/lib/cognates-en.mjs`); false friends are never in that list.

Rebuild with `node scripts/build-es-data.mjs`.

**Licence of this directory:** [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) (see `LICENSE`). The rest of Lumiglot stays MIT; this data is aggregated, not relicensed.

The level cut-offs (`CEFR_RANK_CUTOFF`) are the English ones: a heuristic, as there.
