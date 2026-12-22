import type { AsrService } from "./asr-types";
import { browserCrashGuard } from "./crash-guard";

const KEY = "lumiglot.fake-asr";
const TOTAL = 80_000_000;
/** "offer": the fake device has a WebGPU adapter and the CPU-only runtime. */
const GPU = "lumiglot.fake-asr-gpu";

const count = (key: string) =>
  sessionStorage.setItem(key, String(Number(sessionStorage.getItem(key) ?? "0") + 1));

/** E2E: what the fake model "hears" on each window, in order (the last line repeats). */
function fakeScript(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem("lumiglot.fake-asr-script") ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((l): l is string => typeof l === "string") : [];
  } catch {
    return [];
  }
}

/** E2E only (`VITE_FAKE_ASR=1` builds): fake download and transcriber, no model, no network. */
export function createFakeAsrService(): AsrService {
  const guard = browserCrashGuard(); // the real guard: e2e covers it end to end
  return {
    totalBytes: TOTAL,
    async status() {
      const complete = localStorage.getItem(KEY) === "1";
      return { complete, missingBytes: complete ? 0 : TOTAL };
    },
    async download(onProgress, signal) {
      for (let step = 1; step <= 4; step += 1) {
        await new Promise((resolve) => setTimeout(resolve, 400));
        if (signal.aborted) throw new DOMException("aborted", "AbortError");
        onProgress((TOTAL / 4) * step, TOTAL);
      }
      localStorage.setItem(KEY, "1");
    },
    async remove() {
      guard.clear();
      localStorage.removeItem(KEY);
    },
    async gpuUpgrade() {
      return localStorage.getItem(GPU) === "offer" ? { bytes: 27_000_000 } : null;
    },
    async downloadGpuUpgrade(onProgress, signal) {
      await new Promise((resolve) => setTimeout(resolve, 300));
      if (signal.aborted) throw new DOMException("aborted", "AbortError");
      if (localStorage.getItem("lumiglot.fake-asr-gpu-broken") === "1") throw new Error("hash");
      onProgress(27_000_000, 27_000_000);
      localStorage.setItem(GPU, "done");
    },
    release: () => count("fake-asr-released"),
    previousCrash: () => guard.tripped(),
    clearCrash: () => guard.clear(),
    createTranscriber(hooks) {
      if (localStorage.getItem("lumiglot.fake-asr-broken") === "1") {
        queueMicrotask(() => hooks.onUnavailable());
        return {
          transcribe: () => Promise.reject(new Error("fake model cannot load")),
          dispose: async () => undefined,
        };
      }
      guard.arm("session");
      count("fake-asr-created");
      hooks.onFacts?.({ "asr.backend": "wasm (fake)", "asr.loadMs": 1 });
      const script = fakeScript();
      let call = 0;
      return {
        async transcribe() {
          const line = script[Math.min(call, script.length - 1)];
          call += 1;
          return line ?? "fake transcript";
        },
        async dispose() {
          guard.disarm();
          sessionStorage.setItem("fake-asr-disposed", "1");
        },
      };
    },
  };
}
