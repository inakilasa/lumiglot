// Inside the bridge frame: turns one validated request into one fixed Jellyfin call (ADR-0017 §2).
import type { BridgeAuth, BridgeRequest } from "./protocol";
import { normaliseServerUrl } from "./server-url";

export interface PlannedCall {
  url: string;
  method: "GET" | "POST";
  auth?: BridgeAuth;
  /** JSON body for POST calls that need one. */
  json?: unknown;
  /** Largest body accepted, in bytes. */
  maxBytes: number;
}

const SMALL = 64 * 1024;
const SESSIONS = 1024 * 1024;

/** The `Authorization: MediaBrowser …` value; the schema already made every part header-safe. */
export function authorizationHeader(auth: BridgeAuth): string {
  const parts = [
    `Client="Lumiglot"`,
    `Device="${auth.device}"`,
    `DeviceId="${auth.deviceId}"`,
    `Version="${auth.version}"`,
  ];
  if (auth.token) parts.push(`Token="${auth.token}"`);
  return `MediaBrowser ${parts.join(", ")}`;
}

/** Null when the address is not acceptable: the frame answers `bad-request` and calls nothing. */
export function planCall(request: BridgeRequest, allowLocalHttp: boolean): PlannedCall | null {
  const checked = normaliseServerUrl(request.base, allowLocalHttp);
  if (!checked.ok || checked.url !== request.base) return null;
  const at = (path: string) => `${checked.url}${path}`;
  switch (request.op) {
    case "publicInfo":
      return { url: at("/System/Info/Public"), method: "GET", maxBytes: SMALL };
    case "time":
      return request.legacy
        ? { url: at("/GetUtcTime"), method: "GET", maxBytes: SMALL }
        : { url: at("/System/Time"), method: "GET", auth: request.auth, maxBytes: SMALL };
    case "qcEnabled":
      return { url: at("/QuickConnect/Enabled"), method: "GET", maxBytes: SMALL };
    case "qcInitiate":
      return {
        url: at("/QuickConnect/Initiate"),
        method: "POST",
        auth: request.auth,
        maxBytes: SMALL,
      };
    case "qcCheck":
      // The server takes the Quick Connect secret (not the token) only in the query string.
      return {
        url: at(`/QuickConnect/Connect?secret=${encodeURIComponent(request.secret)}`),
        method: "GET",
        auth: request.auth,
        maxBytes: SMALL,
      };
    case "qcAuth":
      return {
        url: at("/Users/AuthenticateWithQuickConnect"),
        method: "POST",
        auth: request.auth,
        json: { Secret: request.secret },
        maxBytes: SMALL,
      };
    default:
      return planTokenCall(request, at);
  }
}

function planTokenCall(
  request: Extract<BridgeRequest, { op: "sessions" | "command" | "screenMode" | "logout" }>,
  at: (path: string) => string,
): PlannedCall | null {
  if (!request.auth.token) return null;
  const auth = request.auth;
  switch (request.op) {
    case "sessions":
      return {
        url: at("/Sessions?activeWithinSeconds=900"),
        method: "GET",
        auth,
        maxBytes: SESSIONS,
      };
    case "logout":
      return { url: at("/Sessions/Logout"), method: "POST", auth, maxBytes: SMALL };
    case "screenMode":
      // Of the Lumiglot plugin (ADR-0021). `follow`: it never turns on subtitles that are off.
      return {
        url: at(`/Lumiglot/Screens/${encodeURIComponent(request.sessionId)}/View`),
        method: "POST",
        auth,
        json: { mode: request.mode, follow: true },
        maxBytes: SMALL,
      };
    case "command": {
      if ((request.command === "Seek") !== (request.ticks !== undefined)) return null;
      const query = request.ticks === undefined ? "" : `?seekPositionTicks=${request.ticks}`;
      const path = `/Sessions/${encodeURIComponent(request.sessionId)}/Playing/${request.command}`;
      return { url: at(`${path}${query}`), method: "POST", auth, maxBytes: SMALL };
    }
  }
}
