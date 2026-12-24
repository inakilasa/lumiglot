import { describe, expect, it } from "vitest";
import { deriveRoomKeys } from "../crypto.js";
import { seededBytes } from "../testing/sim-device.js";
import {
  CODE_LENGTH,
  formatPairingCode,
  luhnDigit,
  newPairingCode,
  parsePairingCode,
  rendezvousRoomId,
} from "./code.js";

describe("short pairing code", () => {
  it("is ten digits with a valid check digit, and digits are uniform", () => {
    const random = seededBytes(11);
    const counts = new Array<number>(10).fill(0);
    for (let i = 0; i < 2_000; i++) {
      const code = newPairingCode(random);
      expect(code).toMatch(/^\d{10}$/);
      expect(parsePairingCode(code)).toEqual({ ok: true, code });
      for (const d of code.slice(0, 9)) counts[Number(d)] = (counts[Number(d)] ?? 0) + 1;
    }
    for (const count of counts) expect(Math.abs(count - 1_800)).toBeLessThan(200);
  });

  it("never uses bytes 250–255 (no modulo bias)", () => {
    const code = newPairingCode(() => Uint8Array.from([255, 254, 250, 3, 7, 1, 2, 4, 5, 6, 8, 9]));
    expect(code.slice(0, 9)).toBe("371245689");
  });

  it("is shown in three groups", () => {
    expect(formatPairingCode("4821773050")).toBe("482 177 3050");
  });

  it("typing: spaces, dashes, dots and full-width digits are fine; letters are not", () => {
    expect(parsePairingCode(" 482-177 30.50 ")).toEqual({ ok: true, code: "4821773050" });
    expect(parsePairingCode("４８２１７７３０５０")).toEqual({ ok: true, code: "4821773050" });
    expect(parsePairingCode("")).toEqual({ ok: false, error: "empty" });
    expect(parsePairingCode("48217730S0")).toEqual({ ok: false, error: "not-digits" });
    expect(parsePairingCode("482177305")).toEqual({ ok: false, error: "too-short" });
    expect(parsePairingCode("48217730501")).toEqual({ ok: false, error: "too-long" });
  });

  it("the check digit catches every single-digit typo and every swap of different neighbours", () => {
    const code = "4821773050";
    for (let i = 0; i < CODE_LENGTH; i++) {
      for (let d = 0; d <= 9; d++) {
        if (String(d) === code[i]) continue;
        const typo = code.slice(0, i) + d + code.slice(i + 1);
        expect(parsePairingCode(typo)).toEqual({ ok: false, error: "typo" });
      }
    }
    for (let i = 0; i + 1 < CODE_LENGTH; i++) {
      const [a, b] = [code[i], code[i + 1]];
      if (a === b || `${a}${b}` === "09" || `${a}${b}` === "90") continue; // Luhn's one blind spot
      const swapped = code.slice(0, i) + b + a + code.slice(i + 2);
      expect(parsePairingCode(swapped).ok).toBe(false);
    }
    expect(luhnDigit("7992739871")).toBe("3"); // the textbook example
  });

  it("names a room shaped like a link room, different per code and from any link room", async () => {
    const one = await rendezvousRoomId("4821773050");
    expect(one).toMatch(/^[A-Za-z0-9_-]{21}[AQgw]$/);
    expect(await rendezvousRoomId("4821773050")).toBe(one);
    expect(await rendezvousRoomId("1234567897")).not.toBe(one);
    const asSecret = new Uint8Array(32);
    asSecret.set(new TextEncoder().encode("4821773050"));
    expect((await deriveRoomKeys(asSecret)).roomId).not.toBe(one);
  });
});
