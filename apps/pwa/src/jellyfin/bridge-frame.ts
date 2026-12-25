// The bridge frame's code (ADR-0017 §2): runs in `jellyfin/bridge.html`, sandboxed with
// `allow-scripts` only (opaque origin, no app storage). Talks to the app over one MessagePort.
import { authorizationHeader, type PlannedCall, planCall } from "./bridge-request";
import { type BridgeReply, NONCE, portOfferSchema, READY, requestSchema } from "./protocol";

const TIMEOUT_MS = 8000;

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

/** Reads at most `maxBytes`; null when the body is larger (the rest is cancelled). */
async function readCapped(response: Response, maxBytes: number): Promise<string | null> {
  const declared = Number(response.headers.get("content-length") ?? "0");
  if (declared > maxBytes) return null;
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    all.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(all);
}

function initOf(call: PlannedCall, signal: AbortSignal): RequestInit {
  const headers: Record<string, string> = {};
  if (call.auth) headers.Authorization = authorizationHeader(call.auth);
  if (call.json !== undefined) headers["Content-Type"] = "application/json";
  return {
    method: call.method,
    headers,
    ...(call.json === undefined ? {} : { body: JSON.stringify(call.json) }),
    signal,
    redirect: "error",
    credentials: "omit",
    cache: "no-store",
    referrerPolicy: "no-referrer",
  };
}

/** One request in, one reply out. Never throws; never returns the server's error text. */
export async function handleRequest(
  raw: unknown,
  fetcher: FetchLike,
  allowLocalHttp: boolean,
): Promise<BridgeReply | null> {
  const parsed = requestSchema.safeParse(raw);
  if (!parsed.success) {
    const id = (raw as { id?: unknown } | null)?.id;
    return typeof id === "number" && Number.isSafeInteger(id) && id >= 0
      ? { id, ok: false, error: "bad-request" }
      : null;
  }
  const { id } = parsed.data;
  const call = planCall(parsed.data, allowLocalHttp);
  if (!call) return { id, ok: false, error: "bad-request" };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetcher(call.url, initOf(call, controller.signal));
    const text = await readCapped(response, call.maxBytes);
    if (text === null) return { id, ok: false, error: "too-big" };
    if (text.trim() === "") return { id, ok: true, status: response.status, body: null };
    try {
      return { id, ok: true, status: response.status, body: JSON.parse(text) as unknown };
    } catch {
      return { id, ok: false, error: "bad-json" };
    }
  } catch {
    return { id, ok: false, error: controller.signal.aborted ? "timeout" : "network" };
  } finally {
    clearTimeout(timer);
  }
}

interface FrameWindow {
  parent: { postMessage(message: unknown, targetOrigin: string): void };
  location: { href: string; hash: string };
  addEventListener(type: "message", listener: (event: MessageEvent) => void): void;
}

/** Waits for the one port from the app (our parent, our real origin), then serves requests on it. */
export function installBridge(win: FrameWindow, fetcher: FetchLike, allowLocalHttp: boolean): void {
  const appOrigin = new URL(win.location.href).origin;
  // The app's nonce: a page navigated into this frame by someone else cannot know it.
  const nonce = win.location.hash.startsWith("#n=") ? win.location.hash.slice(3) : "";
  if (!NONCE.test(nonce)) return;
  let port: MessagePort | null = null;
  win.addEventListener("message", (event) => {
    if (port || event.source !== win.parent || event.origin !== appOrigin) return;
    if (!portOfferSchema.safeParse(event.data).success || event.ports.length !== 1) return;
    const [offered] = event.ports;
    if (!offered) return;
    port = offered;
    offered.onmessage = (message) => {
      void handleRequest(message.data, fetcher, allowLocalHttp).then((reply) => {
        if (reply) offered.postMessage(reply);
      });
    };
  });
  // READY carries nothing; only our real parent origin may receive it.
  win.parent.postMessage({ ...READY, n: nonce }, appOrigin);
}
