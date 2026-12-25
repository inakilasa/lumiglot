import { describe, expect, it } from "vitest";
import type { LinkSnapshot } from "./link-service";
import { screenNoticeKey } from "./ScreenNotice";
import type { ScreenFeed } from "./useScreenFeed";

const feed = (over: Partial<ScreenFeed> = {}): ScreenFeed => ({
  cues: [],
  native: new Map(),
  rejected: false,
  timeMs: 1_000,
  held: false,
  ...over,
});
const snap = (over: Partial<LinkSnapshot> = {}): LinkSnapshot => ({
  phase: "linked",
  epoch: 1,
  source: "peer",
  sourceLeft: false,
  film: { id: "t", title: "Film", lang: "en" },
  problem: null,
  label: "iPad",
  devices: [],
  remote: null,
  sourceTab: false,
  quiet: false,
  ...over,
});

describe("screen notice", () => {
  it("says nothing when all is well", () => {
    expect(screenNoticeKey(snap(), feed())).toBeNull();
  });
  it("waits for the phone before inventing a time", () => {
    expect(screenNoticeKey(snap({ source: "none", film: null }), feed({ timeMs: null }))).toBe(
      "link.screen.waitingPhone",
    );
  });
  it("'the device left' only when a source really left; otherwise it is waiting", () => {
    const quiet = feed({ timeMs: 5_000 });
    expect(screenNoticeKey(snap({ source: "none", film: null }), quiet)).not.toBe(
      "link.screen.noSource",
    );
    expect(screenNoticeKey(snap({ source: "none", sourceLeft: true, film: null }), quiet)).toBe(
      "link.screen.noSource",
    );
  });
  it("held beats everything but being the source itself", () => {
    expect(screenNoticeKey(snap(), feed({ held: true }))).toBe("link.screen.held");
    expect(screenNoticeKey(snap({ source: "self" }), feed({ held: true }))).toBe(
      "link.screen.isSource",
    );
  });
  it("no connection and a quiet phone are said calmly, subtitles keep going", () => {
    expect(screenNoticeKey(snap({ problem: "offline" }), feed())).toBe("link.screen.offline");
    expect(screenNoticeKey(snap({ source: "lost" }), feed())).toBe("link.screen.lost");
  });
  it("asks for the subtitles, or says they could not come", () => {
    expect(screenNoticeKey(snap(), feed({ cues: null }))).toBe("link.screen.waitingCues");
    expect(screenNoticeKey(snap(), feed({ cues: null, rejected: true }))).toBe(
      "link.screen.noTrack",
    );
  });
});

describe("screenNoticeKey with a browser tab as source (M8-T5a)", () => {
  it("names the tab, not the phone", () => {
    expect(screenNoticeKey(snap({ source: "lost", sourceTab: true }), feed())).toBe(
      "link.screen.lostTab",
    );
    expect(screenNoticeKey(snap({ sourceTab: true }), feed({ cues: null }))).toBe(
      "link.screen.waitingCuesTab",
    );
    expect(screenNoticeKey(snap({ source: "lost" }), feed())).toBe("link.screen.lost");
  });
});
