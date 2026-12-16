// FSRS scheduling (ts-fsrs) over the app's stored card shape. Pure: no storage, no clock reads.
import type { Card } from "@lumiglot/core";
import { type Card as FsrsCard, fsrs, type State } from "ts-fsrs";

/** 1 again, 2 hard, 3 good, 4 easy. */
export type Grade = 1 | 2 | 3 | 4;

const STATES = ["new", "learning", "review", "relearning"] as const;
const DAY_MS = 86_400_000;
const scheduler = fsrs();

/** A card that is due immediately and has never been reviewed. */
export function newCard(id: string, now: number): Card {
  return { id, due: now, stability: 0, difficulty: 0, reps: 0, lapses: 0, state: "new" };
}

export function isDue(card: Card, now: number): boolean {
  return card.due <= now;
}

function toFsrs(card: Card): FsrsCard {
  const last = card.lastReview;
  return {
    due: new Date(card.due),
    stability: card.stability,
    difficulty: card.difficulty,
    scheduled_days: last === undefined ? 0 : Math.max(0, Math.round((card.due - last) / DAY_MS)),
    learning_steps: card.learningSteps ?? 0,
    reps: card.reps,
    lapses: card.lapses,
    state: STATES.indexOf(card.state) as State,
    ...(last === undefined ? {} : { last_review: new Date(last) }),
  };
}

/** The card after answering with `grade` at `now`. The input is not modified. */
export function reviewCard(card: Card, grade: Grade, now: number): Card {
  const next = scheduler.next(toFsrs(card), new Date(now), grade).card;
  return {
    id: card.id,
    due: next.due.getTime(),
    stability: next.stability,
    difficulty: next.difficulty,
    reps: next.reps,
    lapses: next.lapses,
    state: STATES[next.state] as Card["state"],
    lastReview: now,
    learningSteps: next.learning_steps,
  };
}
