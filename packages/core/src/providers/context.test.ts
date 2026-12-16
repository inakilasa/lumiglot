import { describe, expect, it } from "vitest";
import { z } from "zod";
import { type FakeRoute, fakeFetch } from "../testing";
import { createProviderContext } from "./context";
import { ProviderError } from "./errors";
import { createRateLimiter } from "./rate-limiter";

const API = "https://api.example.org";
const provider = { id: "example", hosts: ["api.example.org"], secrets: ["apiKey"] };

function ctxFor(
  routes: Record<string, FakeRoute>,
  extra: { timeoutMs?: number; maxBytes?: number } = {},
) {
  const fake = fakeFetch(routes);
  const secrets: Record<string, string> = { apiKey: "s3cr3t", otherProviderKey: "not-yours" };
  const ctx = createProviderContext({
    provider,
    fetch: fake.fetch,
    readSecret: (n) => secrets[n],
    ...extra,
  });
  return { ctx, calls: fake.calls };
}

async function errorOf(promise: Promise<unknown>): Promise<ProviderError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof ProviderError) return error;
    throw error;
  }
  throw new Error("expected a ProviderError");
}

describe("provider context", () => {
  it("returns text and validated JSON", async () => {
    const { ctx } = ctxFor({ [`${API}/a`]: { body: '{"n":1}' } });
    expect(await ctx.requestText({ url: `${API}/a` })).toBe('{"n":1}');
    expect(await ctx.requestJson({ url: `${API}/a` }, z.object({ n: z.number() }))).toEqual({
      n: 1,
    });
  });

  it.each([
    "http://api.example.org/a",
    "https://evil.example.com/a",
    "https://api.example.org.evil.com/a",
    "https://user:pw@api.example.org/a",
    "https://api.example.org:8443/a",
    "https://api.example.org./a",
    "https://evil.com\\@api.example.org/a",
    "https://evil.com#@api.example.org/a",
    "ftp://api.example.org/a",
    "not a url",
  ])("blocks %s", async (url) => {
    const { ctx, calls } = ctxFor({});
    expect((await errorOf(ctx.requestText({ url }))).code).toBe("host-not-allowed");
    expect(calls).toHaveLength(0);
  });

  it("gives secrets and reports missing ones without leaking", () => {
    const { ctx } = ctxFor({});
    expect(ctx.getSecret("apiKey")).toBe("s3cr3t");
    expect(ctx.getOptionalSecret("apiKey")).toBe("s3cr3t");
    expect(() => ctx.getOptionalSecret("otherProviderKey")).toThrow(ProviderError);
    expect(() => ctx.getSecret("otherProviderKey")).toThrow(
      expect.objectContaining({ code: "missing-key" }),
    );
  });

  it.each([
    [401, "unauthorized"],
    [403, "unauthorized"],
    [429, "rate-limited"],
    [500, "http"],
  ])("maps HTTP %i to %s, without query strings in the message", async (status, code) => {
    const url = `${API}/a?api_key=s3cr3t`;
    const { ctx } = ctxFor({ [url]: { status, body: "secret body s3cr3t" } });
    const error = await errorOf(ctx.requestText({ url }));
    expect(error.code).toBe(code);
    expect(error.message).not.toContain("s3cr3t");
  });

  it("enforces the size cap from content-length and from the stream", async () => {
    const big = "x".repeat(5000);
    const { ctx } = ctxFor(
      {
        [`${API}/declared`]: { body: big, headers: { "Content-Length": "5000" } },
        [`${API}/streamed`]: { body: big },
      },
      { maxBytes: 4096 },
    );
    expect((await errorOf(ctx.requestText({ url: `${API}/declared` }))).code).toBe("too-large");
    expect((await errorOf(ctx.requestText({ url: `${API}/streamed` }))).code).toBe("too-large");
    expect(
      (await errorOf(ctx.requestText({ url: `${API}/streamed`, maxBytes: 10_000 }))).code,
    ).toBe("too-large");
  });

  it("accepts the canonical host in any case", async () => {
    const { ctx } = ctxFor({ [`${API}/a`]: { body: "ok" } });
    expect(await ctx.requestText({ url: "https://API.Example.ORG/a" })).toBe("ok");
  });

  it.each([Number.NaN, 0, -1])(
    "ignores an invalid maxBytes (%s) instead of lifting the cap",
    async (maxBytes) => {
      const { ctx } = ctxFor({ [`${API}/big`]: { body: "x".repeat(5000) } }, { maxBytes: 4096 });
      expect((await errorOf(ctx.requestText({ url: `${API}/big`, maxBytes }))).code).toBe(
        "too-large",
      );
    },
  );

  it("times out", async () => {
    const { ctx } = ctxFor({ [`${API}/slow`]: { hang: true } }, { timeoutMs: 20 });
    expect((await errorOf(ctx.requestText({ url: `${API}/slow` }))).code).toBe("timeout");
  });

  it("maps network failures, bad JSON and bad shapes", async () => {
    const { ctx } = ctxFor({
      [`${API}/html`]: { body: "<html>" },
      [`${API}/json`]: { body: '{"n":"1"}' },
    });
    expect((await errorOf(ctx.requestText({ url: `${API}/missing` }))).code).toBe("network");
    expect(await errorOf(ctx.requestJson({ url: `${API}/html` }, z.object({})))).toMatchObject({
      code: "invalid-response",
    });
    expect(
      (await errorOf(ctx.requestJson({ url: `${API}/json` }, z.object({ n: z.number() })))).code,
    ).toBe("invalid-response");
  });

  it("never follows redirects", async () => {
    const { ctx, calls } = ctxFor({ [`${API}/a`]: { body: "ok" } });
    await ctx.requestText({ url: `${API}/a` });
    expect(calls[0]?.redirect).toBe("error");
  });
});

describe("rate limiter", () => {
  it("spaces calls by the minimum interval", async () => {
    let clock = 0;
    const waits: number[] = [];
    const limiter = createRateLimiter({
      minIntervalMs: 1000,
      now: () => clock,
      sleep: async (ms) => {
        waits.push(ms);
        clock += ms;
      },
    });
    const starts: number[] = [];
    await Promise.all([1, 2, 3].map(() => limiter.schedule(async () => starts.push(clock))));
    expect(starts).toEqual([0, 1000, 2000]);
    expect(waits).toEqual([1000, 1000]);
  });

  it("keeps going after a failed task", async () => {
    const limiter = createRateLimiter({ minIntervalMs: 0 });
    await expect(limiter.schedule(() => Promise.reject(new Error("boom")))).rejects.toThrow("boom");
    expect(await limiter.schedule(async () => 42)).toBe(42);
  });
});
