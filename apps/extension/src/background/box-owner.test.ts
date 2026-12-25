import { describe, expect, it } from "vitest";
import { BoxOwners } from "./box-owner";

function make() {
  const told: string[] = [];
  const changes: Array<[number | null, number | null]> = [];
  const owners = new BoxOwners(
    (tab, frame, yours) => told.push(`${tab}/${frame}:${yours ? "yes" : "no"}`),
    (_tab, before, after) => changes.push([before, after]),
  );
  return { owners, told, changes };
}

describe("BoxOwners", () => {
  it("keeps the box in the top page when it has a video (today's behaviour)", () => {
    const { owners, told } = make();
    owners.claim(1, 0, true);
    owners.claim(1, 5, true);
    expect(owners.owner(1)).toBe(0);
    expect(told).toEqual(["1/0:yes", "1/5:no"]);
  });

  it("gives the box to the frame with a video when the top page has none, and back when it goes", () => {
    const { owners, told, changes } = make();
    owners.claim(1, 0, false);
    owners.claim(1, 7, true);
    expect(owners.owner(1)).toBe(7);
    owners.leave(1, 7); // the frame was removed or navigated
    expect(owners.owner(1)).toBe(0);
    expect(told).toEqual(["1/0:yes", "1/0:no", "1/7:yes", "1/0:yes"]);
    expect(changes).toEqual([
      [null, 0],
      [0, 7],
      [7, 0],
    ]);
  });

  it("one box only with several frames: the lowest frame id wins, whatever order they came in", () => {
    const { owners } = make();
    owners.claim(1, 9, true);
    owners.claim(1, 4, true);
    owners.claim(1, 0, false);
    expect(owners.owner(1)).toBe(4);
    const again = make().owners; // a restarted worker hears the claims in another order
    again.claim(1, 0, false);
    again.claim(1, 4, true);
    again.claim(1, 9, true);
    expect(again.owner(1)).toBe(4);
  });

  it("a frame without a video never owns the box", () => {
    const { owners, told } = make();
    owners.claim(1, 3, false);
    expect(owners.owner(1)).toBeNull();
    expect(told).toEqual(["1/3:no"]);
  });

  it("does not repeat itself, keeps tabs apart and forgets a tab", () => {
    const { owners, told, changes } = make();
    owners.claim(1, 0, true);
    owners.claim(1, 0, true);
    owners.claim(2, 3, true);
    expect(told).toEqual(["1/0:yes", "2/3:yes"]);
    owners.forget(2);
    expect(owners.owner(2)).toBeNull();
    expect(changes.at(-1)).toEqual([3, null]);
    owners.leave(2, 3); // nothing left to do
    expect(owners.owner(1)).toBe(0);
  });
});
