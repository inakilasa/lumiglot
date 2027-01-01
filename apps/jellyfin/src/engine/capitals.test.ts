import { describe, expect, it } from "vitest";
import { wordCards } from "../shared/word-cards";
import { addCards, inCapitals, withCapitals } from "./capitals";

const word = (key: string, gloss: string) => ({ key, surface: key, gloss });
const line = (startMs: number, text: string, ...words: ReturnType<typeof word>[]) => ({
  id: String(startMs),
  startMs,
  endMs: startMs + 2_000,
  text,
  native: "",
  words,
});
const lines = [
  line(0, "The dusty road.", word("dusty", "polvoriento, sucio")),
  line(3_000, "Take the lantern!", word("lantern", "farol")),
  line(6_000, "Hurry up."),
  line(8_000, "A narrow strait.", word("strait", "estrecho")),
];
const cards = wordCards(lines);
const texts = withCapitals(lines, cards);
const said = lines.map((l, i) => ({ ...l, text: texts[i] ?? "" }));
const at = (ms: number) =>
  addCards(said, cards).find((cue) => cue.startMs <= ms && ms < cue.endMs)?.text;

describe("plain subtitles with hard words", () => {
  it("writes the word in capitals and its meaning on its own line", () => {
    expect(at(0)).toBe("The DUSTY road.\nDUSTY = polvoriento, sucio");
  });

  it("keeps the meaning in the silence and under the next lines", () => {
    expect(at(2_500)).toBe("DUSTY = polvoriento, sucio");
    expect(at(3_000)).toBe("Take the LANTERN!\nDUSTY = polvoriento, sucio\nLANTERN = farol");
    expect(at(6_500)).toBe("Hurry up.\nDUSTY = polvoriento, sucio\nLANTERN = farol");
  });

  it("drops the oldest for a third, and the others at ten seconds", () => {
    expect(at(8_000)).toBe("A narrow STRAIT.\nLANTERN = farol\nSTRAIT = estrecho");
    expect(at(13_000)).toBe("STRAIT = estrecho");
    expect(at(18_000)).toBeUndefined();
  });

  it("keeps explaining new words while another is repeated in every line", () => {
    const many = Array.from({ length: 30 }, (_, i) =>
      line(i * 2_000, `dusty w${i}x`, word("dusty", "sucio"), word(`w${i}x`, "nuevo")),
    );
    const shown = addCards([], wordCards(many));
    const late = shown.find((cue) => cue.startMs <= 40_000 && 40_000 < cue.endMs);
    expect(late?.text).toContain("W20X = nuevo");
  });

  it("gives players subtitles in order that never overlap nor blink", () => {
    const cues = addCards(said, cards);
    cues.forEach((cue, i) => {
      expect(cue.endMs - cue.startMs).toBeGreaterThanOrEqual(200);
      expect(cue.startMs).toBeGreaterThanOrEqual(cues[i - 1]?.endMs ?? 0);
    });
  });

  it("puts whole expressions in capitals, and only the words asked for", () => {
    expect(inCapitals("They gave up at dawn.", [word("gave up", "x")])).toBe(
      "They GAVE UP at dawn.",
    );
    expect(inCapitals("They gave up.", [])).toBe("They gave up.");
  });
});
