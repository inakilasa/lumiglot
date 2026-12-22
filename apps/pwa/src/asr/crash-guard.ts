import { z } from "zod";

/** localStorage key of the "speech model loading or running" mark (no personal data). */
export const CRASH_MARK_KEY = "lumiglot.asr-active";

/** What the page was doing with the model when it set the mark; shown in diagnostics. */
export const crashStage = z.enum([
  "load", // worker starting
  "read-files", // model files read from Cache Storage
  "create-session", // ONNX sessions being built
  "first-window", // first (warm-up) transcription
  "session", // loaded, used by a listening session
  "probe", // WebGPU measurement (user opted in)
  "unknown",
]);
export type CrashStage = z.infer<typeof crashStage>;

/**
 * iOS Safari kills and reloads a page that uses too much memory, without any event. A mark is
 * written synchronously before the model loads or runs and removed once no model is in memory
 * (idle release after Stop, release, page hidden, pagehide: a reload or navigation never trips
 * it). A mark found at page load means the previous page probably died with the model in
 * memory: the model is not loaded again until the user asks (`clear`), so a crash cannot repeat
 * on every visit.
 */
export interface CrashGuard {
  /** The stage the previous page died in, or undefined when it ended cleanly. */
  tripped(): CrashStage | undefined;
  arm(stage: Exclude<CrashStage, "unknown">): void;
  disarm(): void;
  /** The user tries the model again (or deleted it): forget the previous page's mark. */
  clear(): void;
}

export interface CrashGuardDeps {
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem">;
  events: { addEventListener(type: "pagehide" | "visibilitychange", listener: () => void): void };
  visibility(): DocumentVisibilityState;
}

const quietly = <T>(run: () => T): T | undefined => {
  try {
    return run();
  } catch {
    return undefined; // storage blocked: no guard, never a failure
  }
};

export function createCrashGuard(deps: CrashGuardDeps): CrashGuard {
  const { storage } = deps;
  const left = quietly(() => storage.getItem(CRASH_MARK_KEY));
  let previous: CrashStage | undefined =
    left == null ? undefined : (crashStage.safeParse(left).data ?? "unknown");
  let armedHere = false;
  const disarm = () => {
    if (!armedHere) return; // a tripped page keeps the previous page's mark
    armedHere = false;
    quietly(() => storage.removeItem(CRASH_MARK_KEY));
  };
  deps.events.addEventListener("pagehide", disarm);
  deps.events.addEventListener("visibilitychange", () => {
    if (deps.visibility() === "hidden") disarm();
  });
  return {
    tripped: () => previous,
    arm(stage) {
      if (previous) return; // nothing loads on a tripped page; keep its mark
      armedHere = true;
      quietly(() => storage.setItem(CRASH_MARK_KEY, stage));
    },
    disarm,
    clear() {
      previous = undefined;
      armedHere = false;
      quietly(() => storage.removeItem(CRASH_MARK_KEY));
    },
  };
}

/** The page's guard (localStorage, window events). */
export function browserCrashGuard(): CrashGuard {
  return createCrashGuard({
    storage: localStorage,
    events: window,
    visibility: () => document.visibilityState,
  });
}
