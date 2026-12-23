import { type AsrModelId, asrModel } from "@lumiglot/sync";
import { type DeviceFacts, estimateModel, type ModelEstimate, transcribes } from "./fit/estimate";
import { PREFERENCE } from "./fit/fit-table";
import type { HistoryView, ManualChoice } from "./fit/history";

/** Why the app will not pick a model by itself on this device (first reason that applies). */
export type Skip =
  | "crashed" // the page probably died with it in memory here
  | "slow-here" // it could not keep up here (measured)
  | "apple-whisper" // Whisper on iPhone/iPad: the model that killed the page (iPhone hotfix)
  | "too-big" // estimated peak memory above this device's budget
  | "too-slow" // estimated window time above the audio it covers
  | "no-space"; // not enough free storage for the download

export interface Candidate extends ModelEstimate {
  readonly installed: boolean;
  readonly skip?: Skip;
}

export type Reason =
  | "best" // the preferred model for this film fits
  | "next-best" // a preferred one was skipped (see `candidates`), the next one fits
  | "none-fits" // no model fits: sound pattern only
  | "manual" // the user chose this model by hand
  | "manual-none"; // the user chose the sound pattern only

/** Everything the chooser needs; gathered once, no side effects (ADR-0008). */
export interface ChooserInputs {
  readonly language: string;
  readonly device: DeviceFacts;
  readonly installed: readonly AsrModelId[];
  /** Download still needed per model (0 or absent when installed). */
  readonly missingBytes: Readonly<Partial<Record<AsrModelId, number>>>;
  readonly history: HistoryView;
  readonly manual?: ManualChoice | undefined;
}

export interface ModelChoice {
  /** The recommended model (installed or not); absent: sound pattern only. */
  readonly pick?: AsrModelId;
  readonly reason: Reason;
  /** The installed model sessions use now (the pick, or one that fits while the pick downloads). */
  readonly use?: AsrModelId;
  /** The pick when it is not installed (never downloaded without a tap). */
  readonly offer?: AsrModelId;
  /** Every model that transcribes the film's language, in preference order, with its estimate. */
  readonly candidates: readonly Candidate[];
  /** Installed models this film does not use (deletable). */
  readonly others: readonly AsrModelId[];
}

function skipOf(
  estimate: ModelEstimate,
  inputs: ChooserInputs,
  installed: boolean,
): Skip | undefined {
  const past = inputs.history[estimate.id];
  if (past?.crashed) return "crashed";
  if (past?.slow !== undefined) return "slow-here";
  if (inputs.device.platform === "apple-mobile" && asrModel(estimate.id).family === "whisper") {
    return "apple-whisper";
  }
  if (estimate.memory === "too-big") return "too-big";
  if (estimate.speed === "too-slow") return "too-slow";
  if (!installed && !estimate.enoughSpace) return "no-space";
  return undefined;
}

export function candidatesFor(inputs: ChooserInputs): Candidate[] {
  return PREFERENCE.filter((id) => transcribes(id, inputs.language)).map((id) => {
    const installed = inputs.installed.includes(id);
    const estimate = estimateModel(
      id,
      inputs.device,
      installed ? 0 : (inputs.missingBytes[id] ?? 0),
    );
    const skip = skipOf(estimate, inputs, installed);
    return { ...estimate, installed, ...(skip ? { skip } : {}) };
  });
}

/** A manual choice counts unless the model no longer transcribes the film or killed the page since. */
function manualPick(inputs: ChooserInputs, candidates: readonly Candidate[]) {
  const manual = inputs.manual;
  if (manual === "none") return { reason: "manual-none" as const };
  const chosen = candidates.find((c) => c.id === manual && c.skip !== "crashed");
  return chosen ? { pick: chosen, reason: "manual" as const } : undefined;
}

/**
 * The one place that picks the speech model (ADR-0008, replaces ADR-0007's language rule). The
 * fastest and most accurate model that is expected to fit in memory, keep up with the film and
 * fit in storage, and that never killed the page or ran too slowly here. No model is a valid
 * answer. An installed model that fits is used while a better one is offered. Pure.
 */
export function chooseAsrModel(inputs: ChooserInputs): ModelChoice {
  const candidates = candidatesFor(inputs);
  const auto = () => {
    const pick = candidates.find((c) => !c.skip);
    const reason = !pick ? "none-fits" : pick === candidates[0] ? "best" : "next-best";
    return { reason: reason as Reason, ...(pick ? { pick } : {}) };
  };
  const { pick, reason } = manualPick(inputs, candidates) ?? auto();
  const fallback =
    reason === "manual-none" ? undefined : candidates.find((c) => c.installed && !c.skip);
  const use = pick?.installed ? pick : fallback;
  return {
    reason,
    candidates,
    ...(pick ? { pick: pick.id } : {}),
    ...(use ? { use: use.id } : {}),
    ...(pick && !pick.installed ? { offer: pick.id } : {}),
    others: inputs.installed.filter((id) => id !== use?.id),
  };
}
