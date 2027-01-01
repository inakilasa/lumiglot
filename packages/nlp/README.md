# @lumiglot/nlp

Tokenize, lemmatize, multi-word expressions, level estimation, LanguagePack.
See [docs/ARCHITECTURE.md](../../docs/ARCHITECTURE.md) and [docs/ROADMAP.md](../../docs/ROADMAP.md).

## Public API (`src/index.ts`)
- `segmentLine`, `selectionText`: split a line into tappable words (Intl.Segmenter).
- `parseFrequencyList`, `wordRank`, `isAboveLevel`, `CEFR_RANK_CUTOFF`: interim level hint by word form (M3-T4).
- `isAboveLevelByLemma(word, pack, level)`: level hint by lemma rank (M4-T1c), used by the PWA player; `isAboveLevel` is the form-based predecessor.
- `tokenizeEn(text)` → `Token[]` (`text`, `normal`, `index`, `afterPunctuation`): English words
  with a letter; `afterPunctuation` marks a word that punctuation separates from the previous one.
- `lemmatizeEn(word, isKnown)`: rule-based English lemma ("went" → "go", "studies" → "study").
  `isKnown` is the dictionary that rule guesses are checked against (e.g. `list.has` on the
  bundled frequency list). Irregular forms are hand-written in `src/en/irregular.ts`; no POS
  tagging, slang kept as is.
- `LanguagePack`, `Mwe`, `MweCategory` (phrasal-verb, idiom, collocation), `PriorityCategory`,
  `PRIORITY_CATEGORIES`: what the app needs from a
  language (see ARCHITECTURE).
- `englishPack(list)`: English pack over a frequency list (also its dictionary). `lemma(token)`
  uses `token.normal`; `frequencyRank(lemma)` is the best rank among the lemma's forms
  ("went" can rank "go"), built once on first call; `findMwes(tokens)` finds phrasal verbs (also separable: "turn it
  off"), idioms and collocations by lemma, longest first on overlap (M4-T2). The expressions are
  hand-written by level in `src/en/*-list.ts` (own work, MIT; syntax in `mwe-list.ts`), their Spanish
  meanings in `data/en-es/expressions.txt`. `isExpressionToLearn` decides by that level, not by the
  words, which expressions a learner is offered; the 100-sentence recall fixture is
  `src/en/mwe.fixture.ts`.
- `frenchPack(list, lemmas)` (`src/fr/`): the same for French. Lemmas come from a table of forms
  (`parseLemmaTable(data/fr/lemmas.txt)`), elisions are words of their own ("l'" + "homme"), and
  `src/fr/mwe-list.ts` holds its expressions by level, with meanings in `data/fr-es/expressions.txt`.
- `italianPack(list, table)` (`src/it/`): the same for Italian, with a second reading for forms like
  "porta" (`parseLemmaTableIt(data/it/lemmas.txt)`). Its expressions, listed in
  `data/it-es/expressions.txt`, are found with the verb in any
  form and its pronouns before or joined to it ("non ce la faccio", "farcela"). `ownLevel` keeps
  words that read the same in Spanish unmarked and teaches false friends until B1.
- `spanishPack(list, table)` (`src/es/`): the same for Spanish, for who reads English (`parseFormTable(data/es/lemmas.txt)`):
  meanings and false friends are English, expressions are in `data/es-en/expressions.txt`.
- `glossLangOf(studyLang)`, `readsGlosses(learnerLang, studyLang)`: the language the meanings are in.
- `buildPack(lang, { frequency, lemmas })`, `STUDY_LANGS`, `studyLangOf(tag)` (`src/languages.ts`):
  the languages the apps offer words of, and the one place that builds their packs.
- Known-word model (M4-T4, `src/known-words.ts`): `applyEvidence(lexeme, evidence, { lang, lemma, now })`
  folds one `WordEvidence` (`placement`, hand `mark`, FSRS `review` grade 1-4, `exposure`) into a
  stored `Lexeme` (status + `evidence` score 0..`MAX_EVIDENCE`, `explicit` = marked by hand).
  Precedence: mark > ignored stays > review > hand mark blocks placement/exposure > placement
  (only on "new" rows) > exposure (weak, capped at `EXPOSURE_CAP`, never "known" alone);
  `KNOWN_THRESHOLD` points make a word known. `isLikelyUnknown(lemma, profile)` answers from the
  stored status, else from the frequency rank vs the CEFR level; build `profile.lexemes` with
  `lexemeMap(lang, rows)` (newest row wins). `lemmaKey`/`lexemeId` give the NFC, lower-case key.

- `compareSpokenLine(line, heard, lang)` (M9-T1, ADR-0019): which words of a line a speech-model
  transcript contains, as `parts` (the line's own text, words marked `heard`/`missed`/`unchecked`)
  plus `heard`/`total`. Case, accents, punctuation, apostrophes, English contractions and numbers
  0–10 do not count; numbers it cannot judge are `unchecked`. Bounded by `MAX_COMPARED_CHARS`.

## Dictionary (offline, ADR-0005)
`parseDictionary(json)` validates (zod, size caps) the file built by `scripts/build-en-es-dictionary.mjs` into a `Dictionary` (lemma → `[pos, glosses, defs]` senses); `lookupDictionary(dictionary, term)` finds a lemma or expression. File format: `{ "format": 1, "entries": { lemma: [[pos, [es glosses], [en definition]]] } }`. `MAX_DICTIONARY_CHARS` caps the file size. The TEI reader and builder live in `src/dictionary/tei.ts` (build time only).
