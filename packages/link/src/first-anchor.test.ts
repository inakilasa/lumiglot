import { describe, expect, it } from "vitest";
import { type SimHandle, threeDevices } from "./testing/scenario.js";

/** Simulated loss of the source's first anchor(s) as seen by one follower. */
async function firstFilmTime(lostCopies: number): Promise<number | null> {
  const setup = await threeDevices(41);
  const ipad = setup.handles.find((h) => h.name === "ipad") as SimHandle;
  let dropped = 0;
  const inner = ipad.device.peer.onMessage;
  ipad.device.peer.onMessage = (message, from, session) => {
    if (message.t === "anchor" && dropped < lostCopies) {
      dropped++;
      return;
    }
    inner(message, from, session);
  };
  let seenAt: number | null = null;
  const poll = () => {
    if (seenAt === null && ipad.device.filmTime() !== null) seenAt = setup.net.now;
  };
  for (let t = 0; t <= 40_000; t += 100) setup.net.at(t, poll);
  await setup.net.runUntil(40_000, setup.settle);
  return seenAt;
}

describe("a lost first anchor", () => {
  it("is re-sent at once: the follower has film time within a few seconds", async () => {
    const seen = await firstFilmTime(1);
    expect(seen).not.toBeNull();
    expect(seen as number).toBeLessThan(8_000);
  });

  it("still recovers when the first copies and the repeat are all lost", async () => {
    const seen = await firstFilmTime(4);
    expect(seen).not.toBeNull();
    expect(seen as number).toBeLessThan(8_000);
  });
});
