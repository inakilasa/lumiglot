# @lumiglot/core

Domain types, storage API (Dexie), settings, clock, events. No DOM globals, no network.

## Storage
```ts
import { openDb, exportBackup, importBackup } from "@lumiglot/core";

const db = openDb({ indexedDB, IDBKeyRange }); // browser globals in apps, fake-indexeddb in tests
const backup = await exportBackup(db, Date.now); // one JSON object with every table
await importBackup(db, JSON.parse(fileText));   // zod-validated; nothing changes if invalid
```
- Tables: `profiles`, `lexemes`, `saved`, `cards`, `tracks`, `analyses` (see `src/storage/schema.ts`).
- Migrations: append to `SCHEMA_VERSIONS` in `src/storage/db.ts`; never edit a released version. Backups carry `format` + `version`.
- Every record shape has a zod schema with size limits; backups are untrusted input.

## Track picker (M2-T7)
```ts
const ranked = rankCandidates(candidates, { hearingImpaired: false, fps: 25 }); // before download
const fits = new Map([[ranked[0].candidate.id, runtimeFit(lastCueEndMs, details.runtimeMin)]]);
const best = rerankWithRuntime(ranked, fits)[0]; // after downloading the top few
```
Scores are 0–1 (downloads 40 %, rating 20 %, SDH preference 20 %, fps 20 %). Missing data scores a neutral 0.5. `runtimeFit` needs the downloaded cues, because candidates carry no runtime.
