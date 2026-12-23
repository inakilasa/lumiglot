import { CLOSE, KEEPALIVE_PING, MAX_FRAME_CHARS } from "@lumiglot/link-relay/protocol";
import { describe, expect, it } from "vitest";
import { ROOM_LIMITS } from "./limits";
import { FakeRoom, frame } from "./testing/fakes";

describe("room: forwarding", () => {
  it("sends a frame to every other socket, never back to the sender", async () => {
    const room = new FakeRoom();
    const [a, b, c] = [await room.join(), await room.join(), await room.join()];
    room.core.message(a, frame(1));
    expect(a.received).toEqual([]);
    expect(b.received).toEqual([frame(1)]);
    expect(c.received).toEqual([frame(1)]);
  });

  it("keeps rooms apart", async () => {
    const one = new FakeRoom();
    const two = new FakeRoom();
    const a = await one.join();
    const b = await one.join();
    const x = await two.join();
    one.core.message(a, frame(1));
    expect(b.received).toHaveLength(1);
    expect(x.received).toHaveLength(0);
  });

  it("does not forward the keep-alive ping", async () => {
    const room = new FakeRoom();
    const a = await room.join();
    const b = await room.join();
    room.core.message(a, KEEPALIVE_PING);
    expect(b.received).toEqual([]);
    expect(a.closed).toBeNull();
  });

  it("a receiver that is gone does not stop the others (slow or broken receiver)", async () => {
    const room = new FakeRoom();
    const [a, b, c] = [await room.join(), await room.join(), await room.join()];
    b.failing = true;
    room.core.message(a, frame(1));
    expect(c.received).toEqual([frame(1)]);
    expect(a.closed).toBeNull();
  });

  it("drops frames still in flight from a sender it already closed", async () => {
    const room = new FakeRoom();
    const a = await room.join();
    const b = await room.join();
    room.core.message(a, "x".repeat(MAX_FRAME_CHARS + 1));
    expect(a.closed?.code).toBe(CLOSE.tooBig);
    room.core.message(a, frame(1));
    expect(b.received).toEqual([]);
  });

  it("forwards the last frame of a sender that is closing by itself (goodbye)", async () => {
    const room = new FakeRoom();
    const a = await room.join();
    const b = await room.join();
    a.readyState = 2; // the client's close frame was read before its last message was handled
    room.core.message(a, frame(1));
    expect(b.received).toEqual([frame(1)]);
  });

  it("still drops in-flight frames of a socket it closed after a hibernation", async () => {
    const room = new FakeRoom();
    const a = await room.join();
    const b = await room.join();
    room.core.message(a, "x".repeat(MAX_FRAME_CHARS + 1));
    room.hibernate();
    room.core.message(a, frame(1));
    expect(b.received).toEqual([]);
  });

  it("skips sockets that are closing", async () => {
    const room = new FakeRoom();
    const a = await room.join();
    const b = await room.join();
    b.readyState = 2;
    room.core.message(a, frame(1));
    expect(b.received).toEqual([]);
  });
});

describe("room: limits", () => {
  it("closes a sender of a frame over 64 KiB, and of binary frames", async () => {
    const room = new FakeRoom();
    const [a, b, c] = [await room.join(), await room.join(), await room.join()];
    room.core.message(a, "x".repeat(MAX_FRAME_CHARS));
    expect(b.received).toHaveLength(1);
    room.core.message(a, "x".repeat(MAX_FRAME_CHARS + 1));
    expect(a.closed).toEqual({ code: CLOSE.tooBig, reason: "tooBig" });
    room.core.message(c, new ArrayBuffer(8));
    expect(c.closed).toEqual({ code: CLOSE.badRequest, reason: "badRequest" });
    expect(b.received).toHaveLength(1);
  });

  it("refuses a fifth device", async () => {
    const room = new FakeRoom();
    for (let i = 0; i < 4; i++) await room.join();
    expect(room.core.admit()).toBe("full");
    room.all[0]?.close(1000, "bye");
    expect(room.core.admit()).toBeNull();
  });

  it("limits connection attempts per room per minute", async () => {
    const room = new FakeRoom();
    const verdicts = Array.from({ length: ROOM_LIMITS.joinsPerMinute + 1 }, () =>
      room.core.admit(),
    );
    expect(verdicts.slice(0, -1).every((v) => v === null)).toBe(true);
    expect(verdicts.at(-1)).toBe("tooFast");
    room.time += 60_000;
    expect(room.core.admit()).toBeNull();
  });

  it("a new socket gets a partial bucket, so reconnecting does not buy a full burst", async () => {
    const room = new FakeRoom();
    const a = await room.join();
    const b = await room.join();
    for (let n = 0; n < ROOM_LIMITS.frameStart; n++) room.core.message(a, frame(n));
    expect(a.closed).toBeNull();
    room.core.message(a, frame(0));
    expect(a.closed?.code).toBe(CLOSE.tooFast);
    expect(b.received).toHaveLength(ROOM_LIMITS.frameStart);
  });

  it("lets a subtitle burst through but closes a flooding sender", async () => {
    const room = new FakeRoom();
    const a = await room.join();
    const b = await room.join();
    const fill = (ROOM_LIMITS.frameBurst - ROOM_LIMITS.frameStart) / ROOM_LIMITS.framesPerSecond;
    room.time += fill * 1_000; // a source connected for a few minutes has a full bucket
    for (let n = 0; n < ROOM_LIMITS.frameBurst; n++) room.core.message(a, frame(n));
    expect(a.closed).toBeNull();
    expect(b.received).toHaveLength(ROOM_LIMITS.frameBurst);
    room.core.message(a, frame(999));
    expect(a.closed).toEqual({ code: CLOSE.tooFast, reason: "tooFast" });
    expect(b.received).toHaveLength(ROOM_LIMITS.frameBurst);
  });

  it("closes a sender that pushes too many bytes, even in few frames", async () => {
    const room = new FakeRoom();
    const a = await room.join();
    await room.join();
    room.time += 300_000; // full frame bucket: only the byte bucket can stop it
    const big = "x".repeat(MAX_FRAME_CHARS);
    const fits = Math.floor(ROOM_LIMITS.charBurst / MAX_FRAME_CHARS);
    for (let i = 0; i < fits; i++) room.core.message(a, big);
    expect(a.closed).toBeNull();
    room.core.message(a, big);
    expect(a.closed?.code).toBe(CLOSE.tooFast);
  });

  it("a steady sender within the rate is never closed", async () => {
    const room = new FakeRoom();
    const a = await room.join();
    await room.join();
    for (let n = 0; n < 2_000; n++) {
      room.time += 1_000 / ROOM_LIMITS.framesPerSecond;
      room.core.message(a, frame(n));
    }
    expect(a.closed).toBeNull();
  });
});
