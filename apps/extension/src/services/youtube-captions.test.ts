import { describe, expect, it } from "vitest";
import { guessLanguage } from "./language-guess";
import { type CaptionSnapshot, cleanLines, createCaptionTrack } from "./youtube-captions";

const pop = (...lines: string[]): CaptionSnapshot => ({ lines, rolling: false });
const roll = (...lines: string[]): CaptionSnapshot => ({ lines, rolling: true });
const none = pop();
const texts = (track: ReturnType<typeof createCaptionTrack>) => track.cues().map((c) => c.text);

describe("pop-on captions", () => {
  it("makes one timed cue per line shown", () => {
    const track = createCaptionTrack();
    for (let t = 1_000; t <= 3_000; t += 100) track.ingest(pop("Hello there."), t);
    for (let t = 3_100; t <= 3_600; t += 100) track.ingest(none, t);
    for (let t = 4_000; t <= 5_000; t += 100) track.ingest(pop("Second", "line"), t);
    expect(track.cues()).toMatchObject([
      { text: "Hello there.", startMs: 1_000 },
      { text: "Second\nline", startMs: 4_000 },
    ]);
    const first = track.cues()[0];
    expect(first?.endMs).toBeGreaterThanOrEqual(3_000);
    expect(first?.endMs).toBeLessThan(4_000);
  });

  it("a short empty moment (a re-render) does not split a cue", () => {
    const track = createCaptionTrack();
    track.ingest(pop("Same line"), 1_000);
    track.ingest(none, 1_100);
    track.ingest(pop("Same line"), 1_200);
    expect(texts(track)).toEqual(["Same line"]);
  });

  it("the same line again after a seek is the same cue, not a duplicate", () => {
    const track = createCaptionTrack();
    track.ingest(pop("Repeat me"), 10_000);
    track.ingest(pop("Repeat me"), 11_000);
    track.jump();
    track.ingest(pop("Repeat me"), 10_400);
    expect(texts(track)).toEqual(["Repeat me"]);
  });

  it("cues stay sorted and do not overlap after jumping back", () => {
    const track = createCaptionTrack();
    track.ingest(pop("B"), 20_000);
    track.jump();
    track.ingest(pop("A"), 10_000);
    track.ingest(none, 12_000);
    track.ingest(none, 12_400);
    const [a, b] = track.cues();
    expect([a?.text, b?.text]).toEqual(["A", "B"]);
    expect(a && b && a.endMs < b.startMs).toBe(true);
  });

  it("a cue that is still on screen stays open while time passes", () => {
    const track = createCaptionTrack();
    for (let t = 0; t <= 8_000; t += 100) track.ingest(pop("Long one"), t);
    expect(track.cues()[0]?.endMs).toBeGreaterThanOrEqual(8_000);
  });
});

describe("rolling (auto-generated) captions", () => {
  it("a growing line is one cue and a scrolled line is not shown twice", () => {
    const track = createCaptionTrack();
    track.ingest(roll("so"), 1_000);
    track.ingest(roll("so today"), 1_300);
    track.ingest(roll("so today we"), 1_600);
    track.ingest(roll("so today we learn", "about"), 2_000);
    track.ingest(roll("so today we learn", "about cats"), 2_400);
    track.ingest(roll("about cats", "and dogs"), 3_000); // scrolled: "about cats" moves up
    track.ingest(roll("about cats", "and dogs too"), 3_300);
    expect(texts(track)).toEqual(["so today we learn", "about cats", "and dogs too"]);
    expect(new Set(texts(track)).size).toBe(texts(track).length);
  });

  it("is recognised from the scroll even when the page does not say rolling", () => {
    const track = createCaptionTrack();
    track.ingest(pop("one two", "three"), 1_000);
    track.ingest(pop("three", "four"), 2_000);
    track.ingest(pop("three", "four five"), 2_300);
    expect(texts(track).at(-1)).toBe("four five");
  });

  it("the cue shown at a time is the newest line, never two overlapping", () => {
    const track = createCaptionTrack();
    track.ingest(roll("a"), 0);
    track.ingest(roll("a", "b"), 1_000);
    track.ingest(roll("b", "c"), 2_000);
    const cues = track.cues();
    for (let i = 1; i < cues.length; i++) {
      expect((cues[i - 1]?.endMs ?? 0) < (cues[i]?.startMs ?? 0)).toBe(true);
    }
  });
});

describe("safety", () => {
  it("cleans control characters, whitespace and absurd sizes", () => {
    expect(cleanLines(["  a\u0000b \n c  ", "", "x".repeat(1_000)])[0]).toBe("a b c");
    expect(cleanLines(["x".repeat(1_000)])[0]).toHaveLength(300);
    expect(cleanLines(["1", "2", "3", "4", "5", "6"])).toHaveLength(4);
  });

  it("reset forgets everything", () => {
    const track = createCaptionTrack();
    track.ingest(pop("old"), 1_000);
    track.reset();
    expect(track.cues()).toEqual([]);
  });

  it("keeps a bounded number of cues", () => {
    const track = createCaptionTrack();
    for (let i = 0; i < 4_500; i++) track.ingest(pop(`line ${i}`), i * 1_000);
    expect(track.cues().length).toBeLessThanOrEqual(4_000);
  });
});

describe("language guess", () => {
  it("tells English from Spanish and French", () => {
    expect(
      guessLanguage(["You are with the people that you have", "and this is what they said"]),
    ).toBe("en");
    expect(
      guessLanguage(["Yo como una manzana por la mañana", "pero el niño está con los perros"]),
    ).toBe("es");
    expect(
      guessLanguage(["Je ne sais pas ce que vous voulez", "dans les rues pour nous et des amis"]),
    ).toBe("fr");
  });
  it("falls back to English when unclear", () => {
    expect(guessLanguage([])).toBe("en");
    expect(guessLanguage(["???"])).toBe("en");
  });
});
