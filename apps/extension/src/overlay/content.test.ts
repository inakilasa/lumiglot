import type { Cue } from "@lumiglot/core";
import { describe, expect, it, vi } from "vitest";
import type { AdapterSession } from "../services/adapter";
import { DEFAULT_SETTINGS } from "../shared/settings";
import { createPresenter, type NoticeTexts } from "./content";
import type { DataClient } from "./data-client";

const cue = (text: string): Cue => ({ id: "1", startMs: 0, endMs: 10_000, text });
const notices: NoticeTexts = {
  noNativeTrack: "no-native",
  noDictionary: "no-dict",
  dictionaryFailed: "failed",
  dictionaryLoading: "loading",
  glossLangDiffers: "gloss-lang",
  captionsOff: "captions-off",
  noCaptions: "no-captions",
  live: "live",
  inFrame: "in-frame",
  unreadable: "unreadable",
  noSubtitles: "no-subtitles",
};

function session(native?: Cue[]): AdapterSession {
  return {
    id: "t",
    capabilities: { pause: true, seek: true },
    timeMs: () => 1_000,
    playing: () => false,
    videoElement: () => null,
    videoRect: () => null,
    cues: () => [cue("I run home.")],
    language: () => "en",
    ...(native ? { nativeCues: () => native } : {}),
    title: () => null,
    pause: () => undefined,
    play: () => undefined,
    seek: () => undefined,
    onChange: () => () => undefined,
    dispose: () => undefined,
  };
}

const data = (status: "ready" | "unavailable" | "failed" = "ready"): DataClient => ({
  lookup: async () => ({ status, results: [] }),
  glosses: vi.fn(async () => ({
    status,
    items: status === "ready" ? [{ surface: "run", gloss: "correr", kind: "word" as const }] : [],
  })),
  save: async () => true,
});

describe("when the adapter has nothing to show", () => {
  const silent = (notice: "captionsOff" | "noCaptions" | "live" | null): AdapterSession => ({
    ...session(),
    cues: () => [],
    notice: () => notice,
  });

  it("says why instead of an empty box", () => {
    const presenter = createPresenter(silent("captionsOff"), data(), notices, () => undefined);
    const shown = presenter.present(DEFAULT_SETTINGS);
    expect(shown.content).toMatchObject({ original: [], notice: "captions-off" });
    expect(shown.key).not.toBe("");
  });

  it("stays empty when there is no reason", () => {
    const presenter = createPresenter(silent(null), data(), notices, () => undefined);
    expect(presenter.present(DEFAULT_SETTINGS).content.notice).toBeNull();
  });
});

describe("what the box shows by mode", () => {
  it("original: only the original line, no notice", () => {
    const presenter = createPresenter(
      session([cue("Corro a casa.")]),
      data(),
      notices,
      () => undefined,
    );
    const shown = presenter.present(DEFAULT_SETTINGS).content;
    expect(shown).toEqual({ original: ["I run home."], native: [], glosses: [], notice: null });
  });

  it("native: both lines at once", () => {
    const presenter = createPresenter(
      session([cue("Corro a casa.")]),
      data(),
      notices,
      () => undefined,
    );
    const shown = presenter.present({ ...DEFAULT_SETTINGS, mode: "native" }).content;
    expect(shown.original).toEqual(["I run home."]);
    expect(shown.native).toEqual(["Corro a casa."]);
    expect(shown.notice).toBeNull();
  });

  it("native without a second track says so and keeps the original", () => {
    const presenter = createPresenter(session(), data(), notices, () => undefined);
    const shown = presenter.present({ ...DEFAULT_SETTINGS, mode: "native" }).content;
    expect(shown.original).toEqual(["I run home."]);
    expect(shown.notice).toBe("no-native");
  });

  it("hard words: loading first, then the glosses", async () => {
    const onAsync = vi.fn();
    const presenter = createPresenter(session(), data(), notices, onAsync);
    const settings = { ...DEFAULT_SETTINGS, mode: "hardWords" as const };
    expect(presenter.present(settings).content.notice).toBe("loading");
    await vi.waitFor(() => expect(onAsync).toHaveBeenCalled());
    const shown = presenter.present(settings).content;
    expect(shown.glosses).toMatchObject([{ surface: "run", gloss: "correr" }]);
    expect(shown.notice).toBeNull();
  });

  it("hard words asks once per line and level", async () => {
    const client = data();
    const presenter = createPresenter(session(), client, notices, () => undefined);
    const settings = { ...DEFAULT_SETTINGS, mode: "hardWords" as const };
    presenter.present(settings);
    presenter.present(settings);
    presenter.present({ ...settings, level: "C1" });
    expect(client.glosses).toHaveBeenCalledTimes(2);
  });

  it("a dictionary that failed is said, and the original stays", async () => {
    const presenter = createPresenter(session(), data("failed"), notices, () => undefined);
    const settings = { ...DEFAULT_SETTINGS, mode: "hardWords" as const };
    presenter.present(settings);
    await vi.waitFor(() => expect(presenter.present(settings).content.notice).toBe("failed"));
    expect(presenter.present(settings).content.original).toEqual(["I run home."]);
  });

  it("another native language than Spanish warns the glosses are Spanish", async () => {
    const presenter = createPresenter(session(), data(), notices, () => undefined);
    const settings = { ...DEFAULT_SETTINGS, mode: "hardWords" as const, nativeLang: "fr" };
    presenter.present(settings);
    await vi.waitFor(() => expect(presenter.present(settings).content.notice).toBe("gloss-lang"));
  });
});
