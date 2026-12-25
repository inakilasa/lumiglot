import type { Plugin } from "vite";

/**
 * Builds the sandboxed Jellyfin bridge frame (ADR-0017 §2): `jellyfin/bridge.html` with its own
 * CSP and a classic (IIFE) script `jellyfin/bridge.js`. A module script would be a CORS request
 * from the frame's opaque origin, so the frame's code is bundled on its own, zod included.
 */
const ENTRY = "src/jellyfin/bridge-main.ts";
export const BRIDGE_HTML = "jellyfin/bridge.html";
export const BRIDGE_JS = "jellyfin/bridge.js";

/** Only https servers; the e2e build adds the mock server on localhost. */
export function bridgePolicy(allowLocalHttp: boolean): string {
  const connect = allowLocalHttp ? "connect-src https: http://localhost:*" : "connect-src https:";
  return [
    "default-src 'none'",
    "script-src 'self'",
    connect,
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");
}

export function bridgeHtml(allowLocalHttp: boolean): string {
  return [
    "<!doctype html>",
    '<html><head><meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="${bridgePolicy(allowLocalHttp)}">`,
    "<title>Lumiglot · Jellyfin</title></head>",
    '<body><script src="bridge.js"></script></body></html>',
  ].join("\n");
}

async function bridgeScript(root: string): Promise<string> {
  const { build } = await import("vite");
  const output = await build({
    configFile: false,
    root,
    logLevel: "warn",
    build: {
      write: false,
      emptyOutDir: false,
      minify: true,
      lib: {
        entry: ENTRY,
        formats: ["iife"],
        name: "lumiglotJellyfinBridge",
        fileName: () => "bridge.js",
      },
    },
  });
  const results = Array.isArray(output) ? output : [output];
  for (const result of results) {
    if (!("output" in result)) continue;
    const chunk = result.output.find((item) => item.type === "chunk");
    if (chunk && chunk.type === "chunk") return chunk.code;
  }
  throw new Error("The Jellyfin bridge did not build");
}

export function jellyfinBridge(allowLocalHttp: boolean): Plugin {
  let root = process.cwd();
  return {
    name: "lumiglot-jellyfin-bridge",
    configResolved(config) {
      root = config.root;
    },
    async generateBundle() {
      if (this.environment && this.environment.name !== "client") return;
      this.emitFile({ type: "asset", fileName: BRIDGE_JS, source: await bridgeScript(root) });
      this.emitFile({ type: "asset", fileName: BRIDGE_HTML, source: bridgeHtml(allowLocalHttp) });
    },
    configureServer(server) {
      const base = server.config.base;
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? "").split("?")[0];
        if (path === `${base}${BRIDGE_HTML}`) {
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.end(bridgeHtml(allowLocalHttp));
        } else if (path === `${base}${BRIDGE_JS}`) {
          bridgeScript(root).then(
            (code) => {
              res.setHeader("Content-Type", "text/javascript; charset=utf-8");
              res.end(code);
            },
            (error: unknown) => next(error),
          );
        } else next();
      });
    },
  };
}
