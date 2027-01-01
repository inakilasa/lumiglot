import {
  type AsrModelId,
  CITRINET_ES,
  CITRINET_FR,
  CITRINET_IT,
  MOONSHINE_TINY,
  WHISPER_TINY,
} from "@lumiglot/sync";
import { describe, expect, it } from "vitest";
import type { DeviceFacts } from "./fit/estimate";
import { REFERENCE_SLICE_MS as REF } from "./fit/fit-table";
import { type ChooserInputs, chooseAsrModel } from "./model-choice";

const MB = 1_000_000;
const missing = {
  [MOONSHINE_TINY]: 69 * MB,
  [WHISPER_TINY]: 80 * MB,
  [CITRINET_FR]: 57 * MB,
  [CITRINET_IT]: 57 * MB,
  [CITRINET_ES]: 57 * MB,
};
/** iPhone 13: Safari gives no memory hint; 6 cores; a CPU timing close to the reference (assumed). */
const iphone13: DeviceFacts = {
  platform: "apple-mobile",
  cores: 6,
  sliceMs: REF * 1.2,
  freeBytes: 20e9,
};
const desktop: DeviceFacts = {
  platform: "desktop",
  memoryGb: 8,
  cores: 8,
  sliceMs: REF,
  freeBytes: 50e9,
};
const lowAndroid: DeviceFacts = {
  platform: "android",
  memoryGb: 2,
  cores: 4,
  sliceMs: REF * 3.5,
  freeBytes: 8e9,
};

const inputs = (over: Partial<ChooserInputs>): ChooserInputs => ({
  language: "en",
  device: desktop,
  installed: [],
  missingBytes: missing,
  history: {},
  ...over,
});
const skips = (over: Partial<ChooserInputs>) =>
  Object.fromEntries(chooseAsrModel(inputs(over)).candidates.map((c) => [c.id, c.skip ?? "-"]));

describe("chooseAsrModel: what fits this device (ADR-0008)", () => {
  it("iPhone 13, English film: Moonshine offered, Whisper not (it killed the page there)", () => {
    const choice = chooseAsrModel(inputs({ device: iphone13 }));
    expect(choice).toMatchObject({ pick: MOONSHINE_TINY, offer: MOONSHINE_TINY, reason: "best" });
    expect(choice.use).toBeUndefined();
    const moon = choice.candidates[0];
    expect(moon).toMatchObject({ memory: "tight", speed: "fast", enoughSpace: true });
    expect(skips({ device: iphone13 })[WHISPER_TINY]).toBe("apple-whisper");
  });

  it("iPhone, Portuguese or any other language: no model, said plainly (no Whisper by default)", () => {
    for (const language of ["pt", "pt-PT", "ja"]) {
      const choice = chooseAsrModel(inputs({ device: iphone13, language }));
      expect(choice).toMatchObject({ reason: "none-fits", others: [] });
      expect(choice.pick).toBeUndefined();
      expect(choice.offer).toBeUndefined();
      expect(choice.candidates.map((c) => c.skip)).toEqual(["apple-whisper"]);
    }
  });

  it("iPhone, French, Italian or Spanish film: that language's own model offered (ADR-0022)", () => {
    for (const [language, id] of [
      ["fr-FR", CITRINET_FR],
      ["it", CITRINET_IT],
      ["es-MX", CITRINET_ES],
    ] as const) {
      const choice = chooseAsrModel(inputs({ device: iphone13, language }));
      expect(choice).toMatchObject({ pick: id, offer: id, reason: "best" });
      expect(choice.candidates[0]).toMatchObject({ memory: "fits", speed: "fast" });
      expect(choice.candidates.map((c) => c.id)).toEqual([id, WHISPER_TINY]);
    }
  });

  it("an installed Whisper keeps working on a French film while the better model is offered", () => {
    const choice = chooseAsrModel(inputs({ language: "fr", installed: [WHISPER_TINY] }));
    expect(choice).toMatchObject({ use: WHISPER_TINY, offer: CITRINET_FR });
  });

  it("iPhone with Whisper still installed: not used by itself, Moonshine offered, Whisper deletable", () => {
    const choice = chooseAsrModel(inputs({ device: iphone13, installed: [WHISPER_TINY] }));
    expect(choice).toMatchObject({ offer: MOONSHINE_TINY, others: [WHISPER_TINY] });
    expect(choice.use).toBeUndefined();
    const after = chooseAsrModel(
      inputs({ device: iphone13, installed: [WHISPER_TINY, MOONSHINE_TINY] }),
    );
    expect(after).toMatchObject({
      use: MOONSHINE_TINY,
      pick: MOONSHINE_TINY,
      others: [WHISPER_TINY],
    });
    expect(after.offer).toBeUndefined();
  });

  it("iPadOS reporting itself as a Mac is the same class: the platform decides, not the name", () => {
    const ipad = { ...iphone13, cores: 8 };
    expect(chooseAsrModel(inputs({ device: ipad, language: "de" })).pick).toBeUndefined();
  });

  it("low-memory Android (2 GB): Moonshine may be tight, Whisper too big; Portuguese gets none", () => {
    const en = chooseAsrModel(inputs({ device: lowAndroid }));
    expect(en).toMatchObject({ pick: MOONSHINE_TINY, reason: "best" });
    expect(en.candidates.map((c) => c.memory)).toEqual(["tight", "too-big"]);
    const pt = chooseAsrModel(inputs({ device: lowAndroid, language: "pt" }));
    expect(pt).toMatchObject({ reason: "none-fits" });
    expect(pt.candidates[0]?.skip).toBe("too-big");
  });

  it("1 GB Android: nothing fits, even for English", () => {
    const tiny = { ...lowAndroid, memoryGb: 1 };
    expect(skips({ device: tiny })).toEqual({
      [MOONSHINE_TINY]: "too-big",
      [WHISPER_TINY]: "too-big",
    });
  });

  it("8 GB Android with a slow CPU: Whisper fits in memory but cannot keep up", () => {
    const slowCpu = { ...lowAndroid, memoryGb: 8, sliceMs: REF * 4 };
    expect(skips({ device: slowCpu, language: "pt" })).toEqual({ [WHISPER_TINY]: "too-slow" });
    expect(chooseAsrModel(inputs({ device: slowCpu })).pick).toBe(MOONSHINE_TINY);
  });

  it("desktop: Moonshine for English, Whisper for other languages", () => {
    expect(chooseAsrModel(inputs({})).pick).toBe(MOONSHINE_TINY);
    expect(chooseAsrModel(inputs({ language: "pt-BR" }))).toMatchObject({
      pick: WHISPER_TINY,
      reason: "best",
    });
  });

  it("desktop with Whisper installed: uses it on English films while Moonshine is offered", () => {
    expect(chooseAsrModel(inputs({ installed: [WHISPER_TINY] }))).toMatchObject({
      use: WHISPER_TINY,
      offer: MOONSHINE_TINY,
      others: [],
    });
  });

  it("little storage: a model that does not fit in storage is skipped; installed ones still count", () => {
    const full = { ...desktop, freeBytes: 100 * MB };
    expect(skips({ device: full })).toEqual({
      [MOONSHINE_TINY]: "no-space",
      [WHISPER_TINY]: "no-space",
    });
    const choice = chooseAsrModel(inputs({ device: full, installed: [WHISPER_TINY] }));
    expect(choice).toMatchObject({ pick: WHISPER_TINY, use: WHISPER_TINY, reason: "next-best" });
    const { freeBytes: _, ...unknown } = desktop;
    expect(chooseAsrModel(inputs({ device: unknown })).pick).toBe(MOONSHINE_TINY);
  });

  it("after a crash: that model is never picked by itself; another installed one that fits is used", () => {
    const history = { [MOONSHINE_TINY]: { crashed: "first-window" as const } };
    const both: AsrModelId[] = [WHISPER_TINY, MOONSHINE_TINY];
    expect(chooseAsrModel(inputs({ history, installed: both }))).toMatchObject({
      pick: WHISPER_TINY,
      use: WHISPER_TINY,
      reason: "next-best",
      others: [MOONSHINE_TINY],
    });
    // On an iPhone, the only other model is Whisper: sound pattern only.
    const phone = chooseAsrModel(inputs({ history, installed: both, device: iphone13 }));
    expect(phone).toMatchObject({ reason: "none-fits" });
    expect(phone.use).toBeUndefined();
  });

  it("too slow here (measured): skipped by itself, the next one is proposed", () => {
    const history = { [WHISPER_TINY]: { slow: 1.4 } };
    expect(skips({ history, language: "pt" })).toEqual({ [WHISPER_TINY]: "slow-here" });
    expect(chooseAsrModel(inputs({ history: { [MOONSHINE_TINY]: { slow: 1.2 } } }))).toMatchObject({
      pick: WHISPER_TINY,
      reason: "next-best",
    });
  });

  it("manual choice: the user's model is used even when the app would skip it, never after a crash", () => {
    const manual = chooseAsrModel(
      inputs({ device: iphone13, installed: [WHISPER_TINY], manual: WHISPER_TINY }),
    );
    expect(manual).toMatchObject({ pick: WHISPER_TINY, use: WHISPER_TINY, reason: "manual" });
    const crashed = chooseAsrModel(
      inputs({
        installed: [WHISPER_TINY],
        manual: WHISPER_TINY,
        history: { [WHISPER_TINY]: { crashed: "session" } },
        language: "pt",
      }),
    );
    expect(crashed.use).toBeUndefined();
    expect(crashed.reason).toBe("none-fits");
  });

  it("manual 'none': no model is used even when one is installed and fits", () => {
    const none = chooseAsrModel(inputs({ installed: [MOONSHINE_TINY], manual: "none" }));
    expect(none).toMatchObject({ reason: "manual-none", others: [MOONSHINE_TINY] });
    expect(none.use).toBeUndefined();
    expect(none.offer).toBeUndefined();
  });

  it("a manual model that does not transcribe the film's language is ignored", () => {
    expect(chooseAsrModel(inputs({ language: "pt", manual: MOONSHINE_TINY })).pick).toBe(
      WHISPER_TINY,
    );
  });
});
