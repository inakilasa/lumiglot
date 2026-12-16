import { openDb } from "@lumiglot/core";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { savePlacementEvidence } from "./store";

const freshDb = () => openDb({ indexedDB: new IDBFactory(), IDBKeyRange });
const items = [
  { word: "house", rank: 300 },
  { word: "quarrel", rank: 9000 },
  { word: "flarnish", rank: undefined },
];

describe("savePlacementEvidence", () => {
  it("stores known/learning for real words and skips made-up ones", async () => {
    const db = freshDb();
    await savePlacementEvidence(db, "en", items, [true, false, true], 5);
    const rows = await db.lexemes.toArray();
    expect(rows.map((r) => [r.lemma, r.status]).sort()).toEqual([
      ["house", "known"],
      ["quarrel", "learning"],
    ]);
  });

  it("does not override a hand mark already stored", async () => {
    const db = freshDb();
    await savePlacementEvidence(db, "en", items, [true, true, false], 1);
    const before = await db.lexemes.get("en:house");
    await db.lexemes.put({ ...before!, status: "ignored", explicit: true });
    await savePlacementEvidence(db, "en", items, [false, false, false], 2);
    expect((await db.lexemes.get("en:house"))?.status).toBe("ignored");
  });
});
