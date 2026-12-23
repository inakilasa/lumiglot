import { MOONSHINE_TINY, WHISPER_TINY } from "@lumiglot/sync";
import { describe, expect, it } from "vitest";
import { chooseAsrModel } from "./model-choice";

describe("chooseAsrModel", () => {
  it("offers Moonshine for an English film, Whisper for any other language", () => {
    expect(chooseAsrModel("en", [])).toEqual({ offer: MOONSHINE_TINY });
    expect(chooseAsrModel("en-GB", [])).toEqual({ offer: MOONSHINE_TINY });
    expect(chooseAsrModel("es", [])).toEqual({ offer: WHISPER_TINY });
    expect(chooseAsrModel("pt-BR", [])).toEqual({ offer: WHISPER_TINY });
  });

  it("uses Moonshine for English once installed, never for another language", () => {
    expect(chooseAsrModel("EN", [MOONSHINE_TINY])).toEqual({ use: MOONSHINE_TINY });
    expect(chooseAsrModel("fr", [MOONSHINE_TINY])).toEqual({ offer: WHISPER_TINY });
  });

  it("keeps an installed Whisper working on English films, offering Moonshine beside it", () => {
    expect(chooseAsrModel("en", [WHISPER_TINY])).toEqual({
      use: WHISPER_TINY,
      offer: MOONSHINE_TINY,
    });
    expect(chooseAsrModel("de", [WHISPER_TINY])).toEqual({ use: WHISPER_TINY });
  });

  it("prefers Moonshine for English when both are installed", () => {
    expect(chooseAsrModel("en", [WHISPER_TINY, MOONSHINE_TINY])).toEqual({ use: MOONSHINE_TINY });
    expect(chooseAsrModel("it", [WHISPER_TINY, MOONSHINE_TINY])).toEqual({ use: WHISPER_TINY });
  });

  it("offers nothing it cannot verify: an empty or malformed tag goes to Whisper", () => {
    expect(chooseAsrModel("", [])).toEqual({ offer: WHISPER_TINY });
  });
});
