import { describe, expect, it } from "vitest";
import { CueClient } from "./cue-server.js";
import { chunkCues } from "./cue-transfer.js";
import { PeerRegistry } from "./peer-registry.js";

const D = "DDDDDDDDDDDDDDDDDDDDDD";
const S1 = "1111111111111111111111";
const S2 = "2222222222222222222222";

function registry() {
  let n = 0;
  return new PeerRegistry(() => `challenge-${n++}`);
}
const peer = (session: string, floor: number) => ({
  deviceId: D,
  session,
  floor,
  roles: [],
  label: "x",
});

describe("peer registry (liveness)", () => {
  it("a proof counts only with our current challenge, and sets a sequence floor", () => {
    const r = registry();
    expect(r.hello(peer(S1, 7), "old", 0)).toBe(false);
    expect(r.hello(peer(S1, 7), r.challenge, 0)).toBe(true);
    expect(r.touch(D, S1, 6, 1)).toBeNull();
    expect(r.touch(D, S1, 8, 1)).not.toBeNull();
    expect(r.hello(peer(S1, 2), r.challenge, 2)).toBe(false);
    expect(r.touch(D, S1, 6, 3)).toBeNull();
  });

  it("an old session's proof replayed after a newer session took over is void", () => {
    const r = registry();
    const first = r.challenge;
    r.hello(peer(S1, 0), first, 0);
    const second = r.challenge;
    expect(r.hello(peer(S2, 0), second, 1)).toBe(true);
    expect(r.challenge).not.toBe(second);
    expect(r.hello(peer(S1, 0), second, 2)).toBe(false);
    expect(r.isLive(D, S2)).toBe(true);
    expect(r.touch(D, S1, 5, 3)).toBeNull();
  });

  it("bye or silence also voids old proofs; reset forgets everyone", () => {
    const r = registry();
    const c = r.challenge;
    r.hello(peer(S1, 0), c, 0);
    r.remove(D);
    expect(r.hello(peer(S1, 0), c, 1)).toBe(false);
    const c2 = r.challenge;
    r.hello(peer(S1, 0), c2, 1);
    expect(r.expire(10 * 60_000)).toEqual([D]);
    expect(r.hello(peer(S1, 0), c2, 10 * 60_000)).toBe(false);
    r.reset();
    expect(r.size).toBe(0);
  });

  it("replayed hellos of old sessions do not push out a live session's challenge", () => {
    const r = registry();
    r.hello(peer(S1, 0), r.challenge, 0);
    r.noteChallenge(D, S1, "live-challenge");
    for (let i = 0; i < 40; i++) r.noteChallenge(D, `old-${i}`, `c${i}`);
    expect(r.challengeOf(D, S1)).toBe("live-challenge");
  });
});

describe("cue client (screen side)", () => {
  const cues = Array.from({ length: 3_000 }, (_, i) => ({
    s: i,
    e: i + 1,
    text: `${i} ${"w".repeat(30)}`,
  }));
  const chunks = chunkCues("t", cues);

  it("asks, then asks again only for missing parts every 10 s", () => {
    const client = new CueClient();
    expect(client.want("t", 0)).toEqual({ t: "cues?", track: "t" });
    expect(client.want("t", 5_000)).toBeNull();
    const first = chunks[0];
    if (!first) throw new Error("no chunk");
    client.chunk(first);
    const again = client.want("t", 10_000);
    expect(again?.parts).toEqual(chunks.slice(1).map((c) => c.part));
    for (const c of chunks.slice(1)) client.chunk(c);
    expect(client.want("t", 60_000)).toBeNull();
  });

  it("backs off while nobody answers, and asks at once when someone joins", () => {
    const client = new CueClient();
    client.want("t", 0);
    expect(client.want("t", 10_000)).not.toBeNull();
    expect(client.want("t", 25_000)).toBeNull();
    expect(client.want("t", 30_000)).not.toBeNull();
    client.retrySoon();
    expect(client.want("t", 30_001)).not.toBeNull();
  });
});
