import { describe, expect, it } from "vitest";
import { bridgeHtml, bridgePolicy } from "./bridge-build.ts";
import { CONTENT_SECURITY_POLICY } from "./csp.ts";

describe("Jellyfin bridge frame policy (ADR-0017 §2)", () => {
  it("allows only our own script and https connections, nothing else", () => {
    expect(bridgePolicy(false)).toBe(
      "default-src 'none'; script-src 'self'; connect-src https:; base-uri 'none'; form-action 'none'",
    );
    expect(bridgePolicy(false)).not.toMatch(/unsafe|blob:|data:|http:/);
  });

  it("adds the localhost mock only in the e2e build", () => {
    expect(bridgePolicy(true)).toContain("connect-src https: http://localhost:*;");
  });

  it("puts the policy in the frame and loads a classic script", () => {
    const html = bridgeHtml(false);
    expect(html).toContain(`content="${bridgePolicy(false)}"`);
    expect(html).toContain('<script src="bridge.js"></script>');
    expect(html).not.toContain('type="module"');
  });

  it("leaves the app's own connect-src without https: or the server", () => {
    const connect =
      CONTENT_SECURITY_POLICY.split("; ").find((d) => d.startsWith("connect-src")) ?? "";
    expect(connect.split(" ")).not.toContain("https:");
  });
});
