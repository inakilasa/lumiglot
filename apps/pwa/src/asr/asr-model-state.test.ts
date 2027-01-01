import { type AsrModelId, MOONSHINE_TINY, ModelStoreError, WHISPER_TINY } from "@lumiglot/sync";
import { describe, expect, it } from "vitest";
import { asrState, errorCode, type Installed, look } from "./asr-model-state";
import type { DeviceFacts } from "./fit/estimate";
import { createFitHistory, type FitHistory } from "./fit/history";

const memoryStorage = () => {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
  };
};
const service = (
  installed: AsrModelId[],
  missing = 55,
  history: FitHistory = createFitHistory(memoryStorage()),
) => ({
  installed: async () => installed,
  status: async () => ({ complete: false, missingBytes: missing }),
  history: async () => history,
});

const desktop: DeviceFacts = { platform: "desktop", memoryGb: 8, cores: 8, sliceMs: 5.2 };

describe("look", () => {
  it("nothing installed, English film: offers Moonshine with what is missing", async () => {
    const found = await look(service([], 40), "en-US", desktop);
    expect(found.offer).toEqual({ id: MOONSHINE_TINY, family: "moonshine", bytes: 40 });
    expect(found.use).toBeUndefined();
    expect(found.choice.reason).toBe("best");
  });

  it("Whisper installed, English film: uses Whisper and offers Moonshine beside it", async () => {
    const found = await look(service([WHISPER_TINY]), "en", desktop);
    expect(found.use).toBe(WHISPER_TINY);
    expect(found.offer?.id).toBe(MOONSHINE_TINY);
    expect(found.others).toEqual([]);
  });

  it("only Moonshine installed, Portuguese film: offers Whisper, Moonshine stays deletable", async () => {
    const found = await look(service([MOONSHINE_TINY]), "pt", desktop);
    expect(found.use).toBeUndefined();
    expect(found.offer?.id).toBe(WHISPER_TINY);
    expect(found.others).toEqual([MOONSHINE_TINY]);
  });

  it("reads the device history: a crashed model is skipped, a manual choice counts", async () => {
    const history = createFitHistory(memoryStorage());
    history.recordCrash(MOONSHINE_TINY, "session");
    const both: AsrModelId[] = [WHISPER_TINY, MOONSHINE_TINY];
    const found = await look(service(both, 0, history), "en", desktop);
    expect(found.use).toBe(WHISPER_TINY);
    history.setManual("en", "none");
    expect((await look(service(both, 0, history), "en", desktop)).use).toBeUndefined();
  });
});

const seen = (over: Partial<Installed>): Installed => ({
  choice: { reason: "none-fits", candidates: [], others: [] },
  device: desktop,
  others: [],
  ...over,
});

describe("asrState", () => {
  const downloading = { phase: "downloading", done: 1, total: 2 } as const;

  it("checking until the first look, unless a failure came first", () => {
    expect(asrState(null, null)).toEqual({ phase: "checking" });
    expect(asrState(null, { phase: "error", error: "unavailable" }).phase).toBe("error");
  });

  it("ready while a model is usable, even during a download beside it", () => {
    expect(asrState(seen({ use: WHISPER_TINY }), downloading)).toEqual({ phase: "ready" });
  });

  it("absent, downloading or failed when nothing usable is installed", () => {
    expect(asrState(seen({}), null)).toEqual({ phase: "absent" });
    expect(asrState(seen({ others: [MOONSHINE_TINY] }), downloading)).toEqual(downloading);
  });
});

describe("errorCode", () => {
  it("maps store failures to storage or network, anything else to unavailable", () => {
    expect(errorCode(new ModelStoreError("quota", "a", "full"))).toBe("storage");
    expect(errorCode(new ModelStoreError("http", "a", "404"))).toBe("network");
    expect(errorCode(new Error("x"))).toBe("unavailable");
  });
});
