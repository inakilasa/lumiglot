import { type Lexeme, lexemeSchema } from "@lumiglot/core";
import { describe, expect, it } from "vitest";
import {
  applyEvidence,
  EXPOSURE_CAP,
  isLikelyUnknown,
  KNOWN_THRESHOLD,
  type KnownWordProfile,
  lexemeMap,
  MAX_EVIDENCE,
  type WordEvidence,
} from "./known-words";

const ctx = { lang: "en", lemma: "Rabbit", now: 5 };

function run(events: WordEvidence[], start?: Lexeme): Lexeme | undefined {
  let lexeme = start;
  events.forEach((event, i) => {
    lexeme = applyEvidence(lexeme, event, { ...ctx, now: i + 1 });
  });
  return lexeme;
}

const ranks = new Map([
  ["the", 1],
  ["rabbit", 5_000],
]);

function profile(rows: Lexeme[], level: KnownWordProfile["level"] = "B1"): KnownWordProfile {
  return { level, lexemes: lexemeMap("en", rows), frequencyRank: (l) => ranks.get(l) };
}

describe("applyEvidence", () => {
  it("creates a valid lexeme keyed by the lower-case lemma", () => {
    const lexeme = applyEvidence(undefined, { kind: "exposure" }, ctx);
    expect(lexeme).toEqual({
      id: "en:rabbit",
      lang: "en",
      lemma: "rabbit",
      status: "new",
      evidence: 1,
      updatedAt: 5,
    });
    expect(lexemeSchema.safeParse(lexeme).success).toBe(true);
  });

  it("does not mutate the current lexeme", () => {
    const before = run([{ kind: "exposure" }]);
    const copy = structuredClone(before);
    applyEvidence(before, { kind: "review", grade: 4 }, ctx);
    expect(before).toEqual(copy);
  });

  it("never reaches known from exposure alone", () => {
    const lexeme = run(Array.from({ length: 50 }, () => ({ kind: "exposure" }) as const));
    expect(lexeme?.evidence).toBe(EXPOSURE_CAP);
    expect(lexeme?.status).toBe("new");
  });

  it("moves through learning to known with successful reviews", () => {
    expect(run([{ kind: "review", grade: 3 }])?.status).toBe("learning");
    const known = run([3, 3, 4].map((grade) => ({ kind: "review", grade }) as WordEvidence));
    expect(known?.evidence).toBe(11);
    expect(known?.status).toBe("known");
  });

  it("combines exposure with a review", () => {
    const events: WordEvidence[] = Array.from({ length: 7 }, () => ({ kind: "exposure" }));
    expect(run([...events, { kind: "review", grade: 3 }])?.status).toBe("known");
  });

  it("halves evidence and returns to learning on a failed review", () => {
    const lexeme = run([
      { kind: "placement", known: true },
      { kind: "review", grade: 1 },
    ]);
    expect(lexeme).toMatchObject({ status: "learning", evidence: KNOWN_THRESHOLD / 2 });
  });

  it("caps evidence", () => {
    const events = Array.from({ length: 40 }, () => ({ kind: "review", grade: 4 }) as const);
    expect(run(events)?.evidence).toBe(MAX_EVIDENCE);
  });

  it("uses placement results unless the learner marked the word", () => {
    expect(run([{ kind: "placement", known: true }])?.status).toBe("known");
    const unknown = run([{ kind: "exposure" }, { kind: "placement", known: false }]);
    expect(unknown).toMatchObject({ status: "new", evidence: 0 });
    const marked = run([
      { kind: "mark", status: "learning" },
      { kind: "placement", known: true },
      { kind: "exposure" },
    ]);
    expect(marked).toMatchObject({ status: "learning", evidence: 0, explicit: true, updatedAt: 1 });
  });

  it("lets a hand mark override everything and only a mark undo ignored", () => {
    const known = run([
      { kind: "review", grade: 1 },
      { kind: "mark", status: "known" },
    ]);
    expect(known).toMatchObject({ status: "known", evidence: KNOWN_THRESHOLD, explicit: true });
    const ignored = run([
      { kind: "mark", status: "ignored" },
      { kind: "review", grade: 1 },
      { kind: "placement", known: false },
    ]);
    expect(ignored?.status).toBe("ignored");
    const back = run([{ kind: "mark", status: "learning" }], ignored);
    expect(back?.status).toBe("learning");
  });

  it("lets a review replace a hand mark", () => {
    const lexeme = run([
      { kind: "mark", status: "known" },
      { kind: "review", grade: 1 },
    ]);
    expect(lexeme).toMatchObject({ status: "learning", explicit: false });
  });
});

describe("isLikelyUnknown", () => {
  it("guesses from frequency rank and level when nothing is stored", () => {
    expect(isLikelyUnknown("the", profile([]))).toBe(false);
    expect(isLikelyUnknown("rabbit", profile([]))).toBe(true);
    expect(isLikelyUnknown("rabbit", profile([], "B2"))).toBe(false);
    expect(isLikelyUnknown("zyzzyva", profile([], "C2"))).toBe(true);
    expect(isLikelyUnknown("  ", profile([]))).toBe(false);
  });

  it("trusts stored status over frequency", () => {
    const at = (status: Lexeme["status"], lemma: string) =>
      applyEvidence(undefined, { kind: "mark", status }, { lang: "en", lemma, now: 1 });
    expect(isLikelyUnknown("Rabbit", profile([at("known", "rabbit")]))).toBe(false);
    expect(isLikelyUnknown("rabbit", profile([at("ignored", "rabbit")]))).toBe(false);
    expect(isLikelyUnknown("the", profile([at("learning", "the")]))).toBe(true);
    expect(isLikelyUnknown("the", profile([at("new", "the")]))).toBe(true);
  });

  it("treats placement-unknown as unknown but exposure-only rows as a frequency guess", () => {
    const the = (event: WordEvidence) =>
      applyEvidence(undefined, event, { lang: "en", lemma: "the", now: 1 });
    expect(isLikelyUnknown("the", profile([the({ kind: "placement", known: false })]))).toBe(true);
    expect(isLikelyUnknown("the", profile([the({ kind: "exposure" })]))).toBe(false);
  });

  it("ignores lexemes of other languages", () => {
    const fr = { ...(run([{ kind: "mark", status: "known" }]) as Lexeme), lang: "fr" };
    expect(isLikelyUnknown("rabbit", profile([fr]))).toBe(true);
  });
});
