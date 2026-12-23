import { describe, expect, it } from "vitest";
import { CommandGate, commandBlock } from "./commands.js";
import type { CommandMessage } from "./protocol.js";
import { NO_CAPABILITIES } from "./protocol.js";
import { SourceElection } from "./source-election.js";

const A = "AAAAAAAAAAAAAAAAAAAAAA";
const B = "BBBBBBBBBBBBBBBBBBBBBB";
const C = "CCCCCCCCCCCCCCCCCCCCCC";

describe("source election", () => {
  it("two devices claiming at once agree: same term, smaller id wins", () => {
    const a = new SourceElection(A);
    const b = new SourceElection(B);
    const claimA = a.claim();
    const claimB = b.claim();
    expect(a.heard(claimB, 0)).toBe(false);
    expect(b.heard(claimA, 0)).toBe(true);
    expect(a.isSelf).toBe(true);
    expect(b.status).toMatchObject({ kind: "peer", claim: { deviceId: A } });
  });

  it("a later claim takes over with a higher term; the old source steps down", () => {
    const a = new SourceElection(A);
    const c = new SourceElection(C);
    const first = a.claim();
    c.heard(first, 0);
    const second = c.claim();
    expect(second.term).toBe(first.term + 1);
    expect(a.heard(second, 1)).toBe(true);
    expect(a.term).toBe(second.term);
  });

  it("a source that leaves or goes silent is lost; nobody is promoted; it can come back", () => {
    const b = new SourceElection(B);
    b.heard({ deviceId: A, term: 4 }, 0);
    b.tick(60_000);
    expect(b.status.kind).toBe("peer");
    b.tick(80_000);
    expect(b.status.kind).toBe("lost");
    b.heard({ deviceId: A, term: 4 }, 81_000);
    expect(b.status.kind).toBe("peer");
    b.released({ deviceId: A, term: 4 }, 82_000);
    expect(b.status.kind).toBe("lost");
  });

  it("a newcomer with a low term can take over a lost source", () => {
    const b = new SourceElection(B);
    b.heard({ deviceId: A, term: 9 }, 0);
    b.released({ deviceId: A, term: 9 }, 1);
    b.heard({ deviceId: C, term: 1 }, 2);
    expect(b.status).toMatchObject({ kind: "peer", claim: { deviceId: C } });
  });

  it("stale or foreign releases are ignored", () => {
    const b = new SourceElection(B);
    b.heard({ deviceId: A, term: 4 }, 0);
    b.released({ deviceId: A, term: 3 }, 1);
    b.released({ deviceId: C, term: 4 }, 1);
    expect(b.status.kind).toBe("peer");
  });
});

const caps = { play: true, pause: true, seek: false };
const ctx = { isSource: true, term: 2, caps, sourceNow: 10_000 };
const cmd = (over: Partial<CommandMessage> = {}): CommandMessage => ({
  t: "cmd",
  id: A,
  seq: 1,
  term: 2,
  kind: "pause",
  issuedAt: 9_900,
  ttlMs: 4_000,
  ...over,
});

describe("commands", () => {
  it("applies once; a duplicate is answered ok without a second effect", () => {
    const gate = new CommandGate();
    expect(gate.check(cmd(), "s1", ctx)).toEqual({ ok: true, apply: true });
    expect(gate.check(cmd(), "s1", ctx)).toEqual({ ok: true, apply: false });
  });

  it("refuses what the source cannot do, other terms, old order and stale commands", () => {
    const gate = new CommandGate();
    expect(gate.check(cmd({ kind: "seek", positionMs: 5 }), "s", ctx)).toMatchObject({
      reason: "not-supported",
    });
    expect(gate.check(cmd({ id: B, term: 1 }), "s", ctx)).toMatchObject({ reason: "stale-term" });
    expect(gate.check(cmd({ id: C, issuedAt: 1_000 }), "s", ctx)).toMatchObject({
      reason: "expired",
    });
    expect(gate.check(cmd({ id: "D".repeat(22), seq: 1 }), "s", ctx)).toMatchObject({
      reason: "out-of-order",
    });
    expect(
      gate.check(cmd({ id: "E".repeat(22), seq: 2 }), "s", { ...ctx, isSource: false }),
    ).toMatchObject({
      reason: "not-source",
    });
    const tv = { ...ctx, caps: NO_CAPABILITIES };
    expect(gate.check(cmd({ id: "F".repeat(22), seq: 3 }), "s", tv)).toMatchObject({
      reason: "not-supported",
    });
  });

  it("a seek without a position is a bad request", () => {
    const gate = new CommandGate();
    const all = { ...ctx, caps: { play: true, pause: true, seek: true } };
    expect(gate.check(cmd({ kind: "seek" }), "s", all)).toMatchObject({ reason: "bad-request" });
  });

  it("remote offers a button only when it can work", () => {
    const base = { linked: true, sourceKnown: true, caps, offsetUncertaintyMs: 40 };
    expect(commandBlock("pause", base)).toBeNull();
    expect(commandBlock("pause", { ...base, linked: false })).toBe("not-linked");
    expect(commandBlock("pause", { ...base, sourceKnown: false })).toBe("no-source");
    expect(commandBlock("seek", base)).toBe("not-supported");
    expect(commandBlock("pause", { ...base, offsetUncertaintyMs: null })).toBe("clock-unknown");
    expect(commandBlock("pause", { ...base, offsetUncertaintyMs: 5_000 })).toBe("clock-unknown");
  });
});
