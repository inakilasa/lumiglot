// Types `ctx.exports` (loopback bindings, on by default since compatibility date 2025-11-17):
// the main module's exports, of which `LinkRoom` is a Durable Object namespace.
declare namespace Cloudflare {
  interface GlobalProps {
    mainModule: typeof import("./index");
    durableNamespaces: "LinkRoom";
  }
}
