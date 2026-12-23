import { CLOSE, KEEPALIVE_PING, MAX_FRAME_CHARS } from "@lumiglot/link-relay/protocol";
import { describe, expect, it } from "vitest";
import { ROOM_LIMITS } from "./limits";
import { RoomCore, type RoomHost, type RoomSocket } from "./room-core";

class FakeSocket implements RoomSocket {
  readyState = 1;
  received: string[] = [];
  closed: { code: number; reason: string } | null = null;
  attachment: unknown = null;
  failing = false;

  send(text: string): void {
    if (this.failing) throw new Error("socket is gone");
    this.received.push(text);
  }
  close(code: number, reason: string): void {
    this.closed = { code, reason };
    this.readyState = 3;
  }
  serializeAttachment(value: unknown): void {
    this.attachment = structuredClone(value);
  }
  deserializeAttachment(): unknown {
    return this.attachment;
  }
}

/** A fake Durable Object: sockets and alarm survive a "hibernation" (a new RoomCore). */
class FakeRoom implements RoomHost<FakeSocket> {
  time = 1_000_000;
  alarm: number | null = null;
  readonly all: FakeSocket[] = [];
  core = new RoomCore(this);

  sockets = () => this.all;
  ensureAlarm = async (at: number) => {
    this.alarm ??= at;
  };
  setAlarm = async (at: number) => {
    this.alarm = at;
  };
  deleteAlarm = async () => {
    this.alarm = null;
  };
  now = () => this.time;

  async join(): Promise<FakeSocket> {
    expect(this.core.admit()).toBeNull();
    const socket = new FakeSocket();
    this.all.push(socket);
    await this.core.joined(socket);
    return socket;
  }

  hibernate(): void {
    this.core = new RoomCore(this);
  }
}

const frame = (n: number) => JSON.stringify({ v: 1, from: "a", s: "b", n, c: "x".repeat(30) });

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

  it("lets a subtitle burst through but closes a flooding sender", async () => {
    const room = new FakeRoom();
    const a = await room.join();
    const b = await room.join();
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

describe("room: idle sockets and hibernation", () => {
  it("closes sockets silent for too long and stops checking when the room is empty", async () => {
    const room = new FakeRoom();
    const a = await room.join();
    const b = await room.join();
    expect(room.alarm).toBe(room.time + ROOM_LIMITS.idleCheckMs);
    room.time += ROOM_LIMITS.idleMs - 30_000;
    room.core.message(a, frame(1));
    room.time += 60_000;
    await room.core.alarm();
    expect(a.closed).toBeNull();
    expect(b.closed).toEqual({ code: CLOSE.idle, reason: "idle" });
    expect(room.alarm).toBe(room.time + ROOM_LIMITS.idleCheckMs);
    a.close(1000, "bye");
    await room.core.left(a);
    expect(room.alarm).toBeNull();
  });

  it("keeps the alarm while another socket is still open", async () => {
    const room = new FakeRoom();
    const a = await room.join();
    await room.join();
    a.close(1000, "bye");
    await room.core.left(a);
    expect(room.alarm).not.toBeNull();
  });

  it("wakes from hibernation with its sockets and last-seen times", async () => {
    const room = new FakeRoom();
    const a = await room.join();
    const b = await room.join();
    room.time += 2 * 60_000;
    room.core.message(a, frame(1)); // a is seen again; b is not
    room.hibernate();
    room.core.message(b, frame(2));
    expect(a.received).toEqual([frame(2)]);
    room.hibernate();
    room.time += ROOM_LIMITS.idleMs - 60_000;
    await room.core.alarm();
    expect(a.closed).toBeNull();
    expect(b.closed).toBeNull();
    room.time += 2 * 60_000;
    room.hibernate();
    await room.core.alarm();
    expect(a.closed?.code).toBe(CLOSE.idle);
  });

  it("treats a socket with a broken attachment as idle", async () => {
    const room = new FakeRoom();
    const a = await room.join();
    a.attachment = { seen: "yesterday" };
    room.hibernate();
    await room.core.alarm();
    expect(a.closed?.code).toBe(CLOSE.idle);
  });
});
