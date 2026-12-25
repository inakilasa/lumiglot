import { describe, expect, it } from "vitest";
import { pickVoice, type VoiceLike } from "./voices";

const voice = (lang: string, localService = true, isDefault = false): VoiceLike => ({
  lang,
  localService,
  default: isDefault,
});

describe("pickVoice", () => {
  it("prefers a local voice of the same region", () => {
    const gb = voice("en-GB");
    expect(pickVoice([voice("en-US", true, true), gb], "en-GB")).toEqual({
      kind: "local",
      voice: gb,
    });
  });

  it("accepts underscores and any region of the language", () => {
    const us = voice("en_US");
    expect(pickVoice([voice("es-ES"), us], "en")).toEqual({ kind: "local", voice: us });
  });

  it("never offers a remote voice: the text would leave the device", () => {
    expect(pickVoice([voice("fr-FR", false)], "fr")).toEqual({ kind: "remote-only" });
    const local = voice("fr-CA");
    expect(pickVoice([voice("fr-FR", false, true), local], "fr-FR")).toEqual({
      kind: "local",
      voice: local,
    });
  });

  it("says when no voice speaks the language", () => {
    expect(pickVoice([voice("de-DE")], "ja")).toEqual({ kind: "none" });
    expect(pickVoice([], "en")).toEqual({ kind: "none" });
    expect(pickVoice([voice("en-US")], "")).toEqual({ kind: "none" });
  });
});
