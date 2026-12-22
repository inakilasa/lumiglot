import type { Cue } from "@lumiglot/core";
import { describe, expect, it } from "vitest";
import { answerAsr, asrStarts, corroborate, decoyStarts, persistentPeaks } from "./asr-confirm";

const cues: Cue[] = [
  { id: "1", startMs: 40_000, endMs: 44_000, text: "Where are my keys, nobody told me." },
  { id: "2", startMs: 100_000, endMs: 104_000, text: "The train leaves at nine tomorrow." },
];

describe("asrStarts", () => {
  it("shifts window starts to the last asrMs of the aligned window", () => {
    const candidates = [
      { mediaStartMs: 0, score: 0.5, coarseScore: 0.5 },
      { mediaStartMs: 60_000, score: 0.4, coarseScore: 0.4 },
    ];
    expect(asrStarts(candidates, 45_000, 8_000)).toEqual([37_000, 97_000]);
  });
});

const question = {
  pcm: new Float32Array(0),
  windowMs: 8_000,
  starts: [37_000, 97_000],
  persistent: [37_000, 97_000],
  heardMs: 45_000,
  decoys: [] as number[],
};

describe("answerAsr", () => {
  it("returns the media time at the end of the window for the matching start", () => {
    const answer = answerAsr(question, "the train leaves at nine", cues);
    expect(answer.mediaEndMs).toBe(105_000);
    expect(answer.score).toBe(1);
    expect(answer.reason).toBe("chosen");
    expect(answer.words).toBe(5);
  });

  it("abstains (null) on too few words or unrelated text", () => {
    expect(answerAsr(question, "you", cues)).toMatchObject({
      mediaEndMs: null,
      reason: "few-words",
    });
    expect(answerAsr(question, "completely unrelated sentence here", cues)).toMatchObject({
      mediaEndMs: null,
      reason: "low-score",
    });
  });
});

describe("decoys", () => {
  it("spreads decoys over the range, away from every candidate", () => {
    expect(decoyStarts(0, 90_000, [], { count: 8, minDistanceMs: 30_000 })).toEqual([
      10_000, 20_000, 30_000, 40_000, 50_000, 60_000, 70_000, 80_000,
    ]);
    expect(decoyStarts(0, 90_000, [45_000], { count: 8, minDistanceMs: 30_000 })).toEqual([
      10_000, 80_000,
    ]);
    expect(decoyStarts(0, 0, [])).toEqual([]);
  });

  it("abstains when a decoy explains the words as well as the candidate", () => {
    const withDecoy = { ...question, starts: [97_000], persistent: [97_000], decoys: [37_000] };
    const both: Cue[] = [
      ...cues,
      { id: "3", startMs: 40_000, endMs: 44_000, text: "The train leaves at nine." },
    ];
    expect(answerAsr(withDecoy, "the train leaves at nine", both)).toMatchObject({
      mediaEndMs: null,
      reason: "low-margin",
    });
  });

  it("abstains when a decoy wins", () => {
    const decoyWins = { ...question, starts: [37_000], persistent: [37_000], decoys: [97_000] };
    expect(answerAsr(decoyWins, "the train leaves at nine", cues)).toMatchObject({
      mediaEndMs: null,
      reason: "decoy",
    });
  });
});

describe("persistence", () => {
  it("keeps peaks that were there last checkpoint, moved by the audio heard since", () => {
    const previous = { heardMs: 30_000, endsMs: [100_000, 500_000] };
    const now = { heardMs: 45_000, endsMs: [115_400, 900_000, 515_000 + 1_200] };
    expect(persistentPeaks(previous, now)).toEqual([115_400]);
    expect(persistentPeaks(undefined, now)).toEqual([]);
  });

  it("never confirms a candidate that is not persistent, even when the words match", () => {
    const fresh = { ...question, persistent: [37_000] };
    expect(answerAsr(fresh, "the train leaves at nine", cues)).toMatchObject({
      mediaEndMs: null,
      reason: "not-persistent",
    });
  });
});

describe("corroborate", () => {
  it("locks on a strong pick at once", () => {
    expect(corroborate({ mediaEndMs: 100_000, heardMs: 45_000, score: 0.9 }, undefined).lock).toBe(
      true,
    );
  });

  it("locks on a weak pick only when it repeats the previous one at the same film position", () => {
    const first = corroborate({ mediaEndMs: 100_000, heardMs: 45_000, score: 0.6 }, undefined);
    expect(first.lock).toBe(false);
    const same = { mediaEndMs: 110_300, heardMs: 55_000, score: 0.6 };
    expect(corroborate(same, first.pending).lock).toBe(true);
    const elsewhere = { mediaEndMs: 400_000, heardMs: 55_000, score: 0.6 };
    expect(corroborate(elsewhere, first.pending)).toEqual({
      lock: false,
      pending: { mediaEndMs: 400_000, heardMs: 55_000 },
    });
  });
});
