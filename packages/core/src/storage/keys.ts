// User API keys live in their own IndexedDB database, outside the study data, so they can never
// end up in a backup export (backup.ts only sees the main database). Values never leave this
// module except through `load`, which providers read via ProviderCtx.getSecret.
import Dexie, { type EntityTable } from "dexie";
import { z } from "zod";
import type { StorageBackend } from "./db";

export const DEFAULT_KEYS_DB_NAME = "lumiglot-keys";
const MAX_SECRET_CHARS = 4096;
const NAME = /^[a-z][a-zA-Z0-9]{0,39}$/;

const storedSecret = z.object({
  id: z.string().max(81),
  providerId: z.string().regex(NAME),
  name: z.string().regex(NAME),
  value: z.string().min(1).max(MAX_SECRET_CHARS),
  updatedAt: z.number().int().nonnegative(),
});
type StoredSecret = z.infer<typeof storedSecret>;

export class KeyStoreError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "KeyStoreError";
  }
}

export interface KeyStore {
  /** Secrets of one provider, for ProviderCtx.readSecret. Invalid rows are skipped. */
  load(providerId: string): Promise<Record<string, string>>;
  /** Which secret names are set, without their values (for the settings UI). */
  status(providerId: string): Promise<string[]>;
  save(providerId: string, name: string, value: string, now?: number): Promise<void>;
  remove(providerId: string, name: string): Promise<void>;
  clearAll(): Promise<void>;
  close(): void;
}

function idOf(providerId: string, name: string): string {
  if (!NAME.test(providerId) || !NAME.test(name)) throw new KeyStoreError("Invalid key name");
  return `${providerId}:${name}`;
}

export function openKeyStore(backend: StorageBackend, dbName = DEFAULT_KEYS_DB_NAME): KeyStore {
  const db = new Dexie(dbName, backend) as Dexie & { secrets: EntityTable<StoredSecret, "id"> };
  db.version(1).stores({ secrets: "id, providerId" });

  async function rows(providerId: string): Promise<StoredSecret[]> {
    idOf(providerId, "x");
    const raw: unknown[] = await db.secrets.where("providerId").equals(providerId).toArray();
    return raw.flatMap((row) => {
      const parsed = storedSecret.safeParse(row);
      return parsed.success ? [parsed.data] : [];
    });
  }

  return {
    async load(providerId) {
      return Object.fromEntries((await rows(providerId)).map((row) => [row.name, row.value]));
    },
    async status(providerId) {
      return (await rows(providerId)).map((row) => row.name).sort();
    },
    async save(providerId, name, value, now = Date.now()) {
      const id = idOf(providerId, name);
      const trimmed = value.trim();
      if (trimmed === "" || trimmed.length > MAX_SECRET_CHARS || /\s/.test(trimmed)) {
        throw new KeyStoreError("Keys must be 1-4096 characters without spaces");
      }
      await db.secrets.put({ id, providerId, name, value: trimmed, updatedAt: now });
    },
    async remove(providerId, name) {
      await db.secrets.delete(idOf(providerId, name));
    },
    async clearAll() {
      await db.secrets.clear();
    },
    close: () => db.close(),
  };
}
