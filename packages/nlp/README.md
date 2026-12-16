# @lumiglot/nlp

Tokenize, lemmatize, multi-word expressions, level estimation, LanguagePack.
See [docs/ARCHITECTURE.md](../../docs/ARCHITECTURE.md) and [docs/ROADMAP.md](../../docs/ROADMAP.md).

## Public API (`src/index.ts`)
- `segmentLine`, `selectionText`: split a line into tappable words (Intl.Segmenter).
- `parseFrequencyList`, `wordRank`, `isAboveLevel`, `CEFR_RANK_CUTOFF`: interim level hint by word form (M3-T4).
- `tokenizeEn(text)` → `Token[]` (`text`, `normal`, `index`): English words with a letter.
- `lemmatizeEn(word, isKnown)`: rule-based English lemma ("went" → "go", "studies" → "study").
  `isKnown` is the dictionary that rule guesses are checked against (e.g. `list.has` on the
  bundled frequency list). Irregular forms are hand-written in `src/en/irregular.ts`; no POS
  tagging, slang kept as is. The `LanguagePack` (M4-T1b) wraps these.
