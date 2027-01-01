import { afterEach, describe, expect, it, vi } from "vitest";
import { type FetchLike, handleRequest, installBridge } from "./bridge-frame";
import { PORT_OFFER, READY } from "./protocol";

const NONCE = "0123456789abcdef0123456789abcdef";
const auth = {
  deviceId: "0123456789abcdef",
  device: "Lumiglot",
  version: "0.1.0",
  token: "tok-12345678",
};
const base = "https://media.example.org";

function recorder(body = "[]", status = 200) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetcher: FetchLike = async (url, init) => {
    calls.push({ url, init });
    return new Response(status === 204 ? null : body, { status });
  };
  return { calls, fetcher };
}

afterEach(() => vi.useRealTimers());

describe("bridge frame requests", () => {
  it("makes exactly the fixed call, with the current header and no token in the URL", async () => {
    const { calls, fetcher } = recorder("[]");
    const reply = await handleRequest({ id: 3, op: "sessions", base, auth }, fetcher, false);
    expect(reply).toEqual({ id: 3, ok: true, status: 200, body: [] });
    const [call] = calls;
    expect(call?.url).toBe(`${base}/Sessions?activeWithinSeconds=900`);
    expect(call?.url).not.toContain("tok-");
    expect(call?.init).toMatchObject({
      method: "GET",
      redirect: "error",
      credentials: "omit",
      cache: "no-store",
    });
    expect(((call?.init.headers ?? {}) as Record<string, string>).Authorization).toBe(
      'MediaBrowser Client="Lumiglot", Device="Lumiglot", DeviceId="0123456789abcdef", Version="0.1.0", Token="tok-12345678"',
    );
  });

  it("builds commands from validated parts only", async () => {
    const { calls, fetcher } = recorder("", 204);
    const seek = {
      id: 1,
      op: "command",
      base,
      auth,
      sessionId: "abc",
      command: "Seek",
      ticks: 600_000_000,
    };
    expect(await handleRequest(seek, fetcher, false)).toEqual({
      id: 1,
      ok: true,
      status: 204,
      body: null,
    });
    expect(calls[0]?.url).toBe(`${base}/Sessions/abc/Playing/Seek?seekPositionTicks=600000000`);
    expect(calls[0]?.init.method).toBe("POST");
    for (const bad of [
      { ...seek, sessionId: "../Users" },
      { ...seek, command: "Stop" },
      { ...seek, ticks: undefined },
      { ...seek, base: "http://media.example.org" },
      { ...seek, base: "https://media.example.org/" },
      { ...seek, op: "fetch", url: "https://evil.example" },
      { ...seek, auth: { ...auth, device: 'x", Token="y' } },
      { ...seek, extra: 1 },
    ]) {
      expect(await handleRequest(bad, fetcher, false)).toEqual({
        id: 1,
        ok: false,
        error: "bad-request",
      });
    }
    expect(calls).toHaveLength(1);
    expect(await handleRequest({ op: "sessions" }, fetcher, false)).toBeNull();
  });

  it("tells the server's Lumiglot plugin which subtitles the TV shows", async () => {
    const { calls, fetcher } = recorder("", 204);
    const request = { id: 1, op: "screenMode", base, auth, sessionId: "abc", mode: "words" };
    expect(await handleRequest(request, fetcher, false)).toMatchObject({ ok: true, status: 204 });
    expect(calls[0]?.url).toBe(`${base}/Lumiglot/Screens/abc/View`);
    expect(calls[0]?.init.body).toBe('{"mode":"words","follow":true}');
    for (const bad of [{ mode: "off" }, { mode: "x" }, { sessionId: "../a" }, { word: "x" }]) {
      const reply = await handleRequest({ ...request, ...bad }, fetcher, false);
      expect(reply).toMatchObject({ error: "bad-request" });
    }
    expect(calls).toHaveLength(1);
  });

  it("refuses token calls without a token and large or broken bodies", async () => {
    const noToken = { ...auth, token: undefined };
    expect(
      await handleRequest({ id: 2, op: "logout", base, auth: noToken }, recorder().fetcher, false),
    ).toMatchObject({
      error: "bad-request",
    });
    const big = recorder(`[${"1,".repeat(40_000)}1]`);
    expect(
      await handleRequest({ id: 2, op: "publicInfo", base }, big.fetcher, false),
    ).toMatchObject({ error: "too-big" });
    const broken = recorder("{nope");
    expect(
      await handleRequest({ id: 2, op: "publicInfo", base }, broken.fetcher, false),
    ).toMatchObject({ error: "bad-json" });
    const failing: FetchLike = async () => {
      throw new TypeError("Failed to fetch");
    };
    expect(await handleRequest({ id: 2, op: "publicInfo", base }, failing, false)).toMatchObject({
      error: "network",
    });
  });

  it("gives up after its timeout", async () => {
    vi.useFakeTimers();
    const hanging: FetchLike = (_url, init) =>
      new Promise((_, reject) =>
        init.signal?.addEventListener("abort", () => reject(new Error("aborted"))),
      );
    const pending = handleRequest({ id: 4, op: "publicInfo", base }, hanging, false);
    await vi.advanceTimersByTimeAsync(8000);
    expect(await pending).toMatchObject({ id: 4, ok: false, error: "timeout" });
  });
});

describe("bridge frame handshake", () => {
  it("stays silent without the app's nonce (a page navigated into the frame)", () => {
    const parent = { postMessage: vi.fn() };
    installBridge(
      {
        parent,
        location: { href: "https://app.example/x.html", hash: "" },
        addEventListener: () => undefined,
      },
      recorder().fetcher,
      false,
    );
    expect(parent.postMessage).not.toHaveBeenCalled();
  });

  it("announces itself to its parent's origin and takes a port only from it", () => {
    const listeners: ((e: MessageEvent) => void)[] = [];
    const parent = { postMessage: vi.fn() };
    installBridge(
      {
        parent,
        location: {
          href: `https://app.example/lumiglot/jellyfin/bridge.html#n=${NONCE}`,
          hash: `#n=${NONCE}`,
        },
        addEventListener: (_t, l) => listeners.push(l),
      },
      recorder().fetcher,
      false,
    );
    expect(parent.postMessage).toHaveBeenCalledWith({ ...READY, n: NONCE }, "https://app.example");
    const channel = new MessageChannel();
    const send = (source: unknown, origin: string) =>
      listeners[0]?.({
        source,
        origin,
        data: PORT_OFFER,
        ports: [channel.port2],
      } as unknown as MessageEvent);
    send({}, "https://app.example");
    send(parent, "https://evil.example");
    expect(channel.port2.onmessage).toBeNull();
    send(parent, "https://app.example");
    expect(channel.port2.onmessage).not.toBeNull();
    channel.port1.close();
  });
});
