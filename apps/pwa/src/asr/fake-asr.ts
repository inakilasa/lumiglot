import type { AsrService } from "./asr-types";
import { lazyTranscriber } from "./whisper";

const KEY = "lumiglot.fake-asr";
const TOTAL = 80_000_000;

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
    createTranscriber(onLoadError) {
      if (localStorage.getItem("lumiglot.fake-asr-broken") === "1") {
        return lazyTranscriber(
          () => Promise.reject(new Error("fake model cannot load")),
          onLoadError,
        );
      }
      const calls = Number(sessionStorage.getItem("fake-asr-created") ?? "0") + 1;
      sessionStorage.setItem("fake-asr-created", String(calls));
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
