// Requests to the Jellyfin server the page came from. Addresses are relative on purpose: both pages
// live one folder below Jellyfin's base address, whatever that is.
import { type ZodType, z } from "zod";

const TIMEOUT_MS = 10_000;

export class ServerError extends Error {
  constructor(
    readonly status: number,
    /** Why, when the plugin says it: "quota", "missing-key"… */
    readonly code = "",
  ) {
    super(`Jellyfin answered ${status}`);
    this.name = "ServerError";
  }
}

const credentialsSchema = z.object({
  Servers: z.array(
    z.object({ AccessToken: z.string().nullish(), DateLastAccessed: z.number().nullish() }),
  ),
});

/** The session of Jellyfin's own web client in this browser, if someone signed in there. */
export function webClientToken(storage: Pick<Storage, "getItem"> = localStorage): string | null {
  try {
    const stored = credentialsSchema.parse(
      JSON.parse(storage.getItem("jellyfin_credentials") ?? ""),
    );
    const servers = [...stored.Servers].sort(
      (a, b) => (b.DateLastAccessed ?? 0) - (a.DateLastAccessed ?? 0),
    );
    return servers.find((server) => server.AccessToken)?.AccessToken ?? null;
  } catch {
    return null;
  }
}

const codeIn = (text: string) => /^"?([a-z-]{1,30})"?$/.exec(text)?.[1] ?? "";

export interface Server {
  get<T>(path: string, schema: ZodType<T>, timeoutMs?: number): Promise<T>;
  post<T>(path: string, body: unknown, schema: ZodType<T>, timeoutMs?: number): Promise<T>;
  /** For answers without content. */
  send(path: string, body?: unknown, timeoutMs?: number): Promise<void>;
  remove<T>(path: string, schema: ZodType<T>): Promise<T>;
}

export function connect(authorization: () => string): Server {
  const request = async (method: string, path: string, body: unknown, timeoutMs = TIMEOUT_MS) => {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), timeoutMs);
    try {
      const response = await fetch(`../${path}`, {
        method,
        headers: {
          Authorization: authorization(),
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        cache: "no-store",
        signal: abort.signal,
      });
      const text = await response.text();
      if (!response.ok) throw new ServerError(response.status, codeIn(text));
      return text;
    } finally {
      clearTimeout(timer);
    }
  };
  return {
    get: async (path, schema, timeoutMs) =>
      schema.parse(JSON.parse(await request("GET", path, undefined, timeoutMs))),
    post: async (path, body, schema, timeoutMs) =>
      schema.parse(JSON.parse(await request("POST", path, body, timeoutMs))),
    send: async (path, body, timeoutMs) => {
      await request("POST", path, body, timeoutMs);
    },
    remove: async (path, schema) =>
      schema.parse(JSON.parse(await request("DELETE", path, undefined))),
  };
}

export const tokenHeader = (token: string): string => `MediaBrowser Token="${token}"`;
