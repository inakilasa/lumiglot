# ADR-0005: Offline dictionary data (FreeDict eng-spa, WikDict/Wiktionary)
- Status: accepted (licence CC BY-SA 4.0 = same class already accepted for data/en; no blocker)
- Date: 2026-12-21

## Context
M7 replaces the LLM layer for v1: tapping a word shows its meaning from bundled, openly licensed data, offline. We need en→es glosses (English definitions as fallback), room for other native languages, a reproducible pinned source, and a licence that can sit in `data/<lang>/` under its own notice next to MIT code (as `data/en` does).

Measured 2026-12-21 against our 18,145 distinct lemmas of the top-25k list (`lemmatizeEn`) and the 407 MWE entries of `mwe-list.ts` (slots such as `one's` and `+` forms not expanded, so MWE numbers are a lower bound). Dumps downloaded to /tmp, streamed/filtered, not committed.

| Source | Licence (data) | Pinned release | Lemmas with es gloss: top 5k / 10k / 25k | MWE with es | Size |
|---|---|---|---|---|---|
| **FreeDict eng-spa 2026.12.07** (WikDict, from Wiktionary via DBnary) | CC BY-SA 4.0, stated in the TEI header (`<availability>`) | yes, versioned, SHA-512 published | 90 % / 83 % / 69 % | 69 % | src 2.8 MB xz (34 MB TEI), 68,800 entries |
| Kaikki English extract (wiktextract, Wiktionary 2026-10) | CC BY-SA 4.0 + GFDL upstream (Wiktionary); extractor MIT; no licence statement found on Kaikki's pages | no, rolling weekly file | 90 % / 82 % / 68 % (headword exists: 99.6 % / 99.5 % / 97 %) | 69 % (headword 85 %) | 3.4 GB stream (24.8 GB raw) |
| OMW / Princeton WordNet + MCR | Princeton licence (unconfirmed) / CC BY 3.0 | partial | lemma pairs only, no Spanish senses | – | – |
| Apertium en-es | GPL (not verified) | – | – | – | – |
| dict.cc | proprietary | – | – | – | – |

Both Wiktionary-derived options reach the same Spanish coverage because both rely on Wiktionary translations. The misses at the top are tokenizer junk (`don`, `didn`, `gonna`), names and the lemmatizer bug "changed"→"chang"; at 25k mostly rare words and names. Kaikki's only advantages are better sense ordering (`run` → "correr" first) and English glosses for words without Spanish. Its downsides: a 3.4 GB rolling download that cannot be pinned, and heavy processing. FreeDict has English definitions for the entries it has (e.g. `fine`: "to issue a fine as punishment"), but only for headwords with a translation.

Licence reading (primary sources: en.wiktionary Copyrights, CC FAQ, FreeDict TEI header): Wiktionary text is CC BY-SA 4.0 + GFDL dual; FreeDict declares the derived dictionary **CC BY-SA 4.0 only**, so GFDL does not apply to what we ship. A filtered, reformatted file is an adaptation → stays CC BY-SA 4.0 with attribution and a change note. The MIT code is a separate work; per the CC FAQ, a collection keeps each part under its own licence. Rule: the data stays a standalone asset loaded at runtime, never compiled into JS source. Could not confirm: the exact attribution string the Wikimedia Terms of Use require (a link to the page(s) plus licence name and link is the commonly read minimum); a maintainer or lawyer may want to re-read it before v1.0 (listed in PROGRESS.md human to-do; not a blocker because the licence class is already accepted and attribution is shown in-app).

## Decision
- **Source:** FreeDict eng-spa, release 2026.12.07 (WikDict/Wiktionary, CC BY-SA 4.0), pinned by URL + SHA-512 `f8667d03b6d2ab414dbd2e31927c3c99d44972b2183859eb8b469c5004c5122ae238263b475718f11baa614359182d3419e3067c5823a99093f1f0208a7e3897` of the `.src.tar.xz` (T2 also records SHA-256 of the extracted TEI).
- **Other native languages:** same pipeline with other `eng-xxx` FreeDict releases (same WikDict origin and licence line); each language's TEI header must be checked for the licence when added.
- **English fallback:** FreeDict `<def>` text (English definition) is shown under the Spanish glosses and alone when a sense has no translation. Words without any entry (≈ 10 % of the top 5k lemmas, 30 % at 25k, mostly names/junk) show "no entry". Adding a Kaikki-derived English-gloss layer is deferred (rolling source, 3.4 GB); revisit if "no entry" proves annoying.
- **Format/size budget for M7-T2:** filter to our lemma set (top-25k lemmas) + MWE lemmas; JSON keyed by lemma, per entry `[pos, [≤4 deduped es glosses], [≤1 English def]]`. Measured prototype: 12.7k headwords, 1.3 MB raw, **≈ 460 KB gzip** (budget: ≤ 1.5 MB gzip). One lazy-loaded chunk per native language, precached by the service worker. Drop pronunciations, rare POS (`pn` names) and duplicate glosses. Prefer first-listed glosses; order is Wiktionary's and noisy (some regional or obscure senses), so cap and dedupe.
- **Layout:** `data/en-es/dictionary.json` (+ `LICENSE` CC BY-SA 4.0 text, `SOURCE.md` with release, hash, filter, changes) built by a script in `scripts/`, like `build-en-frequency.mjs`. The repo README licence section lists it with the data/en entry.
- **In-app attribution (word panel and Settings → About):** "Dictionary: FreeDict English–Spanish, from Wiktionary via WikDict/DBnary, CC BY-SA 4.0 (changes: filtered, reformatted, expressions added)", with links to the licence, freedict.org and en.wiktionary.org. Visible wherever an entry is shown.

## Consequences
- Good: tiny, pinned, reproducible, offline, clear licence (the same class as data/en), multi-language path.
- Good: no dependency, no network, no keys.
- Bad: ≈ 70 % lemma coverage at 25k (90 % at 5k, where learners look things up); glosses are crowd-sourced and noisy, with no word-sense disambiguation; no English-only fallback for untranslated words.
- Bad: ShareAlike applies to the shipped data file for good; it cannot later be relicensed to MIT.

## Alternatives considered
- Kaikki/wiktextract: richer but unpinnable and 3.4 GB; same coverage and licence class (+ GFDL upstream).
- OMW/WordNet, Apertium (GPL, legal doubt), dict.cc (proprietary): rejected.
- LLM lookups: deferred by the maintainer for v1.
