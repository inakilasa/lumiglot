/**
 * Runs first in the speech worker. A dedicated worker loaded from a URL is NOT covered by the
 * page's `<meta>` CSP (only response headers apply, and GitHub Pages sends none), so the worker
 * closes its own network and script doors in code: no fetch/XHR/WebSocket/EventSource, no nested
 * workers, no `blob:` URLs. Model bytes come from Cache Storage (verified), the WASM binary is
 * handed over as bytes. Dynamic `import()` cannot be blocked in code and no CSP covers it here:
 * the only ones are our own chunks and onnxruntime's factory at the fixed same-origin `wasmPaths`.
 */
const denied = (what: string) =>
  function deniedInSpeechWorker(): never {
    throw new Error(`${what} is disabled in the speech worker`);
  };

export function lockDownWorker(scope: Record<string, unknown> = globalThis as never): void {
  const replace = (name: string, value: unknown) =>
    Object.defineProperty(scope, name, { value, configurable: false, writable: false });
  replace("fetch", () => Promise.reject(new Error("fetch is disabled in the speech worker")));
  const names = [
    "XMLHttpRequest",
    "WebSocket",
    "WebSocketStream",
    "WebTransport",
    "EventSource",
    "Worker",
    "SharedWorker",
  ];
  for (const name of names) {
    replace(name, denied(name));
  }
  deny(scope.URL, ["createObjectURL"], "URL");
  // Cache Storage is read-only here: `add`/`addAll` would fetch, `put` would store unverified bytes.
  const cache = scope.Cache as { prototype?: object } | undefined;
  deny(cache?.prototype, ["add", "addAll", "put"], "Cache");
}

function deny(target: unknown, methods: readonly string[], label: string): void {
  if (typeof target !== "object" && typeof target !== "function") return;
  if (target === null) return;
  for (const method of methods) {
    Object.defineProperty(target, method, {
      value: denied(`${label}.${method}`),
      configurable: false,
      writable: false,
    });
  }
}
