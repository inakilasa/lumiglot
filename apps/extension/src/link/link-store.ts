// Where the extension keeps its link (M8-T5a): the room secret, this device's random id and its
// label. In the extension's own IndexedDB, which only the extension's pages and its background can
// open. Not in `storage.local`: page scripts can read that area and receive its changes.
import { z } from "../shared/zod";

const DB = "lumiglot-link";
const STORE = "link";
const KEY = "current";

const linkSchema = z.strictObject({
  v: z.literal(1),
  secret: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  deviceId: z.string().min(8).max(64),
  label: z.string().min(1).max(40),
  pairedAt: z.number().finite(),
});
export type ExtensionLink = z.infer<typeof linkSchema>;

export interface LinkStorage {
  read(): Promise<ExtensionLink | null>;
  write(link: ExtensionLink): Promise<void>;
  clear(): Promise<void>;
}

function done<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("storage failed"));
  });
}

function open(factory: IDBFactory): Promise<IDBDatabase> {
  const request = factory.open(DB, 1);
  request.onupgradeneeded = () => request.result.createObjectStore(STORE);
  return done(request);
}

async function run<T>(
  factory: IDBFactory,
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await open(factory);
  try {
    return await done(work(db.transaction(STORE, mode).objectStore(STORE)));
  } finally {
    db.close();
  }
}

export function idbLinkStorage(factory: IDBFactory = indexedDB): LinkStorage {
  return {
    async read() {
      const raw = await run(factory, "readonly", (store) => store.get(KEY));
      const parsed = linkSchema.safeParse(raw);
      return parsed.success ? parsed.data : null;
    },
    async write(link) {
      await run(factory, "readwrite", (store) => store.put(linkSchema.parse(link), KEY));
    },
    async clear() {
      await run(factory, "readwrite", (store) => store.delete(KEY));
    },
  };
}
