import { describe, expect, it } from "vitest";
import type { Message } from "./protocol.js";
import { type SimHandle, threeDevices } from "./testing/scenario.js";

/**
 * M7c-T8: a lost hello must not leave a device "linked" but deaf. Exact hellos are dropped at
 * the sender (deterministic), on the simulated network (not real devices or a real relay).
 */
type Setup = Awaited<ReturnType<typeof threeDevices>>;
const byName = (setup: Setup, name: string) =>
  setup.handles.find((h) => h.name === name) as SimHandle;

type Hello = Extract<Message, { t: "hello" }>;

/** Swallows the hellos `from` sends to `to` whose 1-based position (counting only matches) is in `lose`. */
function loseHellos(
  setup: Setup,
  route: { from: string; to: string; lose: number[] },
  matches: (hello: Hello) => boolean = () => true,
): { lost: number } {
  const from = byName(setup, route.from).device.peer;
  const to = byName(setup, route.to).device.peer.config.deviceId;
  const counter = { seen: 0, lost: 0 };
  const send = from.send.bind(from);
  from.send = (m) => {
    if (m.t !== "hello" || m.to !== to || !matches(m)) return send(m);
    counter.seen++;
    if (!route.lose.includes(counter.seen)) return send(m);
    counter.lost++;
    return Promise.resolve(true);
  };
  return counter;
}

/** The hello by which the sender proves itself (it echoes the addressee's challenge). */
const proof = (h: Hello) => h.echo !== undefined;

/** First time (ms) at which the iPhone can place film time and send a command, or null. */
function watchRemote(setup: Setup): { readyAt: number | null } {
  const iphone = byName(setup, "iphone").device;
  const seen = { readyAt: null as number | null };
  const look = () => {
    if (seen.readyAt === null && iphone.filmTime() !== null) seen.readyAt = setup.net.now;
    if (seen.readyAt === null) setup.net.at(setup.net.now + 100, look);
  };
  setup.net.at(100, look);
  return seen;
}

async function pauseWorks(setup: Setup, at: number): Promise<unknown> {
  const iphone = byName(setup, "iphone").device;
  let result: unknown = null;
  setup.net.at(at, () => {
    result = iphone.command("pause");
  });
  await setup.net.runUntil(at + 3_000, setup.settle);
  return result;
}

describe("one-sided liveness (simulated)", () => {
  it("the phone's proof and the source's request for it are both lost: recovers in ~10 s", async () => {
    const setup = await threeDevices(12);
    // The source's 1st hello answers the phone's discovery; its 2nd asks for the lost proof.
    const lost = loseHellos(setup, { from: "iphone", to: "pc", lose: [1] }, proof);
    const asked = loseHellos(setup, { from: "pc", to: "iphone", lose: [2] });
    const remote = watchRemote(setup);
    const iphone = byName(setup, "iphone").device;
    const deaf: unknown[] = [];
    setup.net.at(3_500, () => deaf.push(iphone.command("pause"), iphone.facts().unansweredMs));
    await setup.net.runUntil(14_000, setup.settle);
    expect([lost.lost, asked.lost]).toEqual([1, 1]);
    // Meanwhile the buttons say why (not "the player does not take this") and facts show it.
    expect(deaf).toEqual([{ blocked: "clock-unknown" }, 2_500]);
    expect(iphone.facts().unansweredMs).toBe(0);
    expect(byName(setup, "iphone").device.peer.state.phase).toBe("linked");
    expect(remote.readyAt).not.toBeNull();
    expect(remote.readyAt).toBeLessThan(11_000);
    expect(await pauseWorks(setup, 15_000)).toHaveProperty("id");
    expect(setup.player.applied).toEqual(["pause"]);
  });

  it("several hellos in a row are lost both ways: still recovers", async () => {
    const setup = await threeDevices(12);
    const proofs = loseHellos(setup, { from: "iphone", to: "pc", lose: [1, 2, 3] }, proof);
    const asks = loseHellos(setup, { from: "pc", to: "iphone", lose: [2, 3] });
    const remote = watchRemote(setup);
    await setup.net.runUntil(40_000, setup.settle);
    expect(proofs.lost).toBe(3);
    expect(asks.lost).toBeGreaterThanOrEqual(1);
    expect(remote.readyAt).not.toBeNull();
    expect(remote.readyAt).toBeLessThan(20_000);
    expect(await pauseWorks(setup, 40_000)).toHaveProperty("id");
  });

  it("the source's hello to the phone is lost: the phone still follows and commands", async () => {
    const setup = await threeDevices(12);
    const lost = loseHellos(setup, { from: "pc", to: "iphone", lose: [1] });
    const remote = watchRemote(setup);
    await setup.net.runUntil(14_000, setup.settle);
    expect(lost.lost).toBe(1);
    expect(remote.readyAt).not.toBeNull();
    expect(remote.readyAt).toBeLessThan(11_000);
    expect(await pauseWorks(setup, 15_000)).toHaveProperty("id");
  });
});
