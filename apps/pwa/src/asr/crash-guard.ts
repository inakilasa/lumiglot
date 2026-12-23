import { ASR_MODEL_IDS, type AsrModelId } from "@lumiglot/sync";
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

/** The mark since M7b-T10: which model, at which stage. Before, only the stage (`legacy`). */
const markSchema = z.object({ m: z.enum(ASR_MODEL_IDS), s: crashStage }).strict();

/** The previous page died here. `model` is absent for a mark written before marks named the model. */
export interface PreviousCrash {
  readonly model?: AsrModelId;
  readonly stage: CrashStage;
}

/**
 * iOS Safari kills and reloads a page that uses too much memory, without any event. A mark naming
 * the model is written synchronously before it loads or runs and removed once no model is in
 * memory (idle release, release, page hidden, pagehide: a reload or navigation never trips it).
 * A mark found at page load means the previous page probably died with that model in memory: it
 * is handed over once (`previous`) to the device history (ADR-0008), which keeps it per model,
 * and then removed (`settle`).
 */
export interface CrashGuard {
  previous(): PreviousCrash | undefined;
  /** The previous mark is recorded elsewhere: remove it from storage. */
  settle(): void;
  arm(model: AsrModelId, stage: Exclude<CrashStage, "unknown">): void;
  disarm(): void;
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

/** Reads a stored mark: `{m, s}` JSON, a legacy stage-only string, or anything else (`unknown`). */
export function parseMark(left: string): PreviousCrash {
  const legacy = crashStage.safeParse(left);
  if (legacy.success) return { stage: legacy.data };
  const parsed = markSchema.safeParse(quietly(() => JSON.parse(left) as unknown));
  return parsed.success ? { model: parsed.data.m, stage: parsed.data.s } : { stage: "unknown" };
}

export function createCrashGuard(deps: CrashGuardDeps): CrashGuard {
  const { storage } = deps;
  const left = quietly(() => storage.getItem(CRASH_MARK_KEY));
  const previous = left == null ? undefined : parseMark(left);
  let pending = previous !== undefined; // the previous page's mark is still in storage
  let armedHere = false;
  const disarm = () => {
    if (!armedHere) return; // an unsettled previous mark stays until recorded
    armedHere = false;
    quietly(() => storage.removeItem(CRASH_MARK_KEY));
  };
  deps.events.addEventListener("pagehide", disarm);
  deps.events.addEventListener("visibilitychange", () => {
    if (deps.visibility() === "hidden") disarm();
  });
  return {
    previous: () => previous,
    settle() {
      if (!pending) return;
      pending = false; // nothing was armed meanwhile (`arm` waits for this)
      quietly(() => storage.removeItem(CRASH_MARK_KEY));
    },
    arm(model, stage) {
      if (pending) return; // nothing overwrites a mark not yet recorded
      armedHere = true;
      quietly(() => storage.setItem(CRASH_MARK_KEY, JSON.stringify({ m: model, s: stage })));
    },
    disarm,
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
