import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import config from "../wxt.config";

// Every permission the release manifests ask for must be justified here (and in docs/store/*).
// A new permission fails this test until someone writes down where it is used and what breaks
// without it (docs/adr/0015-other-services-and-permissions-review.md).
const JUSTIFIED_PERMISSIONS: Record<string, string> = {
  activeTab:
    "popup reads the address of the tab it was opened on; makes that tab a tabCapture target",
  scripting: "register / unregister the box's script for a site the user turned on; frame census",
  storage: "settings, saved words, per-tab own file (storage.session)",
  tabCapture: "optional, Chrome: hear one tab to time the user's own subtitle file (ADR-0013)",
  offscreen: "optional, Chrome: the document that analyses the tab's sound (ADR-0013)",
};
const JUSTIFIED_OPTIONAL_HOSTS = ["https://*/*", "http://*/*"];

type Manifest = Record<string, unknown>;
const build = (browser: "chrome" | "firefox"): Manifest => {
  const make = (config as { manifest?: (env: { browser: string }) => Manifest }).manifest;
  if (typeof make !== "function") throw new Error("manifest is not a function");
  return make({ browser });
};
const list = (manifest: Manifest, key: string): string[] => (manifest[key] as string[]) ?? [];

// The e2e and test-page builds read these variables and add permissions: the release manifest is what is checked.
const releaseBuild =
  !process.env.LUMIGLOT_E2E && !process.env.LUMIGLOT_E2E_CLOSED && !process.env.LUMIGLOT_TEST_PAGE;

describe.skipIf(!releaseBuild).each(["chrome", "firefox"] as const)(
  "%s release manifest",
  (browser) => {
    const manifest = build(browser);

    it("asks only for permissions somebody justified", () => {
      const asked = [...list(manifest, "permissions"), ...list(manifest, "optional_permissions")];
      expect(asked.filter((name) => !(name in JUSTIFIED_PERMISSIONS))).toEqual([]);
      expect(list(manifest, "permissions").sort()).toEqual(["activeTab", "scripting", "storage"]);
    });

    it("asks for sites only as optional hosts, one site at a time, never at install", () => {
      expect(manifest.host_permissions).toBeUndefined();
      expect(manifest.content_scripts).toBeUndefined();
      expect(list(manifest, "optional_host_permissions")).toEqual(JUSTIFIED_OPTIONAL_HOSTS);
      expect(JSON.stringify(manifest)).not.toContain("<all_urls>");
    });

    it("has the icons the stores and the toolbar need, all inside the package", () => {
      const icons = manifest.icons as Record<string, string>;
      expect(Object.keys(icons).sort()).toEqual(["128", "16", "32", "48"]);
      for (const path of Object.values(icons))
        expect(existsSync(resolve(import.meta.dirname, "../public", path))).toBe(true);
    });

    it("exposes nothing to web pages and has no page-to-extension channel", () => {
      expect(manifest.web_accessible_resources).toBeUndefined();
      expect(manifest.externally_connectable).toBeUndefined();
    });

    it("keeps the strict page policy and the declared data use", () => {
      const csp = (manifest.content_security_policy as { extension_pages: string }).extension_pages;
      expect(csp).toContain("script-src 'self'");
      expect(csp).not.toMatch(/unsafe-eval|unsafe-inline|https?:/);
      const gecko = (manifest.browser_specific_settings as { gecko: Manifest }).gecko;
      expect(gecko.data_collection_permissions).toEqual({ required: ["none"] });
    });
  },
);

describe("browser differences", () => {
  it("listening permissions and the fixed key are Chrome only", () => {
    const chrome = build("chrome");
    const firefox = build("firefox");
    expect(list(chrome, "optional_permissions").sort()).toEqual(["offscreen", "tabCapture"]);
    expect(firefox.optional_permissions).toBeUndefined();
    expect(typeof chrome.key).toBe("string");
    expect(firefox.key).toBeUndefined();
  });
});
