import { describe, expect, it } from "vitest";
import en from "./en.json";
import es from "./es.json";
import { createTranslator, pickLocale } from "./i18n";

describe("i18n", () => {
  it("has the same keys in every catalog", () => {
    expect(Object.keys(es).sort()).toEqual(Object.keys(en).sort());
  });

  it("has no empty translations", () => {
    for (const value of [...Object.values(en), ...Object.values(es)]) {
      expect(value.trim()).not.toBe("");
    }
  });

  it.each([
    [["es-ES", "en"], "es"],
    [["fr-FR", "es"], "es"],
    [["EN-gb"], "en"],
    [["de", "fr"], "en"],
    [[], "en"],
  ] as const)("picks %j → %s", (preferred, expected) => {
    expect(pickLocale(preferred)).toBe(expected);
  });

  it("translates a key", () => {
    expect(createTranslator("es")("language.label")).toBe("Idioma de la interfaz");
  });
});
