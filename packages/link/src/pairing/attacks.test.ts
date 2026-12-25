import { describe, expect, it } from "vitest";
import { toBase64Url } from "../base64url.js";
import { settle } from "../testing/crypto-wait.js";
import { type HubFrame, PairingHub } from "../testing/pairing-hub.js";
import { codePair, entererOn, FakeClock, showerOn } from "../testing/pairing-kit.js";
import { rendezvousRoomId } from "./code.js";
import { type EphemeralFactory, webEphemeral } from "./keys.js";
import { decodePairing, encodePairing, type PairingMessage } from "./messages.js";
import type { PairingState } from "./session.js";

const last = (states: PairingState[]) => states.at(-1);
const failed = (reason: string) => ({ phase: "failed", reason });
const digitsOf = (states: PairingState[]) => {
  const state = states.find((s) => s.phase === "comparing");
  return state?.phase === "comparing" ? state.digits : null;
};

/** A relay that rewrites one kind of message on its way (`edit` returns the new message). */
function rewriting(t: PairingMessage["t"], edit: (m: PairingMessage) => PairingMessage) {
  const hub = new PairingHub();
  hub.relay = ({ text }) => {
    const message = decodePairing(text);
    if (!message || message.t !== t) return [text];
    const { v: _v, ...rest } = edit(message);
    return [encodePairing(rest)];
  };
  return hub;
}

const ZERO_KEY = toBase64Url(new Uint8Array(32));
const ONE_KEY = toBase64Url(Uint8Array.from({ length: 32 }, (_, i) => (i === 0 ? 1 : 0)));

describe("code pairing under attack", () => {
  it("a relay in the middle: each side pairs with the relay, and the numbers differ", async () => {
    for (let trial = 0; trial < 12; trial++) {
      const hub = new PairingHub();
      // Shower (0) and attacker's enterer (2) on the left; enterer (1) and attacker's shower (3) on the right.
      hub.place = (asked, index) => `${asked}:${index % 2 === 0 ? "L" : "R"}`;
      const clock = new FakeClock();
      const room = await rendezvousRoomId("4821773050");
      const base = { hub, clock, ephemeral: webEphemeral, roomSecret: new Uint8Array(32) };
      const a = showerOn(room, { ...base, seed: 100 + trial });
      const b = entererOn(room, { ...base, seed: 200 + trial });
      const mE = entererOn(room, { ...base, seed: 300 + trial });
      const mS = showerOn(room, { ...base, seed: 400 + trial });
      for (const side of [a, b, mE, mS]) {
        side.session.start(); // one by one: the relay places them by arrival
        await settle();
      }
      for (let t = 0; t < 4; t++) {
        clock.now += 1_000;
        for (const side of [a, b, mE, mS]) side.session.tick();
        await settle(10);
      }
      expect(digitsOf(a.states)).toBe(digitsOf(mE.states));
      expect(digitsOf(b.states)).toBe(digitsOf(mS.states));
      expect(digitsOf(a.states)).not.toBe(digitsOf(b.states));
    }
  });

  it("a third device that uses the code ends the pairing on both, also when it comes late", async () => {
    const { shower, enterer, hub, clock, room, run } = await codePair();
    const options = { hub, clock, ephemeral: webEphemeral, roomSecret: new Uint8Array(32) };
    const intruder = entererOn(room, { ...options, seed: 99 });
    intruder.session.start();
    await run(3_000, intruder);
    expect(last(shower.states)).toEqual(failed("crowded"));
    expect(last(enterer.states)).toEqual(failed("crowded"));
    expect(last(intruder.states)).toEqual(failed("crowded"));
    shower.session.yes();
    enterer.session.yes();
    await run(5_000, intruder);
    expect([shower.secretAsks, enterer.secret, intruder.secret]).toEqual([0, null, null]);
  });

  it("an intruder who comes first is caught when the real device arrives", async () => {
    const hub = new PairingHub();
    const clock = new FakeClock();
    const room = await rendezvousRoomId("4821773050");
    const options = { hub, clock, ephemeral: webEphemeral, roomSecret: new Uint8Array(32) };
    const shower = showerOn(room, { ...options, seed: 1 });
    const intruder = entererOn(room, { ...options, seed: 2 });
    const real = entererOn(room, { ...options, seed: 3 });
    shower.session.start();
    intruder.session.start();
    const tick = async (n: number) => {
      for (let i = 0; i < n; i++) {
        clock.now += 1_000;
        for (const side of [shower, intruder, real]) side.session.tick();
        await settle(10);
      }
    };
    await tick(3);
    expect(digitsOf(shower.states)).not.toBeNull();
    real.session.start();
    await tick(5);
    expect(last(shower.states)).toEqual(failed("crowded"));
    expect(last(real.states)).toEqual(failed("crowded"));
  });

  it("a second device showing the same code makes the enterer stop", async () => {
    const { enterer, hub, clock, room, run } = await codePair();
    const other = showerOn(room, {
      hub,
      clock,
      ephemeral: webEphemeral,
      roomSecret: new Uint8Array(32),
      seed: 77,
    });
    other.session.start();
    await run(3_000, other);
    expect(last(enterer.states)).toEqual(failed("crowded"));
  });

  it("a changed commitment or reveal is caught by the enterer", async () => {
    const commit = await codePair({
      hub: rewriting("commit", (m) => ({ ...m, c: ONE_KEY }) as PairingMessage),
    });
    expect(last(commit.enterer.states)).toEqual(failed("tampered"));
    const reveal = await codePair({
      hub: rewriting("reveal", (m) => ({ ...m, pk: ONE_KEY }) as PairingMessage),
    });
    expect(last(reveal.enterer.states)).toEqual(failed("tampered"));
  });

  it("a changed key gives other numbers, and the confirmation does not verify", async () => {
    const other = toBase64Url((await webEphemeral()).publicKey);
    const pair = await codePair({
      hub: rewriting("key", (m) => ({ ...m, pk: other }) as PairingMessage),
    });
    expect(digitsOf(pair.shower.states)).not.toBe(digitsOf(pair.enterer.states));
    pair.enterer.session.yes();
    await settle();
    expect(last(pair.shower.states)).toEqual(failed("tampered"));
    expect(pair.shower.secretAsks).toBe(0);
  });

  it("a forged confirmation, done or secret does not verify", async () => {
    for (const t of ["confirm", "secret"] as const) {
      const pair = await codePair();
      const target = t === "confirm" ? pair.shower : pair.enterer;
      const from = t === "confirm" ? pair.enterer : pair.shower;
      if (t === "secret") pair.enterer.session.yes();
      await settle();
      const forged =
        t === "confirm"
          ? { t, from: from.session.myId, to: target.session.myId, mac: ONE_KEY }
          : { t, from: from.session.myId, to: target.session.myId, box: "A".repeat(64) };
      pair.hub.inject(`${pair.room}`, encodePairing(forged));
      await settle();
      expect(last(target.states)).toEqual(failed("tampered"));
      expect([pair.shower.secretAsks, pair.enterer.secret]).toEqual([0, null]);
    }
  });

  it("the relay replaying an earlier pairing in the same room gets nowhere", async () => {
    const first = await codePair();
    first.shower.session.yes();
    first.enterer.session.yes();
    await settle();
    expect(first.enterer.secret).not.toBeNull();
    const recorded = first.hub.sent.map(({ text }) => text);

    const hub = new PairingHub();
    const clock = new FakeClock();
    const options = { hub, clock, ephemeral: webEphemeral, roomSecret: new Uint8Array(32) };
    const victim = entererOn(first.room, { ...options, seed: 50 });
    victim.session.start();
    await settle();
    for (const text of recorded) hub.inject(first.room, text);
    await settle();
    expect(digitsOf(victim.states)).toBeNull();
    expect(victim.secret).toBeNull();
  });

  it("reflection: our own frames coming back change nothing; our own key as the reveal is refused", async () => {
    const hub = new PairingHub();
    hub.relay = (frame: HubFrame) => {
      hub.deliverTo(frame.from, frame.text); // everything also goes back to its sender
      return [frame.text];
    };
    const ok = await codePair({ hub });
    ok.shower.session.yes();
    ok.enterer.session.yes();
    await settle();
    expect(ok.enterer.secret).not.toBeNull();

    const mirror = new PairingHub();
    let showerId = "";
    mirror.relay = ({ from, text }) => {
      const m = decodePairing(text);
      if (m?.t === "commit") showerId = m.from;
      if (m?.t === "key") {
        mirror.deliverTo(
          from,
          encodePairing({ t: "reveal", from: showerId, to: m.from, pk: m.pk }),
        );
        return [];
      }
      return [text];
    };
    const reflected = await codePair({ hub: mirror });
    expect(last(reflected.enterer.states)).toEqual(failed("tampered"));
  });

  it("an all-zero or small-order key is refused, also if the browser let it through", async () => {
    for (const pk of [ZERO_KEY, ONE_KEY]) {
      const pair = await codePair({
        hub: rewriting("key", (m) => ({ ...m, pk }) as PairingMessage),
      });
      expect(last(pair.shower.states)).toEqual(failed("tampered"));
    }
    const zeroes: EphemeralFactory = async () => {
      const real = await webEphemeral();
      return { publicKey: real.publicKey, agree: async () => new Uint8Array(32) };
    };
    const pair = await codePair({ ephemeral: zeroes });
    expect(last(pair.shower.states)).toEqual(failed("tampered"));
    expect(digitsOf(pair.enterer.states)).toBeNull();
  });

  it("a code is used once: after the pairing, the same code finds nobody", async () => {
    const first = await codePair();
    first.shower.session.yes();
    first.enterer.session.yes();
    await settle();
    await first.run(11_000); // the linger ends, the shower leaves the room
    const late = entererOn(first.room, {
      hub: first.hub,
      clock: first.clock,
      ephemeral: webEphemeral,
      roomSecret: new Uint8Array(32),
      seed: 60,
    });
    late.session.start();
    await first.run(21_000, late);
    expect(last(late.states)).toEqual(failed("no-answer"));
  });

  it("two pairings at once with different codes stay apart", async () => {
    const hub = new PairingHub();
    const one = await codePair({ hub, code: "4821773050", roomSecret: new Uint8Array(32).fill(1) });
    const two = await codePair({
      hub,
      code: "1234567897",
      roomSecret: new Uint8Array(32).fill(2),
      seed: 40,
    });
    for (const pair of [one, two]) {
      pair.shower.session.yes();
      pair.enterer.session.yes();
    }
    await settle();
    expect(one.enterer.secret).toEqual(new Uint8Array(32).fill(1));
    expect(two.enterer.secret).toEqual(new Uint8Array(32).fill(2));
  });
});
