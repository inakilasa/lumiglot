import type { Plugin } from "vite";

/**
 * Strict Content-Security-Policy for production builds. Only same-origin code, styles and
 * workers; no inline scripts, no eval, no plugins (WebAssembly may compile, nothing else).
 * Network access for providers/LLMs is
 * added per host with an ADR. Dev mode is left without CSP because Vite HMR injects inline code.
 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  // 'wasm-unsafe-eval' only compiles WebAssembly (onnxruntime for the on-device speech model, ADR-0004);
  // it does not allow eval(), inline scripts or blob:/data: scripts.
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  // Providers called from the browser (ADR-0002). Self-hosted relays: change this and DEFAULT_RELAY_URL.
  "connect-src 'self' https://api.themoviedb.org https://lumiglot-relay.porton-7k2q.workers.dev",
  "manifest-src 'self'",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join("; ");

export function cspMetaTag(): Plugin {
  return {
    name: "lumiglot-csp-meta",
    apply: "build",
    transformIndexHtml: () => [
      {
        tag: "meta",
        attrs: { "http-equiv": "Content-Security-Policy", content: CONTENT_SECURITY_POLICY },
        injectTo: "head-prepend",
      },
    ],
  };
}
