// Linked-devices rooms on the real Workers runtime (workerd, started by the Cloudflare Vite
// plugin as `vite dev` does): the actual Worker, Durable Object and hibernation API, locally.
import { fileURLToPath } from "node:url";
import {
  type CueAssembly,
  deriveRoomKeys,
  LinkDevice,
  LinkPeer,
  newRoomSecret,
  parseRoomSecret,
  type Role,
  randomId,
  webRandom,
} from "@lumiglot/link";
import { FULL_CAPS_FOR_TESTS, SimPlayer } from "@lumiglot/link/testing";
import { createRelayTransport, socketFrom } from "@lumiglot/link-relay";
import {
  CLOSE,
  KEEPALIVE_PING,
  KEEPALIVE_PONG,
  MAX_FRAME_CHARS,
} from "@lumiglot/link-relay/protocol";
import { createServer, type ViteDevServer } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ROOM_LIMITS } from "./limits";

const ORIGIN = "https://inakilasa.github.io";
const relayRoot = fileURLToPath(new URL("../..", import.meta.url));
let server: ViteDevServer;
let base: URL;

beforeAll(async () => {
  server = await createServer({
    root: relayRoot,
    configFile: `${relayRoot}vite.config.ts`,
    logLevel: "silent",
    server: { host: "127.0.0.1", port: 0, cors: false }, // Vite's own CORS would answer preflights
  });
  await server.listen();
  const local = server.resolvedUrls?.local[0];
  if (!local) throw new Error("relay dev server did not start");
  base = new URL(local);
}, 60_000);

afterAll(async () => {
  await server?.close();
});

let roomCounter = 0;
/** A fresh valid room id per test (22 base64url characters, canonical last one). */
function freshRoom(): string {
  roomCounter += 1;
  return `${`t${Date.now().toString(36)}${roomCounter}`.padEnd(21, "x")}A`;
}

interface Client {
  ws: WebSocket;
  frames: string[];
  closed: Promise<{ code: number; reason: string }>;
}

function connect(room: string, origin = ORIGIN, path = `/link/v1/rooms/${room}`): Promise<Client> {
  const ws = new WebSocket(`ws://${base.host}${path}`, { headers: { Origin: origin } });
  const frames: string[] = [];
  ws.onmessage = (event) => frames.push(String(event.data));
  const closed = new Promise<{ code: number; reason: string }>((resolve) => {
    ws.addEventListener("close", (event) => resolve({ code: event.code, reason: event.reason }));
  });
  return new Promise((resolve) => {
    ws.onopen = () => resolve({ ws, frames, closed });
    void closed.then(() => resolve({ ws, frames, closed }));
  });
}

const until = async (check: () => boolean, ms = 3_000) => {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) throw new Error("timed out");
    await new Promise((r) => setTimeout(r, 20));
  }
};
const settle = () => new Promise((r) => setTimeout(r, 200));

describe("rooms on workerd", () => {
  it("forwards to the other sockets of the same room only, never echoes", async () => {
    const room = freshRoom();
    const [a, b, other] = [await connect(room), await connect(room), await connect(freshRoom())];
    a.ws.send('{"n":1}');
    await until(() => b.frames.length === 1);
    await settle();
    expect(b.frames).toEqual(['{"n":1}']);
    expect(a.frames).toEqual([]);
    expect(other.frames).toEqual([]);
    for (const c of [a, b, other]) c.ws.close();
  });

  it("forwards a goodbye sent right before the sender closes (M7c-T4)", async () => {
    const room = freshRoom();
    const [a, b] = [await connect(room), await connect(room)];
    a.ws.send('{"bye":1}');
    a.ws.close(1000, "bye");
    await until(() => b.frames.length === 1);
    expect(b.frames).toEqual(['{"bye":1}']);
    b.ws.close();
  });

  it("answers the keep-alive itself and does not forward it", async () => {
    const room = freshRoom();
    const [a, b] = [await connect(room), await connect(room)];
    a.ws.send(KEEPALIVE_PING);
    await until(() => a.frames.length === 1);
    await settle();
    expect(a.frames).toEqual([KEEPALIVE_PONG]);
    expect(b.frames).toEqual([]);
    a.ws.close();
    b.ws.close();
  });

  it("refuses other origins and bad room ids", async () => {
    const evil = await connect(freshRoom(), "https://evil.test");
    expect((await evil.closed).code).toBe(1006);
    const bad = await connect("x", ORIGIN, "/link/v1/rooms/not-a-room");
    expect(await bad.closed).toEqual({ code: CLOSE.badRequest, reason: "badRequest" });
  });

  it("refuses a fifth device with a code the adapter can read", async () => {
    const room = freshRoom();
    const four = await Promise.all([1, 2, 3, 4].map(() => connect(room)));
    const fifth = await connect(room);
    expect(await fifth.closed).toEqual({ code: CLOSE.full, reason: "full" });
    for (const c of four) c.ws.close();
  });

  it("closes a sender of oversized or binary frames, the others stay", async () => {
    const room = freshRoom();
    const [a, b, c] = [await connect(room), await connect(room), await connect(room)];
    a.ws.send("x".repeat(MAX_FRAME_CHARS + 1));
    expect((await a.closed).code).toBe(CLOSE.tooBig);
    b.ws.send(new Uint8Array([1, 2, 3]));
    expect((await b.closed).code).toBe(CLOSE.badRequest);
    expect(c.frames).toEqual([]);
    expect(c.ws.readyState).toBe(WebSocket.OPEN);
    c.ws.close();
  });

  it("closes a flooding sender; the receiver got the burst before that", async () => {
    const room = freshRoom();
    const [flooder, receiver] = [await connect(room), await connect(room)];
    const sent = ROOM_LIMITS.frameStart + 100;
    for (let n = 0; n < sent; n++) flooder.ws.send(`{"n":${n}}`);
    expect((await flooder.closed).code).toBe(CLOSE.tooFast);
    await until(() => receiver.frames.length >= ROOM_LIMITS.frameStart);
    await settle(); // nothing after the close may follow
    expect(receiver.frames.length).toBeLessThan(ROOM_LIMITS.frameStart + 5);
    receiver.ws.close();
  });

  it("keeps the subtitle routes as they were", async () => {
    const response = await fetch(new URL("/x", base), { headers: { Origin: "https://evil.test" } });
    expect(response.status).toBe(403);
    const preflight = await fetch(new URL("/opensubtitles/api/v1/subtitles", base), {
      method: "OPTIONS",
      headers: { Origin: ORIGIN },
    });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("Access-Control-Allow-Origin")).toBe(ORIGIN);
  });
});

async function device(secret: Uint8Array, roles: Role[], label: string): Promise<LinkDevice> {
  const transport = createRelayTransport({
    relayUrl: base.origin,
    createSocket: (url) => socketFrom(new WebSocket(url, { headers: { Origin: ORIGIN } })),
  });
  const peer = new LinkPeer({
    keys: await deriveRoomKeys(secret),
    transport,
    deviceId: randomId(webRandom),
    roles,
    label,
    now: Date.now,
    random: webRandom,
  });
  return new LinkDevice(peer);
}

describe("three LinkDevices through a real room", () => {
  it("follow the source's film time, send a command and get the subtitles", async () => {
    const secret = parseRoomSecret(newRoomSecret());
    if (!secret) throw new Error("bad secret");
    const pc = await device(secret, ["source"], "pc");
    const ipad = await device(secret, ["screen"], "ipad");
    const iphone = await device(secret, ["remote"], "iphone");
    const all = [pc, ipad, iphone];
    const player = new SimPlayer();
    const cues = Array.from({ length: 3_000 }, (_, i) => ({
      s: i * 2_000,
      e: i * 2_000 + 1_500,
      text: `Line ${i}: a sentence long enough to look like a real subtitle.`,
    }));
    const received: CueAssembly[] = [];
    ipad.setScreen(true);
    ipad.onCues = (_track, result) => received.push(result);
    pc.onCommand = (command) => player.apply(command, Date.now());
    pc.provideCues(player.track.id, cues);
    for (const d of all) d.peer.pair();
    pc.claimSource();
    player.play(60_000, Date.now());
    const loop = setInterval(() => {
      for (const d of all) d.tick();
      pc.observe(player.state(Date.now()), FULL_CAPS_FOR_TESTS, player.track);
    }, 100);
    try {
      await until(() => all.every((d) => d.peer.state.phase === "linked"), 10_000);
      await until(() => ipad.filmTime() !== null && iphone.filmTime() !== null, 10_000);
      for (const follower of [ipad, iphone]) {
        const error = Math.abs((follower.filmTime() ?? 0) - player.position(Date.now()));
        expect(error).toBeLessThan(250);
      }
      await until(() => iphone.sourceOffset() !== null, 10_000);
      const acks: boolean[] = [];
      iphone.onAck = (ack) => acks.push(ack.ok);
      expect(iphone.command("pause")).toHaveProperty("id");
      await until(() => acks.length > 0, 5_000);
      expect(acks[0]).toBe(true);
      expect(player.applied).toEqual(["pause"]);
      await until(() => received.some((r) => r.status === "done"), 15_000);
      const done = received.find((r) => r.status === "done");
      expect(done?.status === "done" && done.cues).toHaveLength(cues.length);
    } finally {
      clearInterval(loop);
      await Promise.all(all.map((d) => d.peer.unlink()));
    }
  }, 60_000);
});
