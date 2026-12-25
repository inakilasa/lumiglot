// App side of the Jellyfin bridge (ADR-0017 §2): one hidden sandboxed frame, one MessagePort.
import {
  type BridgeCall,
  type BridgeError,
  type BridgeReply,
  PORT_OFFER,
  readySchema,
  replySchema,
} from "./protocol";

const READY_TIMEOUT_MS = 10_000;
/** The frame gives up after 8 s; this only covers a frame that died. */
const CALL_TIMEOUT_MS = 12_000;

export type CallResult =
  { ok: true; status: number; body: unknown } | { ok: false; error: BridgeError | "bridge" };

export interface Bridge {
  call(request: BridgeCall): Promise<CallResult>;
  close(): void;
}

interface Pending {
  resolve: (result: CallResult) => void;
  timer: ReturnType<typeof setTimeout>;
}

function newNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function makeFrame(doc: Document, src: string): HTMLIFrameElement {
  const frame = doc.createElement("iframe");
  // Opaque origin: no allow-same-origin, so the frame cannot read the app's storage.
  frame.setAttribute("sandbox", "allow-scripts");
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  frame.hidden = true;
  frame.title = "Jellyfin";
  frame.src = src;
  return frame;
}

function clientOn(port: MessagePort, frame: HTMLIFrameElement): Bridge {
  const pending = new Map<number, Pending>();
  let next = 1;
  port.onmessage = (event: MessageEvent) => {
    const reply = replySchema.safeParse(event.data);
    if (!reply.success) return;
    const waiting = pending.get(reply.data.id);
    if (!waiting) return;
    pending.delete(reply.data.id);
    clearTimeout(waiting.timer);
    waiting.resolve(resultOf(reply.data));
  };
  return {
    call(request) {
      const id = next++;
      return new Promise<CallResult>((resolve) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          resolve({ ok: false, error: "timeout" });
        }, CALL_TIMEOUT_MS);
        pending.set(id, { resolve, timer });
        port.postMessage({ ...request, id });
      });
    },
    close() {
      for (const waiting of pending.values()) {
        clearTimeout(waiting.timer);
        waiting.resolve({ ok: false, error: "bridge" });
      }
      pending.clear();
      port.close();
      frame.remove();
    },
  };
}

function resultOf(reply: BridgeReply): CallResult {
  return reply.ok
    ? { ok: true, status: reply.status, body: reply.body }
    : { ok: false, error: reply.error };
}

/** Loads the frame and waits for its `ready`, accepted only from that frame's window. */
export function openBridge(
  doc: Document = document,
  src = `${import.meta.env.BASE_URL}jellyfin/bridge.html`,
): Promise<Bridge> {
  const win = doc.defaultView;
  if (!win) return Promise.reject(new Error("no window"));
  const nonce = newNonce();
  const frame = makeFrame(doc, `${src}#n=${nonce}`);
  return new Promise<Bridge>((resolve, reject) => {
    const done = (error?: Error) => {
      win.removeEventListener("message", onMessage);
      clearTimeout(timer);
      if (error) {
        frame.remove();
        reject(error);
      }
    };
    const onMessage = (event: MessageEvent) => {
      const target = frame.contentWindow;
      if (!target || event.source !== target || event.origin !== "null") return;
      const ready = readySchema.safeParse(event.data);
      if (!ready.success || ready.data.n !== nonce) return;
      done();
      const channel = new MessageChannel();
      // The frame's origin is opaque, so it cannot be named; only a port is sent, nothing else.
      target.postMessage(PORT_OFFER, "*", [channel.port2]);
      resolve(clientOn(channel.port1, frame));
    };
    const timer = setTimeout(() => done(new Error("bridge not ready")), READY_TIMEOUT_MS);
    win.addEventListener("message", onMessage);
    doc.body.append(frame);
  });
}

let shared: Promise<Bridge> | null = null;
/** One bridge for the whole app, opened on first use. */
export function sharedBridge(): Promise<Bridge> {
  // Framed by another page, the bridge could be raced for: never opened there.
  if (window.top !== window.self) return Promise.reject(new Error("framed"));
  shared ??= openBridge().catch((error: unknown) => {
    shared = null;
    throw error;
  });
  return shared;
}
