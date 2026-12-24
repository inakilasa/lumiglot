// Small in-memory memory for this browser session (M7d-T1): what was already spent or chosen per title.
// Bounded so a long session cannot grow it; nothing here is persisted.
import type { SubtitleCandidate } from "@lumiglot/core";
import { type Budget, newBudget } from "./auto-pick";

const MAX_TITLES = 24;

export function createBoundedMap<V>(max = MAX_TITLES) {
  const entries = new Map<string, V>();
  return {
    get(key: string): V | undefined {
      const hit = entries.get(key);
      if (hit === undefined) return undefined;
      entries.delete(key);
      entries.set(key, hit);
      return hit;
    },
    set(key: string, value: V): void {
      entries.delete(key);
      entries.set(key, value);
      while (entries.size > max) {
        const oldest = entries.keys().next().value;
        if (oldest === undefined) break;
        entries.delete(oldest);
      }
    },
    clear: () => entries.clear(),
  };
}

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
