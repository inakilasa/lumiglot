/**
 * When WebGPU may be used (iPhone hotfix): only after the user asked for it, and never on
 * iPhone/iPad for now (Safari kills pages that use too much memory; the 27 MB asyncify build and
 * a second model load during the probe made that likelier).
 */
const OPT_IN_KEY = "lumiglot.asr-webgpu";

export interface DeviceHints {
  readonly userAgent: string;
  readonly platform: string;
  readonly maxTouchPoints: number;
}

/** iPhone, iPod, iPad, and iPadOS that reports itself as a Mac (a Mac has no touch screen). */
export function isAppleMobile(device: DeviceHints = navigator): boolean {
  if (/iPhone|iPad|iPod/.test(device.userAgent)) return true;
  const macLike = device.platform === "MacIntel" || /Macintosh/.test(device.userAgent);
  return macLike && device.maxTouchPoints > 1;
}

export interface WebGpuOptIn {
  asked(): boolean;
  ask(): void;
  forget(): void;
}

/** The user's "Try graphics acceleration" tap, kept on this device only. */
export function webGpuOptIn(
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem"> = localStorage,
): WebGpuOptIn {
  return {
    asked: () => {
      try {
        return storage.getItem(OPT_IN_KEY) === "1";
      } catch {
        return false;
      }
    },
    ask: () => {
      try {
        storage.setItem(OPT_IN_KEY, "1");
      } catch {
        // blocked storage: stays on WASM
      }
    },
    forget: () => {
      try {
        storage.removeItem(OPT_IN_KEY);
      } catch {
        // nothing stored
      }
    },
  };
}
