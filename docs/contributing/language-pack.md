# Add a target language

A *language pack* teaches Lumiglot the words of a language you want to learn from films: how to split a line into words, find the dictionary form (lemma), and rank words by frequency so the app can guess what is hard for a given level. English is the model: `packages/nlp/src/en/`.

English, French, Italian and Spanish (`packages/nlp/src/fr/`, `it/` and `es/`, with a table of forms instead of rules; why they are as they are: `italian.md`, `spanish.md`) can be chosen in the app, the extension and the Jellyfin plugin. Step 5 makes yours selectable too; if you prefer, leave it to a maintainer and say so in your PR.

## What you need
- You read the language well (a lemmatizer for it is the hard part).
- An **openly licensed** frequency list for film/TV language and, if you can, expressions. The [rules](rules.md) say which licences are allowed. A good start is the same family as English: [FrequencyWords](https://github.com/hermitdave/FrequencyWords) (CC BY-SA 4.0), see how `data/en/SOURCE.md` credits it.
- The set-up in [the guides index](README.md).

## Steps
1. **Data.** Create `data/<iso>/` (ISO 639-1, two letters: `fr`). Put the list in `frequency-<N>.txt`: one word per line, most frequent first, line number = rank, plain text (not gzipped). Add `SOURCE.md` (original URL, licence, what you changed) and `LICENSE` with the licence text. `parseFrequencyList` keeps at most 100,000 words of up to 64 characters and skips repeats. The level cut-offs (`CEFR_RANK_CUTOFF` in `packages/nlp/src/frequency.ts`) assume an English-sized list of word forms; say in the PR if your list needs other values. Add the script that built it, like `scripts/build-en-frequency.mjs`, so others can repeat it. Never paste a data file into an AI chat or an issue; inspect it with `head` and `wc -l`.
2. **Pack code.** Create `packages/nlp/src/<iso>/pack.ts` with a function `<name>Pack(list: FrequencyList): LanguagePack` (the type is in `packages/nlp/src/pack.ts`). It needs:
   - `iso`, and `categories` (the priority categories your pack can find; `[]` is fine to start),
   - `tokenize(text)`: use `segmentLine(text, "<iso>")` from `../segment` like `en/tokenize.ts`; keep only words with a letter, set `normal` (lower case, normalised apostrophes; see `normalizeEn` in `en/normalize.ts`), `index` (offset in the line), and `afterPunctuation`,
   - `lemma(token)`: dictionary form from `token.normal`. A rules-based start plus a small hand-written table of irregular forms is enough,
   - `frequencyRank(lemma)`: best rank among the lemma's forms, `undefined` if unlisted. Copy `rankByLemma` from `en/pack.ts`,
   - `findMwes(tokens)` and `findPriorities(tokens, nativeLang)`: return `[]` until you add expressions. An honest empty list beats a wrong one. Give each expression its `parts` (its own words, not an object in the middle) and, if it cannot be understood word by word, a `level`: only those are proposed to the learner. Their meanings can be written by hand in `data/<pair>/expressions.txt`, as in `data/en-es`.
   Keep each file under 300 lines and each function under 50: split `tokenize.ts`, `lemma.ts`, `irregular.ts` as English does.
3. **Export** it from `packages/nlp/src/index.ts` (the only public file of the package).
4. **Tests** in `packages/nlp/src/<iso>/`:
   - at least 20 sentences from **public-domain** text (or your own) with the expected tokens and lemmas,
   - one test that loads your real data file (`parseFrequencyList(readFileSync(new URL("../../../../data/<iso>/frequency-<N>.txt", import.meta.url), "utf8"))`, as `en/pack.test.ts` does) and runs `checkPack(pack, sentences)` from `../pack-contract`; it must return `[]` (it catches bad token offsets, empty lemmas, ranks that are not whole numbers, and spans outside the line).
5. **Make it selectable.** Add it to `STUDY_LANGS` and `BUILDERS` in `packages/nlp/src/languages.ts`; the type checker then points at every loader that misses its files: `apps/pwa/src/player/language-pack.ts`, `apps/pwa/src/dictionary/loadDictionary.ts` and `apps/extension/src/background/data.ts` (its files are copied by `apps/extension/wxt.config.ts`). Also: `apps/pwa/src/first-use/languages.ts`, `PSEUDO_WORDS_*` in `packages/nlp/src/placement.ts`, and the resources in `apps/jellyfin/server/Lumiglot.Jellyfin.csproj`. Without a dictionary there are no meanings to show: `data/<iso>-es/`, or another language if Spanish speakers are not who learns it (Spanish has `data/es-en/`; `glossLangOf` in `subtitle-modes.ts` says which).
6. **Docs.** Add your language to the table in `README.md` (say what does not work yet), and a line to `packages/nlp/README.md`.

## Test it
```bash
pnpm vitest run packages/nlp/src/<iso>
pnpm verify
```
If lint fails (import order, line width), run `pnpm format` and verify again.

## Check it by hand
Write a short script or test that prints, for a sentence you know, each token with its lemma and rank. Read it as a speaker: do "went" and "go" meet? Are names and contractions handled? Put what you see (and what is still wrong) in the PR.

## Common mistakes
- A word list with a licence that does not allow redistribution (dictionaries, "free for study" lists). Check [the rules](rules.md) first.
- Data committed without `SOURCE.md` and `LICENSE`.
- Token `index` measured on the lower-cased text instead of the original line (offsets drift on accents and special letters). `checkPack` finds this.
- A lemmatizer that guesses everything. Prefer "unknown word stays as it is".
- Reading the whole data file into an assistant's context: use `head`, `wc`, `grep`.

## PR checklist
- [ ] Data licence allowed, `data/<iso>/SOURCE.md` and `LICENSE` present, build script included
- [ ] 20+ test sentences, `checkPack` test passes on the real data
- [ ] Exported from `packages/nlp/src/index.ts`, README table updated
- [ ] No change to the English pack's behaviour
- [ ] `pnpm verify` green
