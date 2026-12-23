import { describe, expect, it } from "vitest";
import {
  cameraProblemOf,
  IDLE,
  type PairingContext,
  type PairingEvent,
  type PairingView,
  pairingStep,
} from "./pairing-flow";

const NONE: PairingContext = { currentSecret: null };
const ok = (secret: string) => ({ ok: true as const, secret });

function run(events: PairingEvent[], context = NONE, start: PairingView = IDLE) {
  let view = start;
  const effects: unknown[] = [];
  for (const event of events) {
    const step = pairingStep(view, event, context);
    view = step.view;
    if (step.effect) effects.push(step.effect);
  }
  return { view, effects };
}

describe("pairing flow", () => {
  it("scan → confirm → pair", () => {
    const { view, effects } = run([
      { type: "scan" },
      { type: "parsed", from: "scan", result: ok("S") },
      { type: "confirmed" },
    ]);
    expect(view).toEqual(IDLE);
    expect(effects).toEqual([{ pair: "S" }]);
  });

  it("nothing is paired without the confirmation tap", () => {
    const { view, effects } = run([{ type: "parsed", from: "opened", result: ok("S") }]);
    expect(view).toEqual({ kind: "confirm", secret: "S", replaces: false, from: "opened" });
    expect(effects).toEqual([]);
    expect(run([{ type: "cancel" }], NONE, view).effects).toEqual([]);
  });

  it("a wrong code keeps the scanner open with a message; a wrong paste stays in the box", () => {
    const bad = { ok: false as const, error: "not-a-link" as const };
    expect(run([{ type: "scan" }, { type: "parsed", from: "scan", result: bad }]).view).toEqual({
      kind: "scanning",
      error: "not-a-link",
    });
    const altered = { ok: false as const, error: "altered" as const };
    expect(
      run([{ type: "paste" }, { type: "parsed", from: "paste", result: altered }]).view,
    ).toEqual({
      kind: "pasting",
      error: "altered",
    });
    expect(run([{ type: "parsed", from: "opened", result: bad }]).view).toEqual({
      kind: "opened-bad",
      error: "not-a-link",
    });
  });

  it("asks before replacing an existing link and says so when it is the same", () => {
    const linked = { currentSecret: "OLD" };
    expect(
      run([{ type: "paste" }, { type: "parsed", from: "paste", result: ok("NEW") }], linked).view,
    ).toMatchObject({
      kind: "confirm",
      replaces: true,
    });
    expect(
      run([{ type: "scan" }, { type: "parsed", from: "scan", result: ok("OLD") }], linked).view,
    ).toEqual({
      kind: "already",
    });
  });

  it("camera problems only matter while scanning; late scan results are ignored", () => {
    expect(run([{ type: "scan" }, { type: "camera-failed", problem: "denied" }]).view).toEqual({
      kind: "camera",
      problem: "denied",
    });
    expect(run([{ type: "camera-failed", problem: "denied" }]).view).toEqual(IDLE);
    const late = run([
      { type: "scan" },
      { type: "cancel" },
      { type: "parsed", from: "scan", result: ok("S") },
    ]);
    expect(late.view).toEqual(IDLE);
    expect(run([{ type: "confirmed" }]).effects).toEqual([]);
  });

  it("maps getUserMedia errors", () => {
    expect(cameraProblemOf(new DOMException("no", "NotAllowedError"))).toBe("denied");
    expect(cameraProblemOf(new DOMException("no", "SecurityError"))).toBe("denied");
    expect(cameraProblemOf(new DOMException("no", "NotFoundError"))).toBe("missing");
    expect(cameraProblemOf(new TypeError("no mediaDevices"))).toBe("unsupported");
    expect(cameraProblemOf("weird")).toBe("missing");
  });
});
