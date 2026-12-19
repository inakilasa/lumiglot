import { describe, expect, it } from "vitest";
import { ChunkQueue } from "./chunk-queue";

async function take<T>(queue: ChunkQueue<T>): Promise<T[]> {
  const got: T[] = [];
  for await (const item of queue) got.push(item);
  return got;
}

describe("ChunkQueue", () => {
  it("yields pushed items in order, then ends on close", async () => {
    const queue = new ChunkQueue<number>();
    queue.push(1);
    queue.push(2);
    queue.close();
    expect(await take(queue)).toEqual([1, 2]);
  });

  it("wakes a waiting consumer", async () => {
    const queue = new ChunkQueue<number>();
    const consumed = take(queue);
    await Promise.resolve();
    queue.push(7);
    queue.close();
    expect(await consumed).toEqual([7]);
  });

  it("drops the oldest chunks past the bound", async () => {
    const queue = new ChunkQueue<number>(2);
    for (const n of [1, 2, 3, 4]) queue.push(n);
    queue.close();
    expect(await take(queue)).toEqual([3, 4]);
  });

  it("throws the failure after the queued chunks", async () => {
    const queue = new ChunkQueue<number>();
    queue.push(1);
    queue.fail(new Error("mic lost"));
    const got: number[] = [];
    await expect(
      (async () => {
        for await (const n of queue) got.push(n);
      })(),
    ).rejects.toThrow("mic lost");
    expect(got).toEqual([1]);
  });

  it("ignores pushes after close", async () => {
    const queue = new ChunkQueue<number>();
    queue.close();
    queue.push(1);
    expect(await take(queue)).toEqual([]);
  });
});
