import { type AsrModelId, asrModel } from "@lumiglot/sync";
import {
  DEFAULT_SLOWDOWN,
  FAST_RATIO,
  FEW_CORES,
  FEW_CORES_PENALTY,
  FITS_SHARE,
  KEEPS_UP_RATIO,
  MODEL_COST,
  memoryBudgetMb,
  type PlatformClass,
  REFERENCE_SLICE_MS,
  storageNeeded,
} from "./fit-table";

/** What the browser tells (or does not tell) about this device. Coarse values only. */
export interface DeviceFacts {
  readonly platform: PlatformClass;
  /** `navigator.deviceMemory` (Chromium only; rounded by the browser, capped at 8). */
  readonly memoryGb?: number;
  readonly cores?: number;
  /** Quota minus usage from `navigator.storage.estimate()`. */
  readonly freeBytes?: number;
  /** Fastest slice of the CPU timing, ms. */
  readonly sliceMs?: number;
}

export type MemoryFit = "fits" | "tight" | "too-big";
export type SpeedFit = "fast" | "keeps-up" | "too-slow";

export interface ModelEstimate {
  readonly id: AsrModelId;
  readonly memory: MemoryFit;
  readonly speed: SpeedFit;
  /** Expected window time ÷ audio length (for diagnostics: estimate vs measured). */
  readonly ratio: number;
  /** Download still needed on this device (0 when installed). */
  readonly missingBytes: number;
  readonly enoughSpace: boolean;
}

/** Slowdown against the reference desktop: the CPU timing, else the platform's default. */
export function slowdown(device: DeviceFacts): number {
  const measured =
    device.sliceMs !== undefined && device.sliceMs > 0
      ? device.sliceMs / REFERENCE_SLICE_MS
      : DEFAULT_SLOWDOWN[device.platform];
  const fewCores = device.cores !== undefined && device.cores <= FEW_CORES;
  return Math.max(measured, 0.5) * (fewCores ? FEW_CORES_PENALTY : 1);
}

/** The memory hint is used (never on iPhone/iPad, whose browsers give none we can trust). */
export const memoryKnown = (device: DeviceFacts) =>
  device.memoryGb !== undefined && device.platform !== "apple-mobile";

export function memoryFit(id: AsrModelId, device: DeviceFacts): MemoryFit {
  const share = MODEL_COST[id].peakMb / memoryBudgetMb(device.platform, device.memoryGb);
  if (share <= FITS_SHARE) return "fits";
  return share <= 1 ? "tight" : "too-big";
}

export const speedOf = (ratio: number): SpeedFit =>
  ratio <= FAST_RATIO ? "fast" : ratio <= KEEPS_UP_RATIO ? "keeps-up" : "too-slow";

/** The estimate for one model on this device (no download, no allocation, no model loaded). */
export function estimateModel(
  id: AsrModelId,
  device: DeviceFacts,
  missingBytes: number,
): ModelEstimate {
  const cost = MODEL_COST[id];
  const ratio = (cost.windowMs * slowdown(device)) / (cost.windowSeconds * 1000);
  const enoughSpace =
    missingBytes === 0 ||
    device.freeBytes === undefined ||
    device.freeBytes >= storageNeeded(missingBytes);
  return {
    id,
    memory: memoryFit(id, device),
    speed: speedOf(ratio),
    ratio: Math.round(ratio * 100) / 100,
    missingBytes,
    enoughSpace,
  };
}

/** The model transcribes a film in `language` (BCP-47 tag; empty → only "every language" models). */
export function transcribes(id: AsrModelId, language: string): boolean {
  const languages = asrModel(id).languages;
  const primary = (language.split("-")[0] ?? "").toLowerCase();
  return languages === "*" || languages.includes(primary);
}
