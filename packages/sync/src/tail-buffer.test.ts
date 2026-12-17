import { describe, expect, it } from "vitest";
import { TailBuffer } from "./tail-buffer";

describe("TailBuffer", () => {
  it("keeps the newest values in order across wrap-around", () => {
    const buffer = new TailBuffer(4);
    buffer.push([1, 2, 3]);
    buffer.push([4, 5, 6]);
    expect(Array.from(buffer.tail(4))).toEqual([3, 4, 5, 6]);
    expect(Array.from(buffer.tail(2))).toEqual([5, 6]);
    expect(buffer.total).toBe(6);
  });

  it("returns only what is available and handles chunks larger than the capacity", () => {
    const buffer = new TailBuffer(3);
    expect(buffer.tail(5).length).toBe(0);
    buffer.push([1]);
    expect(Array.from(buffer.tail(5))).toEqual([1]);
    buffer.push([2, 3, 4, 5, 6, 7]);
    expect(Array.from(buffer.tail(10))).toEqual([5, 6, 7]);
    expect(buffer.total).toBe(7);
  });

  it("rejects a non-positive capacity", () => {
    expect(() => new TailBuffer(0)).toThrow(RangeError);
    expect(() => new TailBuffer(1.5)).toThrow(RangeError);
  });
});
