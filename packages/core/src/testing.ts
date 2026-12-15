import type { FetchLike } from "./providers/types";

export interface FakeCall {
  url: string;
  method: string;
  redirect: string;
  headers: Record<string, string>;
  body?: string;
}

export interface FakeRoute {
  status?: number;
  body?: string;
  headers?: Record<string, string>;
  /** Never resolve until aborted (to test timeouts). */
  hang?: boolean;
}

/**
 * Fetch double for provider tests: serves recorded responses by exact URL and records requests.
 * Unknown URLs fail like a network error, so tests never touch the real network.
 */
export function fakeFetch(routes: Record<string, FakeRoute>) {
  const calls: FakeCall[] = [];
  const fetch: FetchLike = async (url, init) => {
    calls.push({
      url,
      method: init.method,
      redirect: init.redirect,
      headers: init.headers,
      ...(init.body === undefined ? {} : { body: init.body }),
    });
    const route = routes[url];
    if (!route) throw new TypeError(`fakeFetch: no route for ${url}`);
    if (route.hang) {
      await new Promise((_, reject) =>
        init.signal.addEventListener("abort", () => reject(new Error("aborted"))),
      );
    }
    const bytes = new TextEncoder().encode(route.body ?? "");
    const headers = new Map(
      Object.entries(route.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]),
    );
    return {
      status: route.status ?? 200,
      headers: { get: (name: string) => headers.get(name.toLowerCase()) ?? null },
      body: new ReadableStream<Uint8Array>({
        start(controller) {
          for (let i = 0; i < bytes.length; i += 1024) controller.enqueue(bytes.slice(i, i + 1024));
          controller.close();
        },
      }),
    };
  };
  return { fetch, calls };
}
