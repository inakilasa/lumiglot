import { describe, expect, it } from "vitest";
import type { SiteState } from "../shared/settings";
import { ancestorsOk, pageAccess } from "./page-access";

const ID = "ext";
const PAGE = "http://127.0.0.1:4180";
const PLAYER = "http://localhost:4180";
const sites: Record<string, SiteState> = {
  [PAGE]: { enabled: true, frames: { [PLAYER]: {} } },
  "https://other.example": { enabled: true },
};
const readSite = async (origin: string): Promise<SiteState> => sites[origin] ?? { enabled: false };

const frameSender = (extra: object = {}) => ({
  id: ID,
  url: `${PLAYER}/generic.html`,
  frameId: 4,
  tab: { id: 9, url: `${PAGE}/frame.html` },
  ...extra,
});

describe("pageAccess", () => {
  it("answers the top frame of a site that is on, as before", async () => {
    const top = { id: ID, url: `${PAGE}/x`, frameId: 0, tab: { id: 9, url: `${PAGE}/x` } };
    expect(await pageAccess(top, ID, readSite)).toEqual({
      tabId: 9,
      frameId: 0,
      page: PAGE,
      frame: null,
      pageUrl: `${PAGE}/x`,
    });
    expect(await pageAccess({ ...top, url: "https://off.example/" }, ID, readSite)).toBeNull();
  });

  it("answers a frame only inside the page where the user allowed it", async () => {
    expect(await pageAccess(frameSender(), ID, readSite)).toEqual({
      tabId: 9,
      frameId: 4,
      page: PAGE,
      frame: PLAYER,
      pageUrl: `${PAGE}/frame.html`,
    });
    const elsewhere = frameSender({ tab: { id: 9, url: "https://other.example/" } });
    expect(await pageAccess(elsewhere, ID, readSite)).toBeNull();
  });

  it("refuses another extension, no tab, a lying origin, refused sites and a page that is off", async () => {
    expect(await pageAccess(frameSender({ id: "other" }), ID, readSite)).toBeNull();
    expect(await pageAccess(frameSender({ tab: undefined }), ID, readSite)).toBeNull();
    expect(await pageAccess(frameSender({ origin: "null" }), ID, readSite)).toBeNull();
    const netflix = frameSender({ url: "https://www.netflix.com/watch/1" });
    expect(await pageAccess(netflix, ID, readSite)).toBeNull();
    const off = frameSender({ tab: { id: 9, url: "https://off.example/" } });
    expect(await pageAccess(off, ID, readSite)).toBeNull();
  });
});

describe("ancestorsOk", () => {
  it("needs the chain to end at the page and to hold no refused site", () => {
    expect(
      ancestorsOk({ type: "frame-hello", ancestors: [PAGE], direct: true }, PAGE, [PLAYER]),
    ).toBe(true);
    const nested = { type: "frame-hello" as const, ancestors: [PLAYER, PAGE], direct: false };
    expect(ancestorsOk(nested, PAGE, [PLAYER])).toBe(true);
    const viaNetflix = { ...nested, ancestors: ["https://www.netflix.com", PAGE] };
    expect(ancestorsOk(viaNetflix, PAGE, [PLAYER])).toBe(false);
    expect(ancestorsOk({ ...nested, ancestors: ["https://evil.example"] }, PAGE, [PLAYER])).toBe(
      false,
    );
    expect(ancestorsOk({ ...nested, ancestors: ["null", PAGE] }, PAGE, [PLAYER])).toBe(false);
    // A frame in between that the user did not allow in this page: refused.
    const viaOther = { ...nested, ancestors: ["https://middle.example", PAGE] };
    expect(ancestorsOk(viaOther, PAGE, [PLAYER])).toBe(false);
    expect(ancestorsOk(viaOther, PAGE, [PLAYER, "https://middle.example"])).toBe(true);
  });

  it("without ancestorOrigins (older Firefox) only a direct child of the page runs", () => {
    expect(
      ancestorsOk({ type: "frame-hello", ancestors: null, direct: true }, PAGE, [PLAYER]),
    ).toBe(true);
    expect(
      ancestorsOk({ type: "frame-hello", ancestors: null, direct: false }, PAGE, [PLAYER]),
    ).toBe(false);
  });
});
