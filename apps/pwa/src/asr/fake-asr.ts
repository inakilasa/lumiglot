import {
  type AsrModelId,
  CITRINET_ES,
  CITRINET_FR,
  CITRINET_IT,
  MOONSHINE_TINY,
  WHISPER_TINY,
} from "@lumiglot/sync";
import type { AsrService } from "./asr-types";
import { browserCrashGuard } from "./crash-guard";
import { fitHistoryOnce } from "./fit/settle";

/** Installed flags: `lumiglot.fake-asr` is Whisper (as before ADR-0007). */
const KEYS: Record<AsrModelId, string> = {
  [WHISPER_TINY]: "lumiglot.fake-asr",
  [MOONSHINE_TINY]: "lumiglot.fake-asr-moonshine",
  [CITRINET_FR]: "lumiglot.fake-asr-fr",
  [CITRINET_IT]: "lumiglot.fake-asr-it",
  [CITRINET_ES]: "lumiglot.fake-asr-es",
};
/** Fake download sizes: model + runtime (the runtime is not counted again for a second model). */
const RUNTIME = 14_000_000;
const MODEL: Record<AsrModelId, number> = {
  [WHISPER_TINY]: 66_000_000,
  [MOONSHINE_TINY]: 55_000_000,
  [CITRINET_FR]: 43_000_000,
  [CITRINET_IT]: 42_000_000,
  [CITRINET_ES]: 42_000_000,
};
/** "offer": the fake device has a WebGPU adapter and the CPU-only runtime. */
const GPU = "lumiglot.fake-asr-gpu";

const count = (key: string) =>
  sessionStorage.setItem(key, String(Number(sessionStorage.getItem(key) ?? "0") + 1));
const has = (id: AsrModelId) => localStorage.getItem(KEYS[id]) === "1";
const installed = () => (Object.keys(KEYS) as AsrModelId[]).filter(has);
const missing = (id: AsrModelId) =>
  has(id) ? 0 : MODEL[id] + (installed().length > 0 ? 0 : RUNTIME);

/** E2E: what the fake model "hears" on each window, in order (the last line repeats). */
function fakeScript(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem("lumiglot.fake-asr-script") ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((l): l is string => typeof l === "string") : [];
  } catch {
    return [];
  }
}

/** E2E only (`VITE_FAKE_ASR=1` builds): fake downloads and transcriber, no model, no network. */
export function createFakeAsrService(): AsrService {
  const guard = browserCrashGuard(); // the real guard and history: e2e covers them end to end
  const history = fitHistoryOnce(guard, async () => installed());
  return {
    totalBytes: (id) => MODEL[id] + RUNTIME,
    installed: async () => installed(),
    async status(id) {
      return { complete: has(id), missingBytes: missing(id) };
    },
    async download(id, onProgress, signal) {
      const total = missing(id);
      for (let step = 1; step <= 4; step += 1) {
        await new Promise((resolve) => setTimeout(resolve, 400));
        if (signal.aborted) throw new DOMException("aborted", "AbortError");
        onProgress((total / 4) * step, total);
      }
      localStorage.setItem(KEYS[id], "1");
    },
    async remove(id) {
      localStorage.removeItem(KEYS[id]);
    },
    async gpuUpgrade(id) {
      const offered = id === WHISPER_TINY && localStorage.getItem(GPU) === "offer";
      return offered ? { bytes: 27_000_000 } : null;
    },
    async downloadGpuUpgrade(onProgress, signal) {
      await new Promise((resolve) => setTimeout(resolve, 300));
      if (signal.aborted) throw new DOMException("aborted", "AbortError");
      if (localStorage.getItem("lumiglot.fake-asr-gpu-broken") === "1") throw new Error("hash");
      onProgress(27_000_000, 27_000_000);
      localStorage.setItem(GPU, "done");
    },
    release: () => count("fake-asr-released"),
    history: () => history.ready,
    // No real model to time: a fixed reference-speed device unless a test sets another.
    cpuTiming: async () => Number(localStorage.getItem("lumiglot.fake-cpu-slice-ms") ?? "5.2"),
    previousCrash: () => history.previous,
    createTranscriber(id, hooks) {
      if (localStorage.getItem("lumiglot.fake-asr-broken") === "1") {
        queueMicrotask(() => hooks.onUnavailable());
        return {
          transcribe: () => Promise.reject(new Error("fake model cannot load")),
          dispose: async () => undefined,
        };
      }
      guard.arm(id, "session");
      count("fake-asr-created");
      sessionStorage.setItem("fake-asr-model", id);
      hooks.onFacts?.({ "asr.speechModel": id, "asr.backend": "wasm (fake)", "asr.loadMs": 1 });
      const script = fakeScript();
      let call = 0;
      return {
        async transcribe(pcm) {
          const slowMs = Number(localStorage.getItem("lumiglot.fake-asr-window-ms") ?? "0");
          if (slowMs > 0) hooks.onWindow?.(slowMs, pcm.length); // e2e: a device too slow for it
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
