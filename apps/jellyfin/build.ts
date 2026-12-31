// Builds the plugin's three scripts into dist/: the word engine (runs inside the server), the layer
// over the film (runs in Jellyfin's web client, also on TVs with old browsers) and the phone page.
import { copyFile, mkdir, rm } from "node:fs/promises";
import { build } from "vite";

const root = import.meta.dirname;
/** Files copied as they are: [from, name in dist]. The font and the icon are the app's own. */
const COPIES = [
  ["src/remote/index.html", "remote.html"],
  ["../../packages/ui/styles/fonts/lumiglot.woff2", "lumiglot.woff2"],
  ["../pwa/public/pwa-192x192.png", "icon.png"],
] as const;

interface Script {
  name: string;
  entry: string;
  target: string;
}

const SCRIPTS: Script[] = [
  { name: "engine", entry: "src/engine/main.ts", target: "es2022" },
  // Old TV browsers (webOS 5 is Chromium 68).
  { name: "overlay", entry: "src/overlay/main.ts", target: "chrome68" },
  { name: "remote", entry: "src/remote/main.tsx", target: "safari15" },
];

async function buildScript({ name, entry, target }: Script): Promise<void> {
  await build({
    configFile: false,
    root,
    logLevel: "warn",
    define: { "process.env.NODE_ENV": '"production"' },
    build: {
      target,
      cssTarget: target === "es2022" ? "chrome100" : target,
      outDir: "dist",
      emptyOutDir: false,
      minify: true,
      lib: {
        entry,
        formats: ["iife"],
        name: `lumiglot_${name}`,
        fileName: () => `${name}.js`,
        cssFileName: name,
      },
    },
  });
}

await rm(`${root}/dist`, { recursive: true, force: true });
await mkdir(`${root}/dist`, { recursive: true });
const only = process.argv[2];
await Promise.all(SCRIPTS.filter((s) => !only || s.name === only).map(buildScript));
if (!only) {
  for (const [from, name] of COPIES) await copyFile(`${root}/${from}`, `${root}/dist/${name}`);
}
