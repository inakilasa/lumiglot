import { describe, expect, it } from "vitest";
import { reconnectDelay } from "./backoff.js";
import { CueAssembler, chunkCues } from "./cue-transfer.js";
import {
  INITIAL_LINK,
  type LinkEvent,
  type LinkState,
  linkStep,
  runsOnOwnClock,
} from "./link-state.js";
import { ReplayWindow } from "./replay-window.js";

function run(events: LinkEvent["type"][], start: LinkState = INITIAL_LINK) {
  let state = start;
  const effects: string[] = [];
  for (const type of events) {
    const next = linkStep(state, { type } as LinkEvent);
    state = next.state;
    effects.push(...next.effects);
  }
  return { state, effects };
}

describe("link state machine", () => {
  it("alone works alone; pairing connects; a live peer links", () => {
    expect(runsOnOwnClock(INITIAL_LINK)).toBe(true);
    const { state, effects } = run(["pair", "transport-open", "peer-live"]);
    expect(state.phase).toBe("linked");
    expect(effects).toEqual(["connect", "resync"]);
    expect(runsOnOwnClock(state)).toBe(false);
  });

  it("linked → standalone → rejoining → linked, with backoff and resync", () => {
    const { state, effects } = run([
      "pair",
      "transport-open",
      "peer-live",
      "transport-closed",
      "transport-closed",
      "transport-open",
      "peer-live",
    ]);
    expect(effects).toEqual(["connect", "resync", "retry-later", "retry-later", "resync"]);
    expect(state).toMatchObject({ phase: "linked", attempt: 0, reason: null });
  });

  it("a locked phone stays standalone without retrying until it wakes", () => {
    const linked = run(["pair", "transport-open", "peer-live"]).state;
    const asleep = run(["suspend", "transport-closed"], linked);
    expect(asleep.state).toMatchObject({ phase: "standalone", reason: "suspended" });
    expect(asleep.effects).toEqual(["disconnect"]);
    const awake = run(["resume", "transport-closed"], asleep.state);
    expect(awake.effects).toEqual(["connect", "retry-later"]);
  });

  it("peers leaving makes it standalone; unlink always returns to alone", () => {
    const linked = run(["pair", "transport-open", "peer-live"]).state;
    expect(run(["peers-gone"], linked).state).toMatchObject({
      phase: "standalone",
      reason: "peers-gone",
    });
    expect(run(["unlink"], linked)).toEqual({ state: INITIAL_LINK, effects: ["disconnect"] });
    expect(run(["transport-open", "peer-live"]).state).toEqual(INITIAL_LINK);
  });

  it("backoff grows to 30 s with full jitter", () => {
    expect(reconnectDelay(0, 0.999)).toBeLessThan(1_000);
    expect(reconnectDelay(3, 0.999)).toBeLessThan(8_000);
    expect(reconnectDelay(50, 0.999)).toBeLessThan(30_000);
    expect(reconnectDelay(50, 0)).toBe(0);
  });
});

describe("replay window", () => {
  it("accepts each number once, reordered inside the window, never too old", () => {
    const w = new ReplayWindow();
    expect([5, 3, 4, 3, 5].map((n) => w.accept(n))).toEqual([true, true, true, false, false]);
    expect(w.accept(2_000)).toBe(true);
    expect(w.accept(6)).toBe(false);
    expect(w.accept(1_999)).toBe(true);
  });
});

describe("subtitles for a screen", () => {
  const cues = Array.from({ length: 3_000 }, (_, i) => ({
    s: i * 1_000,
    e: i * 1_000 + 900,
    text: `línea ${i} ✓`,
  }));

  it("chunks fit a frame and reassemble in any order, duplicates ignored", () => {
    const chunks = chunkCues("t1", cues);
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks)
      expect(new TextEncoder().encode(JSON.stringify(c)).length).toBeLessThan(30_000);
    const assembler = new CueAssembler("t1");
    const shuffled = [...chunks].reverse();
    let last: ReturnType<CueAssembler["add"]> = { status: "partial", received: 0, parts: 0 };
    for (const c of [...shuffled, ...chunks.slice(0, 1)]) last = assembler.add(c);
    expect(last).toEqual({ status: "done", cues });
  });

  it("drops inconsistent, foreign or broken tracks", () => {
    const [first] = chunkCues("t1", cues);
    if (!first) throw new Error("no chunk");
    expect(new CueAssembler("t2").add(first)).toMatchObject({ reason: "other-track" });
    const a = new CueAssembler("t1");
    a.add(first);
    expect(a.add({ ...first, parts: first.parts + 1 })).toMatchObject({ reason: "inconsistent" });
    expect(new CueAssembler("t1").add({ ...first, part: first.parts })).toMatchObject({
      reason: "inconsistent",
    });
    const broken = { ...first, cues: [{ s: 5, e: 1, text: "x" }] };
    expect(new CueAssembler("t1").add(broken)).toMatchObject({ reason: "bad-cue" });
    expect(() => chunkCues("t", Array(10_001).fill(cues[0]))).toThrow(RangeError);
  });
});
