// Small HTTP helpers for the relay: CORS, capped bodies, plain errors.
import type { RelayConfig } from "./config";

const CORS_METHODS = "GET, POST, OPTIONS";
const CORS_HEADERS = "Api-Key, Authorization, Content-Type, Accept";
const EXPOSED_HEADERS = "Retry-After, X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset";

export function corsHeaders(origin: string): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": CORS_METHODS,
    "Access-Control-Allow-Headers": CORS_HEADERS,
    "Access-Control-Expose-Headers": EXPOSED_HEADERS,
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  };
}

export function allowedOrigin(request: Request, config: RelayConfig): string | null {
  const origin = request.headers.get("Origin");
  return origin !== null && config.allowedOrigins.includes(origin) ? origin : null;
}

export function errorResponse(status: number, message: string, origin: string | null): Response {
  const headers: Record<string, string> = {
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-store",
    ...(origin === null ? {} : corsHeaders(origin)),
  };
  return new Response(message, { status, headers });
}

export class TooLargeError extends Error {}

/** Reads a stream fully, failing as soon as it passes `maxBytes`. */
export async function readCapped(
  body: ReadableStream<Uint8Array> | null,
  maxBytes: number,
): Promise<Uint8Array> {
  if (body === null) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let total = 0;
  const reader = body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new TooLargeError();
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}
