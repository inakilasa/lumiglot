import { describe, expect, it } from "vitest";
import { settle } from "../testing/crypto-wait.js";
import { PairingHub } from "../testing/pairing-hub.js";
import { codePair, entererOn, FakeClock, showerOn, typesSent } from "../testing/pairing-kit.js";
import { seeded } from "../testing/sim-network.js";
import { rendezvousRoomId } from "./code.js";
import { type EphemeralFactory, webEphemeral } from "./keys.js";
import { PAIRING_TIMES, type PairingState } from "./session.js";

/** One side alone in its rendezvous room, ticking once a second. */
async function alone(role: "shower" | "enterer") {
  const options = {
    hub: new PairingHub(),
    clock: new FakeClock(),
    ephemeral: webEphemeral,
    roomSecret: new Uint8Array(32),
    seed: 5,
  };
  const room = await rendezvousRoomId("1234567897");
  const side = role === "shower" ? showerOn(room, options) : entererOn(room, options);
  side.session.start();
  await settle();
  const run = async (ms: number) => {
    for (let t = 0; t < ms; t += 1_000) {
      options.clock.now += 1_000;
      side.session.tick();
      await settle(5);
    }
  };
  return { side, run };
}

const last = (states: PairingState[]) => states.at(-1);
const digitsOf = (states: PairingState[]) => {
  const state = last(states);
  return state?.phase === "comparing" ? state.digits : null;
};

describe("code pairing: honest devices", () => {
  it("both show the same six digits, and the secret moves only after both say yes", async () => {
    const { shower, enterer, hub } = await codePair();
    const a = digitsOf(shower.states);
    expect(a).toMatch(/^\d{6}$/);
    expect(digitsOf(enterer.states)).toBe(a);

    shower.session.yes();
    await settle();
    expect(shower.secretAsks).toBe(0);
    expect(typesSent(hub)).not.toContain("secret");
    expect(last(enterer.states)).toMatchObject({ phase: "comparing", confirmedThere: true });

    enterer.session.yes();
    await settle();
    expect(shower.secretAsks).toBe(1);
    expect(enterer.secret).toEqual(Uint8Array.from({ length: 32 }, (_, i) => i + 1));
    expect(shower.secret).toEqual(enterer.secret);
    expect(last(shower.states)?.phase).toBe("done");
    expect(last(enterer.states)?.phase).toBe("done");
  });

  it("the enterer's yes first works the same way", async () => {
    const { shower, enterer, hub } = await codePair();
    enterer.session.yes();
    await settle();
    expect(typesSent(hub)).not.toContain("secret");
    expect(enterer.secret).toBeNull();
    shower.session.yes();
    await settle();
    expect(enterer.secret).not.toBeNull();
    expect(shower.secret).not.toBeNull();
  });

  it("a 'no' on either side ends the pairing on both, nothing handed over", async () => {
    for (const saysNo of ["shower", "enterer"] as const) {
      const pair = await codePair();
      const other = saysNo === "shower" ? pair.enterer : pair.shower;
      other.session.yes();
      await settle();
      pair[saysNo].session.no();
      await settle();
      expect(last(pair[saysNo].states)).toEqual({ phase: "failed", reason: "said-no" });
      expect(last(other.states)).toEqual({ phase: "failed", reason: "other-said-no" });
      other.session.yes();
      pair[saysNo].session.yes();
      await pair.run(5_000);
      expect([pair.shower.secret, pair.enterer.secret, pair.shower.secretAsks]).toEqual([
        null,
        null,
        0,
      ]);
    }
  });

  it("cancel on one side tells the other", async () => {
    const { shower, enterer } = await codePair();
    enterer.session.cancel();
    await settle();
    expect(last(shower.states)).toEqual({ phase: "failed", reason: "other-cancelled" });
  });

  it("lost frames are repeated: pairs over a relay that drops half of them", async () => {
    const hub = new PairingHub();
    const coin = seeded(3);
    hub.relay = ({ text }) => (coin() < 0.5 ? [] : [text]);
    const pair = await codePair({ hub });
    const comparing = () => [pair.shower, pair.enterer].every((s) => digitsOf(s.states) !== null);
    for (let i = 0; i < 60 && !comparing(); i++) await pair.run(1_000);
    expect(digitsOf(pair.shower.states)).toBe(digitsOf(pair.enterer.states));
    pair.shower.session.yes();
    pair.enterer.session.yes();
    await pair.run(30_000);
    expect(pair.enterer.secret).not.toBeNull();
    expect(pair.shower.secret).not.toBeNull();
  });
});

describe("code pairing: lifecycle", () => {
  it("leaving the screen while the secret is being opened hands nothing over", async () => {
    const hub = new PairingHub();
    let leave = () => {};
    hub.relay = ({ text }) => {
      // Leave right after the sealed secret arrives, while WebCrypto is opening it.
      if (JSON.parse(text).t === "secret") setImmediate(() => leave());
      return [text];
    };
    const { shower, enterer } = await codePair({ hub });
    leave = () => enterer.session.dispose();
    shower.session.yes();
    enterer.session.yes();
    await settle();
    expect(enterer.secret).toBeNull();
    expect(last(enterer.states)).toEqual({ phase: "failed", reason: "cancelled" });
  });

  it("leaving while the keys are being agreed never comes back as 'comparing'", async () => {
    const slow: EphemeralFactory = async () => {
      const real = await webEphemeral();
      return {
        publicKey: real.publicKey,
        agree: (peer) => new Promise((done) => setTimeout(() => done(real.agree(peer)), 50)),
      };
    };
    const hub = new PairingHub();
    const clock = new FakeClock();
    const room = await rendezvousRoomId("4821773050");
    const options = { hub, clock, ephemeral: slow, roomSecret: new Uint8Array(32) };
    const shower = showerOn(room, { ...options, seed: 1 });
    const enterer = entererOn(room, { ...options, seed: 2 });
    shower.session.start();
    await settle();
    enterer.session.start();
    await settle();
    clock.now += 2_000;
    shower.session.tick(); // commit → key → the shower starts its slow agreement
    await settle();
    shower.session.dispose();
    await new Promise((done) => setTimeout(done, 120));
    expect(shower.states.some((state) => state.phase === "comparing")).toBe(false);
    expect(last(shower.states)).toEqual({ phase: "failed", reason: "cancelled" });
  });

  it("ticks before start do not connect (found by the intruder test)", async () => {
    const hub = new PairingHub();
    const clock = new FakeClock();
    const room = await rendezvousRoomId("4821773050");
    const options = {
      hub,
      clock,
      ephemeral: webEphemeral,
      roomSecret: new Uint8Array(32),
      seed: 1,
    };
    const side = entererOn(room, options);
    clock.now += 5_000;
    side.session.tick();
    await settle();
    expect(hub.open).toEqual([]);
  });
});

describe("code pairing: expiry in each phase", () => {
  it("nobody types the code: the shower gives up after two minutes", async () => {
    const { side, run } = await alone("shower");
    await run(PAIRING_TIMES.codeMs - 2_000);
    expect(last(side.states)?.phase).toBe("waiting");
    await run(2_000);
    expect(last(side.states)).toEqual({ phase: "failed", reason: "expired" });
  });

  it("wrong code: the enterer says nobody shows it after 20 s", async () => {
    const { side, run } = await alone("enterer");
    await run(PAIRING_TIMES.noAnswerMs);
    expect(last(side.states)).toEqual({ phase: "failed", reason: "no-answer" });
  });

  it("numbers shown but nobody answers: both expire after the compare time", async () => {
    const { shower, enterer, run } = await codePair();
    await run(PAIRING_TIMES.compareMs + 1_000);
    expect(last(shower.states)).toMatchObject({ phase: "failed" });
    expect(last(enterer.states)).toMatchObject({ phase: "failed" });
    expect([shower.secretAsks, enterer.secret]).toEqual([0, null]);
  });

  it("one yes and the other never answers: expires, nothing handed over", async () => {
    const { shower, enterer, run, hub } = await codePair();
    shower.session.yes();
    await run(PAIRING_TIMES.compareMs + 1_000);
    expect(last(enterer.states)).toMatchObject({ phase: "failed" });
    expect(typesSent(hub)).not.toContain("secret");
  });

  it("secret sent but 'done' never comes: the shower does not claim nothing was shared", async () => {
    const hub = new PairingHub();
    hub.relay = ({ text }) => (JSON.parse(text).t === "done" ? [] : [text]);
    const { shower, enterer, run } = await codePair({ hub });
    shower.session.yes();
    enterer.session.yes();
    await run(PAIRING_TIMES.compareMs + 1_000);
    expect(enterer.secret).not.toBeNull();
    expect(shower.secret).toBeNull();
    expect(last(shower.states)).toEqual({ phase: "failed", reason: "unconfirmed-after-share" });
  });

  it("the relay never answers: a calm network failure", async () => {
    const pair = await codePair();
    pair.hub.offline = true;
    const { shower, enterer, run } = await codePair({ hub: pair.hub });
    await run(PAIRING_TIMES.networkMs + 1_000);
    expect(last(shower.states)).toEqual({ phase: "failed", reason: "network" });
    expect(last(enterer.states)).toEqual({ phase: "failed", reason: "network" });
  });
});
