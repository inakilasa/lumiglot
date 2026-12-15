import type { ZodType } from "zod";
import { ProviderError } from "./errors";
import { createRateLimiter, type RateLimiter } from "./rate-limiter";
import type { FetchLike, ProviderCtx, ProviderInfo, ProviderRequest } from "./types";

export interface ProviderContextOptions {
  provider: Pick<ProviderInfo, "id" | "hosts">;
  fetch: FetchLike;
  /** Looks up a user-supplied secret for this provider (local storage in the app). */
  readSecret: (name: string) => string | undefined;
  timeoutMs?: number;
  maxBytes?: number;
  limiter?: RateLimiter;
}

const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_MAX_BYTES = 2 * 1024 * 1024;

/** `https://host/path` without query or fragment: safe to put in error messages. */
function describe(url: URL): string {
  return `${url.origin}${url.pathname}`;
}

function checkUrl(raw: string, providerId: string, hosts: readonly string[]): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new ProviderError("host-not-allowed", providerId, "Invalid URL");
  }
  if (url.protocol !== "https:" || !hosts.includes(url.hostname) || url.username || url.password) {
    throw new ProviderError(
      "host-not-allowed",
      providerId,
      `Blocked request to ${url.protocol}//${url.hostname}`,
    );
  }
  return url;
}

function statusError(status: number, providerId: string, url: URL): ProviderError {
  const where = describe(url);
  if (status === 401 || status === 403)
    return new ProviderError(
      "unauthorized",
      providerId,
      `Rejected key (${status}) at ${where}`,
      status,
    );
  if (status === 429)
    return new ProviderError("rate-limited", providerId, `Rate limited at ${where}`, status);
  return new ProviderError("http", providerId, `HTTP ${status} at ${where}`, status);
}

/** Read at most `maxBytes` of the body, then decode as UTF-8. */
async function readCapped(
  body: ReadableStream<Uint8Array> | null,
  maxBytes: number,
  fail: () => never,
): Promise<string> {
  if (!body) return "";
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      fail();
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder("utf-8").decode(bytes);
}

export function createProviderContext(options: ProviderContextOptions): ProviderCtx {
  const { id, hosts } = options.provider;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const limiter = options.limiter ?? createRateLimiter({ minIntervalMs: 0 });

  async function send(request: ProviderRequest): Promise<string> {
    const url = checkUrl(request.url, id, hosts);
    const maxBytes = Math.min(
      request.maxBytes ?? Number.POSITIVE_INFINITY,
      options.maxBytes ?? DEFAULT_MAX_BYTES,
    );
    const tooLarge = (): never => {
      throw new ProviderError(
        "too-large",
        id,
        `Response larger than ${maxBytes} bytes from ${describe(url)}`,
      );
    };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const init = {
        method: request.method ?? "GET",
        headers: request.headers ?? {},
        signal: controller.signal,
        redirect: "error" as const,
      };
      const response = await options.fetch(
        url.href,
        request.body === undefined ? init : { ...init, body: request.body },
      );
      if (response.status < 200 || response.status > 299)
        throw statusError(response.status, id, url);
      if (Number(response.headers.get("content-length") ?? 0) > maxBytes) tooLarge();
      return await readCapped(response.body, maxBytes, tooLarge);
    } catch (error) {
      if (error instanceof ProviderError) throw error;
      if (controller.signal.aborted)
        throw new ProviderError(
          "timeout",
          id,
          `Timed out after ${timeoutMs} ms at ${describe(url)}`,
        );
      throw new ProviderError("network", id, `Network error at ${describe(url)}`);
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    getSecret(name) {
      const value = options.readSecret(name);
      if (!value) throw new ProviderError("missing-key", id, `Missing user key "${name}"`);
      return value;
    },
    requestText: (request) => limiter.schedule(() => send(request)),
    async requestJson<T>(request: ProviderRequest, schema: ZodType<T>): Promise<T> {
      const text = await limiter.schedule(() => send(request));
      let data: unknown;
      try {
        data = JSON.parse(text);
      } catch {
        throw new ProviderError("invalid-response", id, "Response is not JSON");
      }
      const parsed = schema.safeParse(data);
      if (!parsed.success)
        throw new ProviderError("invalid-response", id, "Unexpected response shape");
      return parsed.data;
    },
  };
}
