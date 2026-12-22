import { AsrBundle, type OrtBuild } from "./asr-bundle";
import { AsrRuntime } from "./asr-runtime";
import type { AsrService } from "./asr-types";
import { localChoiceStore } from "./backend-choice";
import { cacheStoragePort } from "./cache-storage";
import { browserCrashGuard } from "./crash-guard";
import { loadProbeClip } from "./probe-clip";
import { sha256Hex } from "./sha256";
import { isAppleMobile, webGpuOptIn } from "./webgpu-policy";

/** Runtime-cached script chunks (service worker), cleared with the model. */
export const ASR_CODE_CACHE = "lumiglot-asr-code";

interface GpuNavigator {
  gpu?: { requestAdapter(): Promise<unknown> };
}

/**
 * A WebGPU adapter exists (the page may still find WebGPU slower: the runtime measures).
 * Always false on iPhone/iPad for now: WebGPU is neither used nor offered there (iOS hotfix).
 */
export async function hasWebGpuAdapter(): Promise<boolean> {
  if (isAppleMobile()) return false;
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

/**
 * `preferred`: the ORT build downloaded with the model. Always `plain` (CPU, 14 MB) since the
 * iPhone hotfix; the WebGPU build comes only from the user's "Try graphics acceleration" tap.
 */
export function createAsrService(siteBase: string, preferred: OrtBuild = "plain"): AsrService {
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
  const optIn = webGpuOptIn();
  const guard = browserCrashGuard();
  const runtime = new AsrRuntime({
    spawn: spawnWorker,
    installedBuild: () => bundle.installedBuild(),
    hasWebGpuAdapter,
    webgpuAllowed: () => optIn.asked() && !isAppleMobile(),
    loadClip: () => loadProbeClip(siteBase, { fetch: plainFetch, sha256: sha256Hex }),
    choices: localChoiceStore(),
    guard,
  });
  // Phones: free memory at once. Nothing reloads the model when the page comes back.
  const releaseIfHidden = () => document.visibilityState === "hidden" && runtime.release();
  document.addEventListener("visibilitychange", releaseIfHidden);
  window.addEventListener("pagehide", () => runtime.release());
  return {
    totalBytes: bundle.totalBytes,
    status: () => bundle.status(),
    download: (onProgress, signal) => bundle.download(onProgress, signal),
    async remove() {
      runtime.reset();
      guard.clear();
      optIn.forget();
      await bundle.remove();
      await caches.delete(ASR_CODE_CACHE);
    },
    release: () => runtime.release(),
    previousCrash: () => guard.tripped(),
    clearCrash: () => guard.clear(),
    async gpuUpgrade() {
      if (optIn.asked() || !(await hasWebGpuAdapter())) return null;
      const [status, build] = await Promise.all([bundle.status(), bundle.installedBuild()]);
      if (!status.complete) return null;
      return { bytes: build === "asyncify" ? 0 : bundle.runtimeBytes("asyncify") };
    },
    async downloadGpuUpgrade(onProgress, signal) {
      await bundle.switchRuntime("asyncify", onProgress, signal);
      optIn.ask();
      runtime.runtimeChanged(); // measure WebGPU at an idle moment, never during a session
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
    return createAsrService(siteBase);
  })();
  return service;
}
