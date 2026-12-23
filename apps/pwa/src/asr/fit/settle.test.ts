import { type AsrModelId, MOONSHINE_TINY, WHISPER_TINY } from "@lumiglot/sync";
import { describe, expect, it, vi } from "vitest";
import { createFitHistory } from "./history";
import { settleCrash } from "./settle";

const memory = () => {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
  };
};

describe("settleCrash: the previous page's mark goes into the device history once", () => {
  it("a legacy (stage-only) mark with Whisper installed is recorded on Whisper, then removed", async () => {
    const history = createFitHistory(memory());
    const guard = { previous: () => ({ stage: "session" as const }), settle: vi.fn() };
    const previous = await settleCrash(guard, history, async () => [MOONSHINE_TINY, WHISPER_TINY]);
    expect(previous).toEqual({ model: WHISPER_TINY, stage: "session" });
    expect(history.view()).toEqual({ [WHISPER_TINY]: { crashed: "session" } });
    expect(guard.settle).toHaveBeenCalledOnce();
  });

  it("a mark naming Moonshine goes to Moonshine; no mark: nothing recorded", async () => {
    const history = createFitHistory(memory());
    const named = {
      previous: () => ({ model: MOONSHINE_TINY as AsrModelId, stage: "load" as const }),
      settle: vi.fn(),
    };
    await settleCrash(named, history, async () => []);
    expect(history.view()).toEqual({ [MOONSHINE_TINY]: { crashed: "load" } });
    const none = { previous: () => undefined, settle: vi.fn() };
    expect(await settleCrash(none, createFitHistory(memory()), async () => [])).toBeUndefined();
    expect(none.settle).not.toHaveBeenCalled();
  });

  it("a legacy mark stays when the installed models cannot be read (no crash lost)", async () => {
    const history = createFitHistory(memory());
    const guard = { previous: () => ({ stage: "load" as const }), settle: vi.fn() };
    await settleCrash(guard, history, () => Promise.reject(new Error("storage")));
    expect(guard.settle).not.toHaveBeenCalled();
    expect(history.view()).toEqual({});
  });
});
