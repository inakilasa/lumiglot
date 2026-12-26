import { describe, expect, it } from "vitest";
import { languageLabel, languageName } from "./language-name";

describe("language names", () => {
  it("keeps the sentence form and capitalises the label", () => {
    expect(languageName("es", "en")).toBe("inglés");
    expect(languageLabel("es", "en")).toBe("Inglés");
    expect(languageLabel("en", "es")).toBe("Spanish");
  });
  it("falls back to the code", () => {
    expect(languageLabel("en", "")).toBe("");
  });
});
