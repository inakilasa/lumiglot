import { type AsrModelId, asrModel, ModelStoreError } from "@lumiglot/sync";
import type { AsrService } from "./asr-types";
import { chooseAsrModel } from "./model-choice";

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
  readonly family: "whisper" | "moonshine";
  readonly bytes: number;
}

/** What this device holds, seen from one film. */
export interface Installed {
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

/** What is installed, what a film in `language` uses and what it offers (`chooseAsrModel`). */
export async function look(
  service: Pick<AsrService, "installed" | "status">,
  language: string,
): Promise<Installed> {
  const installed = await service.installed();
  const choice = chooseAsrModel(language, installed);
  const others = installed.filter((id) => id !== choice.use);
  const use = choice.use ? { use: choice.use } : {};
  if (!choice.offer) return { ...use, others };
  const { missingBytes } = await service.status(choice.offer);
  const offer = { id: choice.offer, family: asrModel(choice.offer).family, bytes: missingBytes };
  return { ...use, offer, others };
}

/** `ready` as soon as a model is usable; a download beside it is shown as `transfer`. */
export function asrState(installed: Installed | null, transfer: AsrState | null): AsrState {
  if (installed === null) return transfer ?? { phase: "checking" };
  if (installed.use) return { phase: "ready" };
  return transfer ?? { phase: "absent" };
}
