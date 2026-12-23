import { type DeviceHints, isAppleMobile } from "../webgpu-policy";
import type { DeviceFacts } from "./estimate";
import type { PlatformClass } from "./fit-table";

/** iPhone/iPad (incl. iPadOS reporting itself as a Mac), Android, or anything else (desktop). */
export function platformClass(device: DeviceHints): PlatformClass {
  if (isAppleMobile(device)) return "apple-mobile";
  return /Android/.test(device.userAgent) ? "android" : "desktop";
}

interface HintNavigator extends DeviceHints {
  readonly deviceMemory?: number;
  readonly hardwareConcurrency?: number;
  readonly storage?: { estimate?(): Promise<{ quota?: number; usage?: number }> };
}

const positive = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? value : undefined;

async function freeBytes(nav: HintNavigator): Promise<number | undefined> {
  try {
    const estimate = await nav.storage?.estimate?.();
    const quota = positive(estimate?.quota);
    return quota === undefined ? undefined : Math.max(0, quota - (estimate?.usage ?? 0));
  } catch {
    return undefined;
  }
}

/**
 * What the browser tells about this device: hints only, nothing allocated to probe memory (a probe
 * could itself make iOS close the page), plus the short CPU timing (`time`, once per page).
 */
export async function gatherDevice(
  time: () => Promise<number | undefined>,
  nav: HintNavigator = navigator,
): Promise<DeviceFacts> {
  const [free, slice] = await Promise.all([freeBytes(nav), time().catch(() => undefined)]);
  const sliceMs = positive(slice);
  const memoryGb = positive(nav.deviceMemory);
  const cores = positive(nav.hardwareConcurrency);
  return {
    platform: platformClass(nav),
    ...(memoryGb !== undefined ? { memoryGb } : {}),
    ...(cores !== undefined ? { cores } : {}),
    ...(free !== undefined ? { freeBytes: free } : {}),
    ...(sliceMs !== undefined ? { sliceMs } : {}),
  };
}
