import {
  ASR_MODEL_IDS,
  type AsrFamily,
  type AsrModelId,
  asrModel,
  ModelStoreError,
} from "@lumiglot/sync";
import type { AsrService } from "./asr-types";
import type { DeviceFacts } from "./fit/estimate";
import { chooseAsrModel, type ModelChoice } from "./model-choice";

export type AsrErrorCode = "network" | "storage" | "unavailable";

export type AsrState =
  | { phase: "checking" }
  | { phase: "absent" }
  | { phase: "downloading"; done: number; total: number }
  | { phase: "ready" }
  | { phase: "error"; error: AsrErrorCode };

/** The model offered for this film, with what its download still costs on this device. */
export interface AsrOffer {
  readonly id: AsrModelId;
  readonly family: AsrFamily;
  readonly bytes: number;
}

/** What this device holds and what the chooser decided, seen from one film (ADR-0008). */
export interface Installed {
  readonly choice: ModelChoice;
  readonly device: DeviceFacts;
  /** The installed model sessions use for this film. */
  readonly use?: AsrModelId;
  readonly offer?: AsrOffer;
  /** Installed models this film does not use (still deletable from here). */
  readonly others: readonly AsrModelId[];
}

export function errorCode(error: unknown): AsrErrorCode {
  if (error instanceof ModelStoreError) {
    return error.code === "quota" || error.code === "storage" ? "storage" : "network";
  }
  return "unavailable";
}

/** Gathers the chooser's inputs (no download, no model loaded) and runs it. */
export async function look(
  service: Pick<AsrService, "installed" | "status" | "history">,
  language: string,
  device: DeviceFacts,
): Promise<Installed> {
  const [installed, history] = await Promise.all([service.installed(), service.history()]);
  const missingBytes: Partial<Record<AsrModelId, number>> = {};
  for (const id of ASR_MODEL_IDS.filter((m) => !installed.includes(m))) {
    missingBytes[id] = (await service.status(id)).missingBytes;
  }
  const choice = chooseAsrModel({
    language,
    device,
    installed,
    missingBytes,
    history: history.view(),
    manual: history.manual(language),
  });
  const base = {
    choice,
    device,
    others: choice.others,
    ...(choice.use ? { use: choice.use } : {}),
  };
  if (!choice.offer) return base;
  const bytes = missingBytes[choice.offer] ?? 0;
  return { ...base, offer: { id: choice.offer, family: asrModel(choice.offer).family, bytes } };
}

/** `ready` as soon as a model is usable; a download beside it is shown as `transfer`. */
export function asrState(installed: Installed | null, transfer: AsrState | null): AsrState {
  if (installed === null) return transfer ?? { phase: "checking" };
  if (installed.use) return { phase: "ready" };
  return transfer ?? { phase: "absent" };
}
