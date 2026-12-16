# @lumiglot/srs

FSRS scheduling (ts-fsrs) over the stored `Card` type from `@lumiglot/core`.

- `newCard(id, now)`: a never-reviewed card, due now.
- `reviewCard(card, grade, now)`: the card after a grade (1 again, 2 hard, 3 good, 4 easy); pure.
- `isDue(card, now)`.

- `savedItemsToAnkiCsv(items)`: tab-separated Anki import text (Cloze notes), HTML-, cloze- and formula-escaped.

`.apkg` export is split into M4-T7b. See [docs/ARCHITECTURE.md](../../docs/ARCHITECTURE.md).
