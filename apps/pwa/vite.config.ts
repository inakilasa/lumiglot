import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { resolveBase } from "./base.ts";
import { jellyfinBridge } from "./bridge-build.ts";
import { cspMetaTag } from "./csp.ts";
import { dropBundledWasm } from "./drop-wasm.ts";

const ASR_CODE_GLOBS = ["**/transformers*.js", "**/ort.*.js"];
/**
 * transformers.js and onnxruntime chunks (loaded by the speech worker), onnxruntime's factory scripts and the
 * warm-up clip (the model and WASM live in Cache Storage, verified).
 */
const ASR_CODE_PATH =
  /\/(?:assets\/(?:transformers|ort\.)[^/]*\.js|asr\/ort\/[^/]+\.mjs|asr\/probe-en\.pcm)$/;

export default defineConfig({
  base: resolveBase(process.env.PWA_BASE),
  plugins: [
    react(),
    cspMetaTag(process.env.VITE_LINK_RELAY_URL),
    dropBundledWasm(),
    // The sandboxed Jellyfin bridge frame (ADR-0017); the e2e build also reaches the mock server.
    jellyfinBridge(process.env.VITE_JELLYFIN_TEST === "1"),
    VitePWA({
      // Never "autoUpdate": it reloads the page by itself, even in the middle of a film.
      registerType: "prompt",
      injectRegister: null,
      includeAssets: ["favicon.svg", "apple-touch-icon.png"],
      manifest: {
        name: "Lumiglot",
        short_name: "Lumiglot",
        description: "Learn a language with any film or series, on any screen.",
        lang: "en",
        display: "standalone",
        theme_color: "#0f1012",
        background_color: "#0f1012",
        icons: [
          { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
          { src: "maskable-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        clientsClaim: true, // the first visit already works offline
        globPatterns: ["**/*.{js,css,html,svg,png,webmanifest,json,woff2}"],
        // The speech runtime is optional and big: never precached (ADR-0004). It is cached the
        // first time it is used, after the user downloaded the model, so offline listening works.
        globIgnores: ASR_CODE_GLOBS,
        runtimeCaching: [
          {
            urlPattern: ({ url }) => ASR_CODE_PATH.test(url.pathname),
            handler: "CacheFirst",
            options: { cacheName: "lumiglot-asr-code", cacheableResponse: { statuses: [200] } },
          },
        ],
      },
    }),
  ],
  // The speech worker (src/asr/speech-worker.ts) is an ES module so it can load transformers.js lazily.
  worker: { format: "es", plugins: () => [dropBundledWasm()] },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
});
