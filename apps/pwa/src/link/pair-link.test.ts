import { newRoomSecret } from "@lumiglot/link";
import { describe, expect, it } from "vitest";
import {
  consumePairFragment,
  hasPendingPairFragment,
  subscribePairFragment,
  takePairFragment,
  watchPairFragments,
} from "./pair-fragment";
import { buildPairLink, parsePairText } from "./pair-link";

const SECRET = newRoomSecret(() => new Uint8Array(32).fill(7));
const APP = "https://inakilasa.github.io/lumiglot/";

describe("pairing links", () => {
  it("round-trips a link and keeps the secret in the fragment only", async () => {
    const link = await buildPairLink(`${APP}?x=1#old`, SECRET);
    const url = new URL(link);
    expect(url.search).toBe("?x=1");
    expect(url.pathname).toBe("/lumiglot/");
    expect(url.hash.startsWith("#link=1&k=")).toBe(true);
    expect(`${url.origin}${url.pathname}${url.search}`).not.toContain(SECRET);
    expect(await parsePairText(link)).toEqual({ ok: true, secret: SECRET });
  });

  it("accepts the fragment alone, with spaces around, and any app address", async () => {
    const link = await buildPairLink("http://localhost:4173/", SECRET);
    const fragment = link.slice(link.indexOf("#"));
    expect(await parsePairText(`  ${fragment}\n`)).toEqual({ ok: true, secret: SECRET });
  });

  it("refuses empty text, other links and other versions", async () => {
    expect(await parsePairText("   ")).toEqual({ ok: false, error: "empty" });
    expect(await parsePairText("https://example.com/#k=abc")).toEqual({
      ok: false,
      error: "not-a-link",
    });
    const v2 = (await buildPairLink(APP, SECRET)).replace("#link=1", "#link=2");
    expect(await parsePairText(v2)).toEqual({ ok: false, error: "not-a-link" });
    expect(await parsePairText(`${APP}#link=1&${"k".repeat(3000)}`)).toEqual({
      ok: false,
      error: "not-a-link",
    });
  });

  it("refuses a cut or non-canonical secret", async () => {
    const link = await buildPairLink(APP, SECRET);
    const cut = link.replace(SECRET, SECRET.slice(0, 40));
    expect(await parsePairText(cut)).toEqual({ ok: false, error: "bad-secret" });
    const noSecret = link.replace(`k=${SECRET}&`, "");
    expect(await parsePairText(noSecret)).toEqual({ ok: false, error: "bad-secret" });
    // 43 chars whose last one carries non-zero padding bits is not 32 canonical bytes.
    const bad = `${SECRET.slice(0, 42)}B`;
    expect(await parsePairText(link.replace(SECRET, bad))).toEqual({
      ok: false,
      error: "bad-secret",
    });
  });

  it("detects an altered secret or check", async () => {
    const link = await buildPairLink(APP, SECRET);
    const other = newRoomSecret(() => new Uint8Array(32).fill(9));
    expect(await parsePairText(link.replace(SECRET, other))).toEqual({
      ok: false,
      error: "altered",
    });
    expect(await parsePairText(link.slice(0, -1))).toEqual({ ok: false, error: "altered" });
  });

  it("will not build a link from a bad secret", async () => {
    await expect(buildPairLink(APP, "short")).rejects.toThrow(RangeError);
  });
});

describe("pair fragment at start-up", () => {
  it("removes the fragment from the address bar and history entry at once", () => {
    const calls: string[] = [];
    const history = {
      state: { a: 1 },
      replaceState: (_: unknown, __: string, url: string) => calls.push(url),
    };
    const taken = takePairFragment(
      { hash: `#link=1&k=${SECRET}&c=x`, pathname: "/lumiglot/", search: "?a=b" },
      history,
    );
    expect(taken).toBe(true);
    expect(calls).toEqual(["/lumiglot/?a=b"]);
    expect(hasPendingPairFragment()).toBe(true);
    expect(consumePairFragment()).toContain(SECRET);
    expect(consumePairFragment()).toBeNull();
  });

  it("leaves other fragments alone", () => {
    const history = { state: null, replaceState: () => expect.fail("must not rewrite") };
    expect(takePairFragment({ hash: "#top", pathname: "/", search: "" }, history)).toBe(false);
    expect(consumePairFragment()).toBeNull();
  });

  it("also takes a link that arrives while the app is open (hashchange)", () => {
    const location = { hash: "", pathname: "/", search: "" };
    const urls: string[] = [];
    let onHash: () => void = () => undefined;
    const heard: number[] = [];
    const stop = subscribePairFragment(() => heard.push(1));
    watchPairFragments({
      location,
      history: { state: null, replaceState: (_s, _u, url) => urls.push(url) },
      addEventListener: (_type, listener) => {
        onHash = listener;
      },
    });
    expect(urls).toEqual([]);
    location.hash = `#link=1&k=${SECRET}&c=x`;
    onHash();
    expect(urls).toEqual(["/"]);
    expect(heard).toEqual([1]);
    expect(consumePairFragment()).toContain(SECRET);
    stop();
  });
});

describe("pairing fragment prefix", () => {
  it("is the same in the main bundle and in @lumiglot/link (the extension builds links with it)", async () => {
    const { PAIR_FRAGMENT_PREFIX: inPackage } = await import("@lumiglot/link");
    const { PAIR_FRAGMENT_PREFIX: inApp } = await import("./pair-fragment");
    expect(inApp).toBe(inPackage);
  });
});
