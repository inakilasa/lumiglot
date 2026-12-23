import { type AsrModelId, MOONSHINE_TINY, ModelStoreError, WHISPER_TINY } from "@lumiglot/sync";
import { describe, expect, it } from "vitest";
import { asrState, errorCode, look } from "./asr-model-state";

const service = (installed: AsrModelId[], missing = 55) => ({
  installed: async () => installed,
  status: async () => ({ complete: false, missingBytes: missing }),
});

describe("look", () => {
  it("nothing installed, English film: offers Moonshine with what is missing", async () => {
    expect(await look(service([], 40), "en-US")).toEqual({
      offer: { id: MOONSHINE_TINY, family: "moonshine", bytes: 40 },
      others: [],
    });
  });

  it("Whisper installed, English film: uses Whisper and offers Moonshine beside it", async () => {
    const found = await look(service([WHISPER_TINY]), "en");
    expect(found.use).toBe(WHISPER_TINY);
    expect(found.offer?.id).toBe(MOONSHINE_TINY);
    expect(found.others).toEqual([]);
  });

  it("only Moonshine installed, Spanish film: offers Whisper, Moonshine stays deletable", async () => {
    const found = await look(service([MOONSHINE_TINY]), "es");
    expect(found.use).toBeUndefined();
    expect(found.offer?.id).toBe(WHISPER_TINY);
    expect(found.others).toEqual([MOONSHINE_TINY]);
  });

  it("both installed, English film: uses Moonshine, offers nothing, Whisper is the other", async () => {
    expect(await look(service([WHISPER_TINY, MOONSHINE_TINY]), "en")).toEqual({
      use: MOONSHINE_TINY,
      others: [WHISPER_TINY],
    });
  });
});

describe("asrState", () => {
  const downloading = { phase: "downloading", done: 1, total: 2 } as const;

  it("checking until the first look, unless a failure came first", () => {
    expect(asrState(null, null)).toEqual({ phase: "checking" });
    expect(asrState(null, { phase: "error", error: "unavailable" }).phase).toBe("error");
  });

  it("ready while a model is usable, even during a download beside it", () => {
    expect(asrState({ use: WHISPER_TINY, others: [] }, downloading)).toEqual({ phase: "ready" });
  });

  it("absent, downloading or failed when nothing usable is installed", () => {
    expect(asrState({ others: [] }, null)).toEqual({ phase: "absent" });
    expect(asrState({ others: [MOONSHINE_TINY] }, downloading)).toEqual(downloading);
  });
});

describe("errorCode", () => {
  it("maps store failures to storage or network, anything else to unavailable", () => {
    expect(errorCode(new ModelStoreError("quota", "a", "full"))).toBe("storage");
    expect(errorCode(new ModelStoreError("http", "a", "404"))).toBe("network");
    expect(errorCode(new Error("x"))).toBe("unavailable");
  });
});
