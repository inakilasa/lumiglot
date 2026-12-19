import { describe, expect, it } from "vitest";
import type { FollowAsrQuestion } from "./follow-asr";
import { followSettings } from "./follow-settings";
import type { FollowEvent, FollowOptions } from "./follow-types";
import { LocatingFollower } from "./follower-locate";
import {
  CLIP_RATE,
  CLIPS,
  type ClipSpec,
  FOLLOW_TRANSCRIBERS,
  film,
  renderTimeline,
} from "./testing";

// M5-T4f: the search's ASR path inside the follow loop, driven chunk by chunk. The search's
// envelope never locks alone here (`minMargin: 2`), so every lock must come from the words.

const quiet = CLIPS[0] as ClipSpec;
const AT = 516_377;
const CHUNK = 4_000;
const pcm = renderTimeline(quiet, [{ play: AT, ms: 300_000 }]);

function follower(options: Partial<FollowOptions> = {}) {
  const events: FollowEvent[] = [];
  const settings = followSettings({
    lock: { mediaTimeMs: AT + 180_000, atMs: 0 }, // 3 min off: `lost`, then a search
    language: "en",
    onEvent: (e) => events.push(e),
    ...options,
  });
  return {
    events,
    f: new LocatingFollower(CLIP_RATE, film.cues, settings, true, { minMargin: 2 }),
  };
}

/** The words of the film in the heard window of `question` (heard ms = film ms − AT). */
const perfect = (q: FollowAsrQuestion) =>
  FOLLOW_TRANSCRIBERS.perfect(AT + q.heardMs - q.windowMs, AT + q.heardMs);

describe("LocatingFollower: ASR inside the search", () => {
  it("a search question answered with the film's words relocates the clock", () => {
    const { f, events } = follower();
    for (let at = 0; at < pcm.length && f.relocations === 0; at += CHUNK) {
      f.push(pcm.subarray(at, at + CHUNK), ((at + CHUNK) * 1000) / CLIP_RATE);
      const q = f.takeQuestion();
      if (q) f.answer(q, { text: q.check === "locate" ? perfect(q) : "" });
    }
    const asr = events.find(
      (e) => e.kind === "asr" && e.check === "locate" && e.verdict === "other",
    );
    expect(asr).toMatchObject({ moot: false });
    expect(events.find((e) => e.kind === "relocated")).toMatchObject({ via: "locate" });
    expect(Math.abs(f.mediaTimeMs(f.heardMs) - (AT + f.heardMs))).toBeLessThan(500);
  });

  it("an answer after its search ran out of budget is moot: the clock stays", () => {
    const { f, events } = follower({ relocateBudgetMs: 50_000 });
    let held: FollowAsrQuestion | undefined;
    for (let at = 0; at < pcm.length; at += CHUNK) {
      f.push(pcm.subarray(at, at + CHUNK), ((at + CHUNK) * 1000) / CLIP_RATE);
      const q = f.takeQuestion();
      if (q?.check === "locate") held ??= q;
      else if (q) f.answer(q, { text: "" });
      if (held && events.some((e) => e.kind === "searched")) break;
    }
    expect(events.find((e) => e.kind === "searched")).toMatchObject({ outcome: "budget" });
    if (!held) throw new Error("the search never asked");
    f.answer(held, { text: perfect(held) });
    expect(events.at(-1)).toMatchObject({ kind: "asr", check: "locate", moot: true });
    expect(f.relocations).toBe(0);
  });
});
