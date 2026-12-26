import { describe, expect, it } from "vitest";
import { initialLocale } from "./stored-locale";

describe("initialLocale", () => {
  it("keeps the language picked by hand over the system one", () => {
    expect(initialLocale("es", ["en-US"])).toBe("es");
  });
  it("follows the system until something is picked, and ignores junk", () => {
    expect(initialLocale(null, ["es-ES", "en"])).toBe("es");
    expect(initialLocale("klingon", ["fr-FR"])).toBe("en");
  });
});
