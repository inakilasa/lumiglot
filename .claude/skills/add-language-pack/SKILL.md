---
name: add-language-pack
description: Adds support for a new target language (tokenizer config, frequency list, multi-word expressions, grammar priorities). Use for "support <language>" tasks or issues.
---
# Add a language pack

1. Researcher subagent: find an openly licensed frequency list and MWE/phrasal list for the language. License must allow redistribution (CC-BY, CC-BY-SA with attribution file, MIT, public domain). No Oxford/Cambridge lists.
2. Create `packages/nlp/languages/<iso>/` with `pack.ts` implementing `LanguagePack` (tokenizer, lemmatizer adapter, level bands, priority categories).
3. Put data in `data/<iso>/` (gzipped, with `SOURCE.md` containing license and URL). Never read the data files into context; use scripts to inspect them.
4. Add at least 20 test sentences from public-domain text with expected tokens/lemmas/MWEs.
5. Update the languages table in README.
