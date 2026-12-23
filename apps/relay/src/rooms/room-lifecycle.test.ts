import { CLOSE } from "@lumiglot/link-relay/protocol";
import { describe, expect, it } from "vitest";
import { ROOM_LIMITS } from "./limits";
import { FakeRoom, FakeSocket, frame } from "./testing/fakes";

describe("room: idle and dead sockets", () => {
  it("closes sockets that send no frame for too long, even if they ping", async () => {
    const room = new FakeRoom();
    const a = await room.join();
    const b = await room.join();
    expect(room.alarm).toBe(room.time + ROOM_LIMITS.idleCheckMs);
    for (let t = 0; t < ROOM_LIMITS.idleMs + 60_000; t += 30_000) {
      room.time += 30_000;
      room.ping(a, b);
      if (t === 0) room.core.message(a, frame(0));
      if (t > ROOM_LIMITS.idleMs - 120_000) room.core.message(a, frame(t));
    }
    await room.core.alarm();
    expect(a.closed).toBeNull();
    expect(b.closed).toEqual({ code: CLOSE.idle, reason: "idle" });
    expect(room.alarm).toBe(room.time + ROOM_LIMITS.idleCheckMs);
    a.close(1000, "bye");
    await room.core.left(a);
    expect(room.alarm).toBeNull();
  });

  it("a device that dropped off without closing does not lock a full room", async () => {
    const room = new FakeRoom();
    const sockets = [await room.join(), await room.join(), await room.join(), await room.join()];
    room.time += ROOM_LIMITS.staleMs + 1;
    room.ping(...sockets.slice(0, 3));
    expect(room.core.admit()).toBeNull();
    expect(sockets[3]?.closed?.code).toBe(CLOSE.idle);
    expect(sockets.slice(0, 3).every((s) => s.closed === null)).toBe(true);
  });

  it("the alarm also closes dead sockets well before the idle limit", async () => {
    const room = new FakeRoom();
    const a = await room.join();
    const b = await room.join();
    room.time += ROOM_LIMITS.staleMs + 1;
    room.ping(a);
    await room.core.alarm();
    expect(a.closed).toBeNull();
    expect(b.closed?.code).toBe(CLOSE.idle);
  });

  it("keeps the alarm while another socket is still open", async () => {
    const room = new FakeRoom();
    const a = await room.join();
    await room.join();
    a.close(1000, "bye");
    await room.core.left(a);
    expect(room.alarm).not.toBeNull();
  });
});

describe("room: hibernation", () => {
  it("wakes with its sockets and last-seen times", async () => {
    const room = new FakeRoom();
    const a = await room.join();
    const b = await room.join();
    room.time += 60_000;
    room.ping(a, b);
    room.core.message(a, frame(1));
    room.hibernate();
    room.core.message(b, frame(2));
    expect(a.received).toEqual([frame(2)]);
    room.hibernate();
    room.time += ROOM_LIMITS.idleMs - 30_000;
    room.ping(a, b);
    await room.core.alarm();
    expect(a.closed).toBeNull();
    expect(b.closed).toBeNull();
    room.time += 60_000;
    room.ping(a, b);
    room.hibernate();
    await room.core.alarm();
    expect(a.closed?.code).toBe(CLOSE.idle);
  });

  it("going quiet until the object hibernates does not refill the rate buckets", async () => {
    const room = new FakeRoom();
    const a = await room.join();
    await room.join();
    for (let n = 0; n < ROOM_LIMITS.frameBurst; n++) room.core.message(a, frame(n));
    room.time += 5_000; // hibernates after ~10 s idle in production; 5 s refill = 10 frames
    room.hibernate();
    const refill = 5 * ROOM_LIMITS.framesPerSecond;
    for (let n = 0; n < refill; n++) room.core.message(a, frame(n));
    expect(a.closed).toBeNull();
    room.core.message(a, frame(0));
    expect(a.closed?.code).toBe(CLOSE.tooFast);
  });

  it("never echoes to the sender, even if the runtime hands back a new socket object", async () => {
    const room = new FakeRoom();
    const a = await room.join();
    const b = await room.join();
    room.hibernate();
    const twin = new FakeSocket();
    twin.attachment = a.attachment;
    room.core.message(twin, frame(1));
    expect(a.received).toEqual([]);
    expect(b.received).toEqual([frame(1)]);
  });

  it("treats a socket with a broken attachment as idle", async () => {
    const room = new FakeRoom();
    const a = await room.join();
    a.attachment = { seen: "yesterday" };
    room.hibernate();
    room.time += 1;
    room.ping(a);
    await room.core.alarm();
    expect(a.closed?.code).toBe(CLOSE.idle);
  });
});
