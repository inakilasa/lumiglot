import { describe, expect, it } from "vitest";
import { type SimHandle, threeDevices } from "./testing/scenario.js";

/** Fault injection on the simulated network (not real devices or a real relay). */
type Setup = Awaited<ReturnType<typeof threeDevices>>;
const byName = (setup: Setup, name: string) =>
  setup.handles.find((h) => h.name === name) as SimHandle;
const roomOf = (setup: Setup) => setup.handles[0]?.device.peer.config.keys.roomId ?? "";

describe("faults (simulated)", () => {
  it("replaying 20 old sessions and the live one delivers nothing, also after a reconnection", async () => {
    const setup = await threeDevices(31);
    for (let i = 0; i < 20; i++) {
      setup.net.at(20_000 + i * 6_000, () => setup.net.setOnline("iphone", false));
      setup.net.at(22_000 + i * 6_000, () => setup.net.setOnline("iphone", true));
    }
    setup.net.at(150_000, () => setup.net.setOnline("pc", false));
    setup.net.at(152_000, () => setup.net.setOnline("pc", true));
    const pc = byName(setup, "pc");
    const iphone = byName(setup, "iphone");
    let injecting = false;
    let delivered = 0;
    const inner = pc.device.peer.onMessage;
    pc.device.peer.onMessage = (message, from, session) => {
      if (injecting && from === iphone.device.peer.config.deviceId) delivered++;
      inner(message, from, session);
    };
    setup.net.at(200_000, () => {
      injecting = true;
      for (const frame of [...setup.net.relayLog]) setup.net.inject(roomOf(setup), frame, "iphone");
    });
    setup.net.at(200_001, () => {
      injecting = false;
    });
    await setup.net.runUntil(230_000, setup.settle);
    expect(delivered).toBe(0);
    expect(iphone.device.peer.state.phase).toBe("linked");
    expect(Math.abs((iphone.device.filmTime() ?? 0) - 230_000)).toBeLessThan(100);
  });

  it("a hidden page never reconnects by itself, even with a retry pending", async () => {
    const setup = await threeDevices(32);
    const iphone = byName(setup, "iphone");
    setup.net.at(30_000, () => setup.net.setOnline("iphone", false));
    setup.net.at(30_500, () => iphone.device.peer.suspend());
    setup.net.at(35_000, () => setup.net.setOnline("iphone", true));
    const phases: string[] = [];
    setup.net.at(120_000, () => phases.push(iphone.device.peer.state.phase));
    setup.net.at(121_000, () => iphone.device.peer.resume());
    await setup.net.runUntil(130_000, setup.settle);
    expect(phases).toEqual(["standalone"]);
    expect(iphone.device.peer.state.phase).toBe("linked");
  });

  it("two screens get all subtitles despite loss, a late provider and asking at once", async () => {
    const setup = await threeDevices(33);
    const cues = Array.from({ length: 6_000 }, (_, i) => ({
      s: i * 1_000,
      e: i * 1_000 + 800,
      text: `Line ${i} — ${"word ".repeat(10)}`,
    }));
    const done: string[] = [];
    for (const h of setup.handles.slice(1)) {
      h.device.setScreen(true);
      h.device.onCues = (_track, result) => {
        if (result.status === "done") done.push(h.name);
      };
    }
    setup.net.at(25_000, () => byName(setup, "pc").device.provideCues("track-1", cues));
    await setup.net.runUntil(120_000, setup.settle);
    expect(done.sort()).toEqual(["ipad", "iphone"]);
  });

  it("two simultaneous claims converge on one source even when a claim is lost", async () => {
    const setup = await threeDevices(34);
    const pc = byName(setup, "pc");
    const ipad = byName(setup, "ipad");
    setup.net.at(20_000, () => {
      setup.net.setHeld("pc", true);
      pc.device.claimSource();
      ipad.device.claimSource();
    });
    setup.net.at(20_500, () => setup.net.setHeld("pc", false));
    await setup.net.runUntil(60_000, setup.settle);
    const sources = setup.handles.filter((h) => h.device.election.isSelf);
    expect(sources).toHaveLength(1);
    const winner = sources[0]?.device.peer.config.deviceId;
    for (const h of setup.handles) {
      if (h === sources[0]) continue;
      expect(h.device.election.status).toMatchObject({ kind: "peer", claim: { deviceId: winner } });
    }
  });
});
