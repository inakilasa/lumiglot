# data/en — English frequency list

`frequency-25k.txt`: the 25,000 most frequent English words in film and TV subtitles, one per line, most frequent first (line number = rank).

## Source and licence

- **Derived from** [hermitdave/FrequencyWords](https://github.com/hermitdave/FrequencyWords), `content/2018/en/en_50k.txt`, by Hermit Dave. Its README licenses the content as **CC BY-SA 4.0**.
- **That list was built from** the [OpenSubtitles 2018 corpus](https://opus.nlpl.eu/OpenSubtitles2018.php) (OPUS, P. Lison and J. Tiedemann, 2016), data from [OpenSubtitles.org](https://www.opensubtitles.org/). It contains word counts only, no subtitle text.
- **Changes made by Lumiglot:**
  - Lowercased, kept plain words (letters with at most one apostrophe), dropped numbers, fragments and duplicates.
  - Kept the top 25,000.
  - Dropped the counts, so only the order remains.
  - The script is `scripts/build-en-frequency.mjs`.
- **Licence of this directory:** [Creative Commons Attribution-ShareAlike 4.0 International](https://creativecommons.org/licenses/by-sa/4.0/) (see `LICENSE`). The rest of Lumiglot stays MIT; this data is aggregated, not relicensed.

## Use

This is an interim level hint (roadmap M3-T4): a learner at a CEFR level is assumed to know words up to a rank cutoff, and rarer words are highlighted. The cutoffs live in `packages/nlp/src/frequency.ts`. They are a heuristic based on vocabulary-size studies (Milton & Alexiou 2020) and were scaled up because this list counts word forms, not word families. M4 replaces them with lemmas and a per-user known-word model.
