import { defineConfig } from "wxt";

// The end-to-end build (LUMIGLOT_E2E=1) grants the local test origin up front, because a browser
// permission prompt cannot be clicked by a test. The real builds ask per site, when the user turns it on.
const e2e = process.env.LUMIGLOT_E2E === "1";

// The test-page build also knows our local test page (adapter + localhost access). Real builds do not.
const testBuild = e2e || process.env.LUMIGLOT_TEST_PAGE === "1";

export default defineConfig({
  srcDir: "src",
  outDir: e2e ? ".output-e2e" : testBuild ? ".output-test" : ".output",
  vite: () => ({ define: { __TEST_PAGE__: JSON.stringify(testBuild) } }),
  imports: false,
  manifest: {
    name: "Lumiglot",
    description:
      "Learn languages with films: subtitles you can move, word lookup and your own level.",
    version: "0.1.0",
    // activeTab: the popup reads the address of the tab you click it on. storage: your settings.
    // scripting: turn the box on for one site after you allow it. Nothing else is requested at install.
    permissions: ["activeTab", "scripting", "storage"],
    // Asked one site at a time, when the user turns it on there. Listed here because the browser only
    // lets an extension ask for what its manifest names.
    optional_host_permissions: [
      "https://*/*",
      ...(testBuild ? ["http://localhost/*", "http://127.0.0.1/*"] : []),
    ],
    ...(e2e ? { host_permissions: ["http://127.0.0.1/*"] } : {}),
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
    action: { default_title: "Lumiglot" },
  },
});
