import { parseSubtitles } from "@lumiglot/subtitles";
import { describe, expect, it } from "vitest";
import { addTranslations, EMPTY_ROW, tvTranslations } from "./translations";

const line = (startMs: number, endMs: number, text: string, native: string) => ({
  id: String(startMs),
  startMs,
  endMs,
  text,
  native,
  words: [],
});
type Lines = ReturnType<typeof line>[];
const made = (lines: Lines) => addTranslations(lines, tvTranslations(lines));
const at = (lines: Lines, ms: number) =>
  made(lines).find((cue) => cue.startMs <= ms && ms < cue.endMs)?.text;

describe("two languages in plain subtitles", () => {
  const talk = [
    line(0, 2_000, "I can't let you go.", "No puedo dejarte ir."),
    line(2_500, 4_500, "You have to trust me.", "Tienes que confiar en mí."),
    line(5_000, 6_000, "Why?", "¿Por qué?"),
  ];

  it("puts an empty row between the line and its translation", () => {
    expect(at(talk, 0)).toBe(`I can't let you go.\n${EMPTY_ROW}\n– No puedo dejarte ir.`);
  });

  it("keeps the translation four seconds after its line, alone in a silence", () => {
    const [only] = talk as [Lines[number]];
    expect(at([only], 2_000)).toBe("– No puedo dejarte ir.");
    expect(at([only], 5_999)).toBe("– No puedo dejarte ir.");
    expect(at([only], 6_000)).toBeUndefined();
  });

  it("shows the one before and this one, and a third takes the oldest away", () => {
    expect(at(talk, 2_500)).toBe(
      `You have to trust me.\n${EMPTY_ROW}\n– No puedo dejarte ir.\n– Tienes que confiar en mí.`,
    );
    expect(at(talk, 5_000)).toBe(`Why?\n${EMPTY_ROW}\n– Tienes que confiar en mí.\n– ¿Por qué?`);
  });

  it("says once a translation that several lines share", () => {
    const shared = "Ve a casa y espérame allí.";
    const lines = [line(0, 1_000, "Go home", shared), line(1_000, 2_000, "and wait.", shared)];
    expect(at(lines, 1_500)).toBe(`and wait.\n${EMPTY_ROW}\n– ${shared}`);
    expect(at(lines, 5_500)).toBe(`– ${shared}`);
  });

  it("keeps who says what, and joins the rows of one speaker", () => {
    expect(at([line(0, 1_000, "a", "-No.\n- Claro que sí,\ntonto.")], 0)).toBe(
      `a\n${EMPTY_ROW}\n– No.\n– Claro que sí, tonto.`,
    );
  });

  it("never fills the screen: four rows of translation at most, and nothing is lost", () => {
    const long = Array.from({ length: 30 }, (_, i) => `palabra${i}`).join(" ");
    const cues = made([line(0, 9_000, "Hm.", long), line(9_100, 10_000, "Yes.", long)]);
    for (const cue of cues) {
      const below = cue.text.split("\n").filter((row) => !/^(Hm|Yes)\.$/.test(row));
      expect(below.filter((row) => row !== EMPTY_ROW).length).toBeLessThanOrEqual(4);
    }
    const all = cues.map((cue) => cue.text).join("\n");
    for (let i = 0; i < 30; i++) expect(all).toMatch(new RegExp(`palabra${i}\\b`));
  });

  it("takes no orders from the text, and survives being read again", () => {
    const text = at([line(0, 1_000, "Hi", "<b>Ho\u200bla</b> {\\an8}\n\n--> 5")], 0);
    expect(text).toBe(`Hi\n${EMPTY_ROW}\n– Hola → 5`);
    const srt = `1\n00:00:00,000 --> 00:00:01,000\n${text}\n`;
    expect(parseSubtitles(srt).cues).toHaveLength(1);
  });
});
