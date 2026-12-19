import { AsrBundle, ORT_FACTORY } from "./asr-bundle";
import type { AsrService } from "./asr-types";
import { cacheStoragePort } from "./cache-storage";
import { createWhisperTranscriber, importRuntime, lazyTranscriber } from "./whisper";

/** Runtime-cached script chunks (service worker), cleared with the model. */
export const ASR_CODE_CACHE = "lumiglot-asr-code";

const hex = (buffer: ArrayBuffer) =>
  [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, "0")).join("");

export function createAsrService(siteBase: string): AsrService {
  const bundle = new AsrBundle(
    {
      fetch: (url, init) =>
        fetch(url, { ...init, credentials: "omit", referrerPolicy: "no-referrer" }),
      cache: cacheStoragePort(),
      sha256: async (bytes) =>
        hex(await crypto.subtle.digest("SHA-256", bytes as Uint8Array<ArrayBuffer>)),
    },
    siteBase,
  );
  return {
    totalBytes: bundle.totalBytes,
    status: () => bundle.status(),
    async download(onProgress, signal) {
      await bundle.download(onProgress, signal);
      // Fetch the scripts once now, so the service worker keeps them for offline use.
      await Promise.all([
        importRuntime(),
        fetch(`${siteBase}asr/ort/${ORT_FACTORY}`, { credentials: "omit" }),
      ]).catch(() => undefined);
    },
    async remove() {
      await bundle.remove();
      await caches.delete(ASR_CODE_CACHE);
    },
    createTranscriber: (onLoadError) =>
      lazyTranscriber(() => createWhisperTranscriber(bundle, siteBase), onLoadError),
  };
}

let service: AsrService | undefined;

/** The app's speech-recognition service (the fake one only when built for e2e tests). */
export async function getAsrService(): Promise<AsrService> {
  if (service) return service;
  const siteBase = new URL(import.meta.env.BASE_URL, location.href).href;
  if (import.meta.env.VITE_FAKE_ASR === "1") {
    service = (await import("./fake-asr")).createFakeAsrService();
  } else {
    service = createAsrService(siteBase);
  }
  return service;
}
