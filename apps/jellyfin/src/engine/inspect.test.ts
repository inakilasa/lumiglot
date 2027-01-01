import { serializeSrt } from "@lumiglot/subtitles";
import { describe, expect, it } from "vitest";
import { inspect, sample } from "./inspect";

/** Lines at uneven times, as in a film. */
const track = (moveMs: number, step = 7) =>
  serializeSrt(
    Array.from({ length: 80 }, (_, i) => {
      const startMs = 30_000 + i * 4_000 + ((i * i * step) % 13) * 230 + moveMs;
      return { id: String(i), startMs, endMs: startMs + 1_500, text: `line ${i}` };
    }),
  );

describe("inspect", () => {
  it("tells how far a downloaded file is from the film's own track", () => {
    const { lines, offsetMs } = inspect(track(-6_200), track(0));
    expect(lines).toBe(80);
    expect(offsetMs).toBeCloseTo(6_200, -2);
  });

  it("does not move a file that fits, that cannot be compared, or that is from another film", () => {
    expect(inspect(track(120), track(0)).offsetMs).toBe(0);
    expect(inspect(track(-6_200), "").offsetMs).toBe(0);
    const other = serializeSrt(
      Array.from({ length: 30 }, (_, i) => {
        const startMs = 100_000 + i * i * 977;
        return { id: String(i), startMs, endMs: startMs + 900, text: "x" };
      }),
    );
    expect(inspect(other, track(0)).offsetMs).toBe(0);
  });

  it("finds no lines in something that is not a subtitle file", () => {
    expect(inspect("<html>Not found</html>", "")).toEqual({ lines: 0, offsetMs: 0 });
  });
});

describe("sample", () => {
  it("shows lines from the middle", () => {
    expect(sample(track(0))).toEqual(["line 38", "line 39", "line 40", "line 41"]);
    expect(sample("nothing")).toEqual([]);
  });
});
