import type { Plugin } from "vite";

/**
 * Strict Content-Security-Policy for production builds. Only same-origin code, styles and
 * workers; no inline scripts, no eval, no plugins (WebAssembly may compile, nothing else).
 * Network access for providers/LLMs is
 * added per host with an ADR. Dev mode is left without CSP because Vite HMR injects inline code.
 */
const RELAY_HOST = "lumiglot-relay.porton-7k2q.workers.dev";

export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  // 'wasm-unsafe-eval' only compiles WebAssembly (onnxruntime for the on-device speech model, ADR-0004);
  // it does not allow eval(), inline scripts or blob:/data: scripts.
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self'",
  // Posters come from TMDB's image service (ADR-0020); no other outside picture is shown.
  "img-src 'self' data: https://image.tmdb.org",
  "font-src 'self'",
  // Providers called from the browser (ADR-0002) and the linked-devices rooms (wss, ADR-0009):
  // the wss host is listed on its own because older Safari does not let https match wss.
  // Self-hosted relays: change both and DEFAULT_RELAY_URL.
  `connect-src 'self' https://api.themoviedb.org https://${RELAY_HOST} wss://${RELAY_HOST}`,
  "manifest-src 'self'",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join("; ");

/**
 * The e2e build talks to a relay on this machine (`VITE_LINK_RELAY_URL=http://localhost:<port>`):
 * only then, and only for a localhost http address, its `ws://` origin is added. Production
 * builds never set it.
 */
export function policyWithTestRelay(testRelay: string | undefined): string {
  if (!testRelay) return CONTENT_SECURITY_POLICY;
  const url = new URL(testRelay);
  if (url.protocol !== "http:" || url.hostname !== "localhost") {
    throw new Error(`VITE_LINK_RELAY_URL must be http://localhost:<port>, got "${testRelay}"`);
  }
  return CONTENT_SECURITY_POLICY.replace(/connect-src [^;]*/, (d) => `${d} ws://${url.host}`);
}

export function cspMetaTag(testRelay?: string): Plugin {
  const content = policyWithTestRelay(testRelay);
  return {
    name: "lumiglot-csp-meta",
    apply: "build",
    transformIndexHtml: () => [
      {
        tag: "meta",
        attrs: { "http-equiv": "Content-Security-Policy", content },
        injectTo: "head-prepend",
      },
    ],
  };
}
