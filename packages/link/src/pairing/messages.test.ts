import { describe, expect, it } from "vitest";
import { decodePairing, encodePairing, MAX_PAIRING_FRAME } from "./messages.js";

const ID = "c2hvd2VyLWlkLTAwMDAwMA";
const OTHER = "ZW50ZXJlci1pZC0wMDAwMA";
const KEY = `${"A".repeat(42)}E`;

describe("rendezvous messages", () => {
  it("round-trips every type", () => {
    const messages = [
      { t: "commit", from: ID, c: KEY },
      { t: "key", from: OTHER, to: ID, pk: KEY },
      { t: "reveal", from: ID, to: OTHER, pk: KEY },
      { t: "confirm", from: ID, to: OTHER, mac: KEY },
      { t: "secret", from: ID, to: OTHER, box: "B".repeat(64) },
      { t: "done", from: OTHER, to: ID, mac: KEY },
      { t: "abort", from: OTHER, to: ID, why: "no" },
    ] as const;
    for (const message of messages) {
      expect(decodePairing(encodePairing(message))).toEqual({ v: 1, ...message });
    }
  });

  it("refuses anything else, never throws", () => {
    const bad = [
      "",
      "not json",
      "[]",
      JSON.stringify({ v: 2, t: "commit", from: ID, c: KEY }),
      JSON.stringify({ v: 1, t: "commit", from: ID, c: KEY, extra: 1 }),
      JSON.stringify({ v: 1, t: "commit", from: ID, c: `${"A".repeat(42)}B` }), // not canonical
      JSON.stringify({ v: 1, t: "key", from: ID, to: "short", pk: KEY }),
      JSON.stringify({ v: 1, t: "abort", from: ID, to: OTHER, why: "because" }),
      JSON.stringify({ v: 1, t: "secret", from: ID, to: OTHER, box: "B".repeat(63) }),
      JSON.stringify({ v: 1, t: "hello", from: ID }),
      "x".repeat(MAX_PAIRING_FRAME + 1),
    ];
    for (const text of bad) expect(decodePairing(text)).toBeNull();
  });
});
