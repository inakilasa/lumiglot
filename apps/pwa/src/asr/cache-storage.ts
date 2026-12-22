import type { ModelCachePort } from "@lumiglot/sync";

/** Cache Storage name of the verified ASR files; deleting it is "delete the model". */
export const ASR_CACHE_NAME = "lumiglot-asr-v1";

/** Cache Storage as the verifying store's backend (bytes only; the store re-hashes on read). */
export function cacheStoragePort(storage: CacheStorage = caches): ModelCachePort {
  const open = () => storage.open(ASR_CACHE_NAME);
  return {
    async get(key) {
      const response = await (await open()).match(key);
      return response ? new Uint8Array(await response.arrayBuffer()) : undefined;
    },
    async has(key) {
      return (await (await open()).match(key)) !== undefined; // body left unread
    },
    async put(key, bytes) {
      await (await open()).put(key, new Response(bytes as Uint8Array<ArrayBuffer>));
    },
    async delete(key) {
      return (await open()).delete(key);
    },
  };
}
