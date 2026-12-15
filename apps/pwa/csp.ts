import type { Plugin } from "vite";

/**
 * Strict Content-Security-Policy for production builds. Only same-origin code, styles and
 * workers; no inline scripts, no eval, no plugins. Network access for providers/LLMs will be
 * added per host with an ADR. Dev mode is left without CSP because Vite HMR injects inline code.
 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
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
