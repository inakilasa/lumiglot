# @lumiglot/srs

FSRS scheduling (ts-fsrs) over the stored `Card` type from `@lumiglot/core`.

- `newCard(id, now)`: a never-reviewed card, due now.
- `reviewCard(card, grade, now)`: the card after a grade (1 again, 2 hard, 3 good, 4 easy); pure.
- `isDue(card, now)`.

Anki export arrives in M4-T7. See [docs/ARCHITECTURE.md](../../docs/ARCHITECTURE.md).
