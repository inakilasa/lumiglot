// Cloudflare Worker entry point for the Lumiglot relay (ADR-0002).
import { defaultConfig } from "./config";
import { handleRelay } from "./relay";

export default {
  fetch(request: Request): Promise<Response> {
    return handleRelay(request, defaultConfig, (url, init) => fetch(url, init));
  },
};
