import { describe, expect, it } from "vitest";
import { every, type SimHandle, stats, threeDevices } from "./testing/scenario.js";

/**
 * Simulated network and clocks only (sim-network.ts): no real phones, Wi-Fi or relay. Render
 * and decoder latency of real screens are not modelled. Error = film time a follower shows
 * minus the source player's real position at the same instant.
 */
type Setup = Awaited<ReturnType<typeof threeDevices>>;

function sampler(setup: Setup, from: number) {
  const errors: Record<string, number[]> = { ipad: [], iphone: [] };
  every(setup.net, 100, () => {
    if (setup.net.now < from) return;
    for (const h of setup.handles.slice(1)) {
      const t = h.device.filmTime();
      if (t !== null && !h.suspended)
        errors[h.name]?.push(t - setup.player.position(setup.net.now));
    }
  });
  return errors;
}

const handle = (setup: Setup, name: string) =>
  setup.handles.find((h) => h.name === name) as SimHandle;

describe("simulated room (not real devices)", () => {
  it("followers track the source within tens of ms on home Wi-Fi + phone network", async () => {
    const report: string[] = [];
    for (const seed of [1, 2, 3]) {
      const setup = await threeDevices(seed);
      const errors = sampler(setup, 10_000);
      await setup.net.runUntil(600_000, setup.settle);
      const ipad = stats(errors.ipad ?? []);
      const iphone = stats(errors.iphone ?? []);
      const f = (s: typeof ipad) =>
        `p50 ${s.p50.toFixed(0)}/p95 ${s.p95.toFixed(0)}/max ${s.max.toFixed(0)}`;
      report.push(`seed ${seed} (ms): ipad ${f(ipad)}; iphone ${f(iphone)}`);
      expect(ipad.samples).toBeGreaterThan(5_000);
      expect(ipad.p95).toBeLessThan(60);
      expect(iphone.p95).toBeLessThan(60);
      expect(Math.max(ipad.max, iphone.max)).toBeLessThan(120);
      const frames = setup.net.relayLog.length;
      report.push(`  frames through the relay in 10 min (3 devices): ${frames}`);
      expect(frames).toBeLessThan(150);
    }
    console.info(report.join("\n"));
  });

  it("remote pause and seek reach the player once, followers snap and settle", async () => {
    // Seed 12, not 11: the extra first-anchor copies (M7c-T7) shift the per-frame loss draws.
    const setup = await threeDevices(12);
    const iphone = handle(setup, "iphone");
    const acks: boolean[] = [];
    iphone.device.onAck = (ack) => acks.push(ack.ok);
    setup.net.at(30_000, () => iphone.device.command("pause"));
    setup.net.at(40_000, () => iphone.device.command("seek", 600_000));
    setup.net.at(45_000, () => iphone.device.command("play"));
    const errors = sampler(setup, 46_500);
    await setup.net.runUntil(90_000, setup.settle);
    expect(setup.player.applied).toEqual(["pause", "seek", "play"]);
    expect(acks).toEqual([true, true, true]);
    expect(Math.abs(setup.player.position(90_000) - (600_000 + 45_000))).toBeLessThan(1_000);
    expect(stats(errors.ipad ?? []).p95).toBeLessThan(60);
  });

  it("a stale pause never fires: late delivery expires, after reconnection it is not live", async () => {
    const setup = await threeDevices(12);
    const iphone = handle(setup, "iphone");
    let captured = "";
    const rejected: string[] = [];
    const pc = handle(setup, "pc");
    const send = pc.device.peer.send.bind(pc.device.peer);
    pc.device.peer.send = (m) => {
      if (m.t === "ack" && m.reason) rejected.push(m.reason);
      return send(m);
    };
    setup.net.at(30_000, () => {
      const before = setup.net.relayLog.length;
      setup.net.setHeld("iphone", true);
      iphone.device.command("pause");
      void iphone.device.peer.settled().then(() => {
        captured = setup.net.relayLog[before] ?? "";
      });
    });
    // The relay holds the frame and its resends (up to half the TTL), then delivers it late.
    setup.net.at(40_000, () => setup.net.setHeld("iphone", false));
    const replay = () => setup.net.inject(roomOf(setup), captured, "iphone");
    setup.net.at(30_000 + 20_000, replay);
    setup.net.at(60_000, () => setup.net.setOnline("iphone", false));
    setup.net.at(70_000, () => setup.net.setOnline("iphone", true));
    setup.net.at(150_000, replay);
    await setup.net.runUntil(160_000, setup.settle);
    expect(captured).not.toBe("");
    expect(setup.player.applied).toEqual([]);
    expect(rejected).toEqual(["expired"]);
  });

  it("a phone suspended for minutes goes on alone, rejoins by itself, one correction", async () => {
    const setup = await threeDevices(13);
    const iphone = handle(setup, "iphone");
    setup.net.at(60_000, () => {
      iphone.suspended = true;
      iphone.clock.pause();
      iphone.device.peer.suspend();
      setup.net.setOnline("iphone", false);
    });
    setup.net.at(300_000, () => {
      setup.net.setOnline("iphone", true);
      iphone.suspended = false;
      iphone.clock.resume();
      iphone.device.peer.resume();
    });
    const rejoin: number[] = [];
    every(setup.net, 100, () => {
      if (
        setup.net.now > 300_000 &&
        rejoin.length === 0 &&
        iphone.device.peer.state.phase === "linked"
      )
        rejoin.push(setup.net.now - 300_000);
    });
    const errors = sampler(setup, 310_000);
    await setup.net.runUntil(400_000, setup.settle);
    expect(rejoin[0]).toBeLessThan(5_000);
    expect(stats(errors.iphone ?? []).p95).toBeLessThan(60);
    console.info(`suspended phone: linked again ${rejoin[0]} ms after waking`);
  });

  it("an iPad that loses the network keeps going on its own clock and glides back", async () => {
    const setup = await threeDevices(14);
    const ipad = handle(setup, "ipad");
    setup.net.at(60_000, () => setup.net.setOnline("ipad", false));
    setup.net.at(120_000, () => setup.net.setOnline("ipad", true));
    const during: number[] = [];
    let backwards = 0;
    let last = -1;
    every(setup.net, 100, () => {
      const t = ipad.device.filmTime();
      if (t === null) return;
      if (t < last - 1) backwards++;
      last = t;
      if (setup.net.now > 61_000 && setup.net.now < 120_000) {
        expect(ipad.device.peer.state.phase).not.toBe("linked");
        during.push(t - setup.player.position(setup.net.now));
      }
    });
    const errors = sampler(setup, 160_000);
    await setup.net.runUntil(200_000, setup.settle);
    expect(stats(during).max).toBeLessThan(60);
    expect(backwards).toBe(0);
    expect(ipad.device.peer.state.phase).toBe("linked");
    expect(stats(errors.ipad ?? []).p95).toBeLessThan(60);
  });

  it("a hostile relay replaying every frame and flooding garbage changes nothing", async () => {
    const setup = await threeDevices(15);
    const iphone = handle(setup, "iphone");
    setup.net.at(30_000, () => iphone.device.command("pause"));
    setup.net.at(35_000, () => iphone.device.command("play"));
    setup.net.at(60_000, () => {
      for (const frame of [...setup.net.relayLog]) setup.net.inject(roomOf(setup), frame);
      for (let i = 0; i < 200; i++) setup.net.inject(roomOf(setup), `{"v":1,"junk":${i}}`);
    });
    const errors = sampler(setup, 40_000);
    await setup.net.runUntil(90_000, setup.settle);
    expect(setup.player.applied).toEqual(["pause", "play"]);
    expect(stats(errors.ipad ?? []).p95).toBeLessThan(60);
    for (const frame of setup.net.relayLog) {
      expect(frame).not.toMatch(/Sim film|track-1|pause|anchor|hello/);
    }
  });
});

function roomOf(setup: Setup): string {
  return setup.handles[0]?.device.peer.config.keys.roomId ?? "";
}
