import { describe, expect, it } from "vitest";
import { CHUNKS_PER_TICK, CueLink } from "./cue-server.js";
import { chunkCues } from "./cue-transfer.js";
import { formatLinkFacts } from "./link-facts.js";
import { threeDevices } from "./testing/scenario.js";

const lines = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    s: i * 2_000,
    e: i * 2_000 + 1_500,
    text: `Line ${i}`,
    n: `Línea ${i}`,
  }));

describe("screen mode (simulated)", () => {
  it("the second-language line travels with each cue", async () => {
    const setup = await threeDevices(41);
    const [pc, ipad] = setup.handles;
    ipad?.device.setScreen(true);
    pc?.device.provideCues("track-1", lines(300));
    let got: { text: string; n?: string | undefined }[] = [];
    if (ipad) {
      ipad.device.onCues = (_t, r) => {
        if (r.status === "done") got = r.cues;
      };
    }
    await setup.net.runUntil(30_000, setup.settle);
    expect(got).toHaveLength(300);
    expect(got[7]).toMatchObject({ text: "Line 7", n: "Línea 7" });
    expect(setup.net.relayLog.join("")).not.toContain("Línea");
  });

  it("a track too large to send is refused: the screen is told, not left waiting", async () => {
    const setup = await threeDevices(48);
    const [pc, ipad] = setup.handles;
    ipad?.device.setScreen(true);
    const huge = Array.from({ length: 10_001 }, (_, i) => ({ s: i, e: i + 1, text: "x" }));
    expect(pc?.device.provideCues("track-1", huge)).toBe(false);
    expect(pc?.device.provideCues("track-1", lines(3))).toBe(true);
    pc?.device.provideCues("track-1", huge);
    const seen: string[] = [];
    if (ipad) ipad.device.onCues = (_t, r) => void seen.push(r.status);
    await setup.net.runUntil(30_000, setup.settle);
    expect(seen).toContain("rejected");
  });

  it("a device that is not a screen neither asks for nor keeps the subtitles", async () => {
    const setup = await threeDevices(42);
    const [pc, ipad, iphone] = setup.handles;
    pc?.device.provideCues("track-1", lines(50));
    const heard: string[] = [];
    for (const h of [ipad, iphone]) if (h) h.device.onCues = (_t, _r) => heard.push(h.name);
    await setup.net.runUntil(40_000, setup.settle);
    expect(heard).toEqual([]);
    ipad?.device.setScreen(true);
    if (ipad) ipad.device.onCues = (_t, r) => r.status === "done" && heard.push("ipad-done");
    await setup.net.runUntil(80_000, setup.settle);
    expect(heard).toEqual(["ipad-done"]);
  });

  it("leaving screen mode forgets the track: coming back asks for it again", async () => {
    const setup = await threeDevices(43);
    const [pc, ipad] = setup.handles;
    pc?.device.provideCues("track-1", lines(20));
    let done = 0;
    if (ipad) ipad.device.onCues = (_t, r) => r.status === "done" && done++;
    ipad?.device.setScreen(true);
    await setup.net.runUntil(30_000, setup.settle);
    ipad?.device.setScreen(false);
    ipad?.device.setScreen(true);
    await setup.net.runUntil(80_000, setup.settle);
    expect(done).toBe(2);
  });

  it("held travels with the anchor and clears; the screen sees it", async () => {
    const setup = await threeDevices(44);
    const [pc, ipad] = setup.handles;
    await setup.net.runUntil(15_000, setup.settle);
    expect(ipad?.device.held).toBe(false);
    setup.player.held = true;
    await setup.net.runUntil(20_000, setup.settle);
    expect(ipad?.device.held).toBe(true);
    expect(pc?.device.held).toBe(true);
    setup.player.held = false;
    await setup.net.runUntil(25_000, setup.settle);
    expect(ipad?.device.held).toBe(false);
  });

  it("a lost pause or hold reaches the screen a second later, not at the next keep-alive", async () => {
    const setup = await threeDevices(49);
    const [pc, ipad] = setup.handles;
    await setup.net.runUntil(15_500, setup.settle);
    if (!pc || !ipad) throw new Error("no devices");
    const send = pc.device.peer.send.bind(pc.device.peer);
    let dropped = 0;
    pc.device.peer.send = async (message) => {
      if (message.t === "anchor" && dropped === 0) {
        dropped += 1; // the frame that says "held" never arrives
        return true;
      }
      return send(message);
    };
    setup.player.held = true;
    await setup.net.runUntil(19_500, setup.settle);
    expect(dropped).toBe(1);
    expect(ipad.device.held).toBe(true);
  });

  it("a source that went quiet while held no longer holds the screen", async () => {
    const setup = await threeDevices(46);
    const [pc, ipad] = setup.handles;
    await setup.net.runUntil(15_000, setup.settle);
    setup.player.held = true;
    await setup.net.runUntil(20_000, setup.settle);
    expect(ipad?.device.held).toBe(true);
    void pc?.device.releaseSource(); // the phone leaves while it was still "looking"
    setup.net.at(21_000, () => setup.net.setOnline("pc", false));
    await setup.net.runUntil(60_000, setup.settle);
    expect(ipad?.device.election.status.kind).toBe("lost");
    expect(ipad?.device.held).toBe(false);
    expect(ipad?.device.filmTime()).not.toBeNull();
  });

  it("leaving screen mode drops a half-received track", async () => {
    const setup = await threeDevices(47);
    const [pc, ipad] = setup.handles;
    pc?.device.provideCues("track-1", lines(6_000));
    ipad?.device.setScreen(true);
    await setup.net.runUntil(12_000, setup.settle);
    ipad?.device.setScreen(false);
    let done = 0;
    if (ipad) ipad.device.onCues = (_t, r) => r.status === "done" && done++;
    ipad?.device.setScreen(true);
    await setup.net.runUntil(120_000, setup.settle);
    expect(done).toBe(1); // a full new transfer, not a mix of old and new chunks
  });

  it("facts say state, role and correction, never text or ids", async () => {
    const setup = await threeDevices(45);
    await setup.net.runUntil(30_000, setup.settle);
    const facts = setup.handles[1]?.device.facts();
    expect(facts).toMatchObject({ phase: "linked", role: "follower", source: "peer" });
    expect(facts?.offsetMs).not.toBeNull();
    const text = formatLinkFacts(facts as NonNullable<typeof facts>).join("\n");
    expect(text).toMatch(/^link\.state: linked/);
    expect(text).not.toContain(setup.handles[0]?.device.peer.config.deviceId ?? "?");
  });

  it("chunks are paced: a few per tick, never the whole track at once", () => {
    const server = new CueLink();
    server.provide("t", lines(6_000));
    const total = chunkCues("t", lines(6_000)).length;
    expect(total).toBeGreaterThan(CHUNKS_PER_TICK * 2);
    server.request({ t: "cues?", track: "t" }, "a", 0);
    const sent: number[] = [];
    let ticks = 0;
    while (sent.length < total && ticks < 1_000) {
      const before = sent.length;
      server.drain((c) => sent.push(c.part));
      expect(sent.length - before).toBeLessThanOrEqual(CHUNKS_PER_TICK);
      ticks += 1;
    }
    expect(sent).toHaveLength(total);
    // a second asker while queued does not duplicate chunks already waiting
    server.request({ t: "cues?", track: "t" }, "b", 0);
    server.request({ t: "cues?", track: "t" }, "c", 20_000);
    const queued: number[] = [];
    server.drain((c) => queued.push(c.part), 10_000);
    expect(new Set(queued).size).toBe(queued.length);
  });
});
