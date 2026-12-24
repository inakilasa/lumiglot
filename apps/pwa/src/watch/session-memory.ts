// Small in-memory memory for this browser session (M7d-T1): what was already spent or chosen per title.
// Bounded so a long session cannot grow it; nothing here is persisted.
import type { SubtitleCandidate } from "@lumiglot/core";
import { type Budget, newBudget } from "./auto-pick";
import { createBoundedMap } from "./bounded-map";

const budgets = createBoundedMap<Budget>();
const choices = createBoundedMap<{ lang: string; candidate: SubtitleCandidate | null }>();

/** The downloads this title may still spend automatically; survives back/forward and re-renders. */
export function budgetFor(titleKey: string): Budget {
  const known = budgets.get(titleKey);
  if (known) return known;
  const fresh = newBudget();
  budgets.set(titleKey, fresh);
  return fresh;
}

export const rememberedChoice = (titleKey: string) => choices.get(titleKey);
export const rememberChoice = (
  titleKey: string,
  choice: { lang: string; candidate: SubtitleCandidate | null },
) => choices.set(titleKey, choice);
export function forgetSession(): void {
  budgets.clear();
  choices.clear();
}
