import { AsrBundle, type OrtBuild } from "./asr-bundle";
import { AsrRuntime } from "./asr-runtime";
import type { AsrService } from "./asr-types";
import { localChoiceStore } from "./backend-choice";
import { cacheStoragePort } from "./cache-storage";
import { loadProbeClip } from "./probe-clip";
import { sha256Hex } from "./sha256";

/** Runtime-cached script chunks (service worker), cleared with the model. */
export const ASR_CODE_CACHE = "lumiglot-asr-code";

interface GpuNavigator {
  gpu?: { requestAdapter(): Promise<unknown> };
}

/** A WebGPU adapter exists (the page may still find WebGPU slower: the runtime measures). */
export async function hasWebGpuAdapter(): Promise<boolean> {
  try {
    const gpu = (navigator as GpuNavigator).gpu;
    return gpu !== undefined && (await gpu.requestAdapter()) != null;
  } catch {
    return false;
  }
}

/** Same-origin module worker; Vite bundles it as its own file (no blob:, CSP `worker-src 'self'`). */
const spawnWorker = () =>
  new Worker(new URL("./whisper-worker.ts", import.meta.url), {
    type: "module",
    name: "lumiglot-asr",
  });

export function createAsrService(siteBase: string, preferred: OrtBuild): AsrService {
  const plainFetch = (url: string) =>
    fetch(url, { credentials: "omit", referrerPolicy: "no-referrer" });
  const bundle = new AsrBundle(
    {
      fetch: (url, init) =>
        fetch(url, { ...init, credentials: "omit", referrerPolicy: "no-referrer" }),
      cache: cacheStoragePort(),
      sha256: sha256Hex,
    },
    siteBase,
    preferred,
  );
  const runtime = new AsrRuntime({
    spawn: spawnWorker,
    installedBuild: () => bundle.installedBuild(),
    hasWebGpuAdapter,
    loadClip: () => loadProbeClip(siteBase, { fetch: plainFetch, sha256: sha256Hex }),
    choices: localChoiceStore(),
  });
  let wanted = 0;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden")
      runtime.release(); // phones: free memory at once
    else if (wanted > 0) runtime.warm();
  });
  return {
    totalBytes: bundle.totalBytes,
    status: () => bundle.status(),
    download: (onProgress, signal) => bundle.download(onProgress, signal),
    async remove() {
      runtime.reset();
      await bundle.remove();
      await caches.delete(ASR_CODE_CACHE);
    },
    warm() {
      wanted += 1;
      runtime.warm();
    },
    release() {
      wanted = Math.max(0, wanted - 1);
      if (wanted === 0) runtime.release();
    },
    async gpuUpgrade() {
      if (preferred !== "asyncify") return null; // no WebGPU adapter in this browser
      const [status, build] = await Promise.all([bundle.status(), bundle.installedBuild()]);
      return status.complete && build === "plain"
        ? { bytes: bundle.runtimeBytes("asyncify") }
        : null;
    },
    async downloadGpuUpgrade(onProgress, signal) {
      await bundle.switchRuntime("asyncify", onProgress, signal);
      runtime.runtimeChanged(); // measure WebGPU at an idle moment, never during a session
      if (wanted > 0) runtime.warm();
    },
    createTranscriber: (hooks) => runtime.createTranscriber(hooks),
  };
}

let service: Promise<AsrService> | undefined;

/** The app's speech-recognition service (the fake one only when built for e2e tests). */
export function getAsrService(): Promise<AsrService> {
  service ??= (async () => {
    if (import.meta.env.VITE_FAKE_ASR === "1") {
      return (await import("./fake-asr")).createFakeAsrService();
    }
    const siteBase = new URL(import.meta.env.BASE_URL, location.href).href;
    return createAsrService(siteBase, (await hasWebGpuAdapter()) ? "asyncify" : "plain");
  })();
  return service;
}
