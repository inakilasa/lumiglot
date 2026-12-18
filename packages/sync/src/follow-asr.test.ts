import type { Cue } from "@lumiglot/core";
import { describe, expect, it } from "vitest";
import {
  hypothesisQuestion,
  judgeHypotheses,
  minHypothesisGapMs,
  strongPick,
  verdictName,
} from "./follow-asr";

// M5-T4e: which of two follow-loop hypotheses the words heard belong to.

const cues: Cue[] = [
  { id: "1", startMs: 40_000, endMs: 44_000, text: "Where are my keys, nobody told me." },
  { id: "2", startMs: 100_000, endMs: 104_000, text: "The train leaves at nine tomorrow." },
  { id: "3", startMs: 500_000, endMs: 504_000, text: "Bring the blanket before winter." },
];

const question = (starts: number[]) =>
  hypothesisQuestion(new Float32Array(0), 50_000, 8_000, starts, 600_000);

describe("hypothesisQuestion", () => {
  it("puts decoys over the whole film, ≥ 30 s from every hypothesis", () => {
    const q = question([37_000, 97_000]);
    expect(q.starts).toEqual([37_000, 97_000]);
    expect(q.persistent).toEqual(q.starts);
    expect(q.decoys.length).toBeGreaterThan(15);
    for (const d of q.decoys)
      for (const s of q.starts) expect(Math.abs(d - s)).toBeGreaterThan(30_000);
    expect(Math.max(...q.decoys)).toBeGreaterThan(500_000);
  });
});

describe("judgeHypotheses", () => {
  it("picks the hypothesis whose cues hold the words (index in the order given)", () => {
    const q = question([37_000, 97_000]);
    const v = judgeHypotheses(q, "the train leaves at nine", cues);
    expect(v).toEqual({ kind: "pick", index: 1, score: 1 });
    expect(verdictName(v)).toBe("other");
    expect(strongPick(v)).toBe(true);
    expect(verdictName(judgeHypotheses(q, "where are my keys nobody", cues))).toBe("clock");
  });

  it("refutes both when enough different words fit neither", () => {
    const v = judgeHypotheses(
      question([37_000, 97_000]),
      "completely unrelated sentence here",
      cues,
    );
    expect(v.kind).toBe("refuted");
    expect(verdictName(v)).toBe("refuted");
  });

  it("does not pick when a decoy explains the words: refuted (neither hypothesis fits)", () => {
    // Cue 3 is far from both hypotheses: a decoy scores it, the hypotheses do not.
    const v = judgeHypotheses(question([37_000, 97_000]), "bring the blanket before winter", cues);
    expect(v.kind).toBe("refuted");
  });

  it("abstains on too few different words (Whisper loops on noise) or a tie", () => {
    expect(judgeHypotheses(question([37_000, 97_000]), "you you you you", cues).kind).toBe(
      "abstain",
    );
    expect(judgeHypotheses(question([37_000, 97_000]), "the", cues).kind).toBe("abstain");
    // Both windows hold cue 2: text cannot tell them apart.
    expect(judgeHypotheses(question([97_000, 98_000]), "the train leaves at nine", cues).kind).toBe(
      "abstain",
    );
  });

  it("a weak pick (score < 0.8) is not strong", () => {
    const v = judgeHypotheses(question([37_000, 97_000]), "the train leaves at noon sharp", cues);
    expect(v.kind).toBe("pick");
    expect(strongPick(v)).toBe(false);
  });
});

describe("minHypothesisGapMs", () => {
  it("is the window plus the matcher's slack on both sides", () => {
    expect(minHypothesisGapMs(8_000)).toBe(12_000);
  });
});
