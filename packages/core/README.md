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
