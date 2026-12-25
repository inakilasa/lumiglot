import { describe, expect, it } from "vitest";
import { trackId, wireLines } from "./track-wire";

const cue = (id: string, startMs: number, endMs: number, text: string) => ({
  id,
  startMs,
  endMs,
  text,
});

describe("wireLines", () => {
  it("keeps times and text, adds the native line on at the same moment", () => {
    const lines = wireLines(
      [cue("1", 1_000, 3_000, "Hello"), cue("2", 5_000, 6_000, "Bye")],
      [cue("a", 900, 3_100, " Hola ")],
    );
    expect(lines).toEqual([
      { s: 1_000, e: 3_000, text: "Hello", n: "Hola" },
      { s: 5_000, e: 6_000, text: "Bye" },
    ]);
  });

  it("clamps bad times and cuts long text", () => {
    const [line] = wireLines([cue("1", -50, Number.NaN, "x".repeat(2_000))]);
    expect(line).toEqual({ s: 0, e: 0, text: "x".repeat(1_000) });
  });
});

describe("trackId", () => {
  it("changes when an offset moves the lines, not otherwise", async () => {
    const a = wireLines([cue("1", 1_000, 2_000, "Hi")]);
    const b = wireLines([cue("1", 1_500, 2_500, "Hi")]);
    expect(await trackId("en", a)).toBe(
      await trackId("en", wireLines([cue("9", 1_000, 2_000, "Hi")])),
    );
    expect(await trackId("en", a)).not.toBe(await trackId("en", b));
    expect(await trackId("en", a)).not.toBe(await trackId("fr", a));
    expect((await trackId("en", a)).length).toBeLessThanOrEqual(64);
  });
});
