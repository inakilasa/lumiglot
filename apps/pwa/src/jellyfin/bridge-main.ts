// Entry of the sandboxed bridge frame (built on its own by `bridge-build.ts`, ADR-0017 §2).
import { installBridge } from "./bridge-frame";

installBridge(window, (url, init) => fetch(url, init), import.meta.env.VITE_JELLYFIN_TEST === "1");
