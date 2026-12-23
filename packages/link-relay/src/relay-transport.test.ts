import { deriveRoomKeys, LIMITS, type TransportHandlers } from "@lumiglot/link";
import { DEFAULT_RELAY_URL } from "@lumiglot/providers";
import { describe, expect, it } from "vitest";
import {
  createRelayTransport,
  type RelayCloseReason,
  type RelayTransportOptions,
  relayCloseReason,
  roomUrl,
  type SocketLike,
} from "./relay-transport.js";
import {
  CLOSE,
  KEEPALIVE_PING,
  KEEPALIVE_PONG,
  MAX_DEVICES,
  MAX_FRAME_CHARS,
  ROOM_ID,
} from "./room-protocol.js";

const ROOM = "AbCdEfGhIjKlMnOpQrStUw";

class FakeSocket implements SocketLike {
  readyState = 0;
  bufferedAmount = 0;
  sent: string[] = [];
  closedWith: number | undefined | null = null;
  onopen: ((event: unknown) => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;

  constructor(readonly url: string) {}
  send(data: string): void {
    this.sent.push(data);
  }
  close(code?: number): void {
    this.closedWith = code;
    this.readyState = 3;
  }
  open(): void {
    this.readyState = 1;
    this.onopen?.({});
  }
  serverClose(code: number): void {
    this.readyState = 3;
    this.onclose?.({ code });
  }
}

function setup(extra: RelayTransportOptions = {}) {
  const sockets: FakeSocket[] = [];
  const timers: Array<() => void> = [];
  const reasons: RelayCloseReason[] = [];
  const events: string[] = [];
  let time = 0;
  const transport = createRelayTransport({
    createSocket: (url) => {
      const socket = new FakeSocket(url);
      sockets.push(socket);
      return socket;
    },
    every: (_ms, fn) => {
      timers.push(fn);
      return () => timers.splice(timers.indexOf(fn), 1);
    },
    now: () => time,
    onClosed: (reason) => reasons.push(reason),
    later: (_ms, fn) => fn(),
    ...extra,
  });
  const handlers: TransportHandlers = {
    open: () => events.push("open"),
    frame: (text) => events.push(`frame:${text}`),
    close: () => events.push("close"),
  };
  return {
    transport,
    handlers,
    sockets,
    reasons,
    events,
    tick: (ms: number) => {
      time += ms;
      for (const fn of [...timers]) fn();
    },
    timers,
  };
}

describe("relay transport: wire contract", () => {
  it("matches the link protocol limits", () => {
    expect(MAX_FRAME_CHARS).toBe(LIMITS.MAX_FRAME_CHARS);
    expect(MAX_DEVICES).toBe(LIMITS.MAX_DEVICES);
  });

  it("accepts every room id the link derives, in its only spelling", async () => {
    for (let i = 0; i < 64; i++) {
      const secret = crypto.getRandomValues(new Uint8Array(32));
      expect((await deriveRoomKeys(secret)).roomId).toMatch(ROOM_ID);
    }
  });

  it("builds the room URL from the relay the app already uses", () => {
    expect(roomUrl(DEFAULT_RELAY_URL, ROOM)).toBe(
      `wss://${new URL(DEFAULT_RELAY_URL).host}/link/v1/rooms/${ROOM}`,
    );
    expect(roomUrl("http://localhost:8787", ROOM)).toBe(
      `ws://localhost:8787/link/v1/rooms/${ROOM}`,
    );
    for (const bad of [
      "http://relay.test",
      "https://u:p@relay.test",
      "https://relay.test:8443",
      "https://relay.test/sub/",
      "https://relay.test/?x=1",
      "nope",
    ]) {
      expect(roomUrl(bad, ROOM)).toBeNull();
    }
    expect(roomUrl(DEFAULT_RELAY_URL, "../../opensubtitles")).toBeNull();
  });

  it("maps close codes to reasons the UI can tell apart", () => {
    expect(relayCloseReason(CLOSE.full)).toBe("full");
    expect(relayCloseReason(CLOSE.tooFast)).toBe("tooFast");
    expect(relayCloseReason(CLOSE.tooBig)).toBe("tooBig");
    expect(relayCloseReason(CLOSE.idle)).toBe("idle");
    expect(relayCloseReason(CLOSE.badRequest)).toBe("badRequest");
    expect(relayCloseReason(1000)).toBe("normal");
    expect(relayCloseReason(1006)).toBe("network");
    expect(relayCloseReason(4999)).toBe("network");
  });
});

describe("relay transport: one connection", () => {
  it("opens, passes frames in, and filters what is not a frame", () => {
    const t = setup();
    t.transport.connect(ROOM, t.handlers);
    const socket = t.sockets[0] as FakeSocket;
    socket.open();
    socket.onmessage?.({ data: '{"v":1}' });
    socket.onmessage?.({ data: KEEPALIVE_PONG });
    socket.onmessage?.({ data: new ArrayBuffer(4) });
    socket.onmessage?.({ data: "x".repeat(MAX_FRAME_CHARS + 1) });
    expect(t.events).toEqual(["open", 'frame:{"v":1}']);
  });

  it("sends only while open, within size, and drops while the uplink is backed up", () => {
    const t = setup({ maxBufferedBytes: 100 });
    const connection = t.transport.connect(ROOM, t.handlers);
    const socket = t.sockets[0] as FakeSocket;
    connection.send("early");
    socket.open();
    connection.send("ok");
    connection.send("x".repeat(MAX_FRAME_CHARS + 1));
    socket.bufferedAmount = 101;
    connection.send("backed-up");
    expect(socket.sent).toEqual(["ok"]);
  });

  it("reports the room's reason once and tells the link the connection closed", () => {
    const t = setup();
    t.transport.connect(ROOM, t.handlers);
    const socket = t.sockets[0] as FakeSocket;
    socket.open();
    socket.serverClose(CLOSE.full);
    socket.serverClose(1006);
    expect(t.reasons).toEqual(["full"]);
    expect(t.events).toEqual(["open", "close"]);
    expect(t.timers).toHaveLength(0);
  });

  it("does not call back after the link closed it", () => {
    const t = setup();
    const connection = t.transport.connect(ROOM, t.handlers);
    const socket = t.sockets[0] as FakeSocket;
    socket.open();
    connection.close();
    socket.onmessage?.({ data: "late" });
    expect(socket.closedWith).toBe(1000);
    expect(t.events).toEqual(["open"]);
    expect(t.timers).toHaveLength(0);
  });

  it("lets the last frame (goodbye) go out before the close frame", () => {
    const pending: Array<{ ms: number; fn: () => void }> = [];
    const t = setup({ later: (ms, fn) => pending.push({ ms, fn }) });
    const connection = t.transport.connect(ROOM, t.handlers);
    const socket = t.sockets[0] as FakeSocket;
    socket.open();
    connection.send("bye-frame");
    connection.close();
    expect(socket.sent).toContain("bye-frame");
    expect(socket.closedWith).toBeNull();
    expect(pending.map((p) => p.ms)).toEqual([300]);
    pending[0]?.fn();
    expect(socket.closedWith).toBe(1000);
    expect(t.events).toEqual(["open"]);
  });

  it("closes at once when nothing was sent just before (rename, hidden page)", () => {
    const pending: Array<() => void> = [];
    const t = setup({ later: (_ms, fn) => pending.push(fn) });
    const connection = t.transport.connect(ROOM, t.handlers);
    const socket = t.sockets[0] as FakeSocket;
    socket.open();
    connection.send("anchor");
    t.tick(1_000);
    connection.close();
    expect(pending).toEqual([]);
    expect(socket.closedWith).toBe(1000);
  });

  it("fails a bad room id without touching the network", async () => {
    const t = setup();
    t.transport.connect("not-a-room", t.handlers);
    await Promise.resolve();
    expect(t.sockets).toHaveLength(0);
    expect(t.reasons).toEqual(["badRoomId"]);
    expect(t.events).toEqual(["close"]);
  });

  it("tells a bad relay URL apart from a bad room id", async () => {
    const t = setup({ relayUrl: "https://relay.test/sub/" });
    t.transport.connect(ROOM, t.handlers);
    await Promise.resolve();
    expect(t.sockets).toHaveLength(0);
    expect(t.reasons).toEqual(["badRelayUrl"]);
  });

  it("closes, not throws, when the socket cannot be created", async () => {
    const t = setup({
      createSocket: () => {
        throw new SyntaxError("blocked");
      },
    });
    t.transport.connect(ROOM, t.handlers);
    await Promise.resolve();
    expect(t.events).toEqual(["close"]);
  });
});

describe("relay transport: keep-alive", () => {
  it("pings the room and gives up on a path that stopped answering", () => {
    const t = setup({ keepaliveMs: 1_000 });
    t.transport.connect(ROOM, t.handlers);
    const socket = t.sockets[0] as FakeSocket;
    socket.open();
    t.tick(1_000);
    expect(socket.sent).toEqual([KEEPALIVE_PING]);
    socket.onmessage?.({ data: KEEPALIVE_PONG });
    t.tick(1_000);
    t.tick(1_000);
    expect(t.events).toEqual(["open"]);
    t.tick(1_000);
    expect(t.reasons).toEqual(["network"]);
    expect(t.events).toEqual(["open", "close"]);
    expect(socket.readyState).toBe(3);
  });
});
