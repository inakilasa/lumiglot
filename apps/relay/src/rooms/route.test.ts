import { describe, expect, it } from "vitest";
import { defaultConfig, LINK_EXTENSION_ORIGINS } from "../config";
import { ClientAttempts, clientKey } from "./client-attempts";
import { CLIENT_LIMITS } from "./limits";
import { isRoomRequest, roomDecision } from "./route";

const ROOM = "AbCdEfGhIjKlMnOpQrStUw";
const ORIGIN = "https://inakilasa.github.io";

function upgrade(path: string, headers: Record<string, string> = {}, method = "GET") {
  return new Request(`https://relay.test${path}`, {
    method,
    headers: {
      Origin: ORIGIN,
      Upgrade: "websocket",
      "CF-Connecting-IP": "203.0.113.7",
      ...headers,
    },
  });
}

const decide = (request: Request, attempts = new ClientAttempts(), config = defaultConfig) =>
  roomDecision(request, config, attempts, 0);

describe("rooms: which upgrades reach a room", () => {
  it("passes a well-formed upgrade from an allowed origin to its room", () => {
    expect(decide(upgrade(`/link/v1/rooms/${ROOM}`))).toEqual({ kind: "room", roomId: ROOM });
    expect(decide(upgrade(`/link/v1/rooms/${ROOM}`, { Upgrade: "WebSocket" })).kind).toBe("room");
  });

  it("refuses other origins and a missing Origin before any upgrade", () => {
    const evil = decide(upgrade(`/link/v1/rooms/${ROOM}`, { Origin: "https://evil.test" }));
    expect(evil).toEqual({ kind: "http", status: 403, message: "origin not allowed" });
    const request = upgrade(`/link/v1/rooms/${ROOM}`);
    request.headers.delete("Origin");
    expect(decide(request)).toMatchObject({ kind: "http", status: 403 });
  });

  it("uses the same app origins as the subtitle routes plus the Chrome extension's fixed id (M8-T5a)", () => {
    expect(defaultConfig.linkOrigins).toEqual([
      ...defaultConfig.allowedOrigins,
      ...LINK_EXTENSION_ORIGINS,
    ]);
    expect(LINK_EXTENSION_ORIGINS).toEqual(["chrome-extension://jnnnefjhadaeellfmpclbhnncjoeepgb"]);
    const room = `/link/v1/rooms/${ROOM}`;
    const extension = upgrade(room, {
      Origin: "chrome-extension://jnnnefjhadaeellfmpclbhnncjoeepgb",
    });
    expect(decide(extension)).toMatchObject({ kind: "room" });
    for (const other of [
      "chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "moz-extension://0d6c1c2a-1111-4222-8333-444455556666",
    ]) {
      expect(decide(upgrade(room, { Origin: other }))).toMatchObject({ status: 403 });
    }
  });

  it("asks for a WebSocket upgrade on GET only", () => {
    const plain = upgrade(`/link/v1/rooms/${ROOM}`);
    plain.headers.delete("Upgrade");
    expect(decide(plain)).toMatchObject({ kind: "http", status: 426 });
    expect(decide(upgrade(`/link/v1/rooms/${ROOM}`, {}, "POST"))).toMatchObject({ status: 426 });
  });

  it("refuses room ids that are not 22 canonical base64url characters", () => {
    for (const id of [
      "",
      "short",
      `${ROOM}A`,
      "AbCdEfGhIjKlMnOpQrStUv", // last character carries bits a 16-byte id cannot have
      "AbCdEfGhIjKlMnOpQrSt+w",
      "AbCdEfGhIjKlMnOpQrSt/w",
      `${ROOM}/x`,
      "..%2F..%2FopensubtitleQ",
    ]) {
      expect(decide(upgrade(`/link/v1/rooms/${id}`))).toEqual({
        kind: "refuse",
        reason: "badRequest",
      });
    }
    expect(decide(upgrade(`/link/v1/rooms/${ROOM}?x=1`))).toMatchObject({ kind: "refuse" });
  });

  it("slows down one client that opens too many connections", () => {
    const attempts = new ClientAttempts();
    for (let i = 0; i < CLIENT_LIMITS.attemptsPerMinute; i++) {
      expect(decide(upgrade(`/link/v1/rooms/${ROOM}`), attempts).kind).toBe("room");
    }
    expect(decide(upgrade(`/link/v1/rooms/${ROOM}`), attempts)).toEqual({
      kind: "refuse",
      reason: "tooFast",
    });
    const other = upgrade(`/link/v1/rooms/${ROOM}`, { "CF-Connecting-IP": "198.51.100.1" });
    expect(decide(other, attempts).kind).toBe("room");
    expect(
      roomDecision(upgrade(`/link/v1/rooms/${ROOM}`), defaultConfig, attempts, 60_000).kind,
    ).toBe("room");
  });

  it("can be switched off without touching the subtitle routes", () => {
    const off = { ...defaultConfig, roomsEnabled: false };
    expect(decide(upgrade(`/link/v1/rooms/${ROOM}`), new ClientAttempts(), off)).toMatchObject({
      kind: "http",
      status: 404,
    });
  });

  it("only room paths are room requests", () => {
    expect(isRoomRequest(upgrade(`/link/v1/rooms/${ROOM}`))).toBe(true);
    expect(isRoomRequest(upgrade("/opensubtitles/api/v1/subtitles"))).toBe(false);
    expect(isRoomRequest(upgrade("/link/v1/room"))).toBe(false);
  });
});

describe("rooms: client attempt table", () => {
  it("counts IPv4 addresses one by one and IPv6 by /64", () => {
    expect(clientKey("203.0.113.7")).toBe("203.0.113.7");
    expect(clientKey("2001:db8:1:2:aaaa::1")).toBe("2001:db8:1:2::/64");
    expect(clientKey("2001:DB8:1:2:ffff:0:0:9")).toBe("2001:db8:1:2::/64");
    expect(clientKey("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(clientKey("::1")).toBe("0:0:0:0::/64");
    expect(clientKey("::ffff:203.0.113.7")).toBe("203.0.113.7");
    const attempts = new ClientAttempts();
    for (let i = 0; i < CLIENT_LIMITS.attemptsPerMinute; i++) {
      expect(attempts.allow(`2001:db8:1:2::${i.toString(16)}`, 0)).toBe(true);
    }
    expect(attempts.allow("2001:db8:1:2:9999::1", 0)).toBe(false);
  });

  it("stays bounded: forgets expired windows first, then the oldest", () => {
    const attempts = new ClientAttempts();
    for (let i = 0; i <= CLIENT_LIMITS.attemptsPerMinute; i++) attempts.allow("198.51.100.9", 0);
    expect(attempts.allow("198.51.100.9", 0)).toBe(false);
    for (let i = 0; i < CLIENT_LIMITS.maxTrackedClients; i++)
      attempts.allow(`10.0.${i >> 8}.${i & 255}`, 1);
    expect(attempts.allow("10.0.0.0", 1)).toBe(true);
    for (let i = 0; i < 100; i++) attempts.allow(`10.200.${i >> 8}.${i & 255}`, 2);
    expect(attempts.allow("10.0.0.0", 2)).toBe(true);
  });
});
