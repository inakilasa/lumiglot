import { describe, expect, it } from "vitest";
import { NO_CAPABILITIES } from "./protocol.js";
import { threeDevices } from "./testing/scenario.js";

describe("linked devices (simulated)", () => {
  it("the screen gets the subtitles from the device that has them, encrypted", async () => {
    const setup = await threeDevices(21);
    const [pc, ipad] = setup.handles;
    const cues = Array.from({ length: 2_500 }, (_, i) => ({
      s: i * 2_000,
      e: i * 2_000 + 1_500,
      text: `Secret line ${i}`,
    }));
    pc?.device.provideCues("track-1", cues);
    const got: number[] = [];
    ipad?.device.setScreen(true);
    if (ipad) ipad.device.onCues = (_t, r) => r.status === "done" && got.push(r.cues.length);
    await setup.net.runUntil(30_000, setup.settle);
    expect(got[0]).toBe(2_500);
    expect(setup.net.relayLog.join("")).not.toContain("Secret line");
  });

  it("a TV-channel source declares no capabilities: the remote offers no buttons", async () => {
    const setup = await threeDevices(22, NO_CAPABILITIES);
    const iphone = setup.handles[2];
    await setup.net.runUntil(20_000, setup.settle);
    expect(iphone?.device.command("pause")).toEqual({ blocked: "not-supported" });
    expect(iphone?.device.filmTime()).not.toBeNull();
  });

  it("two devices claiming the source agree on one; the loser follows it", async () => {
    const setup = await threeDevices(23);
    const [pc, ipad] = setup.handles;
    setup.net.at(20_000, () => ipad?.device.claimSource());
    await setup.net.runUntil(40_000, setup.settle);
    const sources = setup.handles.filter((h) => h.device.election.isSelf).map((h) => h.name);
    expect(sources).toEqual(["ipad"]);
    expect(pc?.device.election.status).toMatchObject({ kind: "peer" });
  });

  it("when the source leaves, followers go on alone and keep their film time", async () => {
    const setup = await threeDevices(24);
    const [pc, ipad] = setup.handles;
    setup.net.at(30_000, () => void pc?.device.releaseSource());
    setup.net.at(31_000, () => setup.net.setOnline("pc", false));
    await setup.net.runUntil(60_000, setup.settle);
    expect(ipad?.device.election.status.kind).toBe("lost");
    expect(Math.abs((ipad?.device.filmTime() ?? 0) - 60_000)).toBeLessThan(100);
  });
});
