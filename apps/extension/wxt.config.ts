import { resolve } from "node:path";
import { defineConfig } from "wxt";
import { EXTENSION_PUBLIC_KEY } from "./src/link/extension-key";

// The closed-root end-to-end build is the real shadow-root mode (closed) with the test adapter: it proves
// the page cannot look inside. The other test builds open the root so tests can.
const closedRoot = process.env.LUMIGLOT_E2E_CLOSED === "1";

// The end-to-end build (LUMIGLOT_E2E=1) grants the local test origin up front, because a browser
// permission prompt cannot be clicked by a test. The real builds ask per site, when the user turns it on.
const e2e = process.env.LUMIGLOT_E2E === "1" || closedRoot;

// The test-page build also knows our local test page (adapter + localhost access). Real builds do not.
const testBuild = closedRoot || e2e || process.env.LUMIGLOT_TEST_PAGE === "1";

const ICONS = {
  "16": "icons/16.png",
  "32": "icons/32.png",
  "48": "icons/48.png",
  "128": "icons/128.png",
};

export default defineConfig({
  srcDir: "src",
  // The files attached to a GitHub release: lumiglot-extension-0.1.0-chrome.zip (docs/publicar-version.md).
  zip: { name: "lumiglot-extension" },
  outDir: closedRoot
    ? ".output-e2e-closed"
    : e2e
      ? ".output-e2e"
      : testBuild
        ? ".output-test"
        : ".output",
  vite: () => ({
    define: {
      __TEST_PAGE__: JSON.stringify(testBuild),
      __OPEN_SHADOW__: JSON.stringify(testBuild && !closedRoot),
      // End-to-end build only: a fake microphone stands in for the tab's sound (a test cannot press
      // the toolbar button that tab capture needs). Real builds: false.
      __FAKE_CAPTURE__: JSON.stringify(e2e),
      // Linked devices (M8-T5a): the app the phone opens from the QR, and the relay rooms. The e2e build
      // uses the PWA preview and the relay on this machine (playwright.ext.config.ts), never production.
      __LINK_APP_URL__: JSON.stringify(
        e2e ? "http://localhost:4173/" : "https://inakilasa.github.io/lumiglot/",
      ),
      __LINK_RELAY_URL__: JSON.stringify(e2e ? "http://localhost:8787" : null),
    },
  }),
  imports: false,
  hooks: {
    // The dictionaries and the word lists are the repo's own data files: copied into the build, not
    // into git twice, and not bundled into any script (the background reads them when a word needs them).
    "build:publicAssets": (_wxt, files) => {
      files.push(
        {
          absoluteSrc: resolve("../../data/en-es/dictionary.json"),
          relativeDest: "data/en-es-dictionary.json",
        },
        {
          absoluteSrc: resolve("../../data/en/frequency-25k.txt"),
          relativeDest: "data/en-frequency-25k.txt",
        },
        {
          absoluteSrc: resolve("../../data/fr-es/dictionary.json"),
          relativeDest: "data/fr-es-dictionary.json",
        },
        {
          absoluteSrc: resolve("../../data/fr/frequency-25k.txt"),
          relativeDest: "data/fr-frequency-25k.txt",
        },
        {
          absoluteSrc: resolve("../../data/fr/lemmas.txt"),
          relativeDest: "data/fr-lemmas.txt",
        },
        {
          absoluteSrc: resolve("../../data/it-es/dictionary.json"),
          relativeDest: "data/it-es-dictionary.json",
        },
        {
          absoluteSrc: resolve("../../data/it/frequency-25k.txt"),
          relativeDest: "data/it-frequency-25k.txt",
        },
        {
          absoluteSrc: resolve("../../data/it/lemmas.txt"),
          relativeDest: "data/it-lemmas.txt",
        },
        {
          absoluteSrc: resolve("../../data/es-en/dictionary.json"),
          relativeDest: "data/es-en-dictionary.json",
        },
        {
          absoluteSrc: resolve("../../data/es/frequency-25k.txt"),
          relativeDest: "data/es-frequency-25k.txt",
        },
        {
          absoluteSrc: resolve("../../data/es/lemmas.txt"),
          relativeDest: "data/es-lemmas.txt",
        },
        // The font's licence travels with it (packages/ui/styles/fonts/SOURCE.md).
        {
          absoluteSrc: resolve("../pwa/public/licenses/OFL-Figtree.txt"),
          relativeDest: "licenses/OFL-Figtree.txt",
        },
      );
    },
  },
  manifest: ({ browser }) => ({
    name: "Lumiglot",
    description:
      "Learn languages with films: subtitles you can move, word lookup and your own level.",
    // No `version` here: WXT takes it from package.json, which release-please bumps (docs/publicar-version.md).
    // activeTab: the popup reads the address of the tab you click it on. storage: your settings.
    // scripting: turn the box on for one site after you allow it. Nothing else is requested at install.
    permissions: [
      "activeTab",
      "scripting",
      "storage",
      // The e2e build cannot answer a permission prompt: it has the listening ones from the start.
      ...(e2e && browser === "chrome" ? ["tabCapture", "offscreen"] : []),
    ],
    // Chrome only, asked at the first press of "find the offset by listening" (docs/adr/0013):
    // tabCapture hears the tab the popup was opened on; offscreen holds the sound to analyse it.
    // Firefox has no tab capture: the file and the manual offset work there without these.
    ...(browser === "chrome" && !e2e ? { optional_permissions: ["tabCapture", "offscreen"] } : {}),
    // A tab's stream id used in the offscreen document, and runtime.getContexts: Chrome 116+.
    ...(browser === "chrome" ? { minimum_chrome_version: "116" } : {}),
    // Asked one site at a time, when the user turns it on there. Listed here because the browser only
    // lets an extension ask for what its manifest names. http: is for home servers (Jellyfin at
    // http://192.168.x.y:8096); see docs/adr/0011-generic-video-and-http-sites.md.
    optional_host_permissions: ["https://*/*", "http://*/*"],
    // localhost: the frames of another site in the frame tests (docs/adr/0014). Allowing a frame inside
    // a page is still the user's press in the popup; only the browser's prompt is skipped.
    ...(e2e ? { host_permissions: ["http://127.0.0.1/*", "http://localhost/*"] } : {}),
    content_security_policy: {
      extension_pages:
        "script-src 'self'; object-src 'self'; base-uri 'none'; frame-ancestors 'none'",
    },
    browser_specific_settings: {
      gecko: {
        id: "lumiglot@lumiglot.invalid",
        strict_min_version: "140.0",
        data_collection_permissions: { required: ["none"] },
      },
      gecko_android: { strict_min_version: "142.0" },
    },
    // The project's own mark (scripts/make-extension-icons.mjs); the stores need the 128 px one.
    icons: ICONS,
    action: { default_title: "Lumiglot", default_icon: ICONS },
    // Fixes the Chrome id, so the relay can allow exactly this extension (docs/adr/0009, M8-T5a addendum).
    // Public half only. Firefox has its own gecko id and a random origin per install (no link there yet).
    ...(browser === "chrome" ? { key: EXTENSION_PUBLIC_KEY } : {}),
  }),
});
