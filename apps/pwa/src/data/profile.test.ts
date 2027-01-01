import { openDb } from "@lumiglot/core";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { defaultProfile, loadProfile, saveProfile } from "./profile";

const freshDb = () => openDb({ indexedDB: new IDBFactory(), IDBKeyRange });

describe("learner profile", () => {
  it("starts from defaults and remembers a saved level", async () => {
    const db = freshDb();
    const first = await loadProfile(db, "es");
    expect(first).toEqual(defaultProfile("es"));
    await saveProfile(db, first, { cefr: "A2" });
    expect((await loadProfile(db, "es")).cefr).toBe("A2");
  });

  it("falls back to defaults when the stored profile is invalid", async () => {
    const db = freshDb();
    // Simulates a corrupted or hostile record written outside the app.
    await db.profiles.put({ ...defaultProfile("es"), cefr: "Z9" } as never);
    expect(await loadProfile(db, "en")).toEqual(defaultProfile("en"));
  });

  it("opens a stored profile of a language that can no longer be learnt", async () => {
    const db = freshDb();
    await db.profiles.put({ ...defaultProfile("es"), targetLang: "pt", cefr: "A2" });
    expect(await loadProfile(db, "es")).toMatchObject({ targetLang: "en", cefr: "A2" });
  });

  it("refuses to save an invalid patch", async () => {
    const db = freshDb();
    await expect(saveProfile(db, defaultProfile("es"), { cefr: "Z9" } as never)).rejects.toThrow();
  });
});
