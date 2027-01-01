import { describe, expect, it } from "vitest";
import { translator } from "../shared/i18n";
import { overlayTexts } from "./overlay-texts";

describe("overlayTexts", () => {
  it("names the gender of Spanish nouns in words", () => {
    const { panelLabels } = overlayTexts(translator("en"));
    expect(panelLabels.pos("nm")).toBe("masc. noun");
    expect(panelLabels.pos("nf")).toBe("fem. noun");
  });
});
