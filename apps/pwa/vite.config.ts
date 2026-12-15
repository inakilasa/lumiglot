import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { resolveBase } from "./base.ts";
import { cspMetaTag } from "./csp.ts";

export default defineConfig({
  base: resolveBase(process.env.PWA_BASE),
  plugins: [
    react(),
    cspMetaTag(),
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: null,
      includeAssets: ["favicon.svg", "apple-touch-icon.png"],
      manifest: {
        name: "Lumiglot",
        short_name: "Lumiglot",
        description: "Learn a language with any film or series, on any screen.",
        lang: "en",
        display: "standalone",
        theme_color: "#141826",
        background_color: "#141826",
        icons: [
          { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
          { src: "maskable-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: { globPatterns: ["**/*.{js,css,html,svg,png,webmanifest}"] },
    }),
  ],
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
});
