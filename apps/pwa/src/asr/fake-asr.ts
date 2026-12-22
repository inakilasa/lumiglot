import type { AsrService } from "./asr-types";

const KEY = "lumiglot.fake-asr";
const TOTAL = 80_000_000;

const count = (key: string) =>
  sessionStorage.setItem(key, String(Number(sessionStorage.getItem(key) ?? "0") + 1));

/** E2E only (`VITE_FAKE_ASR=1` builds): fake download and transcriber, no model, no network. */
export function createFakeAsrService(): AsrService {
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
      localStorage.removeItem(KEY);
    },
    warm: () => count("fake-asr-warmed"),
    release: () => count("fake-asr-released"),
    createTranscriber(hooks) {
      if (localStorage.getItem("lumiglot.fake-asr-broken") === "1") {
        queueMicrotask(() => hooks.onUnavailable());
        return {
          transcribe: () => Promise.reject(new Error("fake model cannot load")),
          dispose: async () => undefined,
        };
      }
      count("fake-asr-created");
      hooks.onFacts?.({ "asr.backend": "wasm (fake)", "asr.loadMs": 1 });
      return {
        async transcribe() {
          return "fake transcript";
        },
        async dispose() {
          sessionStorage.setItem("fake-asr-disposed", "1");
        },
      };
    },
  };
}
