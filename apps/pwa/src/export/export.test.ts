import type { StoredTrack } from "@lumiglot/core";
import { describe, expect, it, vi } from "vitest";
import { groupsFromTrack } from "./groups";
import { makeTvFile, shiftMap } from "./make-file";
import { exportBlock, exportRefusal } from "./policy";
import { saveTextFile } from "./save-file";
import { defaultKind } from "./useTvExport";

const track = (provider: string, nativeProvider?: string): StoredTrack => ({
  id: "t",
  lang: "en",
  source: { provider, ref: "a.srt" },
  title: "My Film",
  createdAt: 0,
  cues: [
    { id: "1", startMs: 1000, endMs: 3000, text: "Hello there" },
    { id: "2", startMs: 4000, endMs: 6000, text: "Bye" },
    { id: "3", startMs: 7000, endMs: 8000, text: "Alone" },
  ],
  ...(nativeProvider
    ? {
        native: {
          lang: "es",
          source: { provider: nativeProvider, ref: "b.srt" },
          offsetMs: 0,
          createdAt: 0,
          lines: [
            { primaryIds: ["1"], native: ["Hola"], confidence: 1 },
            { primaryIds: ["2"], native: ["Adiós"], confidence: 1 },
          ],
        },
      }
    : {}),
});

describe("policy", () => {
  it("only offers files for the user's own uploads", () => {
    expect(exportRefusal(track("manual"), "wordsOnly")).toBeNull();
    expect(exportRefusal(track("opensubtitles"), "wordsOnly")).toBe("provider");
    expect(exportRefusal(track("manual", "opensubtitles"), "dual")).toBe("nativeProvider");
    expect(exportRefusal(track("manual", "opensubtitles"), "originalPlusWords")).toBeNull();
  });
});

describe("exportBlock", () => {
  const ok = { glossLangOk: true, wordsReady: true };
  it("says what is missing, in order", () => {
    expect(exportBlock(track("opensubtitles"), "dual", ok)).toBe("refused.provider");
    expect(exportBlock(track("manual"), "dual", ok)).toBe("needNative");
    expect(exportBlock(track("manual"), "wordsOnly", { ...ok, glossLangOk: false })).toBe(
      "needSpanish",
    );
    expect(exportBlock(track("manual"), "wordsOnly", { ...ok, wordsReady: false })).toBe(
      "needWords",
    );
    expect(exportBlock(track("manual"), "wordsOnly", ok)).toBeNull();
    expect(exportBlock(track("manual", "manual"), "dual", ok)).toBeNull();
  });
});

describe("groups and file", () => {
  it("pairs native lines and keeps unpaired cues", () => {
    const groups = groupsFromTrack(track("manual", "manual"), "dual");
    expect(groups.map((g) => g.native)).toEqual([["Hola"], ["Adiós"], []]);
  });

  it("makes a dual file with a sanitised name and a preview", () => {
    const file = makeTvFile(track("manual", "manual"), "dual", null, 0);
    expect(file.name).toBe("My Film.en.srt");
    expect(file.text).toContain("Hello there\nHola");
    expect(file.count).toBe(3);
    expect(file.preview).toHaveLength(3);
  });

  it("applies the shift in seconds", () => {
    expect(shiftMap(0)).toBeUndefined();
    expect(shiftMap(Number.NaN)).toBeUndefined();
    expect(shiftMap(2.5)).toEqual({ scale: 1, offsetMs: 2500 });
    expect(shiftMap(99_999)?.offsetMs).toBe(3_600_000);
    expect(makeTvFile(track("manual"), "dual", null, 10).text).toContain("00:00:11,000");
  });

  it("defaults to the kind the learner already uses", () => {
    expect(defaultKind("hardWords", true)).toBe("originalPlusWords");
    expect(defaultKind("native", true)).toBe("dual");
    expect(defaultKind(undefined, false)).toBe("originalPlusWords");
  });
});

describe("saveTextFile", () => {
  it("shares when the browser accepts files", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    const download = vi.fn();
    const out = await saveTextFile("a.srt", "x", { canShare: () => true, share }, download);
    expect(out).toBe("shared");
    expect(download).not.toHaveBeenCalled();
  });

  it("downloads when files cannot be shared or sharing fails", async () => {
    const download = vi.fn();
    expect(await saveTextFile("a.srt", "x", {}, download)).toBe("downloaded");
    const share = vi.fn().mockRejectedValue(new Error("nope"));
    expect(await saveTextFile("a.srt", "x", { canShare: () => true, share }, download)).toBe(
      "downloaded",
    );
  });

  it("retries with plain text when the browser refuses the subtitle type", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    const canShare = vi.fn((data: ShareData) => data.files?.[0]?.type === "text/plain");
    expect(await saveTextFile("a.srt", "x", { canShare, share }, vi.fn())).toBe("shared");
  });

  it("does nothing more when the user cancels the share sheet", async () => {
    const share = vi.fn().mockRejectedValue(new DOMException("x", "AbortError"));
    const download = vi.fn();
    expect(await saveTextFile("a.srt", "x", { canShare: () => true, share }, download)).toBe(
      "cancelled",
    );
    expect(download).not.toHaveBeenCalled();
  });
});
