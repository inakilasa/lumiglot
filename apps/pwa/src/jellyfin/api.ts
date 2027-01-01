// Typed Jellyfin calls over the bridge (ADR-0017). Every body is validated again here.
import type { Bridge, CallResult } from "./bridge-client";
import type { TimeSample } from "./film-time";
import type { BridgeAuth, BridgeCommand, ScreenMode } from "./protocol";
import {
  authResultSchema,
  legacyTimeSchema,
  parseServerTime,
  parseSessions,
  publicInfoSchema,
  quickConnectStartSchema,
  quickConnectStateSchema,
  type RawSession,
  systemTimeSchema,
} from "./server-schemas";

export type ApiProblem =
  "unreachable" | "timeout" | "unauthorized" | "forbidden" | "not-found" | "server" | "invalid";

export class JellyfinError extends Error {
  constructor(readonly problem: ApiProblem) {
    super(`jellyfin: ${problem}`);
    this.name = "JellyfinError";
  }
}

function problemOf(result: CallResult): ApiProblem | null {
  if (!result.ok)
    return result.error === "timeout"
      ? "timeout"
      : result.error === "network" || result.error === "bridge"
        ? "unreachable"
        : "invalid";
  if (result.status === 401) return "unauthorized";
  if (result.status === 403) return "forbidden";
  if (result.status === 404) return "not-found";
  if (result.status >= 400) return "server";
  return null;
}

async function bodyOf(pending: Promise<CallResult>): Promise<unknown> {
  const result = await pending;
  const problem = problemOf(result);
  if (problem || !result.ok) throw new JellyfinError(problem ?? "invalid");
  return result.body;
}

function parsed<T>(
  schema: { safeParse(v: unknown): { success: true; data: T } | { success: false } },
  body: unknown,
): T {
  const result = schema.safeParse(body);
  if (!result.success) throw new JellyfinError("invalid");
  return result.data;
}

export interface QuickConnectStart {
  secret: string;
  code: string;
}

export function jellyfinApi(bridge: Bridge, base: string, auth: BridgeAuth) {
  return {
    async publicInfo(): Promise<{ name: string }> {
      const info = parsed(publicInfoSchema, await bodyOf(bridge.call({ op: "publicInfo", base })));
      return { name: info.ServerName ?? "" };
    },
    async quickConnectEnabled(): Promise<boolean> {
      return (await bodyOf(bridge.call({ op: "qcEnabled", base }))) === true;
    },
    async quickConnectStart(): Promise<QuickConnectStart> {
      const body = parsed(
        quickConnectStartSchema,
        await bodyOf(bridge.call({ op: "qcInitiate", base, auth })),
      );
      return { secret: body.Secret, code: body.Code };
    },
    async quickConnectApproved(secret: string): Promise<boolean> {
      const body = await bodyOf(bridge.call({ op: "qcCheck", base, auth, secret }));
      return parsed(quickConnectStateSchema, body).Authenticated;
    },
    async quickConnectFinish(secret: string): Promise<{ token: string; userId: string }> {
      const body = parsed(
        authResultSchema,
        await bodyOf(bridge.call({ op: "qcAuth", base, auth, secret })),
      );
      return { token: body.AccessToken, userId: body.User.Id };
    },
    async sessions(): Promise<RawSession[]> {
      const list = parseSessions(await bodyOf(bridge.call({ op: "sessions", base, auth })));
      if (!list) throw new JellyfinError("invalid");
      return list;
    },
    async command(sessionId: string, command: BridgeCommand, ticks?: number): Promise<void> {
      await bodyOf(
        bridge.call({
          op: "command",
          base,
          auth,
          sessionId,
          command,
          ...(ticks === undefined ? {} : { ticks }),
        }),
      );
    },
    async screenMode(sessionId: string, mode: ScreenMode): Promise<void> {
      await bodyOf(bridge.call({ op: "screenMode", base, auth, sessionId, mode }));
    },
    async logout(): Promise<void> {
      await bodyOf(bridge.call({ op: "logout", base, auth }));
    },
    /** One clock sample: the current endpoint, else the older anonymous one. */
    async timeSample(now: () => number): Promise<TimeSample> {
      for (const legacy of [false, true]) {
        const sentAt = now();
        const result = await bridge.call({ op: "time", base, auth, legacy });
        const receivedAt = now();
        if (!result.ok || result.status >= 400) continue;
        const pair = legacy ? legacyPair(result.body) : systemPair(result.body);
        if (pair) return { sentAt, receivedAt, serverIn: pair[0], serverOut: pair[1] };
      }
      throw new JellyfinError("invalid");
    },
  };
}
export type JellyfinApi = ReturnType<typeof jellyfinApi>;

function times(a: string, b: string): [number, number] | null {
  const first = parseServerTime(a);
  const second = parseServerTime(b);
  return first === null || second === null ? null : [first, second];
}
function systemPair(body: unknown): [number, number] | null {
  const parsedBody = systemTimeSchema.safeParse(body);
  return parsedBody.success
    ? times(parsedBody.data.ReceiveTime, parsedBody.data.RespondTime)
    : null;
}
function legacyPair(body: unknown): [number, number] | null {
  const parsedBody = legacyTimeSchema.safeParse(body);
  return parsedBody.success
    ? times(parsedBody.data.RequestReceptionTime, parsedBody.data.ResponseTransmissionTime)
    : null;
}
