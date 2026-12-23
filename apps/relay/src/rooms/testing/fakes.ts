// Fake hibernatable sockets and Durable Object for room tests (no Workers runtime).
import { expect } from "vitest";
import { RoomCore, type RoomHost, type RoomSocket } from "../room-core";

export class FakeSocket implements RoomSocket {
  readyState = 1;
  received: string[] = [];
  closed: { code: number; reason: string } | null = null;
  attachment: unknown = null;
  failing = false;
  pingAt: number | null = null;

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
export class FakeRoom implements RoomHost<FakeSocket> {
  time = 1_000_000;
  alarm: number | null = null;
  readonly all: FakeSocket[] = [];
  core = new RoomCore(this);

  #ids = 0;
  sockets = () => this.all;
  lastPing = (socket: FakeSocket) => socket.pingAt;
  newId = () => `socket-${++this.#ids}`;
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

  /** The runtime answered these sockets' keep-alive pings now. */
  ping(...sockets: FakeSocket[]): void {
    for (const socket of sockets) socket.pingAt = this.time;
  }

  hibernate(): void {
    this.core = new RoomCore(this);
  }
}

export const frame = (n: number) =>
  JSON.stringify({ v: 1, from: "a", s: "b", n, c: "x".repeat(30) });
