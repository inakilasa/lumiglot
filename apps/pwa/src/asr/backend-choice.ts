import { z } from "zod";
import type { AsrBackend } from "./whisper";

/**
 * Why the speech model runs where it runs; shown in the diagnostics report.
 * Only `webgpu-faster`, `webgpu-slower`, `webgpu-wrong` and `webgpu-failed` come from a measurement
 * on this device and are remembered (per browser version); the others are re-checked each time.
 */
export const backendReason = z.enum([
  "webgpu-faster",
  "webgpu-slower",
  "webgpu-wrong",
  "webgpu-failed",
  "no-webgpu",
  "no-webgpu-runtime",
  "probe-unavailable",
  /** WebGPU not requested by the user, or an iPhone/iPad (iOS hotfix): WASM, no probe. */
  "webgpu-off",
  /** WebGPU could help but is not measured yet: WASM until an idle moment measures it. */
  "webgpu-untested",
  /** The model in use runs on WASM only (Moonshine, ADR-0007). */
  "wasm-only-model",
]);
export type BackendReason = z.infer<typeof backendReason>;

export interface BackendChoice {
  readonly backend: AsrBackend;
  readonly why: BackendReason;
  /** Probe times (ms per window, after warm-up), when measured. */
  readonly wasmMs?: number;
  readonly webgpuMs?: number;
}

const KEY = "lumiglot.asr-backend";
const timing = z.number().finite().nonnegative().max(600_000);
const stored = z.object({
  v: z.literal(1),
  /** The browser version the measurement holds for: a browser update measures again. */
  browser: z.string().max(512),
  backend: z.enum(["wasm", "webgpu"]),
  why: backendReason,
  wasmMs: timing.optional(),
  webgpuMs: timing.optional(),
});

/** WebGPU must beat WASM clearly: GPU timings on phones vary with heat and other tabs. */
export const WEBGPU_MIN_SPEEDUP = 1.25;

export interface ProbeTimes {
  readonly wasmMs: number;
  /** undefined: WebGPU failed to load or to run. */
  readonly webgpuMs: number | undefined;
  readonly webgpuCorrect: boolean;
}

export function decideBackend(probe: ProbeTimes): BackendChoice {
  const { wasmMs, webgpuMs } = probe;
  if (webgpuMs === undefined) return { backend: "wasm", why: "webgpu-failed", wasmMs };
  if (!probe.webgpuCorrect) return { backend: "wasm", why: "webgpu-wrong", wasmMs, webgpuMs };
  return webgpuMs * WEBGPU_MIN_SPEEDUP <= wasmMs
    ? { backend: "webgpu", why: "webgpu-faster", wasmMs, webgpuMs }
    : { backend: "wasm", why: "webgpu-slower", wasmMs, webgpuMs };
}

export interface ChoiceStore {
  load(): BackendChoice | undefined;
  save(choice: BackendChoice): void;
}

/** The measured choice in `localStorage`, valid only for the same browser version. */
export function localChoiceStore(
  storage: Pick<Storage, "getItem" | "setItem"> = localStorage,
  browser: string = navigator.userAgent,
): ChoiceStore {
  return {
    load() {
      try {
        const parsed = stored.safeParse(JSON.parse(storage.getItem(KEY) ?? "null"));
        if (!parsed.success || parsed.data.browser !== browser.slice(0, 512)) return undefined;
        const { backend, why, wasmMs, webgpuMs } = parsed.data;
        return {
          backend,
          why,
          ...(wasmMs === undefined ? {} : { wasmMs }),
          ...(webgpuMs === undefined ? {} : { webgpuMs }),
        };
      } catch {
        return undefined;
      }
    },
    save(choice) {
      try {
        storage.setItem(KEY, JSON.stringify({ v: 1, browser: browser.slice(0, 512), ...choice }));
      } catch {
        // storage full or blocked: measure again next time
      }
    },
  };
}

/** One line for the diagnostics report, e.g. "webgpu (faster: 310 vs 1210 ms)". */
export function describeChoice(choice: BackendChoice): string {
  const times =
    choice.wasmMs !== undefined && choice.webgpuMs !== undefined
      ? `: webgpu ${Math.round(choice.webgpuMs)} vs wasm ${Math.round(choice.wasmMs)} ms`
      : "";
  return `${choice.backend} (${choice.why}${times})`;
}
