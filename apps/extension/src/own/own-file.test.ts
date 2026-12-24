import { describe, expect, it } from "vitest";
import { OWN_LIMITS } from "../shared/own-subs";
import { cleanName, decodeText, parseOwnText, readOwnFile } from "./own-file";

const SRT =
  "1\n00:00:01,000 --> 00:00:02,500\n<b>Hola</b> <script>x</script>\n\n2\n00:00:03,000 --> 00:00:04,000\nAdiós\n";

describe("own subtitle file", () => {
  it("parses an .srt into plain cues", async () => {
    const result = await readOwnFile(new File([SRT], "peli\u202e.srt"));
    expect(result.ok && result.cues.map((c) => c.text)).toEqual(["Hola x", "Adiós"]);
    expect(result.ok && result.name).toBe("peli.srt");
  });

  it("refuses large, empty and non-subtitle files", async () => {
    const big = new File([new Uint8Array(OWN_LIMITS.maxFileBytes + 1)], "a.srt");
    expect(await readOwnFile(big)).toEqual({ ok: false, problem: "tooLarge" });
    expect(await readOwnFile(new File([], "a.srt"))).toEqual({ ok: false, problem: "empty" });
    expect(parseOwnText("hello world")).toEqual({ ok: false, problem: "notSubtitles" });
  });

  it("reads Windows-1252 text and cleans names", () => {
    expect(decodeText(new Uint8Array([0x61, 0xf1, 0x6f]))).toBe("año");
    expect(cleanName("\u0000\u0007")).toBe("—");
    expect(cleanName("x".repeat(500))).toHaveLength(OWN_LIMITS.maxName);
  });
});
