import type { AsrModelId } from "@lumiglot/sync";
import type { CrashGuard, PreviousCrash } from "../crash-guard";
import { crashOwner, createFitHistory, type FitHistory } from "./history";

/**
 * Records the previous page's crash mark (if any) in the device history, on the model it names
 * (a legacy mark: see `crashOwner`), then removes the mark. Runs once per page, before any choice.
 */
export async function settleCrash(
  guard: Pick<CrashGuard, "previous" | "settle">,
  history: FitHistory,
  installed: () => Promise<AsrModelId[]>,
): Promise<PreviousCrash | undefined> {
  const previous = guard.previous();
  if (!previous) return undefined;
  let owner = previous.model;
  if (!owner) {
    const found = await installed().catch(() => undefined);
    if (!found) return previous; // could not tell whose it was: the mark stays for the next page
    owner = crashOwner(undefined, found);
  }
  if (owner) history.recordCrash(owner, previous.stage);
  guard.settle();
  return owner ? { model: owner, stage: previous.stage } : previous;
}

/** The device history, with the previous page's crash recorded in it once (shared with the fake). */
export function fitHistoryOnce(
  guard: Pick<CrashGuard, "previous" | "settle">,
  installed: () => Promise<AsrModelId[]>,
): { readonly ready: Promise<FitHistory>; readonly previous: PreviousCrash | undefined } {
  const history = createFitHistory(localStorage);
  const state: { ready: Promise<FitHistory>; previous: PreviousCrash | undefined } = {
    previous: undefined,
    ready: Promise.resolve(history),
  };
  state.ready = settleCrash(guard, history, installed).then((previous) => {
    state.previous = previous;
    return history;
  });
  return state;
}
