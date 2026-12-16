import { describe, expect, it } from "vitest";
import { defaultConfig, type RelayConfig } from "./config";
import { handleRelay, type UpstreamFetch } from "./relay";

const ORIGIN = "https://inakilasa.github.io";
const RELAY = "https://relay.test";

interface Call {
  url: string;
  init: RequestInit;
}

function upstream(response: () => Response) {
  const calls: Call[] = [];
  const fetchImpl: UpstreamFetch = async (url, init) => {
    calls.push({ url, init });
    return response();
  };
  return { calls, fetchImpl };
}

function request(path: string, init: RequestInit & { origin?: string | null } = {}) {
  const headers = new Headers(init.headers);
  if (init.origin !== null) headers.set("Origin", init.origin ?? ORIGIN);
  return new Request(`${RELAY}${path}`, { ...init, headers });
}

const json = () => Response.json({ data: [] });
const sentHeaders = (call: Call | undefined) => new Headers(call?.init.headers);

describe("relay: CORS and routing", () => {
  it("answers preflight for allowed origins only", async () => {
    const { fetchImpl, calls } = upstream(json);
    const ok = await handleRelay(
      request("/opensubtitles/api/v1/subtitles", { method: "OPTIONS" }),
      defaultConfig,
      fetchImpl,
    );
    expect(ok.status).toBe(204);
    expect(ok.headers.get("Access-Control-Allow-Origin")).toBe(ORIGIN);
    expect(ok.headers.get("Access-Control-Allow-Headers")).toContain("Api-Key");
    const bad = await handleRelay(
      request("/x", { origin: "https://evil.test" }),
      defaultConfig,
      fetchImpl,
    );
    expect(bad.status).toBe(403);
    expect(bad.headers.get("Access-Control-Allow-Origin")).toBeNull();
    const none = await handleRelay(request("/x", { origin: null }), defaultConfig, fetchImpl);
    expect(none.status).toBe(403);
    expect(calls).toHaveLength(0);
  });

  it("refuses paths and methods outside the allowlist", async () => {
    const { fetchImpl, calls } = upstream(json);
    for (const [path, method] of [
      ["/opensubtitles/api/v1/logout", "DELETE"],
      ["/opensubtitles/api/v1/subtitles", "POST"],
      ["/opensubtitles/api/v1/subtitles/../login", "GET"],
      ["/other", "GET"],
    ] as const) {
      const response = await handleRelay(request(path, { method }), defaultConfig, fetchImpl);
      expect(response.status, `${method} ${path}`).toBe(404);
    }
    expect(calls).toHaveLength(0);
  });
});

describe("relay: forwarding", () => {
  it("forwards a search with the user's key and the app User-Agent, nothing else", async () => {
    const { fetchImpl, calls } = upstream(json);
    const response = await handleRelay(
      request("/opensubtitles/api/v1/subtitles?imdb_id=133093&languages=en", {
        headers: { "Api-Key": "user-key", Cookie: "session=1", Authorization: "Bearer user-jwt" },
      }),
      defaultConfig,
      fetchImpl,
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(ORIGIN);
    expect(await response.json()).toEqual({ data: [] });
    expect(calls[0]?.url).toBe(
      "https://api.opensubtitles.com/api/v1/subtitles?imdb_id=133093&languages=en",
    );
    const headers = sentHeaders(calls[0]);
    expect(headers.get("Api-Key")).toBe("user-key");
    expect(headers.get("User-Agent")).toBe("Lumiglot v0.1");
    expect(headers.get("Cookie")).toBeNull();
    expect(headers.get("Authorization")).toBe("Bearer user-jwt");
    expect(calls[0]?.init.redirect).toBe("manual");
    expect(calls[0]?.init.cache).toBe("no-store");
    expect(headers.get("Accept")).toBe("application/json");
  });

  it("forwards a download request body as JSON", async () => {
    const { fetchImpl, calls } = upstream(json);
    const body = JSON.stringify({ file_id: 123 });
    await handleRelay(
      request("/opensubtitles/api/v1/download", { method: "POST", body }),
      defaultConfig,
      fetchImpl,
    );
    expect(calls[0]?.init.method).toBe("POST");
    expect(calls[0]?.init.body).toBe(body);
    expect(sentHeaders(calls[0]).get("Content-Type")).toBe("application/json");
    expect(sentHeaders(calls[0]).get("Accept")).toBe("application/json");
  });

  it("fetches subtitle files only from OpenSubtitles https hosts", async () => {
    const { fetchImpl, calls } = upstream(
      () => new Response("1\n00:00:01,000 --> 00:00:02,000\nHi\n"),
    );
    const file = (target: string) =>
      handleRelay(
        request(`/opensubtitles/file?url=${encodeURIComponent(target)}`),
        defaultConfig,
        fetchImpl,
      );
    expect((await file("https://www.opensubtitles.com/download/abc/file.srt")).status).toBe(200);
    for (const bad of [
      "http://www.opensubtitles.com/a.srt",
      "https://evil.test/?x=.opensubtitles.com",
      "https://opensubtitles.com.evil.test/a.srt",
      "https://user:pw@dl.opensubtitles.org/a.srt",
      "https://dl.opensubtitles.org:8443/a.srt",
      "not a url",
    ]) {
      expect((await file(bad)).status, bad).toBe(404);
    }
    expect(calls).toHaveLength(1);
  });
});

describe("relay: limits and failures", () => {
  it("rejects malformed keys, oversized bodies and upstream redirects", async () => {
    const { fetchImpl } = upstream(json);
    const badKey = await handleRelay(
      request("/opensubtitles/api/v1/subtitles", { headers: { "Api-Key": "a b" } }),
      defaultConfig,
      fetchImpl,
    );
    expect(badKey.status).toBe(400);
    const big = await handleRelay(
      request("/opensubtitles/api/v1/download", { method: "POST", body: "x".repeat(5000) }),
      defaultConfig,
      fetchImpl,
    );
    expect(big.status).toBe(413);
    const redirect = upstream(
      () => new Response(null, { status: 302, headers: { Location: "https://evil.test" } }),
    );
    const moved = await handleRelay(
      request("/opensubtitles/api/v1/subtitles"),
      defaultConfig,
      redirect.fetchImpl,
    );
    expect(moved.status).toBe(502);
  });

  it("caps upstream responses and hides upstream errors", async () => {
    const small: RelayConfig = { ...defaultConfig, maxResponseBytes: 10 };
    const big = upstream(() => new Response("y".repeat(100)));
    expect(
      (await handleRelay(request("/opensubtitles/api/v1/subtitles"), small, big.fetchImpl)).status,
    ).toBe(413);
    const failing: UpstreamFetch = async () => {
      throw new TypeError("connect ECONNREFUSED 10.0.0.1 secret detail");
    };
    const response = await handleRelay(
      request("/opensubtitles/api/v1/subtitles"),
      defaultConfig,
      failing,
    );
    expect(response.status).toBe(502);
    expect(await response.text()).toBe("upstream error");
  });
});

describe("relay: review hardening", () => {
  const file = (fetchImpl: UpstreamFetch, target: string, headers: Record<string, string> = {}) =>
    handleRelay(
      request(`/opensubtitles/file?url=${encodeURIComponent(target)}`, { headers }),
      defaultConfig,
      fetchImpl,
    );

  it("never sends credentials to download hosts and serves files as plain text", async () => {
    const { fetchImpl, calls } = upstream(
      () => new Response("<b>x</b>", { headers: { "Content-Type": "text/html" } }),
    );
    const response = await file(fetchImpl, "https://dl.opensubtitles.org/a.srt", {
      "Api-Key": "user-key",
      Authorization: "Bearer jwt",
    });
    const headers = sentHeaders(calls[0]);
    expect(headers.get("Api-Key")).toBeNull();
    expect(headers.get("Accept")).toBe("*/*");
    expect(headers.get("Authorization")).toBeNull();
    expect(response.headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });

  it("follows up to two download redirects, only to OpenSubtitles hosts", async () => {
    const hops = [
      "https://cdn.opensubtitles.com/b.srt",
      "/c.srt",
      "https://cdn.opensubtitles.com/d.srt",
    ];
    let i = 0;
    const chain: UpstreamFetch = async () =>
      i < hops.length
        ? new Response(null, { status: 302, headers: { Location: hops[i++] ?? "" } })
        : new Response("ok");
    expect((await file(chain, "https://www.opensubtitles.com/download/a")).status).toBe(502);
    i = 1;
    const ok = await file(chain, "https://www.opensubtitles.com/download/a");
    expect(ok.status).toBe(200);
    const evil = upstream(
      () => new Response(null, { status: 302, headers: { Location: "https://evil.test/x" } }),
    );
    expect((await file(evil.fetchImpl, "https://www.opensubtitles.com/download/a")).status).toBe(
      502,
    );
    expect(evil.calls).toHaveLength(1);
  });

  it("validates POST bodies and forwards login for per-user quotas", async () => {
    const { fetchImpl, calls } = upstream(json);
    const post = (path: string, body: string) =>
      handleRelay(
        request(`/opensubtitles/api/v1/${path}`, { method: "POST", body }),
        defaultConfig,
        fetchImpl,
      );
    expect((await post("download", "not json")).status).toBe(400);
    expect((await post("download", '{"file_id":1,"extra":true}')).status).toBe(400);
    expect((await post("download", '{"file_id":-1}')).status).toBe(400);
    expect(calls).toHaveLength(0);
    expect((await post("login", '{"username":"u","password":"p"}')).status).toBe(200);
    expect(calls[0]?.url).toBe("https://api.opensubtitles.com/api/v1/login");
    const badAuth = await handleRelay(
      request("/opensubtitles/api/v1/subtitles", { headers: { Authorization: "Basic abc" } }),
      defaultConfig,
      fetchImpl,
    );
    expect(badAuth.status).toBe(400);
  });

  it("passes rate-limit headers through and exposes them to the page", async () => {
    const { fetchImpl } = upstream(() =>
      Response.json(
        {},
        { status: 429, headers: { "Retry-After": "10", "X-RateLimit-Remaining": "0" } },
      ),
    );
    const response = await handleRelay(
      request("/opensubtitles/api/v1/subtitles"),
      defaultConfig,
      fetchImpl,
    );
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("10");
    expect(response.headers.get("Access-Control-Expose-Headers")).toContain(
      "X-RateLimit-Remaining",
    );
  });
});
